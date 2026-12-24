import * as fc from 'fast-check';
import { z } from 'zod';
import { createSkiptype, type SkiptypeOptions } from '../src/core/controller';
import type { Engine, VoiceHandlers, VoiceSource } from '../src/core/types';
import { createMockForm } from '../src/testing';

/**
 * People tap at the wrong moment, phones lose the network, and recognizers never answer.
 * This does all of it in random order and checks what must always be true.
 */
const schema = z.object({ name: z.string().max(12).optional(), city: z.string().optional() });

type Step =
  | { do: 'listen' | 'stop' | 'cancel' | 'reset' | 'retry' | 'apply' | 'undo' | 'end' | 'fail' }
  | { do: 'say'; text: string }
  | { do: 'type'; path: 'name' | 'city'; text: string }
  | { do: 'include'; path: string; on: boolean }
  | { do: 'edit'; path: string; text: string }
  | { do: 'wait'; ms: number };

const word = fc.constantFrom('Ann', 'Tom', 'Lee', 'Averyveryverylongname');
const path = fc.constantFrom('name' as const, 'city' as const);
const sentence = fc.oneof(
  fc.constant(''),
  fc.constant('hello'),
  fc.tuple(path, word).map(([field, value]) => `${field} ${value}`),
  fc.tuple(word, word).map(([a, b]) => `name ${a} city ${b}`),
);
const step: fc.Arbitrary<Step> = fc.oneof(
  { weight: 4, arbitrary: fc.constant<Step>({ do: 'listen' }) },
  { weight: 5, arbitrary: sentence.map((text): Step => ({ do: 'say', text })) },
  {
    weight: 6,
    arbitrary: fc.constantFrom(0, 50, 450, 2000).map((ms): Step => ({ do: 'wait', ms })),
  },
  {
    weight: 8,
    arbitrary: fc
      .constantFrom<Exclude<Step['do'], 'say' | 'type' | 'include' | 'edit' | 'wait'>>(
        ...(['stop', 'cancel', 'reset', 'retry', 'apply', 'undo', 'end', 'fail'] as const),
      )
      .map((name): Step => ({ do: name })),
  },
  fc.record({ do: fc.constant('type' as const), path, text: word }),
  fc.record({ do: fc.constant('include' as const), path, on: fc.boolean() }),
  fc.record({ do: fc.constant('edit' as const), path, text: word }),
);

/** Reads "name Ann city Leeds". Its answers are slow, streamed or missing, as told. */
function engineFor(plan: readonly number[], speculative: boolean): Engine {
  let call = 0;
  return {
    name: 'random',
    speculative,
    async extract({ inputs }, { onPartial }) {
      const kind = plan[call++ % plan.length] ?? 0;
      if (kind >= 1) await new Promise((resolve) => setTimeout(resolve, kind * 100));
      if (kind === 3) throw new Error('offline');
      if (kind === 4) return new Promise(() => {});
      const found: Record<string, { value: string; quote: string; from: string }> = {};
      for (const { id, text } of inputs) {
        for (const [quote, field = '', value = ''] of text.matchAll(/(name|city) ([A-Z]\w*)/g)) {
          found[field] = { value, quote, from: id };
          if (kind === 2) {
            onPartial?.({ ...found });
            await new Promise((resolve) => setTimeout(resolve, 60));
          }
        }
      }
      return found;
    },
  };
}

function microphone(plan: readonly number[]) {
  let call = 0;
  let handlers: VoiceHandlers | null = null;
  const source: VoiceSource = {
    async start(next) {
      const kind = plan[call++ % plan.length] ?? 0;
      if (kind === 1) await new Promise((resolve) => setTimeout(resolve, 100));
      if (kind === 3) throw new Error('no microphone');
      handlers = next;
      return {
        // Some recognizers never say that they have ended.
        stop: () => (kind === 2 ? undefined : next.onEnd()),
        abort: () => {
          if (handlers === next) handlers = null;
        },
      };
    },
  };
  return { source, get: () => handlers };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it.each<[string, SkiptypeOptions['review']]>([
  ['without a review', false],
  ['with a review', true],
  ['with a review of doubtful answers', 'flagged'],
])('survives anything people do, %s', async (_, review) => {
  const plan = fc.array(fc.nat(4), { minLength: 1, maxLength: 4 });
  await fc.assert(
    fc.asyncProperty(
      fc.array(step, { minLength: 3, maxLength: 25 }),
      plan,
      plan,
      fc.boolean(),
      async (steps, engines, voices, speculative) => {
        const form = createMockForm({ name: 'Zoe' });
        const mic = microphone(voices);
        const controller = createSkiptype({
          schema,
          form,
          review,
          engine: engineFor(engines, speculative),
          voice: mic.source,
          timeout: 1000,
        });
        const check = () => {
          const { status, error, paths, suggestions } = controller.getState();
          expect(Object.keys(suggestions)).toEqual([...paths]);
          expect(error !== null).toBe(status === 'error');
          // Nothing left over that nobody can see.
          if (status === 'idle') expect(paths).toEqual([]);
          if (status === 'idle' && !review) expect(controller.getState().inputs).toEqual([]);
        };

        for (const now of steps) {
          const before = form.values;
          const was = controller.getState().status;
          if (now.do === 'listen') void controller.listen();
          if (now.do === 'stop') controller.stopListening();
          if (now.do === 'cancel') controller.cancel();
          if (now.do === 'reset') controller.reset();
          if (now.do === 'retry' && was === 'error') void controller.retry();
          if (now.do === 'apply' && was === 'review') {
            controller.apply();
            const written = form.values;
            if (controller.getState().status === 'applied') {
              controller.undo();
              expect(form.values).toEqual(before);
              controller.apply();
              expect(form.values).toEqual(written);
            }
          }
          if (now.do === 'undo') controller.undo();
          if (now.do === 'end') mic.get()?.onEnd();
          if (now.do === 'fail') mic.get()?.onError(new Error('lost'));
          if (now.do === 'say') mic.get()?.onTranscript(now.text);
          if (now.do === 'type') form.setValue(now.path, now.text);
          if (now.do === 'include') controller.include(now.path, now.on);
          if (now.do === 'edit') controller.edit(now.path, now.text);
          const mayWrite = ['apply', 'undo', 'type'].includes(now.do);
          await jest.advanceTimersByTimeAsync(now.do === 'wait' ? now.ms : 0);
          if (review === true && !mayWrite) expect(form.values).toEqual(before);
          if (now.do !== 'type' && now.do !== 'edit') {
            expect(String(form.values.name).length <= 12 || form.values.name === before.name).toBe(
              true,
            );
          }
          check();
        }

        // Whatever happened, it comes to rest and still works.
        controller.stopListening();
        await jest.advanceTimersByTimeAsync(10_000);
        check();
        expect(['idle', 'review', 'applied', 'error']).toContain(controller.getState().status);
        controller.reset();
        expect(controller.getState()).toMatchObject({ status: 'idle', transcript: '', paths: [] });
        const settled = form.values;
        await jest.advanceTimersByTimeAsync(10_000);
        expect(form.values).toEqual(settled);
        expect(controller.getState().status).toBe('idle');
      },
    ),
    { numRuns: 400 },
  );
});
