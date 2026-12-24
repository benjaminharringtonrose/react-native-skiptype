import type { Field } from '../core/types';

export interface Token {
  /** Lowercase, without accents. */
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

/** A stretch of tokens, both ends included. */
export interface Span {
  readonly from: number;
  readonly to: number;
}

/** Options that turn up in any sentence, such as "OR" for Oregon. They need their label. */
export const isDistinct = (option: string): boolean =>
  !/^(?:yes|no|other|none|may|any|all|new|one|not|and|the|.{1,2})$/i.test(option);

const FILLER = new Set(
  'a an and by for in is of on or the to was were i me my you your are'.split(' '),
);
/** Too common to stand for a whole label such as "Safe to use" or "Get updates". */
const COMMON = new Set('use get send have want need receive go take over under up'.split(' '));

/** These say little about a longer label: "30 years old" isn't "Years of experience". */
const GENERIC = /^(?:years?|months?|work(?:s|ed|ing)?)$/;

/** "Service", "services" and "servicing" are one word. "Notes" and "not" aren't. */
export function stem(word: string): string {
  if (word.length < 4) return word;
  return word
    .replace(/tely$/, 'te') // "Work remotely"
    .replace(/ies$/, 'y')
    .replace(/(ss|x|zz|ch|sh)es$/, '$1')
    .replace(/([^s])s$/, '$1')
    .replace(/(.{3})(?:ed|ing)$/, '$1')
    .replace(/(.{5})e$/, '$1');
}

export function tokenize(text: string): Token[] {
  // An email address is one word, so that nothing is read from inside it.
  return [
    ...text.matchAll(
      /[^\s@]{1,64}@[^\s@]*[\p{L}\p{N}]|\d{1,3}(?:,\d{3})+(?!\d)(?:\.\d+)?|\d+(?:[.:]\d+)?|(?<![\d\p{L}])\.\d+|[\p{L}\p{M}]+(?:['’][\p{L}]+)?/gu,
    ),
  ].map((match) => ({
    text: match[0]
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace('’', "'"),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

/** Labels are written for reading: "Phone (optional)", "First name *". */
const spoken = (label: string): string => label.replace(/\([^()]{0,99}\)|\[[^[\]]{0,99}\]/g, ' ');

export const sequence = (text: string): string[] =>
  tokenize(spoken(text).replace(/[_-]/g, ' ')).map((token) => stem(token.text));

function keywords(field: Field): Set<string> {
  const name = field.path.split('.').pop() ?? '';
  return new Set([
    ...sequence(field.label),
    ...sequence(name.replace(/([a-z])([A-Z\d])/g, '$1 $2').replace(/_/g, ' ')),
  ]);
}

/** What was said, split up once for all fields. */
export interface Speech {
  readonly text: string;
  readonly tokens: readonly Token[];
  readonly stems: readonly string[];
}

export function listen(text: string): Speech {
  const tokens = tokenize(text);
  // "The name's Ann" mentions the name.
  return { text, tokens, stems: tokens.map((token) => stem(token.text.replace(/'s$/, ''))) };
}

/** The words between two tokens, with their punctuation. */
export const between = ({ text, tokens }: Speech, from: number, to: number): string =>
  text.slice(tokens[from]?.end ?? 0, tokens[to]?.start ?? text.length);

export const quote = ({ text, tokens }: Speech, { from, to }: Span): string =>
  text.slice(tokens[from]?.start, tokens[to]?.end);

export interface Mention extends Span {
  readonly field: Field;
}

/**
 * Where each field is talked about. Words that belong to several labels go to the label
 * that matches best, so "company name" isn't a mention of "name". If none does, as with
 * "weight" for "Start weight" and "End weight", it's nobody's.
 */
export function findMentions(speech: Speech, fields: readonly Field[]): Mention[] {
  const { stems, tokens } = speech;
  const runs: Array<Mention & { size: number; share: number }> = [];
  for (const field of fields) {
    const own = keywords(field);
    const counts = (index: number): boolean => {
      const word = tokens[index]?.text ?? '';
      return own.has(stems[index] ?? '') && !FILLER.has(word);
    };
    for (let index = 0; index < stems.length; index++) {
      if (!counts(index)) continue;
      let to = index;
      const seen = new Set([stems[index]]);
      for (let next = index + 1; next < stems.length; next++) {
        const word = stems[next] as string;
        if (/[.,;!?]\s/.test(between(speech, next - 1, next)) || seen.has(word)) break;
        if (own.has(word)) {
          seen.add(word);
          to = next;
        } else if (!FILLER.has(tokens[next]?.text ?? '')) break;
      }
      const words = tokens.slice(index, to + 1).map((token) => token.text);
      const last = runs.at(-1);
      // "The smoke detector doesn't work" has named it already.
      const named = last?.field === field && index - last.to < 4;
      const vague = !named && seen.size < own.size && words.every((word) => GENERIC.test(word));
      if (
        !vague &&
        !words.every((word) => COMMON.has(word) || FILLER.has(word) || /^\d/.test(word))
      ) {
        runs.push({ field, from: index, to, size: seen.size, share: seen.size / own.size });
      }
      index = to;
    }
  }
  return runs
    .filter((run) =>
      runs.every(
        (other) =>
          other.field === run.field ||
          other.to < run.from ||
          other.from > run.to ||
          other.size < run.size ||
          (other.size === run.size && other.share < run.share && run.share === 1),
      ),
    )
    .sort((a, b) => a.from - b.from);
}

/**
 * Give each value to the field it was said with. Both are in the order they were said, so
 * the best fit that keeps that order reads "2 guests 3 nights" and "guests 2 nights 3".
 */
export function align<S extends Span>(
  speech: Speech,
  mentions: readonly Mention[],
  values: readonly S[],
): Array<{ mention: Mention; value: S }> {
  const score = (mention: Mention, value: S): number => {
    const first = mention.to < value.from;
    if (!first && value.to >= mention.from) return 0;
    const [from, to] = first ? [mention.to, value.from] : [value.to, mention.from];
    if (to - from > 3) return 0;
    // "A medium one, price is twelve fifty": the price comes after.
    if (!first && AHEAD.test(speech.text.slice(speech.tokens[mention.to]?.end).slice(0, 24)))
      return 0;
    const gap = between(speech, from, to);
    // "Three hours. Pressure was 1.2" must not give a pressure of three.
    if (/[.;!?]\s/.test(gap)) return 0;
    // "In 1990 age is 34": what comes after "is" is the answer, even if something else is nearer.
    const linked = first && /^\s*(?:(?:is|was|are|were|about|around)\s+)+$/.test(gap);
    return (linked ? 13 : 10) - (to - from) - (gap.includes(',') ? 0.5 : 0) + (first ? 0.1 : 0);
  };

  const best: number[][] = Array.from({ length: mentions.length + 1 }, () =>
    new Array(values.length + 1).fill(0),
  );
  const at = (m: number, v: number): number => best[m]?.[v] ?? 0;
  for (let m = mentions.length - 1; m >= 0; m--) {
    for (let v = values.length - 1; v >= 0; v--) {
      const pair = score(mentions[m] as Mention, values[v] as S);
      (best[m] as number[])[v] = Math.max(
        at(m + 1, v),
        at(m, v + 1),
        pair && pair + at(m + 1, v + 1),
      );
    }
  }
  const pairs: Array<{ mention: Mention; value: S }> = [];
  let m = 0;
  let v = 0;
  while (m < mentions.length && v < values.length) {
    if (at(m, v) === at(m + 1, v)) m++;
    else if (at(m, v) === at(m, v + 1)) v++;
    else pairs.push({ mention: mentions[m++] as Mention, value: values[v++] as S });
  }
  return pairs;
}

const AHEAD =
  /^(?:'s|’s|\s+(?:is|was)|:)\s+[$£€]?(?:\d|(?:an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b)/i;
const NEGATION =
  /^(?:no|non|not|nope|never|without|neither|nor|none|except|excluding|hate|dislike|stop|cancel|unsubscribe|(?:do|did|was|is|are|were|does|would|has|have|had|wo|should)n't)$/;
const CLAUSE = /[.,;:!?]\s/;

/**
 * The "no" or "don't" that applies to these words, if there is one. It has to be in the same
 * clause: "I don't live here, send me the newsletter" is a yes.
 */
export function negation(speech: Speech, { from }: Span): number | undefined {
  const { tokens } = speech;
  for (let index = from - 1; index >= Math.max(0, from - 9); index--) {
    if (CLAUSE.test(between(speech, index, index + 1))) return undefined;
    const word = tokens[index]?.text ?? '';
    if (NEGATION.test(word)) return index;
    if (word === 'but' || word === 'please') return undefined;
    // "I don't smoke and I want ..." starts over. "Not the first and second" does not.
    const next = tokens[index + 1]?.text ?? '';
    if (
      word === 'and' &&
      /^(?:i|i'm|i'd|i'll|i've|we|we'll|my|it|it's|is|please|send|deliver|pay|give|add|yes|do|want)$/.test(
        next,
      )
    ) {
      return undefined;
    }
  }
  return undefined;
}
