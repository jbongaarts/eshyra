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
 * defaults it to `true`, which enables strict structured-output validation of
 * the parameter schema; Eshyra's tool schemas are authored for ordinary
 * (non-strict) function calling, including optional parameters.
 */
interface OpenAiFunctionTool {
  type: 'function';
  name: string;
  description: string;
  parameters: ModelToolDefinition['inputSchema'];
  strict: false;
}

type JsonObject = Record<string, unknown>;

/**
 * Responses-API input item. Reconstructed items use the typed shapes; replayed
 * provider output items ({@link OpenAiReplayState}) are forwarded verbatim.
 */
type OpenAiInputItem =
  | { type: 'message'; role: 'user' | 'assistant'; content: string }
  | { type: 'function_call'; call_id: string; name: string; arguments: string }
  | { type: 'function_call_output'; call_id: string; output: string }
  | JsonObject;

const REPLAY_STATE_KIND = 'openai-responses-output';

/**
 * Opaque continuation state this adapter attaches to each result (see
 * `ModelCompleteResult.providerState`). With `store: false` nothing is kept
 * server-side, so a reasoning model's tool round must be continued by
 * replaying the response's own output items - reasoning (with its encrypted
 * content), commentary messages, and function calls - in their original order
 * before the `function_call_output` items (eshyra-jn4t).
 */
