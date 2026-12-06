import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModelCallDebugEvent } from '../src/debug/sessionDebug.js';
import {
  ModelClientError,
  type ModelMessage,
  ModelRateLimitError,
} from '../src/model/client.js';
import {
  OPENAI_NATIVE_ADAPTER_CAPABILITIES,
  OPENAI_NATIVE_TOOL_PROTOCOL,
  OpenAiNativeModelClient,
} from '../src/model/openaiNativeClient.js';
import {
  type ToolContext,
  ToolRegistry,
} from '../src/orchestrator/toolRegistry.js';
import { runModelLoop } from '../src/orchestrator/turnLoop.js';
import {
  AMBIGUOUS_LOOKUP_CASES,
  expectProviderPayloadQualified,
  realAmbiguousLookup,
} from './support/ambiguousLookup.js';

const fetchMock = vi.fn<typeof fetch>();

const auth = { env: { OPENAI_API_KEY: 'sk-openai-test' } };
const rollTool = {
  name: 'roll',
  description: 'roll dice',
  inputSchema: {
    type: 'object' as const,
    properties: { dice: { type: 'string' as const } },
    required: ['dice'],
    additionalProperties: false,
  },
};

interface CompletionOptions {
  content?: string | null;
  toolCalls?: unknown[];
  status?: string;
  incompleteReason?: string;
  usage?: unknown;
}

/** Ordered Responses output: reasoning, optional commentary, then calls. */
function responseOutput(options: CompletionOptions = {}): unknown[] {
  return [
    {
      type: 'reasoning',
      id: 'rs_1',
      summary: [],
      encrypted_content: 'enc-reasoning-1',
    },
    ...(options.content
      ? [
          {
            type: 'message',
            id: 'msg_1',
            role: 'assistant',
            content: [
              { type: 'output_text', text: options.content, annotations: [] },
            ],
          },
        ]
      : []),
    ...(options.toolCalls ?? []),
  ];
}

function completion(options: CompletionOptions = {}): Response {
  const output = responseOutput(options);
  return Response.json({
    id: 'resp_1',
    object: 'response',
    ...(options.status === 'absent'
      ? {}
      : { status: options.status ?? 'completed' }),
    ...(options.incompleteReason
      ? { incomplete_details: { reason: options.incompleteReason } }
      : {}),
    output,
    usage: options.usage ?? {
      input_tokens: 12,
      output_tokens: 4,
      input_tokens_details: { cached_tokens: 3 },
    },
  });
}

function functionCall(callId: string, name: string, args: string): unknown {
  return {
    type: 'function_call',
    id: `fc_${callId}`,
    call_id: callId,
    name,
    arguments: args,
    status: 'completed',
  };
}

function requestBody(call = 0): Record<string, unknown> {
  const init = fetchMock.mock.calls[call][1];
  return JSON.parse(String(init?.body)) as Record<string, unknown>;
}

function collectingSink(): {
  captureContent: false;
  record: (event: ModelCallDebugEvent) => void;
  events: ModelCallDebugEvent[];
} {
  const events: ModelCallDebugEvent[] = [];
  return {
    captureContent: false,
    record: (event) => events.push(event),
    events,
  };
}

