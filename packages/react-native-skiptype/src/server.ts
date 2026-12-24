export { type AnthropicOptions, anthropic } from './server/anthropic';

import { buildOutputSchema, buildPrompt, SYSTEM_PROMPT } from './core/prompt';
import type { WirePhoto, WireRequest } from './core/protocol';
import type { JsonSchema } from './core/standard';
import type { ExtractRequest, Field, FieldType, Input } from './core/types';
import { isDate } from './core/values';

export interface GenerateRequest {
  /** Constant between calls. Mark it as cacheable if your provider supports that. */
  readonly system: string;
  readonly prompt: string;
  /** Photos in the order the prompt names them. */
  readonly photos: readonly WirePhoto[];
  /** JSON Schema of the reply, for providers with constrained output. */
  readonly schema: JsonSchema;
  /** Aborts when the user cancels or keeps talking. Pass it on, so you stop paying. */
  readonly signal: AbortSignal;
}

export interface Limits {
  /** Characters of text across all inputs. Default 20000. */
  text: number;
  /** Default 100. */
  fields: number;
  /** Default 4. */
  photos: number;
  /** Bytes in the whole request body. Default 10 MB. */
  body: number;
}

export interface SkiptypeHandlerOptions {
  /** Call your model. Return the reply as text, or as a stream of text for the best speed. */
  generate: (request: GenerateRequest) => TextResult | Promise<TextResult>;
  /**
   * Decide who may use this endpoint. Return `false` or a `Response` to refuse.
   * It is required because an open endpoint lets anyone spend your model budget.
   */
  authorize: (request: Request) => boolean | Response | Promise<boolean | Response>;
  /** Pin the fields on the server, so clients cannot ask for anything else. */
  fields?: readonly Field[] | ((request: Request) => readonly Field[] | Promise<readonly Field[]>);
  /** Replaces the instructions sent by the client. */
  instructions?: string;
  limits?: Partial<Limits>;
  /** Called with errors from `generate`. Clients only see a generic message. */
  onError?: (error: unknown) => void;
}

export type TextResult = string | AsyncIterable<string>;

const LIMITS: Limits = { text: 20_000, fields: 100, photos: 4, body: 10_000_000 };
const TYPES = new Set<FieldType>([
  'string',
  'number',
  'integer',
  'boolean',
  'enum',
  'date',
  'time',
  'datetime',
  'string[]',
  'enum[]',
]);
const MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

class BadRequest extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const refuse = (status: number, message: string): Response =>
  Response.json({ error: message }, { status });

/**
 * A `(Request) => Promise<Response>` handler for Next.js, Expo API routes, Hono,
 * Cloudflare Workers, Bun, Deno, or anything else built on web standards.
 */
export function createSkiptypeHandler(
  options: SkiptypeHandlerOptions,
): (request: Request) => Promise<Response> {
  const limits = { ...LIMITS, ...options.limits };

  return async (request) => {
    // Lets the app open its connection while the user is still talking.
    if (request.method === 'HEAD') return new Response(null, { status: 204 });
    if (request.method !== 'POST') return refuse(405, 'Use POST.');

    const allowed = await options.authorize(request);
    if (allowed instanceof Response) return allowed;
    if (allowed !== true) return refuse(401, 'Not allowed.');

    let parsed: WireRequest;
    try {
      const pinned =
        typeof options.fields === 'function' ? await options.fields(request) : options.fields;
      parsed = parseRequest(await readBody(request, limits.body), limits, pinned);
    } catch (error) {
      if (error instanceof BadRequest) return refuse(error.status, error.message);
      throw error;
    }

    const photos = parsed.inputs.filter((input): input is WirePhoto => input.kind === 'photo');
    const { instructions = parsed.instructions } = options;
    const extract: ExtractRequest = {
      fields: parsed.fields,
      values: parsed.values,
      today: parsed.today,
      inputs: parsed.inputs.map(
        (input): Input => (input.kind === 'photo' ? { ...input, uri: '' } : input),
      ),
      ...(instructions && { instructions }),
      ...(parsed.locale && { locale: parsed.locale }),
    };

    const abort = new AbortController();
    if (request.signal?.aborted) abort.abort();
    request.signal?.addEventListener('abort', () => abort.abort());

    try {
      const result = await options.generate({
        system: SYSTEM_PROMPT,
        prompt: buildPrompt(extract),
        photos,
        schema: buildOutputSchema(extract),
        signal: abort.signal,
      });
      const headers = {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        // Stops nginx and similar proxies from holding the stream back.
        'x-accel-buffering': 'no',
      };
      if (typeof result === 'string') return new Response(result, { headers });

      // Wait for the first chunk, so an early failure is a real error status.
      const iterator = result[Symbol.asyncIterator]();
      const first = await iterator.next();
      return new Response(toStream(first, iterator, abort, options.onError), { headers });
    } catch (error) {
      options.onError?.(error);
      return refuse(502, 'The model could not answer.');
    }
  };
}

