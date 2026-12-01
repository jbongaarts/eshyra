import {
  buildModelCallEvent,
  type ModelCallOutcome,
  type ModelCallTrace,
  type SessionDebugSink,
} from '../debug/sessionDebug.js';
import { redactSecrets } from '../memory/turnFailureDiagnostic.js';
import type {
  ModelAdapterCapabilities,
  ModelClient,
  ModelCompleteInput,
  ModelCompleteResult,
  ModelMessage,
  ModelStopReason,
  ModelToolCall,
  ModelUsage,
} from './client.js';
import {
  ModelClientError,
  ModelRateLimitError,
  toToolResultPayload,
} from './client.js';
import type { ModelToolDefinition } from './toolSchema.js';

/** Debug label reported for OpenAI's native function-tool channel. */
export const OPENAI_NATIVE_TOOL_PROTOCOL = 'openai-native';

/** Capability declaration for {@link OpenAiNativeModelClient} (ADR 0010). */
export const OPENAI_NATIVE_ADAPTER_CAPABILITIES: ModelAdapterCapabilities = {
  adapterFamily: 'api-native',
  toolTransport: 'api-native',
  turnLoopOwner: 'eshyra',
  vendor: 'openai',
  gameplayCapable: true,
};

/**
 * OpenAI Responses endpoint. OpenAI's GPT-6.2 guide states that tool calling
 * requires the Responses API even though those models also serve Chat
 * Completions, so the gameplay adapter must use Responses (eshyra-jn4t).
 */
const RESPONSES_URL = 'https://api.openai.com/v1/responses';
const MAX_OUTPUT_TOKENS = 8192;

/** Explicit OpenAI API authentication supplied by the config layer. */
export interface OpenAiAuth {
  /** Contains only `OPENAI_API_KEY`. */
  env: Record<string, string>;
}

/** Fixed or per-call OpenAI authentication. */
export type OpenAiAuthSource = OpenAiAuth | (() => OpenAiAuth);

/** Optional opt-in session debug wiring. */
export interface OpenAiNativeDebugOptions {
  readonly debug?: SessionDebugSink;
  readonly profile?: string;
  readonly tier?: string;
  readonly authMode?: string;
}

/**
 * Responses-API function tool. `strict` is pinned to `false`: Responses
 * defaults it to `true`, which demands every property be `required` and would
 * reject Eshyra's optional tool parameters.
 */
interface OpenAiFunctionTool {
  type: 'function';
  name: string;
  description: string;
  parameters: ModelToolDefinition['inputSchema'];
  strict: false;
}

/** Responses-API input item (only the shapes this adapter emits). */
type OpenAiInputItem =
  | { type: 'message'; role: 'user' | 'assistant'; content: string }
  | { type: 'function_call'; call_id: string; name: string; arguments: string }
  | { type: 'function_call_output'; call_id: string; output: string };

/** Responses-API output item (only the shapes this adapter reads). */
type OpenAiOutputItem =
  | {
      type: 'message';
      content?: Array<{ type?: string; text?: string }>;
    }
  | {
      type: 'function_call';
      call_id: string;
      name: string;
      arguments: string;
    }
  | { type: string };

interface OpenAiResponse {
  id: string;
  status?: string;
  error?: { message?: unknown } | null;
  incomplete_details?: { reason?: string } | null;
  output?: OpenAiOutputItem[];
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    input_tokens_details?: { cached_tokens?: number };
  };
}

function toNativeTools(
  defs: readonly ModelToolDefinition[] | undefined,
): OpenAiFunctionTool[] {
  return (defs ?? []).map((def) => ({
    type: 'function',
    name: def.name,
    description: def.description,
    parameters: def.inputSchema,
    strict: false,
  }));
}

/**
 * Render one provider-neutral message as Responses input items. The function
 * call's `call_id` is the identity its later `function_call_output` must echo.
 */
function toInputItems(message: ModelMessage): OpenAiInputItem[] {
  if (message.role === 'assistant') {
    const calls = message.toolCalls ?? [];
    const items: OpenAiInputItem[] = [];
    if (message.content.length > 0 || calls.length === 0) {
      items.push({
        type: 'message',
        role: 'assistant',
        content: message.content,
      });
    }
    calls.forEach((call, index) => {
      items.push({
        type: 'function_call',
        call_id: call.id ?? `tool_${index}`,
        name: call.name,
        arguments: JSON.stringify(call.args ?? {}),
      });
    });
    return items;
  }

  const items: OpenAiInputItem[] = (message.toolResults ?? []).map(
    (result) => ({
      type: 'function_call_output' as const,
      call_id: result.callId ?? '',
      output: JSON.stringify(toToolResultPayload(result.result)),
    }),
  );
  if (message.content.length > 0 || items.length === 0) {
    items.push({ type: 'message', role: 'user', content: message.content });
  }
  return items;
}

