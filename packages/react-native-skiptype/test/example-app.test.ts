import {
  expenseSchema,
  jobSchema,
  pizzaSchema,
  TRY,
  tableSchema,
  visitSchema,
} from '../../../example/src/examples/schemas';
import { FIELD_OVERRIDES, profileSchema } from '../../../example/src/schema';
import { createKeywordEngine, createSkiptype, getFields, type SkiptypeOptions } from '../src/core';
import { toIsoDate } from '../src/core/values';
import { createMockForm, createMockVoice, speak } from '../src/testing';

const day = (offset: number): string => {
  const now = new Date();
  return toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));
};

interface Example {
  readonly schema: unknown;
  readonly empty: Record<string, unknown>;
  /** What the form holds after each of the two sentences. */
  readonly after: readonly [Record<string, unknown>, Record<string, unknown>];
  readonly review?: SkiptypeOptions['review'];
}

const EXAMPLES: Record<keyof typeof TRY, Example> = {
  profile: {
    schema: profileSchema,
    empty: { interests: [] },
    after: [
      { firstName: 'Ann', lastName: 'Lee', age: 34, interests: ['music', 'travel'] },
      { city: 'Austin', interests: ['music', 'travel', 'food'] },
    ],
  },
  table: {
    schema: tableSchema,
    empty: {},
    after: [
      {
        name: 'Ann Lee',
        guests: 4,
        date: day(1),
        time: '19:00',
        seating: 'outdoors',
        highChair: true,
      },
      { guests: 6, time: '20:15', highChair: false },
    ],
  },
  pizza: {
    schema: pizzaSchema,
    empty: { toppings: [], address: {} },
    after: [
      {
        size: 'extra_large',
        toppings: ['olives', 'ham'],
        quantity: 2,
        address: { street: '12 Main Street', city: 'Austin' },
      },
      { toppings: ['olives', 'onions'], leaveAtDoor: true },
    ],
  },
  expense: {
    schema: expenseSchema,
    empty: {},
    review: true,
    after: [
      {
        merchant: 'Corner Cafe',
        amount: 23.5,
        category: 'meals',
        date: day(-1),
        billable: true,
      },
      { amount: 32, billable: false },
    ],
  },
  visit: {
    schema: visitSchema,
    empty: { symptoms: [], medicines: [], allergies: [] },
    review: 'flagged',
    after: [
      {
        symptoms: ['fever', 'cough'],
        since: day(-3),
        pain: 6,
        allergies: ['penicillin', 'nuts'],
        medicines: [],
      },
      {},
    ],
  },
  job: {
    schema: jobSchema,
    empty: { skills: [] },
    after: [
      {
        fullName: 'Ann Lee',
        role: 'designer',
        experience: 7,
        skills: ['Figma', 'TypeScript'],
      },
      { skills: ['Figma', 'TypeScript', 'public speaking'], remote: true },
    ],
  },
};

it('never fills in the card number of the pizza form', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const paths = getFields(pizzaSchema as never).map(({ path }) => path);
  warn.mockRestore();
  expect(paths).toContain('payment');
  expect(paths).not.toContain('cardNumber');
});

describe.each(Object.entries(EXAMPLES))('the example app: %s', (name, example) => {
  const { schema, empty, after, review } = example;

  // As written, and the way browsers write speech.
  it.each([
    ['as written', (said: string) => said],
    ['without punctuation', (said: string) => said.toLowerCase().replace(/[.,](?=\s|$)/g, '')],
  ])('does what its sentences say, %s', async (_, write) => {
    const voice = createMockVoice();
    const form = createMockForm(structuredClone(empty));
    const skiptype = createSkiptype({
      schema: schema as SkiptypeOptions['schema'],
      form,
      voice,
      engine: createKeywordEngine(),
      ...(name === 'profile' && { fields: FIELD_OVERRIDES }),
      ...(review && { review }),
    });
    const lower = (value: unknown) => JSON.parse(JSON.stringify(value).toLowerCase());

    for (const [index, sentence] of TRY[name as keyof typeof TRY].entries()) {
      const before = structuredClone(form.values);
      await speak(skiptype, voice, write(sentence));
      if (review === true) {
        expect(skiptype.getState().status).toBe('review');
        for (const path of skiptype.getState().paths) skiptype.include(path);
        skiptype.apply();
      }
      expect(lower(form.values)).toEqual(lower({ ...before, ...after[index] }));
    }
    // The last sentence at the doctor's isn't possible, so it asks.
    expect(skiptype.getState().status).toBe(review === 'flagged' ? 'review' : 'applied');
  });
});