function toStream(
  first: IteratorResult<string>,
  iterator: AsyncIterator<string>,
  abort: AbortController,
  onError: SkiptypeHandlerOptions['onError'],
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let pending: IteratorResult<string> | null = first;
  return new ReadableStream({
    async pull(controller) {
      try {
        const next = pending ?? (await iterator.next());
        pending = null;
        if (next.done) controller.close();
        else controller.enqueue(encoder.encode(next.value));
      } catch (error) {
        onError?.(error);
        controller.error(error);
      }
    },
    async cancel() {
      abort.abort();
      await iterator.return?.();
    },
  });
}

/** Read the body, giving up as soon as it passes the limit. */
async function readBody(request: Request, limit: number): Promise<unknown> {
  if (Number(request.headers.get('content-length')) > limit) {
    throw new BadRequest('The request is too large.', 413);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new BadRequest('The request has no body.');
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new BadRequest('The request is too large.', 413);
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    return JSON.parse(text + decoder.decode());
  } catch {
    throw new BadRequest('The request is not valid JSON.');
  }
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max;

const optional = (value: unknown, check: (value: unknown) => boolean): boolean =>
  value === undefined || check(value);

function isField(value: unknown): value is Field {
  if (!isObject(value)) return false;
  const { path, type, label, hint, options, optionLabels, minimum, maximum } = value;
  const isEnum = type === 'enum' || type === 'enum[]';
  return (
    isText(path, 200) &&
    isText(label, 200) &&
    TYPES.has(type as FieldType) &&
    optional(hint, (v) => isText(v, 1000)) &&
    optional(minimum, Number.isFinite) &&
    optional(maximum, Number.isFinite) &&
    (isEnum ? Array.isArray(options) : options === undefined) &&
    optional(
      options,
      (v) => (v as unknown[]).length <= 500 && (v as unknown[]).every((o) => isText(o, 200)),
    ) &&
    optional(optionLabels, (v) => isObject(v) && Object.values(v).every((o) => isText(o, 200)))
  );
}

function isInput(value: unknown): value is WireRequest['inputs'][number] {
  // Ids are written into the prompt, so keep them to a harmless alphabet.
  if (!isObject(value) || !isText(value.id, 40) || !/^[\w-]+$/.test(value.id)) return false;
  if (value.kind === 'photo') {
    return (
      typeof value.base64 === 'string' && value.base64 !== '' && MIME.has(value.mimeType as string)
    );
  }
  return (value.kind === 'speech' || value.kind === 'text') && typeof value.text === 'string';
}

function parseRequest(
  body: unknown,
  limits: Limits,
  pinned: readonly Field[] | undefined,
): WireRequest {
  if (!isObject(body) || body.v !== 1) throw new BadRequest('Unsupported request version.');
  const { inputs, values, instructions, locale, today } = body;
  const fields = pinned ?? body.fields;

  if (!Array.isArray(fields) || fields.length === 0 || !(pinned || fields.every(isField))) {
    throw new BadRequest('`fields` is invalid.');
  }
  if (fields.length > limits.fields) throw new BadRequest('There are too many fields.', 413);
  if (!Array.isArray(inputs) || inputs.length === 0 || !inputs.every(isInput)) {
    throw new BadRequest('`inputs` is invalid.');
  }
  const photos = inputs.filter((input) => input.kind === 'photo').length;
  if (photos > limits.photos) throw new BadRequest('There are too many photos.', 413);
  const length = inputs.reduce((sum, i) => sum + (i.kind === 'photo' ? 0 : i.text.length), 0);
  if (length > limits.text) throw new BadRequest('There is too much text.', 413);
  if (!isObject(values) || JSON.stringify(values).length > limits.text) {
    throw new BadRequest('`values` is invalid.');
  }
  if (!optional(instructions, (v) => isText(v, 4000))) {
    throw new BadRequest('`instructions` is invalid.');
  }
  if (!optional(locale, (v) => isText(v, 35) && /^[\w-]+$/.test(v))) {
    throw new BadRequest('`locale` is invalid.');
  }
  if (typeof today !== 'string' || !isDate(today)) throw new BadRequest('`today` is invalid.');

  return { v: 1, fields, inputs, values, instructions, locale, today } as WireRequest;
}
