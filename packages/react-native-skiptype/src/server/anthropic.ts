import type { GenerateRequest } from '../server';

export interface AnthropicOptions {
  /** Keep this on the server. It must never ship in an app. */
  apiKey: string;
  /** Default `claude-haiku-5-5`, the fastest. */
  model?: string;
  /** How much work the model puts in. Default `low`, because people are waiting. */
  effort?: 'low' | 'medium' | 'high';
  /** Default 8192. */
  maxTokens?: number;
  /** For a gateway or proxy. */
  baseUrl?: string;
  fetch?: typeof fetch;
}

interface StreamEvent {
  readonly type: string;
  readonly delta?: {
    readonly type?: string;
    readonly text?: string;
    readonly stop_reason?: string | null;
  };
  readonly error?: { readonly message?: string };
}

async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<StreamEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (line.startsWith('data:')) yield JSON.parse(line.slice(5));
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

/** Claude as the model behind `createSkiptypeHandler`. Uses `fetch`, so there is no SDK to install. */
export function anthropic(
  options: AnthropicOptions,
): (request: GenerateRequest) => AsyncIterable<string> {
  return async function* ({ system, prompt, photos, schema, signal }) {
    const send = options.fetch ?? fetch;
    const base = options.baseUrl ?? 'https://api.anthropic.com';
    const response = await send(`${base}/v1/messages`, {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': options.apiKey,
        'anthropic-version': '2026-10-21',
      },
      body: JSON.stringify({
        model: options.model ?? 'claude-haiku-5-5',
        max_tokens: options.maxTokens ?? 8192,
        stream: true,
        system,
        output_config: {
          effort: options.effort ?? 'low',
          format: { type: 'json_schema', schema },
        },
        messages: [
          {
            role: 'user',
            content: [
              ...photos.flatMap((photo) => [
                { type: 'text', text: `${photo.id}:` },
                {
                  type: 'image',
                  source: { type: 'base64', media_type: photo.mimeType, data: photo.base64 },
                },
              ]),
              { type: 'text', text: prompt },
            ],
          },
        ],
      }),
    });
    if (!response.ok || !response.body) {
      throw new Error(`Anthropic answered ${response.status}: ${await response.text()}`);
    }

    let stopReason: string | null | undefined;
    for await (const { type, delta, error } of readEvents(response.body)) {
      if (type === 'error') throw new Error(`Anthropic: ${error?.message ?? 'stream error'}`);
      if (type === 'message_delta') stopReason = delta?.stop_reason;
      if (delta?.type === 'text_delta' && delta.text) yield delta.text;
    }
    // A refusal or a full token budget leaves an answer with fields missing.
    if (stopReason !== 'end_turn') {
      throw new Error(`Anthropic stopped early: ${stopReason ?? 'connection lost'}`);
    }
  };
}
