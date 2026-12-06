import {
  buildModelCallEvent,
  type ModelCallOutcome,
  type ModelCallTrace,
  type SessionDebugSink,
} from '../debug/sessionDebug.js';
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

/**
 * Provider-supplied identifiers (error codes/types, tool names, Node error
 * codes) that are safe to surface. Anything that does not match is dropped:
 * provider free text can quote request data, including replayed reasoning, so
 * it never crosses the adapter's failure boundary (eshyra-jn4t).
 */
const SAFE_IDENTIFIER = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;

function safeIdentifier(value: unknown): string | undefined {
  return typeof value === 'string' && SAFE_IDENTIFIER.test(value)
    ? value
    : undefined;
}

/** `" (code X)"` from a provider error object's code or type, when safe. */
function errorCodeSuffix(error: unknown): string {
  if (!isJsonObject(error)) return '';
  const code = safeIdentifier(error.code) ?? safeIdentifier(error.type);
  return code === undefined ? '' : ` (code ${code})`;
}

/** `' for tool "x"'` when the provider-supplied tool name is safe to show. */
function forTool(name: unknown): string {
  const safe = safeIdentifier(name);
  return safe === undefined ? '' : ` for tool "${safe}"`;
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

/** A provider token count: a nonnegative integer, else unknown. */
function tokenCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}

/**
 * Map Responses usage. Input and output counts are required: if either is
 * missing or invalid the whole usage is reported as unavailable rather than
 * fabricated as zero. Optional cache counts are kept only when valid.
 */
