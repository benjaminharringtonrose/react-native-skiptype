import { z } from 'zod';
import {
  createKeywordEngine,
  createSkiptype,
  getFields,
  type RawExtraction,
  type SkiptypeOptions,
} from '../src/core';
import { createMockEngine, createMockForm, createMockVoice, speak } from '../src/testing';

/** Promises the documentation makes. If one of these changes, change the page too. */
const voice = createMockVoice();
const start = (schema: SkiptypeOptions['schema'], options: Partial<SkiptypeOptions> = {}) =>
  createSkiptype({
    schema,
    form: createMockForm(),
    voice,
    engine: createKeywordEngine(),
    ...options,
  });

it('quick start: the sample sentence fills the whole form', async () => {
  const skiptype = start(
    z.object({ customer: z.string(), hours: z.number().max(24), safeToUse: z.boolean() }),
  );
  await speak(skiptype, voice, 'Customer is Mrs Okafor, it took two hours, safe to use');
  expect(skiptype.apply()).toEqual({ customer: 'Mrs Okafor', hours: 2, safeToUse: true });
});

it('schemas: every type in the table is supported', () => {
  const fields = getFields(
    z.object({
      a: z.string(),
      b: z.number(),
      c: z.int(),
      d: z.boolean(),
      e: z.enum(['x']),
      f: z.iso.date(),
      g: z.iso.time(),
      h: z.iso.datetime(),
      i: z.array(z.string()),
      j: z.array(z.enum(['x'])),
      k: z.string().nullable().optional(),
    }),
  );
  expect(fields.map((field) => field.type)).toEqual([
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
    'string',
  ]);
});

it('schemas: z.date() is a date field', () => {
  expect(getFields(z.object({ when: z.date() }))[0]).toMatchObject({ type: 'date', asDate: true });
});

it('forms: false counts as an answer, null does not', async () => {
  const schema = z.object({ safe: z.boolean().nullable() });
  const engine = createMockEngine({ safe: { value: true, quote: 'yes' } });
  const flags = async (safe: boolean | null) => {
    const skiptype = start(schema, { engine, form: createMockForm({ safe }) });
    await speak(skiptype, voice, 'yes');
    return skiptype.getState().suggestions.safe?.flags;
  };
  expect(await flags(false)).toEqual(['overwrites']);
  expect(await flags(null)).toEqual([]);
});

describe('review', () => {
  const schema = z.object({ hours: z.number(), make: z.string() });

  it('replaces an edit when a new answer arrives, and keeps it otherwise', async () => {
    let reply: RawExtraction = { hours: { value: 2, quote: 'two' } };
    const skiptype = start(schema, { engine: createMockEngine(() => reply) });
    await speak(skiptype, voice, 'two');
    skiptype.edit('hours', 5);
    await speak(skiptype, voice, 'a Vaillant');
    expect(skiptype.getState().suggestions.hours?.value).toBe(5);
    reply = { hours: { value: 3, quote: 'three' } };
    await speak(skiptype, voice, 'three');
    expect(skiptype.getState().suggestions.hours?.value).toBe(3);
  });

  it('with review "flagged", fills at once only when everything is clean', async () => {
    const run = async (quote: string) => {
      const engine = createMockEngine({ hours: { value: 2, quote } });
      const skiptype = start(schema, { engine, review: 'flagged' });
      await speak(skiptype, voice, 'two hours');
      return skiptype.getState().status;
    };
    expect(await run('two hours')).toBe('applied');
    expect(await run('never said')).toBe('review');
  });
});
