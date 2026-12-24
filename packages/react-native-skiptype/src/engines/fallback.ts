import { type Engine, SkiptypeError } from '../core/types';

export interface FallbackOptions {
  /** Called each time an engine is skipped or fails. */
  onFallback?: (engine: Engine, reason: unknown) => void;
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
      for (const engine of engines) {
        try {
          if (engine.isAvailable && !(await engine.isAvailable(request))) {
            throw new SkiptypeError(
              'engine-unavailable',
              `The ${engine.name} engine is not available.`,
            );
          }
          return await engine.extract(request, context);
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
