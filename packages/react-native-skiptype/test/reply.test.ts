import { z } from 'zod';
import {
  buildOutputSchema,
  createSkiptype,
  type Field,
  getFields,
  parseReply,
  type RawExtraction,
} from '../src/core';
import { coerce } from '../src/core/values';
import { createMockEngine, createMockForm, createMockVoice, speak } from '../src/testing';

const fields: Field[] = [
  { path: 'make', type: 'string', label: 'Make' },
  { path: 'work', type: 'enum[]', label: 'Work', options: ['flue_clean', 'repair'] },
];
const entry = (path: string, value: string, extra = {}) => ({
  path,
  quote: value,
  value,
  ...extra,
});

const voice = createMockVoice();

describe('parseReply', () => {
  it('collects list items and lets the last word win elsewhere', () => {
    const text = JSON.stringify({
      entries: [
        entry('make', 'Ideal'),
        entry('work', 'repair', { sure: false }),
        entry('work', 'flue clean'),
        entry('make', 'Vaillant'),
        { value: 'no path' },
      ],
    });
    expect(parseReply(text, fields)).toEqual({
      make: { quote: 'Vaillant', value: 'Vaillant' },
      work: {
        quote: ['repair', 'flue clean'],
        value: ['repair', 'flue clean'],
        sure: false,
      },
    });
  });

  it('shows only finished entries, whatever the cut', () => {
    const entries = [entry('make', 'Vaillant {x}'), entry('work', 'repair')];
    const text = JSON.stringify({ entries });
    for (let end = 0; end < text.length; end++) {
      const partial = parseReply(text.slice(0, end), fields) ?? {};
      for (const [path, found] of Object.entries(partial)) {
        expect({ path, ...found }).toEqual(entries.find((e) => e.path === path));
      }
    }
    expect(Object.keys(parseReply(text.slice(0, -3), fields) ?? {})).toEqual(['make']);
  });

  it('is undefined when there is no list', () => {
    expect(parseReply('Sorry, no.', fields)).toBeUndefined();
    expect(parseReply('{"make":{"value":"x"}}', fields)).toBeUndefined();
  });

  it('keeps the schema the same size for any number of fields', () => {
    const request = { fields, inputs: [], values: {}, today: '2026-01-31' };
    const optional = (schema: string) => schema.split('"type"').length;
    const many = Array.from({ length: 80 }, (_, i) => ({ ...fields[0], path: `f${i}` }) as Field);
    expect(optional(JSON.stringify(buildOutputSchema({ ...request, fields: many })))).toBe(
      optional(JSON.stringify(buildOutputSchema(request))),
    );
  });
});

describe('values people actually say', () => {
  const number: Field = { path: 'n', type: 'number', label: 'N' };
  test.each([
    ['1,250', 1250],
    ['£40', 40],
    ['2.5 hours', 2.5],
    ['-3', -3],
    ['1,250,000.50', 1250000.5],
    ['3-4', undefined],
    ['1.2.3', undefined],
    ['12,34', undefined],
    ['about', undefined],
    ['', undefined],
  ])('reads %p as %p', (text, expected) => {
    expect(coerce(text, number)).toBe(expected);
  });

  it('matches options however they are written', () => {
    expect(coerce(['Flue Clean', 'flue-clean', 'REPAIR'], fields[1] as Field)).toEqual([
      'flue_clean',
      'repair',
    ]);
  });
});