function isFunctionCall(
  item: OpenAiOutputItem,
): item is Extract<OpenAiOutputItem, { type: 'function_call' }> {
  return item.type === 'function_call';
}

function isMessage(
  item: OpenAiOutputItem,
): item is Extract<OpenAiOutputItem, { type: 'message' }> {
  return item.type === 'message';
}

function toStopReason(
  response: OpenAiResponse,
  hasToolCalls: boolean,
): ModelStopReason | undefined {
  if (hasToolCalls) return 'tool_use';
  switch (response.status) {
    case 'completed':
      return 'end_turn';
    case 'incomplete':
      return response.incomplete_details?.reason === 'max_output_tokens'
        ? 'max_tokens'
        : 'other';
    case undefined:
      return undefined;
    default:
      return 'other';
  }
}

function responseText(output: readonly OpenAiOutputItem[]): string {
  return output
    .filter(isMessage)
    .flatMap((item) => item.content ?? [])
    .filter(
      (part) => part.type === 'output_text' && typeof part.text === 'string',
    )
    .map((part) => part.text)
    .join('');
}

function parseToolCalls(output: readonly OpenAiOutputItem[]): ModelToolCall[] {
  return output.filter(isFunctionCall).map((call) => {
    let args: unknown;
    try {
      args = JSON.parse(call.arguments);
    } catch {
      throw new ModelClientError(
        `OpenAI API returned invalid JSON arguments for tool "${call.name}"`,
      );
    }
    return { id: call.call_id, name: call.name, args };
  });
}

function retryAfterSeconds(response: Response): number | undefined {
  const raw = response.headers.get('retry-after');
  if (raw === null) return undefined;
  const seconds = Number.parseInt(raw, 10);
  return Number.isFinite(seconds) ? seconds : undefined;
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as {
      error?: { message?: unknown };
    };
    if (typeof body.error?.message === 'string') return body.error.message;
  } catch {
    // Fall through to the status text when the body is empty or not JSON.
  }
  return response.statusText || `HTTP ${response.status}`;
}

/**
 * OpenAI Responses API adapter. Eshyra owns the turn loop and deterministic
 * tool execution; this class only transports native function calls and
 * results. Requests set `store: false`, so no conversation state is kept
 * server-side and every call carries the full history.
 */
export class OpenAiNativeModelClient implements ModelClient {
  readonly capabilities: ModelAdapterCapabilities =
    OPENAI_NATIVE_ADAPTER_CAPABILITIES;

  readonly #model: string;
  readonly #auth: OpenAiAuthSource | undefined;
  readonly #debug: OpenAiNativeDebugOptions | undefined;

  constructor(
    model: string,
    auth?: OpenAiAuthSource,
    debug?: OpenAiNativeDebugOptions,
  ) {
    this.#model = model;
    this.#auth = auth;
    this.#debug = debug;
  }

