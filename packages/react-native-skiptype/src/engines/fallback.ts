import {
  type Engine,
  type ExtractContext,
  type ExtractRequest,
  type RawExtraction,
  SkiptypeError,
} from '../core/types';

export interface FallbackOptions {
  /** Called each time an engine is skipped or fails. */
  onFallback?: (engine: Engine, reason: unknown) => void;
  /**
   * How long each engine but the last may take before the next one runs, in
   * milliseconds. Default 10000. Keep the total under the form's own `timeout`.
   */
  timeout?: number;
}

/** Run one engine, and stop it when its time is up. */
async function attempt(
  engine: Engine,
  request: ExtractRequest,
  context: ExtractContext,
  limit: number | undefined,
): Promise<RawExtraction> {
  const abort = new AbortController();
  const cancel = () => abort.abort();
  if (context.signal.aborted) cancel();
  context.signal.addEventListener('abort', cancel);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = (async () => {
    if (engine.isAvailable && !(await engine.isAvailable(request))) {
      throw new SkiptypeError('engine-unavailable', `The ${engine.name} engine is not available.`);
    }
    return engine.extract(request, {
      signal: abort.signal,
      onPartial: (partial) => {
        // A stopped engine may go on talking, over the one that took its place.
        if (!abort.signal.aborted) context.onPartial(partial);
      },
    });
  })();
  try {
    if (limit === undefined) return await work;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new SkiptypeError('timeout', `The ${engine.name} engine took over ${limit} ms.`));
        cancel();
      }, limit);
    });
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
    context.signal.removeEventListener('abort', cancel);
  }
}

/**
 * Try engines in order until one succeeds.
 *
 * Putting a remote engine after an on-device one means data can leave the
 * device. Make sure that is what your users expect.
 */
export function createFallbackEngine(
  engines: readonly Engine[],
  options: FallbackOptions = {},
): Engine {
  return {
    name: engines.map((engine) => engine.name).join(' → '),
    // Speculating is only free if every engine it might reach is free.
    speculative: engines.length > 0 && engines.every((engine) => engine.speculative),

    async warmup() {
      await engines[0]?.warmup?.();
    },

    async extract(request, context) {
      let failure: unknown;
      for (const [index, engine] of engines.entries()) {
        // Nothing is waiting behind the last one, so it can have all the time that is left.
        const last = index === engines.length - 1;
        try {
          return await attempt(
            engine,
            request,
            context,
            last ? undefined : (options.timeout ?? 10_000),
          );
        } catch (error) {
          if (context.signal.aborted) throw error;
          failure = error;
          options.onFallback?.(engine, error);
        }
      }
      throw failure ?? new SkiptypeError('engine-unavailable', 'No engine was provided.');
    },
  };
}