describe('OpenAiNativeModelClient', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('declares API-native, Eshyra-owned, gameplay-capable OpenAI capabilities', () => {
    const client = new OpenAiNativeModelClient('gpt-test', auth);
    expect(client.capabilities).toEqual(OPENAI_NATIVE_ADAPTER_CAPABILITIES);
    expect(client.capabilities).toMatchObject({
      adapterFamily: 'api-native',
      toolTransport: 'api-native',
      turnLoopOwner: 'eshyra',
      vendor: 'openai',
      gameplayCapable: true,
    });
  });

  it('sends instructions, input items, and native function declarations to Responses', async () => {
    fetchMock.mockResolvedValue(completion({ content: 'The door opens.' }));

    const out = await new OpenAiNativeModelClient('gpt-test', auth).complete({
      system: 'Be a DM.',
      messages: [{ role: 'user', content: 'Open the door.' }],
      tools: [rollTool],
    });

    expect(out).toMatchObject({
      text: 'The door opens.',
      stopReason: 'end_turn',
      requestId: 'resp_1',
      usage: { inputTokens: 12, outputTokens: 4, cacheReadTokens: 3 },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.openai.com/v1/responses',
      expect.objectContaining({
        method: 'POST',
        headers: {
          authorization: 'Bearer sk-openai-test',
          'content-type': 'application/json',
        },
      }),
    );
    expect(requestBody()).toEqual({
      model: 'gpt-test',
      instructions: 'Be a DM.',
      input: [{ type: 'message', role: 'user', content: 'Open the door.' }],
      max_output_tokens: 8192,
      store: false,
      tools: [
        {
          type: 'function',
          name: 'roll',
          description: 'roll dice',
          parameters: rollTool.inputSchema,
          strict: false,
        },
      ],
    });
  });

  it('omits instructions and tools when they are absent', async () => {
    fetchMock.mockResolvedValue(completion({ content: 'hi' }));
    await new OpenAiNativeModelClient('m', auth).complete({
      messages: [{ role: 'user', content: 'hello' }],
    });
    expect(requestBody()).toEqual({
      model: 'm',
      input: [{ type: 'message', role: 'user', content: 'hello' }],
      max_output_tokens: 8192,
      store: false,
    });
  });

  it('parses parallel function_call items by call_id, not item id', async () => {
    fetchMock.mockResolvedValue(
      completion({
        content: 'Rolling.',
        toolCalls: [
          functionCall('call_1', 'roll', '{"dice":"1d20"}'),
          functionCall('call_2', 'lookup', '{"key":"armor"}'),
        ],
      }),
    );

    const out = await new OpenAiNativeModelClient('m', auth).complete({
      messages: [{ role: 'user', content: 'act' }],
    });
    expect(out.text).toBe('Rolling.');
    expect(out.stopReason).toBe('tool_use');
    expect(out.toolCalls).toEqual([
      { id: 'call_1', name: 'roll', args: { dice: '1d20' } },
      { id: 'call_2', name: 'lookup', args: { key: 'armor' } },
    ]);
  });

  it('renders assistant calls and deterministic results as Responses input items', async () => {
    fetchMock.mockResolvedValue(completion({ content: 'Done.' }));
    await new OpenAiNativeModelClient('m', auth).complete({
      messages: [
        {
          role: 'assistant',
          content: '',
          toolCalls: [{ id: 'call_1', name: 'roll', args: { dice: '1d20' } }],
        },
        {
          role: 'user',
          content: 'Continue.',
          toolResults: [
            {
              callId: 'call_1',
              name: 'roll',
              result: { ok: true, data: { total: 17 } },
            },
            {
              callId: 'call_2',
              name: 'lookup',
              result: { ok: false, code: 'missing', message: 'not found' },
            },
          ],
        },
      ],
    });

    expect(requestBody().input).toEqual([
      {
        type: 'function_call',
        call_id: 'call_1',
        name: 'roll',
        arguments: '{"dice":"1d20"}',
      },
      {
        type: 'function_call_output',
        call_id: 'call_1',
        output: '{"ok":true,"data":{"total":17}}',
      },
      {
        type: 'function_call_output',
        call_id: 'call_2',
        output: '{"ok":false,"code":"missing","message":"not found"}',
      },
      { type: 'message', role: 'user', content: 'Continue.' },
    ]);
  });

  it('round-trips a provider function call through Eshyra tool execution with stable call_id', async () => {
    fetchMock
      .mockResolvedValueOnce(
        completion({
          content: 'Let me roll.',
          toolCalls: [functionCall('call_abc', 'roll', '{"dice":"1d20"}')],
        }),
      )
      .mockResolvedValueOnce(completion({ content: 'You rolled a 17.' }));
    const client = new OpenAiNativeModelClient('gpt-test', auth);
    const history: ModelMessage[] = [{ role: 'user', content: 'Attack!' }];

    const first = await client.complete({
      system: 'Be a DM.',
      messages: history,
      tools: [rollTool],
    });
    expect(first.stopReason).toBe('tool_use');
    expect(first.toolCalls).toEqual([
      { id: 'call_abc', name: 'roll', args: { dice: '1d20' } },
    ]);

    // Eshyra owns execution: it runs the tool and feeds the result back.
    const [call] = first.toolCalls ?? [];
    history.push(
      {
        role: 'assistant',
        content: first.text,
        toolCalls: first.toolCalls,
        providerState: first.providerState,
      },
      {
        role: 'user',
        content: '',
        toolResults: [
          { callId: call.id, name: call.name, result: { ok: true, data: 17 } },
        ],
      },
    );
    const second = await client.complete({
      system: 'Be a DM.',
      messages: history,
      tools: [rollTool],
    });

    expect(second).toMatchObject({
      text: 'You rolled a 17.',
      stopReason: 'end_turn',
    });
    expect(second.toolCalls).toBeUndefined();
    for (const [url] of fetchMock.mock.calls) {
      expect(url).toBe('https://api.openai.com/v1/responses');
    }
    const firstOutput = responseOutput({
      content: 'Let me roll.',
      toolCalls: [functionCall('call_abc', 'roll', '{"dice":"1d20"}')],
    });
    expect(requestBody(1).input).toEqual([
      { type: 'message', role: 'user', content: 'Attack!' },
      ...firstOutput,
      {
        type: 'function_call_output',
        call_id: 'call_abc',
        output: '{"ok":true,"data":17}',
      },
    ]);
  });

  it.each(AMBIGUOUS_LOOKUP_CASES)(
    'delivers qualified ambiguous $name candidates in the provider tool message',
    async ({ kind, name }) => {
      fetchMock.mockResolvedValue(completion({ content: 'ok' }));
      const lookup = realAmbiguousLookup(kind, name);

      await new OpenAiNativeModelClient('gpt-test', auth).complete({
        messages: [
          {
            role: 'user',
            content: '',
            toolResults: [
              { callId: 'call_a', name: 'lookup_rules', result: lookup.result },
            ],
          },
        ],
      });

      const items = requestBody().input as Array<{
        type: string;
        output?: string;
      }>;
      const tool = items.find((m) => m.type === 'function_call_output');
      expectProviderPayloadQualified(JSON.parse(String(tool?.output)), lookup);
    },
  );

  it.each([
    ['completed', undefined, 'end_turn'],
    ['incomplete', 'max_output_tokens', 'max_tokens'],
    ['incomplete', 'content_filter', 'other'],
    ['in_progress', undefined, 'other'],
    ['absent', undefined, undefined],
  ])(
    'maps status %s (%s) to %s',
    async (status, incompleteReason, expected) => {
      fetchMock.mockResolvedValue(
        completion({
          status,
          ...(incompleteReason ? { incompleteReason } : {}),
        }),
      );
      const out = await new OpenAiNativeModelClient('m', auth).complete({
        messages: [{ role: 'user', content: 'x' }],
      });
      expect(out.stopReason).toBe(expected);
    },
  );

  it('supports fixed, rotating, and ambient authentication without exposing secrets', async () => {
    fetchMock.mockImplementation(async () => completion({ content: 'ok' }));
    let n = 0;
    const rotating = new OpenAiNativeModelClient('m', () => ({
      env: { OPENAI_API_KEY: `sk-${++n}` },
    }));
    await rotating.complete({ messages: [{ role: 'user', content: 'a' }] });
    await rotating.complete({ messages: [{ role: 'user', content: 'b' }] });
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      authorization: 'Bearer sk-1',
    });
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({
      authorization: 'Bearer sk-2',
    });

    const client = new OpenAiNativeModelClient('m', auth);
    expect(Object.keys(client)).not.toContain('auth');
    expect(JSON.stringify(client)).not.toContain('sk-openai-test');
  });

  it('fails before fetch when no API key is configured', async () => {
    await expect(
      new OpenAiNativeModelClient('m', { env: {} }).complete({
        messages: [{ role: 'user', content: 'x' }],
      }),
    ).rejects.toThrowError(/OPENAI_API_KEY/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects invalid tool argument JSON as a provider contract error', async () => {
    fetchMock.mockResolvedValue(
      completion({ toolCalls: [functionCall('call_1', 'roll', '{bad')] }),
    );
    await expect(
      new OpenAiNativeModelClient('m', auth).complete({
        messages: [{ role: 'user', content: 'x' }],
      }),
    ).rejects.toThrowError(/invalid JSON arguments.*roll/);
  });

  it('maps HTTP 429 to ModelRateLimitError with Retry-After', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { error: { message: 'rate limit exceeded' } },
        { status: 429, headers: { 'retry-after': '45' } },
      ),
    );
    const err = await new OpenAiNativeModelClient('m', auth)
      .complete({ messages: [{ role: 'user', content: 'x' }] })
      .catch((error) => error);
    expect(err).toBeInstanceOf(ModelRateLimitError);
    expect(err).toBeInstanceOf(ModelClientError);
    expect((err as ModelRateLimitError).retryAfterSeconds).toBe(45);
  });

  it('normalizes HTTP, transport, malformed JSON, failed, and missing-output failures', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: { message: 'bad request' } }, { status: 400 }),
    );
    await expect(
      new OpenAiNativeModelClient('m', auth).complete({
        messages: [{ role: 'user', content: 'x' }],
      }),
    ).rejects.toThrowError(/OpenAI API call failed \(400\): bad request/);

    fetchMock.mockRejectedValueOnce(new Error('network failed Bearer sk-leak'));
    await expect(
      new OpenAiNativeModelClient('m', auth).complete({
        messages: [{ role: 'user', content: 'x' }],
      }),
    ).rejects.toThrowError(/\[redacted\]/);

    fetchMock.mockResolvedValueOnce(new Response('not json'));
    await expect(
      new OpenAiNativeModelClient('m', auth).complete({
        messages: [{ role: 'user', content: 'x' }],
      }),
    ).rejects.toThrowError(/non-JSON response/);

    fetchMock.mockResolvedValueOnce(Response.json({ id: 'x' }));
    await expect(
      new OpenAiNativeModelClient('m', auth).complete({
        messages: [{ role: 'user', content: 'x' }],
      }),
    ).rejects.toThrowError(/response contained no output/);

    fetchMock.mockResolvedValueOnce(
      Response.json({
        id: 'x',
        status: 'failed',
        error: { message: 'server_error' },
        output: [],
      }),
    );
    await expect(
      new OpenAiNativeModelClient('m', auth).complete({
        messages: [{ role: 'user', content: 'x' }],
      }),
    ).rejects.toThrowError(/response failed: server_error/);
  });

  it('records native protocol diagnostics and never lets the sink break a turn', async () => {
    fetchMock.mockImplementation(async () => completion({ content: 'ok' }));
    const sink = collectingSink();
    await new OpenAiNativeModelClient('gpt-test', auth, {
      debug: sink,
      profile: 'premium_dm',
      tier: 'premium',
      authMode: 'openai-api',
    }).complete({
      system: '## Persona\nDM',
      messages: [{ role: 'user', content: 'go' }],
      tools: [rollTool],
      trace: { sessionId: 's1', extra: { round: '1' } },
    });
    expect(sink.events[0]).toMatchObject({
      model: 'gpt-test',
      profile: 'premium_dm',
      authMode: 'openai-api',
      toolProtocolMode: OPENAI_NATIVE_TOOL_PROTOCOL,
      providedToolNames: ['roll'],
      forwardedToolNames: ['roll'],
      outcome: { ok: true },
    });

    const out = await new OpenAiNativeModelClient('m', auth, {
      debug: {
        captureContent: false,
        record: () => {
          throw new Error('sink failed');
        },
      },
    }).complete({ messages: [{ role: 'user', content: 'x' }] });
    expect(out.text).toBe('ok');
  });
  describe('through the Eshyra-owned turn loop (production consumer)', () => {
    const invocations: unknown[] = [];

    function loopRegistry(): ToolRegistry {
      return new ToolRegistry().register({
        name: 'roll',
        description: 'roll dice',
        mutates: false,
        inputSchema: rollTool.inputSchema,
        run: (args) => {
          invocations.push(args);
          return { ok: true, data: { total: 17 } };
        },
      });
    }

    function runLoop(
      model: OpenAiNativeModelClient = new OpenAiNativeModelClient(
        'gpt-6.2-sol',
        auth,
      ),
    ) {
      return runModelLoop({
        model,
        registry: loopRegistry(),
        toolCtx: {} as ToolContext,
        system: 'Be a DM.',
        initialUserMessage: 'Attack!',
        maxToolRounds: 3,
      });
    }

    beforeEach(() => {
      invocations.length = 0;
    });

    it.each([
      { label: 'a single call', ids: ['call_a'] },
      { label: 'parallel calls', ids: ['call_a', 'call_b'] },
    ])(
      'replays ordered reasoning-bearing output statelessly for $label',
      async ({ ids }) => {
        const calls = ids.map((id, n) =>
          functionCall(id, 'roll', `{"dice":"1d${20 + n}"}`),
        );
        fetchMock
          .mockResolvedValueOnce(
            completion({ content: 'Rolling.', toolCalls: calls }),
          )
          .mockResolvedValueOnce(completion({ content: 'You hit.' }));

        const out = await runLoop();

        expect(out.narration).toBe('You hit.');
        expect(invocations).toEqual(
          ids.map((_, n) => ({ dice: `1d${20 + n}` })),
        );
        const second = requestBody(1);
        expect(second.store).toBe(false);
        expect(second.input).toEqual([
          { type: 'message', role: 'user', content: 'Attack!' },
          ...responseOutput({ content: 'Rolling.', toolCalls: calls }),
          ...ids.map((id) => ({
            type: 'function_call_output',
            call_id: id,
            output: '{"ok":true,"data":{"total":17}}',
          })),
          {
            type: 'message',
            role: 'user',
            content: expect.stringContaining('Tool results are attached'),
          },
        ]);
      },
    );

    it.each([
      { item: 'incomplete', response: 'completed', reason: undefined },
      {
        item: 'in_progress',
        response: 'incomplete',
        reason: 'max_output_tokens',
      },
      {
        item: 'completed',
        response: 'incomplete',
        reason: 'max_output_tokens',
      },
      { item: 'in_progress', response: 'cancelled', reason: undefined },
      { item: undefined, response: 'in_progress', reason: undefined },
    ])(
      'never executes a call whose item is $item in a $response response',
      async ({ item, response, reason }) => {
        const call = {
          ...(functionCall('call_a', 'roll', '{"dice":"1d20"}') as object),
          status: item,
        };
        fetchMock.mockResolvedValueOnce(
          completion({
            toolCalls: [call],
            status: response,
            ...(reason ? { incompleteReason: reason } : {}),
          }),
        );

        const err = await runLoop().catch((e: unknown) => e);
        expect(err).toBeInstanceOf(ModelClientError);
        expect(String((err as Error).message)).toMatch(
          /before its tool call\(s\) completed; no tool was executed/,
        );
        expect(invocations).toHaveLength(0);
      },
    );

    const okCall = functionCall('call_a', 'roll', '{"dice":"1d20"}') as Record<
      string,
      unknown
    >;
    const withoutKey = (key: string) =>
      Object.fromEntries(Object.entries(okCall).filter(([k]) => k !== key));
    it.each([
      { label: 'a JSON null body', body: null },
      { label: 'an array body', body: [] },
      {
        label: 'a null output item',
        body: { id: 'r', status: 'completed', output: [null] },
      },
      {
        label: 'a message without content',
        body: { id: 'r', status: 'completed', output: [{ type: 'message' }] },
      },
      {
        label: 'a null message part',
        body: {
          id: 'r',
          status: 'completed',
          output: [{ type: 'message', content: [null] }],
        },
      },
      {
        label: 'an error-bearing completed envelope',
        body: {
          id: 'r',
          status: 'completed',
          error: { message: 'boom' },
          output: [okCall],
        },
      },
      { label: 'a missing call_id', calls: [withoutKey('call_id')] },
      { label: 'an empty call_id', calls: [{ ...okCall, call_id: '' }] },
      { label: 'a missing name', calls: [withoutKey('name')] },
      { label: 'duplicate call_ids', calls: [okCall, okCall] },
      { label: 'null arguments', calls: [{ ...okCall, arguments: null }] },
      {
        label: 'object arguments',
        calls: [{ ...okCall, arguments: { dice: '1d20' } }],
      },
      {
        label: 'invalid JSON arguments',
        calls: [{ ...okCall, arguments: '{bad' }],
      },
    ])(
      'rejects $label as a typed provider error with zero invocations',
      async ({ body, calls }) => {
        fetchMock.mockResolvedValueOnce(
          calls ? completion({ toolCalls: calls }) : Response.json(body),
        );
        const err = await runLoop().catch((e: unknown) => e);
        expect(err).toBeInstanceOf(ModelClientError);
        expect(err).not.toBeInstanceOf(TypeError);
        expect(invocations).toHaveLength(0);
      },
    );

    it.each([
      { label: 'null', args: 'null' },
      { label: 'an array', args: '[]' },
      { label: 'a number', args: '5' },
      { label: 'a string', args: '"1d20"' },
    ])(
      'rejects $label arguments before any call in the batch executes',
      async ({ args }) => {
        fetchMock.mockResolvedValueOnce(
          completion({
            toolCalls: [
              functionCall('call_ok', 'roll', '{"dice":"1d20"}'),
              functionCall('call_bad', 'roll', args),
            ],
          }),
        );
        const err = await runLoop().catch((e: unknown) => e);
        expect(err).toBeInstanceOf(ModelClientError);
        expect(String((err as Error).message)).toMatch(/non-object arguments/);
        expect(invocations).toHaveLength(0);
      },
    );

    it('rejects a message part without a type before a sibling call executes', async () => {
      fetchMock.mockResolvedValueOnce(
        Response.json({
          id: 'r',
          status: 'completed',
          output: [
            { type: 'message', role: 'assistant', content: [{ text: 'hi' }] },
            functionCall('call_ok', 'roll', '{"dice":"1d20"}'),
          ],
        }),
      );
      const err = await runLoop().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ModelClientError);
      expect(invocations).toHaveLength(0);
    });

    it('rejects a call_id reused from an earlier round of the same turn', async () => {
      fetchMock
        .mockResolvedValueOnce(
          completion({
            toolCalls: [functionCall('call_a', 'roll', '{"dice":"1d20"}')],
          }),
        )
        .mockResolvedValueOnce(
          completion({
            toolCalls: [
              {
                ...(functionCall('call_a', 'roll', '{"dice":"2d6"}') as object),
                id: 'fc_other',
              },
            ],
          }),
        );
      const err = await runLoop().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ModelClientError);
      expect(String((err as Error).message)).toMatch(
        /duplicate function call_id/,
      );
      expect(invocations).toEqual([{ dice: '1d20' }]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    const MARKER = 'enc-reasoning-1';
    const LONG_ECHO =
      'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWZnaGlqa2xtbm9w';
    it.each([
      {
        label: 'an HTTP error',
        fail: () =>
          Response.json(
            { error: { message: `invalid_encrypted_content: ${MARKER}` } },
            { status: 400 },
          ),
        type: ModelClientError,
      },
      {
        label: 'an HTTP 429',
        fail: () =>
          Response.json(
            { error: { message: `rate limited near ${MARKER}` } },
            { status: 429 },
          ),
        type: ModelRateLimitError,
      },
      {
        label: 'an error-bearing envelope',
        fail: () =>
          Response.json({
            id: 'r',
            status: 'failed',
            error: {
              code: 'invalid_encrypted_content',
              message: `could not decrypt ${MARKER} ${LONG_ECHO}`,
            },
            output: [],
          }),
        type: ModelClientError,
      },
      {
        label: 'a transport error',
        fail: () => {
          throw new Error(`socket closed while sending ${MARKER}`);
        },
        type: ModelClientError,
      },
    ])(
      'keeps replayed provider output out of $label on the error channels',
      async ({ fail, type }) => {
        const sink = {
          captureContent: true as const,
          events: [] as ModelCallDebugEvent[],
          record(event: ModelCallDebugEvent) {
            this.events.push(event);
          },
        };
        fetchMock
          .mockResolvedValueOnce(
            completion({
              content: 'Rolling.',
              toolCalls: [functionCall('call_a', 'roll', '{"dice":"1d20"}')],
            }),
          )
          .mockImplementationOnce(async () => fail());

        const err = await runLoop(
          new OpenAiNativeModelClient('gpt-6.2-sol', auth, { debug: sink }),
        ).catch((e: unknown) => e);

        expect(err).toBeInstanceOf(type);
        const message = String((err as Error).message);
        expect(message).toContain('[redacted]');
        const leaked = [message, JSON.stringify(sink.events)].join('\n');
        expect(leaked).not.toContain(MARKER);
        expect(leaked).not.toContain(LONG_ECHO);
        expect(invocations).toHaveLength(1);
      },
    );
  });

  it('redacts credential-shaped provider text in thrown and recorded errors', async () => {
    const sink = collectingSink();
    fetchMock.mockResolvedValueOnce(
      completion({
        toolCalls: [functionCall('call_a', 'Bearer sk-leakleakleak', '{bad')],
      }),
    );
    const err = await new OpenAiNativeModelClient('m', auth, { debug: sink })
      .complete({ messages: [{ role: 'user', content: 'x' }] })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ModelClientError);
    expect(String((err as Error).message)).not.toContain('sk-leakleakleak');
    expect(String((err as Error).message)).toContain('[redacted]');
    expect(JSON.stringify(sink.events)).not.toContain('sk-leakleakleak');
  });

  describe('rate-limit classification', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const hints = [
      { label: 'delay-seconds', header: '45', expected: 45 },
      {
        label: 'an IMF-fixdate',
        header: 'Sat, 05 Dec 2026 12:02:00 GMT',
        expected: 120,
      },
      {
        label: 'an RFC 850 date',
        header: 'Saturday, 05-Dec-26 12:01:00 GMT',
        expected: 60,
      },
      {
        label: 'an asctime date',
        header: 'Sat Dec  5 12:00:30 2026',
        expected: 30,
      },
      {
        label: 'a past date',
        header: 'Sat, 05 Dec 2026 11:00:00 GMT',
        expected: 0,
      },
      { label: 'a negative delay', header: '-5', expected: undefined },
      {
        label: 'an impossible date',
        header: 'Tue, 31 Feb 2026 12:00:00 GMT',
        expected: undefined,
      },
      { label: 'free text', header: 'soon', expected: undefined },
      { label: 'no header', header: undefined, expected: undefined },
    ];
    const forms = [
      {
        form: 'HTTP 429',
        respond: (headers: Record<string, string>) =>
          Response.json(
            { error: { message: 'slow down' } },
            { status: 429, headers },
          ),
      },
      {
        form: 'failed Responses envelope',
        respond: (headers: Record<string, string>) =>
          Response.json(
            {
              id: 'r',
              status: 'failed',
              error: { code: 'rate_limit_exceeded', message: 'limit hit' },
              output: [],
            },
            { headers },
          ),
      },
    ];
    const matrix = forms.flatMap((f) => hints.map((h) => ({ ...f, ...h })));

    it.each(matrix)(
      '$form with $label keeps rate-limit class and hint $expected',
      async ({ respond, header, expected }) => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
        fetchMock.mockResolvedValueOnce(
          respond(header === undefined ? {} : { 'retry-after': header }),
        );
        const err = await new OpenAiNativeModelClient('m', auth)
          .complete({ messages: [{ role: 'user', content: 'x' }] })
          .catch((e: unknown) => e);
        expect(err).toBeInstanceOf(ModelRateLimitError);
        expect((err as ModelRateLimitError).retryAfterSeconds).toBe(expected);
      },
    );
  });

  it.each([
    {
      label: 'reads and writes',
      details: { cached_tokens: 10, cache_write_tokens: 14 },
      expected: { cacheReadTokens: 10, cacheWriteTokens: 14 },
    },
    {
      label: 'explicit zeros',
      details: { cached_tokens: 0, cache_write_tokens: 0 },
      expected: { cacheReadTokens: 0, cacheWriteTokens: 0 },
    },
    { label: 'absent details', details: undefined, expected: {} },
  ])(
    'preserves provider-reported cache usage: $label',
    async ({ details, expected }) => {
      fetchMock.mockResolvedValueOnce(
        completion({
          content: 'ok',
          usage: {
            input_tokens: 30,
            output_tokens: 5,
            ...(details ? { input_tokens_details: details } : {}),
          },
        }),
      );
      const out = await new OpenAiNativeModelClient('m', auth).complete({
        messages: [{ role: 'user', content: 'x' }],
      });
      expect(out.usage).toEqual({
        inputTokens: 30,
        outputTokens: 5,
        ...expected,
      });
    },
  );
});