  async complete(input: ModelCompleteInput): Promise<ModelCompleteResult> {
    const tools = toNativeTools(input.tools);
    const forwardedToolNames = tools.map((tool) => tool.name);
    const items = input.messages.flatMap(toInputItems);
    const apiKey = this.#resolveAuth().env.OPENAI_API_KEY;
    if (!apiKey) {
      const message = 'OPENAI_API_KEY is required for the OpenAI API adapter';
      this.#recordDebug(input, forwardedToolNames, {
        ok: false,
        error: message,
      });
      throw new ModelClientError(message);
    }

    let response: Response;
    try {
      response = await fetch(RESPONSES_URL, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: this.#model,
          ...(input.system !== undefined ? { instructions: input.system } : {}),
          input: items,
          max_output_tokens: MAX_OUTPUT_TOKENS,
          store: false,
          ...(tools.length > 0 ? { tools } : {}),
        }),
      });
    } catch (err) {
      const message = redactSecrets(
        err instanceof Error ? err.message : String(err),
      );
      this.#recordDebug(input, forwardedToolNames, {
        ok: false,
        error: message,
      });
      throw new ModelClientError(`OpenAI API call failed: ${message}`);
    }

    if (!response.ok) {
      const message = redactSecrets(await errorMessage(response));
      this.#recordDebug(input, forwardedToolNames, {
        ok: false,
        error: message,
      });
      if (response.status === 429) {
        throw new ModelRateLimitError(
          `OpenAI API rate limit: ${message}`,
          retryAfterSeconds(response),
        );
      }
      throw new ModelClientError(
        `OpenAI API call failed (${response.status}): ${message}`,
      );
    }

    let body: OpenAiResponse;
    try {
      body = (await response.json()) as OpenAiResponse;
    } catch {
      const message = 'OpenAI API returned a non-JSON response';
      this.#recordDebug(input, forwardedToolNames, {
        ok: false,
        error: message,
      });
      throw new ModelClientError(message);
    }
    if (body.status === 'failed' || !Array.isArray(body.output)) {
      const detail =
        typeof body.error?.message === 'string'
          ? redactSecrets(body.error.message)
          : 'response contained no output';
      const message = `OpenAI API response failed: ${detail}`;
      this.#recordDebug(input, forwardedToolNames, {
        ok: false,
        error: message,
      });
      throw new ModelClientError(message);
    }

    let toolCalls: ModelToolCall[];
    try {
      toolCalls = parseToolCalls(body.output);
    } catch (err) {
      const message = redactSecrets(
        err instanceof Error ? err.message : String(err),
      );
      this.#recordDebug(input, forwardedToolNames, {
        ok: false,
        error: message,
      });
      throw err;
    }
    const text = responseText(body.output);
    const stopReason = toStopReason(body, toolCalls.length > 0);
    const usage: ModelUsage | undefined = body.usage
      ? {
          inputTokens: body.usage.input_tokens ?? 0,
          outputTokens: body.usage.output_tokens ?? 0,
          ...(body.usage.input_tokens_details?.cached_tokens !== undefined
            ? {
                cacheReadTokens: body.usage.input_tokens_details.cached_tokens,
              }
            : {}),
        }
      : undefined;

    this.#recordDebug(input, forwardedToolNames, {
      ok: true,
      resultChars: text.length,
      resultApproxTokens: Math.ceil(text.length / 4),
      ...(stopReason ? { stopReason } : {}),
    });

    return {
      text,
      ...(toolCalls.length > 0 ? { toolCalls } : {}),
      ...(stopReason ? { stopReason } : {}),
      ...(usage ? { usage } : {}),
      requestId: body.id,
    };
  }

  #resolveAuth(): OpenAiAuth {
    if (this.#auth === undefined) {
      return { env: { OPENAI_API_KEY: process.env.OPENAI_API_KEY ?? '' } };
    }
    return typeof this.#auth === 'function' ? this.#auth() : this.#auth;
  }

  #recordDebug(
    input: ModelCompleteInput,
    forwardedToolNames: readonly string[],
    outcome: ModelCallOutcome,
  ): void {
    const sink = this.#debug?.debug;
    if (sink === undefined) return;
    try {
      const trace: ModelCallTrace = {
        ...(input.trace?.campaignId
          ? { campaignId: input.trace.campaignId }
          : {}),
        ...(input.trace?.sessionId ? { sessionId: input.trace.sessionId } : {}),
        ...(input.trace?.turnId ? { turnId: input.trace.turnId } : {}),
        ...(input.trace?.extra?.purpose
          ? { purpose: input.trace.extra.purpose }
          : {}),
        ...(input.trace?.extra?.round
          ? { round: input.trace.extra.round }
          : {}),
      };
      sink.record(
        buildModelCallEvent({
          trace,
          model: this.#model,
          ...(this.#debug?.profile ? { profile: this.#debug.profile } : {}),
          ...(this.#debug?.tier ? { tier: this.#debug.tier } : {}),
          ...(this.#debug?.authMode ? { authMode: this.#debug.authMode } : {}),
          toolProtocolMode: OPENAI_NATIVE_TOOL_PROTOCOL,
          ...(input.system !== undefined ? { system: input.system } : {}),
          messages: input.messages,
          ...(input.tools ? { providedTools: input.tools } : {}),
          forwardedToolNames,
          outcome,
          captureContent: sink.captureContent,
        }),
      );
    } catch {
      // Diagnostics must never destabilize a turn.
    }
  }
}