describe('z.date()', () => {
  const schema = z.object({ due: z.date(), note: z.string().optional(), extra: z.any() });
  const raw: RawExtraction = { due: { value: '2026-03-04', quote: 'the fourth of March' } };

  it('is read as a date field instead of throwing', () => {
    const [due] = getFields(schema, { extra: false });
    expect(due).toMatchObject({ path: 'due', type: 'date', asDate: true });
  });

  it('writes, compares and restores real dates', async () => {
    const old = new Date(2026, 0, 2);
    const form = createMockForm({ due: old });
    const engine = createMockEngine(raw);
    const skiptype = createSkiptype({ schema, form, voice, engine, fields: { extra: false } });
    await speak(skiptype, voice, 'Due the fourth of March');

    expect(engine.requests[0]?.values).toMatchObject({ due: '2026-01-02' });
    expect(skiptype.getState().suggestions.due).toMatchObject({
      value: '2026-03-04',
      flags: ['overwrites'],
    });
    skiptype.include('due');
    skiptype.apply();
    expect(form.values.due).toEqual(new Date(2026, 2, 4));
    skiptype.undo();
    expect(form.values.due).toBe(old);
  });
});

describe('undo', () => {
  it('leaves alone what the user typed after applying', async () => {
    const form = createMockForm({ make: '', model: '' });
    const skiptype = createSkiptype({
      schema: z.object({ make: z.string(), model: z.string() }),
      form,
      voice,
      engine: createMockEngine({
        make: { value: 'Ideal', quote: 'Ideal' },
        model: { value: 'Logic', quote: 'Logic' },
      }),
    });
    await speak(skiptype, voice, 'Ideal Logic');
    skiptype.apply();
    form.setValue('model', 'Logic Max');
    skiptype.undo();
    expect(form.values).toEqual({ make: '', model: 'Logic Max' });
  });
});

it('flags a list when any of its quotes was never said', async () => {
  const skiptype = createSkiptype({
    schema: fields,
    form: createMockForm(),
    voice,
    engine: createMockEngine({
      work: { value: ['repair', 'flue_clean'], quote: ['a repair', 'flue clean'] },
    }),
  });
  await speak(skiptype, voice, 'It was a repair');
  expect(skiptype.getState().suggestions.work).toMatchObject({
    flags: ['ungrounded'],
    evidence: { quote: 'a repair … flue clean' },
  });
});

describe('what an engine should not have answered', () => {
  const schema = z.object({ name: z.string(), email: z.string(), notes: z.string() });
  const fill = async (said: string, reply: Parameters<typeof createMockEngine>[0]) => {
    const form = createMockForm({ name: '', email: '', notes: '' });
    const skiptype = createSkiptype({ schema, form, voice, engine: createMockEngine(reply) });
    await speak(skiptype, voice, said);
    return form.values;
  };

  it.each([
    ['Let’s leave it empty', 'let’s leave it empty'],
    ['', 'leave it blank'],
    ['N/A', 'Let’s just leave that blank for now'],
    ['Skip it', 'skip it'],
    ['don’t fill it in', 'don’t fill it in'],
  ])('leaves a field empty when asked: %s, from “%s”', async (value, quote) => {
    expect(await fill(`Notes, ${quote}.`, { notes: { value, quote } })).toMatchObject({
      notes: '',
    });
  });

  it.each(['Leave it empty when you go out', 'Empty', 'Skip'])(
    'still writes “%s”',
    async (text) => {
      expect(await fill(`Notes: ${text}`, { notes: { value: text, quote: text } })).toMatchObject({
        notes: text,
      });
    },
  );

  it('does not take a name from an email address', async () => {
    const said = 'My email is ann.lee@example.com';
    const email = { value: 'ann.lee@example.com', quote: 'ann.lee@example.com' };
    const reply = { name: { value: 'Ann Lee', quote: 'ann.lee' }, email };
    expect(await fill(said, reply)).toEqual({ name: '', email: email.value, notes: '' });
  });

  it('finds the name that was said, not the one in the address', async () => {
    const skiptype = createSkiptype({
      schema,
      form: createMockForm(),
      voice,
      review: true,
      engine: createMockEngine({ name: { value: 'Ann', quote: 'Ann' } }),
    });
    await speak(skiptype, voice, 'I’m Ann, and it’s ann@example.com');
    expect(skiptype.getState().suggestions.name).toMatchObject({
      flags: [],
      evidence: { range: [4, 7] },
    });
  });
});