function parseUsage(raw: unknown): ModelUsage | undefined {
  if (!isJsonObject(raw)) return undefined;
  const inputTokens = tokenCount(raw.input_tokens);
  const outputTokens = tokenCount(raw.output_tokens);
  if (inputTokens === undefined || outputTokens === undefined) {
    return undefined;
  }
  const details = isJsonObject(raw.input_tokens_details)
    ? raw.input_tokens_details
    : {};
  const cacheRead = tokenCount(details.cached_tokens);
  const cacheWrite = tokenCount(details.cache_write_tokens);
  return {
    inputTokens,
    outputTokens,
    ...(cacheRead !== undefined ? { cacheReadTokens: cacheRead } : {}),
    ...(cacheWrite !== undefined ? { cacheWriteTokens: cacheWrite } : {}),
  };
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function optionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function optionalArray(value: unknown): boolean {
  return value === undefined || value === null || Array.isArray(value);
}

/**
 * Validate an output `message` item against the Responses output-message
 * contract (assistant role; `output_text` or `refusal` parts only) and return
 * its text, including any refusal explanation. Every part is checked because the item is replayed verbatim as
 * input on the next round.
 */
function messageText(item: JsonObject): string[] {
  if (item.role !== 'assistant' || !Array.isArray(item.content)) {
    throw new ResponsePayloadError('returned a malformed message item');
  }
  const text: string[] = [];
  for (const part of item.content) {
    if (!isJsonObject(part)) {
      throw new ResponsePayloadError('returned a malformed message part');
    }
    if (
      part.type === 'output_text' &&
      typeof part.text === 'string' &&
      optionalArray(part.annotations) &&
      optionalArray(part.logprobs)
    ) {
      text.push(part.text);
    } else if (part.type === 'refusal' && typeof part.refusal === 'string') {
      // A refusal is the model's own answer: carry its explanation as the
      // reply text (as other providers deliver refusals) rather than drop it.
      text.push(part.refusal);
    } else {
      throw new ResponsePayloadError('returned a malformed message part');
    }
  }
  return text;
}

/** Validate a `reasoning` item's replayed fields (content stays opaque). */
function validateReasoning(item: JsonObject): void {
  const encrypted = item.encrypted_content;
  const summaryOk =
    Array.isArray(item.summary) &&
    item.summary.every(
      (part) =>
        isJsonObject(part) &&
        part.type === 'summary_text' &&
        typeof part.text === 'string',
    );
  if (
    !summaryOk ||
    !(
      encrypted === undefined ||
      encrypted === null ||
      typeof encrypted === 'string'
    ) ||
    !optionalArray(item.content)
  ) {
    throw new ResponsePayloadError('returned a malformed reasoning item');
  }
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
    throw new ResponsePayloadError(
      `response failed${errorCodeSuffix(raw.error)}`,
      isJsonObject(raw.error) && raw.error.code === 'rate_limit_exceeded',
    );
  }
  if (status === 'failed') {
    throw new ResponsePayloadError('response failed');
  }
  if (!Array.isArray(raw.output)) {
    throw new ResponsePayloadError('response contained no output');
  }

  const output: JsonObject[] = [];
  const textParts: string[] = [];
  const toolCalls: ModelToolCall[] = [];
  const callIds = new Set<string>();
  let unfinishedCall = false;
  let messageItems = 0;
  for (const item of raw.output) {
    if (!isJsonObject(item) || typeof item.type !== 'string') {
      throw new ResponsePayloadError('returned a malformed output item');
    }
    if (!optionalString(item.id) || !optionalString(item.status)) {
      throw new ResponsePayloadError(
        `returned a malformed ${safeIdentifier(item.type) ?? 'output'} item`,
      );
    }
    output.push(item);
    if (item.type === 'message') {
      messageItems += 1;
      textParts.push(...messageText(item));
    } else if (item.type === 'reasoning') {
      validateReasoning(item);
    } else if (item.type === 'function_call') {
      const { call_id: callId, name, arguments: args } = item;
      if (!nonEmptyString(name)) {
        throw new ResponsePayloadError(
          'returned a function call without a name',
        );
      }
      if (!nonEmptyString(callId)) {
        throw new ResponsePayloadError(
          `returned a function call without a call_id${forTool(name)}`,
        );
      }
      if (callIds.has(callId) || priorCallIds.has(callId)) {
        throw new ResponsePayloadError(
          `returned duplicate function call_id${forTool(name)}`,
        );
      }
      callIds.add(callId);
      if (typeof args !== 'string') {
        throw new ResponsePayloadError(
          `returned non-string arguments${forTool(name)}`,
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
            ? `returned non-object arguments${forTool(name)}`
            : `returned invalid JSON arguments${forTool(name)}`,
        );
      }
      toolCalls.push({ id: callId, name, args: parsedArgs });
    } else {
      // Only item types this adapter can validate are replayed. An unknown
      // type (e.g. a hosted-tool call Eshyra never requested) fails closed.
      throw new ResponsePayloadError(
        `returned an unsupported output item type${
          safeIdentifier(item.type) ? ` "${item.type}"` : ''
        }`,
      );
    }
  }

  const reason = isJsonObject(raw.incomplete_details)
    ? raw.incomplete_details.reason
    : undefined;
  // Tool calls run only from a response that explicitly completed: an
  // omitted status or any incomplete_details reason counts as truncated.
  if (
    callIds.size > 0 &&
    (unfinishedCall || status !== 'completed' || reason != null)
  ) {
    const statusLabel = safeIdentifier(status) ?? 'completed';
    const reasonLabel = safeIdentifier(reason);
    throw new ResponsePayloadError(
      `response ended with status "${statusLabel}"` +
        (reasonLabel ? ` (${reasonLabel})` : '') +
        ' before its tool call(s) completed; no tool was executed',
    );
  }

  // No assistant message and no call means the provider produced no result
  // (e.g. a reasoning round that exhausted max_output_tokens, or an empty
  // output array). That is a provider failure, not an empty completion. A
  // completed message with empty text remains a successful empty result.
  if (callIds.size === 0 && messageItems === 0) {
    const reasonLabel = safeIdentifier(reason);
    throw new ResponsePayloadError(
      status === 'completed' && reason == null
        ? 'returned no output'
        : `response ended with status "${safeIdentifier(status) ?? 'unknown'}"` +
            (reasonLabel ? ` (${reasonLabel})` : '') +
            ' before producing any output',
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
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const LONG_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
const MONTH = MONTHS.join('|');
const TIME = '(\\d{2}):(\\d{2}):(\\d{2})';
const IMF_FIXDATE = new RegExp(
  `^(${DAYS.join('|')}), (\\d{2}) (${MONTH}) (\\d{4}) ${TIME} GMT$`,
);
const RFC850_DATE = new RegExp(
  `^(${LONG_DAYS.join('|')}), (\\d{2})-(${MONTH})-(\\d{2}) ${TIME} GMT$`,
);
const ASCTIME_DATE = new RegExp(
  `^(${DAYS.join('|')}) (${MONTH}) ( \\d|\\d{2}) ${TIME} (\\d{4})$`,
);

interface HttpDateFields {
  readonly weekday: number;
  readonly day: number;
  readonly month: number;
  readonly year: number;
  readonly hh: number;
  readonly mm: number;
  readonly ss: number;
}

/**
 * Epoch ms for validated fields, or `undefined` when the calendar date,
 * weekday, or time-of-day is impossible. A leap second (`:60`) is accepted
 * only at 23:59 UTC and resolves to the following second.
 */
function httpDateEpoch(f: HttpDateFields): number | undefined {
  const date = new Date(Date.UTC(f.year, f.month, f.day));
  if (
    date.getUTCFullYear() !== f.year ||
    date.getUTCMonth() !== f.month ||
    date.getUTCDate() !== f.day ||
    date.getUTCDay() !== f.weekday ||
    f.hh > 23 ||
    f.mm > 59 ||
    f.ss > 60 ||
    (f.ss === 60 && (f.hh !== 23 || f.mm !== 59))
  ) {
    return undefined;
  }
  return Date.UTC(f.year, f.month, f.day, f.hh, f.mm, f.ss);
}

function monthIndex(name: string): number {
  return MONTHS.indexOf(name as (typeof MONTHS)[number]);
}

/**
 * Parse an RFC 9110 §5.6.7 HTTP-date (IMF-fixdate, RFC 850, or asctime) to
 * epoch ms with full semantic validation; malformed dates yield `undefined`.
 */
function parseHttpDate(raw: string, now: number): number | undefined {
  const imf = IMF_FIXDATE.exec(raw);
  if (imf) {
    return httpDateEpoch({
      weekday: DAYS.indexOf(imf[1] as (typeof DAYS)[number]),
      day: Number(imf[2]),
      month: monthIndex(imf[3]),
      year: Number(imf[4]),
      hh: Number(imf[5]),
      mm: Number(imf[6]),
      ss: Number(imf[7]),
    });
  }
  const rfc850 = RFC850_DATE.exec(raw);
  if (rfc850) {
    const fields = {
      weekday: LONG_DAYS.indexOf(rfc850[1] as (typeof LONG_DAYS)[number]),
      day: Number(rfc850[2]),
      month: monthIndex(rfc850[3]),
      hh: Number(rfc850[5]),
      mm: Number(rfc850[6]),
      ss: Number(rfc850[7]),
    };
    // A two-digit year that would be more than 50 years after `now` (full
    // timestamp comparison) is the most recent past year with those digits.
    const limit = new Date(now);
    limit.setUTCFullYear(limit.getUTCFullYear() + 50);
    let year = 2000 + Number(rfc850[4]);
    const probe = Date.UTC(
      year,
      fields.month,
      fields.day,
      fields.hh,
      fields.mm,
      fields.ss,
    );
    if (probe > limit.getTime()) year -= 100;
    return httpDateEpoch({ ...fields, year });
  }
  const asctime = ASCTIME_DATE.exec(raw);
  if (asctime) {
    return httpDateEpoch({
      weekday: DAYS.indexOf(asctime[1] as (typeof DAYS)[number]),
      month: monthIndex(asctime[2]),
      day: Number(asctime[3].trim()),
      hh: Number(asctime[4]),
      mm: Number(asctime[5]),
      ss: Number(asctime[6]),
      year: Number(asctime[7]),
    });
  }
  return undefined;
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

/**
 * Safe description of a failed HTTP response: status plus the provider's error
 * code/type when it is a plain identifier. The provider's message and the
 * status text are deliberately not used (see {@link SAFE_IDENTIFIER}).
 */
async function httpFailure(response: Response): Promise<string> {
  let suffix = '';
  try {
    const body: unknown = await response.json();
    if (isJsonObject(body)) suffix = errorCodeSuffix(body.error);
  } catch {
    // Empty or non-JSON body: the status alone is reported.
  }
  return `HTTP ${response.status}${suffix}`;
}

/** Safe description of a transport failure: error class and Node code only. */
function transportFailure(err: unknown): string {
  const name = err instanceof Error ? safeIdentifier(err.name) : undefined;
  const cause =
    err instanceof Error && isJsonObject(err.cause) ? err.cause : {};
  const code =
    safeIdentifier(cause.code) ??
    safeIdentifier((err as { code?: unknown })?.code);
  return `${name ?? 'transport error'}${code ? ` (${code})` : ''}`;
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
      const message = transportFailure(err);
      this.#recordDebug(input, forwardedToolNames, {
        ok: false,
        error: message,
      });
      throw new ModelClientError(`OpenAI API call failed: ${message}`);
    }

    if (!response.ok) {
      const message = await httpFailure(response);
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
      throw new ModelClientError(`OpenAI API call failed: ${message}`);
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
      // Payload errors are built only from fixed text and safe identifiers.
      const detail =
        err instanceof ResponsePayloadError
          ? err.message
          : 'returned an unreadable response';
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
