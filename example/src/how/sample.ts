import {
  buildOutputSchema,
  buildPrompt,
  createSkiptype,
  type ExtractRequest,
  type Field,
  getFields,
  parseReply,
  type RawExtraction,
  type SkiptypeOptions,
  type SkiptypeState,
} from 'react-native-skiptype/core';
import { FIELD_OVERRIDES, INSTRUCTIONS, profileSchema } from '../schema';

/**
 * The example that runs through the page. Only the sentence and the model's reply are
 * written by hand. The library works out everything shown after them.
 */

export const SAID =
  'I’m Maria Lopez, I’m seventeen, and I live in Austin now. My email is maria at example ' +
  'dot com. I’m mostly into music. Send me the newsletter. I’d like to start tomorrow.';

/** Someone had already typed a city, so there is something to replace. */
export const BEFORE = { firstName: '', city: 'Chicago', interests: [] as string[] };

const day = (offset: number): string => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

/** A plausible reply with two mistakes in it: an invented phone number, and an age the form refuses. */
const ENTRIES = [
  { path: 'firstName', quote: 'I’m Maria', value: 'Maria' },
  { path: 'lastName', quote: 'Lopez', value: 'Lopez' },
  { path: 'age', quote: 'seventeen', value: '17' },
  { path: 'city', quote: 'Austin', value: 'Austin' },
  { path: 'email', quote: 'maria at example dot com', value: 'maria@example.com' },
  { path: 'phone', quote: 'call me on 555 0142', value: '555 0142' },
  { path: 'interests', quote: 'mostly into music', value: 'music', sure: false },
  { path: 'newsletter', quote: 'Send me the newsletter', value: 'true' },
  { path: 'startDate', quote: 'tomorrow', value: day(1) },
];
export const REPLY = `{"entries": [\n${ENTRIES.map((entry) => `  ${JSON.stringify(entry)}`).join(',\n')}\n]}`;

export const FIELDS = getFields(profileSchema, FIELD_OVERRIDES);

const REQUEST: ExtractRequest = {
  fields: FIELDS,
  inputs: [{ id: 'speech-1', text: SAID }],
  values: BEFORE,
  today: day(0),
  instructions: INSTRUCTIONS,
};
export const PROMPT = buildPrompt(REQUEST);
export const OUTPUT_SCHEMA = JSON.stringify(buildOutputSchema(REQUEST), null, 2);
export const VOCABULARY = [
  ...new Set(
    FIELDS.flatMap((field) => [
      field.label,
      ...(field.options ?? []).map((option) => field.optionLabels?.[option] ?? option),
    ]),
  ),
];

/** Runs one real round, with the speech and the reply already decided. */
async function round(
  options: Pick<SkiptypeOptions, 'schema' | 'fields' | 'review'>,
  said: string,
  reply: RawExtraction,
  before: Record<string, unknown> = {},
): Promise<{ state: SkiptypeState; values: Record<string, unknown> }> {
  const values = { ...before };
  const skiptype = createSkiptype({
    ...options,
    form: {
      getValues: () => ({ ...values }),
      setValue: (path: string, value: unknown) => {
        values[path] = value;
      },
    },
    engine: { name: 'example', extract: async () => reply },
    voice: {
      async start({ onTranscript, onEnd }) {
        onTranscript(said);
        setTimeout(onEnd, 0);
        return { stop() {}, abort() {} };
      },
    },
  });
  await new Promise<void>((resolve) => {
    skiptype.subscribe(() => {
      if (['review', 'applied', 'error'].includes(skiptype.getState().status)) resolve();
    });
    void skiptype.listen();
  });
  return { state: skiptype.getState(), values };
}

const field = (path: string, type: Field['type'], extra: Partial<Field> = {}): Field => ({
  path,
  type,
  label: path,
  ...extra,
});
const EVENTS = { options: ['music', 'live_events'], optionLabels: { live_events: 'Live events' } };

const CONVERSIONS: { type: Field['type']; from: unknown; extra?: Partial<Field> }[] = [
  { type: 'number', from: '1,250' },
  { type: 'number', from: '£40' },
  { type: 'number', from: '2.5 hours' },
  { type: 'number', from: '3-4' },
  { type: 'integer', from: '2.5' },
  { type: 'boolean', from: 'yes' },
  { type: 'boolean', from: 'maybe' },
  { type: 'enum', from: 'Live Events', extra: EVENTS },
  { type: 'enum', from: 'gardening', extra: EVENTS },
  { type: 'date', from: '2026-02-30' },
  { type: 'time', from: '14:30' },
  { type: 'time', from: '25:00' },
  { type: 'string[]', from: ['nuts', 'nuts'] },
];

export const QUOTE_SAID = 'It’s Maria Lopez, and I run 2.5 miles a day.';
const QUOTES = ['its maria lopez', 'MARIA, LOPEZ!', '2.5 miles', 'Maria Lopes', 'Mari'];

export interface Sample {
  readonly direct: Awaited<ReturnType<typeof round>>;
  readonly reviewed: Awaited<ReturnType<typeof round>>;
  readonly conversions: readonly { type: string; from: string; to: string | null }[];
  readonly quotes: readonly { quote: string; found: string | null }[];
}

export async function loadSample(): Promise<Sample> {
  const raw = parseReply(REPLY, FIELDS) ?? {};
  const profile = { schema: profileSchema, fields: FIELD_OVERRIDES };
  const [direct, reviewed, converted, quoted] = await Promise.all([
    round(profile, SAID, raw, BEFORE),
    round({ ...profile, review: true }, SAID, raw, BEFORE),
    round(
      { schema: CONVERSIONS.map(({ type, extra }, i) => field(`c${i}`, type, extra)) },
      'x',
      Object.fromEntries(CONVERSIONS.map(({ from }, i) => [`c${i}`, { value: from, quote: 'x' }])),
    ),
    round(
      { schema: QUOTES.map((_, i) => field(`q${i}`, 'string')) },
      QUOTE_SAID,
      Object.fromEntries(QUOTES.map((quote, i) => [`q${i}`, { value: 'x', quote }])),
    ),
  ]);
  return {
    direct,
    reviewed,
    conversions: CONVERSIONS.map(({ type, from }, i) => {
      const value = converted.state.suggestions[`c${i}`]?.value;
      return {
        type,
        from: JSON.stringify(from),
        to: value === undefined ? null : JSON.stringify(value),
      };
    }),
    quotes: QUOTES.map((quote, i) => {
      const range = quoted.state.suggestions[`q${i}`]?.evidence?.range;
      return { quote, found: range ? QUOTE_SAID.slice(...range) : null };
    }),
  };
}