interface OpenAiReplayState {
  readonly kind: typeof REPLAY_STATE_KIND;
  readonly output: readonly JsonObject[];
}

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function replayItems(state: unknown): readonly JsonObject[] | undefined {
  if (!isJsonObject(state) || state.kind !== REPLAY_STATE_KIND)
    return undefined;
  const output = state.output;
  return Array.isArray(output) && output.every(isJsonObject)
    ? output
    : undefined;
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
 * Render one provider-neutral message as Responses input items. An assistant
 * message carrying this adapter's replay state is replayed verbatim; otherwise
 * it is reconstructed. A function call's `call_id` is the identity its later
 * `function_call_output` must echo.
 */
function toInputItems(message: ModelMessage): OpenAiInputItem[] {
  if (message.role === 'assistant') {
    const replay = replayItems(message.providerState);
    if (replay !== undefined) return [...replay];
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

/** A provider payload that violates the Responses contract (fail closed). */
class ResponsePayloadError extends Error {
  readonly rateLimited: boolean;
  constructor(message: string, rateLimited = false) {
    super(message);
    this.rateLimited = rateLimited;
  }
}

interface ParsedResponse {
  readonly id?: string;
  readonly text: string;
  readonly toolCalls: ModelToolCall[];
  readonly stopReason?: ModelStopReason;
  readonly usage?: ModelUsage;
  readonly output: readonly JsonObject[];
}

function tokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

function parseUsage(raw: unknown): ModelUsage | undefined {
  if (!isJsonObject(raw)) return undefined;
  const details = isJsonObject(raw.input_tokens_details)
    ? raw.input_tokens_details
    : {};
  const cacheRead = tokenCount(details.cached_tokens);
  const cacheWrite = tokenCount(details.cache_write_tokens);
  return {
    inputTokens: tokenCount(raw.input_tokens) ?? 0,
    outputTokens: tokenCount(raw.output_tokens) ?? 0,
    ...(cacheRead !== undefined ? { cacheReadTokens: cacheRead } : {}),
    ...(cacheWrite !== undefined ? { cacheWriteTokens: cacheWrite } : {}),
  };
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

/**
 * Validate and normalize a Responses envelope. Throws
 * {@link ResponsePayloadError} for any failed, error-bearing, or malformed
 * payload, and for a function call that is not safely executable: missing or
 * duplicate `call_id` (within this response, or reused from a call already in
 * the replayed history), arguments that are not a JSON-encoded object, or a call that
 * did not complete (unfinished item, or a response that ended `incomplete`,
 * `cancelled`, or otherwise not `completed`). Unfinished calls never reach the
 * tool registry, even when their partial arguments happen to parse.
 */
function parseResponse(
  raw: unknown,
  priorCallIds: ReadonlySet<string>,
): ParsedResponse {
  if (!isJsonObject(raw)) {
    throw new ResponsePayloadError('returned a non-object response body');
  }
  const status = raw.status;
  if (status !== undefined && typeof status !== 'string') {
    throw new ResponsePayloadError('returned a malformed response status');
  }
  if (raw.error !== undefined && raw.error !== null) {
    const error = isJsonObject(raw.error) ? raw.error : {};
    const detail =
      typeof error.message === 'string' ? error.message : 'unspecified error';
    throw new ResponsePayloadError(
      `response failed: ${detail}`,
      error.code === 'rate_limit_exceeded',
    );
  }
  if (status === 'failed') {
    throw new ResponsePayloadError('response failed: unspecified error');
  }
  if (!Array.isArray(raw.output)) {
    throw new ResponsePayloadError('response contained no output');
  }

  const output: JsonObject[] = [];
  const textParts: string[] = [];
  const toolCalls: ModelToolCall[] = [];
  const callIds = new Set<string>();
  let unfinishedCall = false;
  for (const item of raw.output) {
    if (!isJsonObject(item) || typeof item.type !== 'string') {
      throw new ResponsePayloadError('returned a malformed output item');
    }
    output.push(item);
    if (item.type === 'message') {
      if (item.role !== undefined && item.role !== 'assistant') {
        throw new ResponsePayloadError('returned a message with a bad role');
      }
      if (!Array.isArray(item.content)) {
        throw new ResponsePayloadError('returned a message without content');
      }
      for (const part of item.content) {
        if (!isJsonObject(part) || typeof part.type !== 'string') {
          throw new ResponsePayloadError('returned a malformed message part');
        }
        if (part.type === 'output_text') {
          if (typeof part.text !== 'string') {
            throw new ResponsePayloadError('returned malformed output_text');
          }
          textParts.push(part.text);
        }
      }
    } else if (item.type === 'function_call') {
      const { call_id: callId, name, arguments: args } = item;
      if (!nonEmptyString(name)) {
        throw new ResponsePayloadError(
          'returned a function call without a name',
        );
      }
      if (!nonEmptyString(callId)) {
        throw new ResponsePayloadError(
          `returned function call "${name}" without a call_id`,
        );
      }
      if (callIds.has(callId) || priorCallIds.has(callId)) {
        throw new ResponsePayloadError(
          `returned duplicate function call_id "${callId}"`,
        );
      }
      callIds.add(callId);
      if (typeof args !== 'string') {
        throw new ResponsePayloadError(
          `returned non-string arguments for tool "${name}"`,
        );
      }
      if (item.status !== undefined && typeof item.status !== 'string') {
        throw new ResponsePayloadError(
          `returned a malformed status for tool "${name}"`,
        );
      }
      const itemUnfinished =
        item.status !== undefined && item.status !== 'completed';
      if (itemUnfinished) unfinishedCall = true;
      let parsedArgs: unknown;
      let validJson = true;
      try {
        parsedArgs = JSON.parse(args);
      } catch {
        validJson = false;
      }
      if (!validJson || !isJsonObject(parsedArgs)) {
        // An unfinished call fails the whole reply below; skip its partial args.
        if (itemUnfinished) continue;
        throw new ResponsePayloadError(
          validJson
            ? `returned non-object arguments for tool "${name}"`
            : `returned invalid JSON arguments for tool "${name}"`,
        );
      }
      toolCalls.push({ id: callId, name, args: parsedArgs });
    }
  }

  const reason = isJsonObject(raw.incomplete_details)
    ? raw.incomplete_details.reason
    : undefined;
  if (
    callIds.size > 0 &&
    (unfinishedCall || (status !== undefined && status !== 'completed'))
  ) {
    throw new ResponsePayloadError(
      `response ended with status "${String(status ?? 'completed')}"` +
        (typeof reason === 'string' ? ` (${reason})` : '') +
        ' before its tool call(s) completed; no tool was executed',
    );
  }

  let stopReason: ModelStopReason | undefined;
  if (toolCalls.length > 0) stopReason = 'tool_use';
  else if (status === 'completed') stopReason = 'end_turn';
  else if (status === 'incomplete') {
    stopReason = reason === 'max_output_tokens' ? 'max_tokens' : 'other';
  } else if (status !== undefined) stopReason = 'other';

  const usage = parseUsage(raw.usage);
  return {
    ...(typeof raw.id === 'string' ? { id: raw.id } : {}),
    text: textParts.join(''),
    toolCalls,
    ...(stopReason ? { stopReason } : {}),
    ...(usage ? { usage } : {}),
    output,
  };
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;
const MONTH = MONTHS.join('|');
const IMF_FIXDATE = new RegExp(
  `^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), (\\d{2}) (${MONTH}) (\\d{4}) (\\d{2}):(\\d{2}):(\\d{2}) GMT$`,
);
const RFC850_DATE = new RegExp(
  `^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), (\\d{2})-(${MONTH})-(\\d{2}) (\\d{2}):(\\d{2}):(\\d{2}) GMT$`,
);
const ASCTIME_DATE = new RegExp(
  `^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) (${MONTH}) ( \\d|\\d{2}) (\\d{2}):(\\d{2}):(\\d{2}) (\\d{4})$`,
);

/** Parse an RFC 9110 HTTP-date (all three accepted forms) to epoch ms. */
function parseHttpDate(raw: string, now: number): number | undefined {
  let day: string;
  let month: string;
  let year: number;
  let time: [string, string, string];
  const imf = IMF_FIXDATE.exec(raw);
  const rfc850 = imf ? null : RFC850_DATE.exec(raw);
  const asctime = imf || rfc850 ? null : ASCTIME_DATE.exec(raw);
  if (imf) {
    [day, month] = [imf[1], imf[2]];
    year = Number(imf[3]);
    time = [imf[4], imf[5], imf[6]];
  } else if (rfc850) {
    [day, month] = [rfc850[1], rfc850[2]];
    // RFC 9110 §5.6.7: a two-digit year more than 50 years in the future is
    // the most recent past year with the same last two digits.
    year = 2000 + Number(rfc850[3]);
    if (year > new Date(now).getUTCFullYear() + 50) year -= 100;
    time = [rfc850[4], rfc850[5], rfc850[6]];
  } else if (asctime) {
    [month, day] = [asctime[1], asctime[2].trim()];
    time = [asctime[3], asctime[4], asctime[5]];
    year = Number(asctime[6]);
  } else {
    return undefined;
  }
  const monthIndex = MONTHS.indexOf(month as (typeof MONTHS)[number]);
  const [hh, mm, ss] = time.map(Number);
  const at = Date.UTC(year, monthIndex, Number(day), hh, mm, ss);
  const check = new Date(at);
  // Reject impossible calendar values (e.g. 31 Feb) instead of rolling over.
  if (check.getUTCDate() !== Number(day) || hh > 23 || mm > 59 || ss > 60) {
    return undefined;
  }
  return at;
}

/**
 * Parse a `Retry-After` header (RFC 9110 §10.2.3): delay-seconds, or an
 * HTTP-date converted to whole seconds from now (never negative). Malformed
 * or absent values yield `undefined`.
 */
function retryAfterSeconds(
  response: Response,
  now: number = Date.now(),
): number | undefined {
  const raw = response.headers.get('retry-after')?.trim();
  if (raw === undefined || raw.length === 0) return undefined;
  if (/^\d+$/.test(raw)) {
    const seconds = Number(raw);
    return Number.isSafeInteger(seconds) ? seconds : undefined;
  }
  const at = parseHttpDate(raw, now);
  return at === undefined
    ? undefined
    : Math.max(0, Math.ceil((at - now) / 1000));
}

/** Replay-item keys whose string values are wire structure, not content. */
const STRUCTURAL_KEYS = new Set(['type', 'role', 'status']);

/**
 * Every content string in the replayed provider output carried by this
 * request (reasoning summaries and encrypted content, commentary, call
 * arguments). A provider error may echo request data; these must not cross
 * into errors, debug events, usage records, or persisted diagnostics.
 */
function replayedStrings(messages: readonly ModelMessage[]): string[] {
  const found = new Set<string>();
  const walk = (value: unknown, key?: string): void => {
    if (typeof value === 'string') {
      if (key === undefined || !STRUCTURAL_KEYS.has(key)) found.add(value);
    } else if (Array.isArray(value)) {
      for (const entry of value) walk(entry);
    } else if (isJsonObject(value)) {
      for (const [k, v] of Object.entries(value)) walk(v, k);
    }
  };
  for (const message of messages) {
    if (message.role === 'assistant') walk(replayItems(message.providerState));
  }
  return [...found]
    .filter((v) => v.length >= 6)
    .sort((a, b) => b.length - a.length);
}

/** Opaque-blob runs (encrypted content is long base64-like text). */
const OPAQUE_RUN = /[A-Za-z0-9+/=_-]{40,}/g;

/**
 * Sanitize provider-controlled text before it leaves the adapter: credential
 * redaction, removal of any replayed provider-output string, and of long
 * opaque runs that could be a partial echo of encrypted content.
 */
function scrubProviderText(text: string, replayed: readonly string[]): string {
  let out = redactSecrets(text);
  for (const value of replayed) out = out.split(value).join('[redacted]');
  return out.replace(OPAQUE_RUN, '[redacted]');
}

/** Ids of every call already present in the request history. */
function priorCallIds(messages: readonly ModelMessage[]): Set<string> {
  const ids = new Set<string>();
  for (const message of messages) {
    for (const call of message.toolCalls ?? []) {
      if (call.id !== undefined) ids.add(call.id);
    }
    for (const result of message.toolResults ?? []) {
      if (result.callId !== undefined) ids.add(result.callId);
    }
    for (const item of replayItems(message.providerState) ?? []) {
      if (typeof item.call_id === 'string') ids.add(item.call_id);
    }
  }
  return ids;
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
    const replayed = replayedStrings(input.messages);
    const scrub = (text: string): string => scrubProviderText(text, replayed);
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
      const message = scrub(err instanceof Error ? err.message : String(err));
      this.#recordDebug(input, forwardedToolNames, {
        ok: false,
        error: message,
      });
      throw new ModelClientError(`OpenAI API call failed: ${message}`);
    }

    if (!response.ok) {
      const message = scrub(await errorMessage(response));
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

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      const message = 'OpenAI API returned a non-JSON response';
      this.#recordDebug(input, forwardedToolNames, {
        ok: false,
        error: message,
      });
      throw new ModelClientError(message);
    }

    let parsed: ParsedResponse;
    try {
      parsed = parseResponse(body, priorCallIds(input.messages));
    } catch (err) {
      const detail = scrub(err instanceof Error ? err.message : String(err));
      this.#recordDebug(input, forwardedToolNames, {
        ok: false,
        error: detail,
      });
      if (err instanceof ResponsePayloadError && err.rateLimited) {
        throw new ModelRateLimitError(
          `OpenAI API rate limit: ${detail}`,
          retryAfterSeconds(response),
        );
      }
      throw new ModelClientError(`OpenAI API ${detail}`);
    }
    const { text, toolCalls, stopReason, usage } = parsed;
    const providerState: OpenAiReplayState = {
      kind: REPLAY_STATE_KIND,
      output: parsed.output,
    };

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
      ...(parsed.id !== undefined ? { requestId: parsed.id } : {}),
      providerState,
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
