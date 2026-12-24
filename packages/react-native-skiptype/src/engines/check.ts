import { declines } from '../core/blank';
import { findEvidence } from '../core/evidence';
import type { ExtractRequest, Field, Input, RawExtraction, RawSuggestion } from '../core/types';
import { coerce } from '../core/values';
import { isProse } from './answers';
import { findDates, findTimes, isAhead } from './dates';
import { findNumbers } from './numbers';
import { findMentions, listen } from './words';

type Range = readonly [inputId: string, start: number, end: number];

const NO =
  /\b(?:no|not|never|without|skip|stop|cancel|hate|quit|rather than|instead of)\b|n['’]t\b/i;
/** Whoever says this hasn't answered yet, or is talking about something else. */
const UNCERTAIN =
  /\b(?:not sure|no idea|(?:don['’]t|do not) (?:know|remember)|think about it|maybe|used to|lost|quit|if)\b/i;
/** The answer is about someone else: "my son has a fever". */
const SOMEONE_ELSE =
  /\bmy (?:\w+ )?(?:son|daughter|kids?|child|children|husband|wife|partner|mom|mum|mother|dad|father|brother|sister|friend|boss|neighbor|neighbour|dog|cat)\b(?!['’]s)/i;
/** In words. */
const LONGEST_NAME = 6;

const count = (text: string): number => text.match(/[\p{L}\p{N}'’]+/gu)?.length ?? 0;

/** The sentence these words are in, up to the comma or full stop on each side. */
function clauseOf(text: string, start: number, end: number): string {
  const before =
    text
      .slice(0, start)
      .split(/[.,;:!?]\s|\bbut\b/i)
      .at(-1) ?? '';
  const after = text.slice(end).split(/[.,;:!?](?:\s|$)|\b(?:but|and)\b/i)[0] ?? '';
  return `${before}${text.slice(start, end)}${after}`;
}

/**
 * Keeps the answers of a small model that hold up against what was said, and drops the rest.
 *
 * Such a model finds answers no rule would, but it also fills in fields nobody mentioned. Its
 * quotes give those away: they weren't said, answer something else, or don't have the value.
 * `known` are answers that are certain already.
 */
export function checkAnswers(
  answers: RawExtraction,
  known: RawExtraction,
  { fields, inputs, today, values }: ExtractRequest,
): RawExtraction {
  const used: Range[] = [];
  const rangeOf = (raw: RawSuggestion): Range[] => {
    const quotes = Array.isArray(raw.quote) ? raw.quote : [raw.quote ?? ''];
    return quotes.flatMap((quote) => {
      const { evidence, grounded } = findEvidence({ ...raw, quote }, inputs);
      if (!grounded || !evidence?.range || !evidence.inputId) return [];
      return [[evidence.inputId, ...evidence.range] as const];
    });
  };
  const overlaps = ([id, start, end]: Range): boolean =>
    used.some(([other, from, to]) => other === id && from < end && to > start);
  for (const raw of Object.values(known)) used.push(...rangeOf(raw));

  /** The value as the words stand for it, and where. `undefined` when they don't. */
  const check = (field: Field, raw: RawSuggestion): { value: unknown; at: Range } | undefined => {
    const value = coerce(raw.value, field);
    const at = rangeOf(raw)[0];
    if (value === undefined || !at) return undefined;
    const input = inputs.find(({ id }) => id === at[0]) as Input;
    const quote = input.text.slice(at[1], at[2]);
    const clause = clauseOf(input.text, at[1], at[2]);
    if (declines(quote) || UNCERTAIN.test(clause) || SOMEONE_ELSE.test(clause)) return undefined;
    // Quoting all of it, or a part about another field, is a guess at what it might mean.
    const vague =
      (count(quote) > 3 && count(quote) >= count(input.text) - 1) ||
      findMentions(listen(quote), fields).some((mention) => mention.field !== field);
    /** Find the value again inside the quote, so that only its own words count as used. */
    const within = (start: number, end: number): Range => [at[0], at[1] + start, at[1] + end];

    switch (field.type) {
      case 'number':
      case 'integer': {
        const speech = listen(quote);
        const numbers = findNumbers(speech);
        const only = numbers[0];
        if (!only || numbers.length > 1) return undefined;
        const start = speech.tokens[only.from]?.start ?? 0;
        const end = speech.tokens[only.to]?.end ?? quote.length;
        // In "a small one", the "one" is a pizza.
        if (/\bone$/i.test(quote)) return undefined;
        const minutes = /^\s*min(?:ute)?s?\b/i.test(quote.slice(end));
        const said = minutes ? [only.value, only.value / 60] : [only.value];
        if (!said.includes(value as number)) return undefined;
        const range = within(start, end);
        return overlaps(range) ? undefined : { value, at: range };
      }
      case 'date':
      case 'time': {
        const speech = listen(quote);
        const spans = field.type === 'date' ? findDates(speech, today) : findTimes(speech);
        const span = spans.at(-1);
        if (!span || (span.next && !isAhead(field))) return undefined;
        const range = within(
          speech.tokens[span.from]?.start ?? 0,
          speech.tokens[span.to]?.end ?? quote.length,
        );
        // The rules read "tomorrow" better than the model does.
        return overlaps(range) ? undefined : { value: span.value, at: range };
      }
      case 'boolean': {
        if (vague || value === NO.test(clause)) return undefined;
        return overlaps(at) ? undefined : { value, at };
      }
      case 'enum':
      case 'enum[]': {
        // "Worcester" is a name of its own, whichever of the options it reminds the model of.
        const name = at[1] > 0 && /^\p{Lu}[\p{L}\p{M}'’-]*$/u.test(quote);
        if (vague || name || NO.test(clause) || overlaps(at)) return undefined;
        return Array.isArray(value) && value.length === 0 ? undefined : { value, at };
      }
      case 'string[]': {
        const items = (value as string[]).filter((item) => {
          const found = findEvidence({ value: item, quote: item }, inputs);
          return found.grounded && count(item) <= LONGEST_NAME;
        });
        if (items.length === 0 || items.length < (value as string[]).length) return undefined;
        return NO.test(clause) || overlaps(at) ? undefined : { value: items, at };
      }
      case 'string': {
        const text = String(value);
        const own = rangeOf({ value: text, quote: text })[0];
        if (!own || overlaps(own)) return undefined;
        if (isProse(field)) return { value, at: own };
        // Names, places and codes, which have capitals where the language does. Anything else is a phrase that was left over.
        const said = input.text.slice(own[1], own[2]);
        const named = /\d/.test(said) || /(?:^|\s)\p{Lu}|\p{Lo}/u.test(said);
        if (!named || count(said) > LONGEST_NAME || NO.test(clause)) return undefined;
        return { value, at: own };
      }
      default:
        return undefined;
    }
  };

  const kept: Record<string, RawSuggestion> = {};
  // Notes come last: they are what's left when everything else has its words.
  const order = [...fields].sort((a, b) => Number(isProse(a)) - Number(isProse(b)));
  for (const field of order) {
    const raw = answers[field.path];
    if (known[field.path] || !raw) continue;
    const good = check(field, raw);
    if (!good) continue;
    const [id, start, end] = good.at;
    const text = inputs.find((input) => input.id === id)?.text ?? '';
    used.push(good.at);
    // "I know Python" says nothing against the skills that are there.
    const now = values[field.path];
    const value =
      Array.isArray(good.value) && Array.isArray(now)
        ? [...new Set([...now, ...good.value])]
        : good.value;
    kept[field.path] = { value, quote: text.slice(start, end), from: id };
  }
  return kept;
}
