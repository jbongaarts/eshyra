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

function completion(
  options: {
    content?: string | null;
    toolCalls?: unknown[];
    status?: string;
    incompleteReason?: string;
    usage?: unknown;
  } = {},
): Response {
  const output: unknown[] = [
    { type: 'reasoning', id: 'rs_1', summary: [] },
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
      { role: 'assistant', content: first.text, toolCalls: first.toolCalls },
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
    expect(requestBody(1).input).toEqual([
      { type: 'message', role: 'user', content: 'Attack!' },
      { type: 'message', role: 'assistant', content: 'Let me roll.' },
      {
        type: 'function_call',
        call_id: 'call_abc',
        name: 'roll',
        arguments: '{"dice":"1d20"}',
      },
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
});
