/**
 * What Apple's model really answered on an iPhone 17 (iOS 27.2), for every sentence in
 * `evals`. It's recorded, because tests can't run the model. It was asked only for the fields
 * the keyword rules left open, as `createOnDeviceEngine` does.
 */
import { z } from 'zod';
import {
  expenseSchema,
  jobSchema,
  pizzaSchema,
  tableSchema,
  visitSchema,
} from '../../../example/src/examples/schemas';
import { profileSchema } from '../../../example/src/schema';
import { cases } from '../evals/cases';
import recorded from '../evals/iphone-17.json';
import { natural, TODAY } from '../evals/natural';
import { createKeywordEngine, getFields, type RawExtraction } from '../src/core';
import { joinAddresses } from '../src/core/address';
import { findEvidence } from '../src/core/evidence';
import { coerce, sameValue } from '../src/core/values';
import { checkAnswers } from '../src/engines/check';

const SCHEMAS = {
  profile: profileSchema,
  table: tableSchema,
  pizza: pizzaSchema,
  expense: expenseSchema,
  visit: visitSchema,
  job: jobSchema,
  boiler: z.object({
    email: z.string().optional(),
    notes: z.string().optional(),
    customer: z.string(),
    make: z.enum(['halden', 'brightwell', 'northgate']),
    work: z.array(z.enum(['service', 'repair', 'flue_check'])),
    pressure: z.number(),
    hours: z.number(),
    safeToUse: z.boolean(),
    nextVisit: z.iso.date(),
  }),
};
const said = [
  ...cases.map((item, n) => ({
    ...item,
    id: `e${n}`,
    form: 'boiler' as const,
    today: '2026-01-31',
  })),
  ...natural.map((item, n) => ({ ...item, id: `n${n}`, today: TODAY })),
];

const comparable = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(comparable).sort();
  return typeof value === 'string' ? value.toLowerCase().replace(/'/g, '’') : value;
};

type Combine = (
  known: RawExtraction,
  model: RawExtraction,
  request: Parameters<typeof checkAnswers>[2],
) => RawExtraction;

/** Counts what would be written to the form. */
async function score(combine: Combine) {
  const total = { right: 0, missed: 0, wrong: 0 };
  for (const { id, form, said: text, values = {}, expected, today } of said) {
    const fields = getFields(SCHEMAS[form]);
    const inputs = [{ id: 's', text: joinAddresses(text) }];
    const request = { fields, inputs, values, today };
    const context = { signal: new AbortController().signal, onPartial() {} };
    const known = await createKeywordEngine().extract(request, context);
    const model = (recorded as Record<string, unknown>)[id] ?? {};
    const raw = combine(known, model as RawExtraction, request);
    for (const { path } of fields) {
      const field = fields.find((other) => other.path === path) as (typeof fields)[number];
      const source = raw[path];
      let got: unknown = source && coerce(source.value, field);
      if (source && !findEvidence(source, inputs).grounded) got = undefined;
      if (sameValue(comparable(got), comparable(values[path]))) got = undefined;
      const right = sameValue(comparable(got), comparable(expected[path]));
      if (!right) total[got === undefined ? 'missed' : 'wrong']++;
      else if (got !== undefined) total.right++;
    }
  }
  return total;
}

beforeAll(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
afterAll(() => jest.restoreAllMocks());

it('gets far more right with the model than without, and hardly more wrong', async () => {
  const [rules, unchecked, checked] = [
    await score((known) => known),
    await score((known, model) => ({ ...model, ...known })),
    await score((known, model, request) => ({
      ...known,
      ...checkAnswers(model, known, request),
    })),
  ];
  // Without the check, the model would fill in dozens of answers that nobody gave.
  expect({ rules, unchecked, checked }).toMatchInlineSnapshot(`
{
  "checked": {
    "missed": 16,
    "right": 94,
    "wrong": 8,
  },
  "rules": {
    "missed": 51,
    "right": 60,
    "wrong": 4,
  },
  "unchecked": {
    "missed": 10,
    "right": 96,
    "wrong": 83,
  },
}
`);
  expect(checked.right).toBeGreaterThan(rules.right * 1.5);
  expect(checked.wrong).toBeLessThanOrEqual(8);
});
