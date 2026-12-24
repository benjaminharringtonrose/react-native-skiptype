import { parsePartialJson } from '../core/partial-json';
import type { WireRequest } from '../core/protocol';
import { type Engine, type RawExtraction, SkiptypeError } from '../core/types';

export interface RemoteEngineOptions {
  /** Your endpoint, served by `createSkiptypeHandler`. */
  url: string;
  /** Sent with every request. Use a function to read a fresh session token. */
  headers?:
    | Record<string, string>
    | (() => Record<string, string> | Promise<Record<string, string>>);
  /**
   * React Native's built-in `fetch` cannot stream. Pass `fetch` from `expo/fetch`
   * to see suggestions as they are generated.
   */
  fetch?: (url: string, init: RemoteRequestInit) => Promise<RemoteResponse>;
  /** Extra attempts after a dropped connection or a 429, 502, 503 or 504. Default 1. */
  retries?: number;
  /** Extract during pauses in speech. Faster, but each pause can cost a request. Default false. */
  speculative?: boolean;
  /** Open the connection as soon as the user starts talking. Default true. */
  preconnect?: boolean;
}

export interface RemoteRequestInit {
  method: string;
  headers: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}

/** The parts of a `Response` the engine uses. */
export interface RemoteResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly body?: { getReader?(): StreamReader } | null;
  text(): Promise<string>;
}

interface StreamReader {
  read(): Promise<{ done: boolean; value?: Uint8Array | undefined }>;
}

const RETRY = new Set([429, 502, 503, 504]);

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });

/** Calls a model through your own server, so no API key ships in the app. */
export function createRemoteEngine(options: RemoteEngineOptions): Engine {
  const send = options.fetch ?? (globalThis.fetch as unknown as RemoteEngineOptions['fetch']);
  const headers = async (): Promise<Record<string, string>> =>
    typeof options.headers === 'function' ? options.headers() : (options.headers ?? {});

  return {
    name: 'remote',
    speculative: options.speculative ?? false,

    async warmup() {
      if (options.preconnect === false || !send) return;
      await send(options.url, { method: 'HEAD', headers: {} });
    },

    async extract(request, { signal, onPartial }) {
      if (!send) throw new SkiptypeError('not-configured', 'No fetch implementation was found.');
      const payload: WireRequest = {
        v: 1,
        ...request,
        inputs: request.inputs.map((input) => {
          if (input.kind !== 'photo') return input;
          if (!input.base64) {
            throw new SkiptypeError(
              'not-configured',
              'Remote engines need photos with `base64` data. `expoPhotos()` includes it.',
            );
          }
          return {
            kind: 'photo',
            id: input.id,
            base64: input.base64,
            mimeType: input.mimeType ?? 'image/jpeg',
          };
        }),
      };
      const body = JSON.stringify(payload);
      const attempts = 1 + (options.retries ?? 1);

      let response: RemoteResponse | undefined;
      let failure: unknown;
      for (let attempt = 0; attempt < attempts && !signal.aborted; attempt++) {
        if (attempt > 0) await sleep(300 * 2 ** (attempt - 1), signal);
        if (signal.aborted) break;
        try {
          response = await send(options.url, {
            method: 'POST',
            headers: { 'content-type': 'application/json', ...(await headers()) },
            body,
            signal,
          });
          if (!RETRY.has(response.status)) break;
        } catch (error) {
          failure = error;
          response = undefined;
        }
      }
      if (!response) {
        throw new SkiptypeError('engine-failed', 'Could not reach the server.', failure);
      }
      if (!response.ok) {
        throw new SkiptypeError(
          'engine-failed',
          `The server answered ${response.status}.`,
          await response.text().catch(() => undefined),
        );
      }

      const text = await read(response, (partial) => {
        const parsed = parsePartialJson(partial);
        if (parsed) onPartial(parsed as RawExtraction);
      });
      const result = parsePartialJson(text);
      // A cut-off reply would silently lose fields, so it counts as a failure.
      if (!result || !/\}\s*(```)?\s*$/.test(text)) {
        throw new SkiptypeError('bad-response', 'The server reply was not complete JSON.', text);
      }
      return result as RawExtraction;
    },
  };
}

async function read(response: RemoteResponse, onText: (text: string) => void): Promise<string> {
  const reader = response.body?.getReader?.();
  if (!reader || typeof TextDecoder === 'undefined') return response.text();

  const decoder = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    const chunk = decoder.decode(value, { stream: true });
    text += chunk;
    // A suggestion can only have completed if this chunk closed an object.
    if (chunk.includes('}')) onText(text);
  }
}
