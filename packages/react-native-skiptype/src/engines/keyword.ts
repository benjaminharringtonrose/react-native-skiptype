import { leavesBlank } from '../core/blank';
import type { Engine, Field, RawSuggestion } from '../core/types';

interface Token {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

const NUMBERS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};
const NEGATIONS = new Set([
  'no',
  'not',
  'without',
  "didn't",
  "wasn't",
  "isn't",
  "doesn't",
  'never',
]);
const FILLER = new Set([
  'a',
  'an',
  'and',
  'by',
  'for',
  'in',
  'is',
  'of',
  'on',
  'or',
  'the',
  'to',
  'was',
  'were',
]);
/** Words that link a label to its value: "the city is Austin". */
const LINK = /^\s*(?:(?:is|was|are|were|equals|called|named|says|reads|:|=|-)\s*)+/i;

const stem = (word: string): string =>
  word.length > 3 ? word.replace(/(?:ies|es|s|ed|ing)$/, '') : word;

function tokenize(text: string): Token[] {
  // An email address is one word, so that nothing is read from inside it.
  return [
    ...text.matchAll(
      /[^\s@]{1,64}@[^\s@]*[\p{L}\p{N}]|\d+(?:[.:]\d+)?|[\p{L}\p{M}]+(?:['’][\p{L}]+)?/gu,
    ),
  ].map((match) => ({
    text: match[0].toLowerCase().replace('’', "'"),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

function keywords(field: Field): Set<string> {
  const source = `${field.label} ${field.path
    .split('.')
    .pop()
    ?.replace(/([a-z])([A-Z])/g, '$1 $2')}`;
  return new Set(
    tokenize(source.replace(/_/g, ' '))
      .filter((token) => !FILLER.has(token.text))
      .map((token) => stem(token.text)),
  );
}

interface NumberSpan {
  readonly value: number;
  readonly from: number;
  readonly to: number;
}

/** Digits and simple spoken numbers: "2.5", "twenty one", "two and a half". */
function numberAt(tokens: readonly Token[], index: number): NumberSpan | null {
  const first = tokens[index]?.text ?? '';
  let value = /^\d+(\.\d+)?$/.test(first) ? Number(first) : NUMBERS[first];
  if (value === undefined) return null;
  let to = index;
  const next = NUMBERS[tokens[to + 1]?.text ?? ''];
  if (value >= 20 && value % 10 === 0 && next !== undefined && next > 0 && next < 10) {
    value += next;
    to += 1;
  }
  const [and, a, half] = [1, 2, 3].map((offset) => tokens[to + offset]?.text);
  if (and === 'and' && a === 'a' && half === 'half') {
    value += 0.5;
    to += 3;
  }
  return { value, from: index, to };
}

function findDate(text: string, today: string): { value: string; quote: string } | null {
  const iso = /\b\d{4}-\d{2}-\d{2}\b/.exec(text);
  if (iso) return { value: iso[0], quote: iso[0] };
  const relative = /\b(today|tomorrow|yesterday)\b/i.exec(text);
  if (!relative) return null;
  const word = relative[0].toLowerCase();
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + (word === 'tomorrow' ? 1 : word === 'yesterday' ? -1 : 0));
  return { value: date.toISOString().slice(0, 10), quote: relative[0] };
}

function findTime(text: string): { value: string; quote: string } | null {
  const match = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b([01]?\d|2[0-3]):([0-5]\d)\b/i.exec(text);
  if (!match) return null;
  let hour = Number(match[1] ?? match[4]);
  if (match[3]) hour = (hour % 12) + (match[3].toLowerCase() === 'pm' ? 12 : 0);
  return {
    value: `${String(hour).padStart(2, '0')}:${match[2] ?? match[5] ?? '00'}`,
    quote: match[0],
  };
}

const asksForEmail = (field: Field): boolean =>
  field.type === 'string' && /\be-?mail(?: address)?$/i.test(field.label);

const sequence = (text: string): string[] =>
  tokenize(text.replace(/[_-]/g, ' ')).map((token) => stem(token.text));

/**
 * Many recognizers write no punctuation, so "the name is Ann the city is Austin" has
 * no end of clause. The next field's label ends the answer just as well. So does an option,
 * or a new sentence, as in "the city is Austin I like music", but those words can be part
 * of a name too. So that is a guess, and only made without punctuation.
 */
function endOfAnswer(
  clause: string,
  others: readonly Field[],
  punctuated: boolean,
): { value: string; sure: boolean } {
  const tokens = tokenize(clause);
  const stems = tokens.map((token) => stem(token.text));
  const at = (words: readonly string[], index: number) =>
    words.length > 0 && words.every((word, n) => stems[index + n] === word);
  const cut = (index: number) => {
    let last = index - 1;
    while (last >= 0 && /^(?:and|the|with|no|not)$/i.test(tokens[last]?.text ?? '')) last--;
    return clause.slice(0, tokens[last]?.end ?? 0).trim();
  };

  for (let index = 1; index < tokens.length; index++) {
    if (!punctuated && /^(?:i|i'm|i've|i'd|my|let's|leave|skip)$/.test(tokens[index]?.text ?? '')) {
      return { value: cut(index), sure: false };
    }
    for (const field of others) {
      const label = sequence(field.label);
      if (at(label, index)) {
        const rest = clause.slice(tokens[index + label.length - 1]?.end);
        const follows =
          field.type === 'boolean' ||
          LINK.test(rest) ||
          numberAt(tokens, index + label.length) ||
          tokens[index + label.length]?.text.includes('@');
        if (follows) return { value: cut(index), sure: true };
      }
      const options = (field.options ?? []).flatMap((o) => [o, field.optionLabels?.[o] ?? o]);
      if (!punctuated && options.some((option) => at(sequence(option), index))) {
        return { value: cut(index), sure: false };
      }
    }
  }
  return { value: clause, sure: true };
}

/**
 * Matches options, numbers, dates and "label is value" phrases with plain rules.
 *
 * It is instant, free, works offline and needs no model. It also understands far
 * less than one: English only, and no paraphrasing. Use it for demos,
 * tests, or as the last step of `createFallbackEngine`.
 */
export function createKeywordEngine(): Engine {
  return {
    name: 'keyword',
    speculative: true,

    async extract({ fields, inputs, today }) {
      const words = new Map(fields.map((field) => [field.path, keywords(field)]));
      const found: Record<string, RawSuggestion> = {};
      const count = (type: Field['type']) => fields.filter((field) => field.type === type).length;

      for (const input of inputs) {
        const { text, id } = input;
        const tokens = tokenize(text);
        const stems = tokens.map((token) => stem(token.text));
        const quote = (from: number, to: number) =>
          text.slice(tokens[from]?.start, tokens[to]?.end);
        const add = (field: Field, value: unknown, source: string, sure = true) => {
          found[field.path] = { value, quote: source, from: id, ...(!sure && { sure }) };
        };

        for (const field of fields) {
          if (leavesBlank(text, field.label)) {
            delete found[field.path];
            continue;
          }
          const own = words.get(field.path) as Set<string>;
          const mentions = stems.flatMap((word, index) => (own.has(word) ? [index] : []));

          switch (field.type) {
            case 'enum':
            case 'enum[]': {
              const hits = (field.options ?? []).flatMap((option) => {
                const spoken = [option, field.optionLabels?.[option] ?? option];
                for (const phrase of spoken) {
                  const wanted = tokenize(phrase.replace(/[_-]/g, ' ')).map((t) => stem(t.text));
                  if (wanted.length === 0) continue;
                  const at = stems.findIndex((_, i) => wanted.every((w, n) => stems[i + n] === w));
                  if (at >= 0) return [{ option, at, to: at + wanted.length - 1 }];
                }
                return [];
              });
              const last = hits.sort((a, b) => a.at - b.at).at(-1);
              if (!last) break;
              if (field.type === 'enum') add(field, last.option, quote(last.at, last.to));
              else {
                add(
                  field,
                  hits.map((hit) => hit.option),
                  quote(hits[0]?.at as number, last.to),
                );
              }
              break;
            }

            case 'number':
            case 'integer': {
              let best: { span: NumberSpan; mention: number; distance: number } | undefined;
              for (let index = 0; index < tokens.length; index++) {
                const span = numberAt(tokens, index);
                if (!span) continue;
                for (const mention of mentions) {
                  // "Three hours. Pressure was 1.2" must not give a pressure of three.
                  if (
                    /[.;!?]\s/.test(quote(Math.min(mention, index), Math.max(mention, span.to)))
                  ) {
                    continue;
                  }
                  const distance = mention < index ? index - mention : mention - span.to;
                  if (distance <= 3 && distance <= (best?.distance ?? 3)) {
                    best = { span, mention, distance };
                  }
                }
                index = span.to;
              }
              if (best) {
                const { span, mention } = best;
                add(
                  field,
                  span.value,
                  quote(Math.min(span.from, mention), Math.max(span.to, mention)),
                );
              }
              break;
            }

            case 'boolean': {
              const last = mentions.at(-1);
              if (last === undefined) break;
              // Take in the whole label: "safe to use", not just "use".
              let at = last;
              for (const mention of [...mentions].reverse()) if (at - mention <= 2) at = mention;
              const from = Math.max(0, at - 3);
              const no = tokens.findIndex((t, i) => i >= from && i < at && NEGATIONS.has(t.text));
              add(field, no < 0, quote(no < 0 ? at : no, last));
              break;
            }

            case 'date': {
              const date = findDate(text, today);
              if (date && (mentions.length > 0 || count('date') === 1)) {
                add(field, date.value, date.quote);
              }
              break;
            }

            case 'time': {
              const time = findTime(text);
              if (time && (mentions.length > 0 || count('time') === 1)) {
                add(field, time.value, time.quote);
              }
              break;
            }

            case 'string':
            case 'string[]': {
              // An address can only be the answer to the one field that asks for it.
              const address = tokens.findLastIndex((token) => token.text.includes('@'));
              if (address >= 0 && asksForEmail(field) && fields.filter(asksForEmail).length === 1) {
                const said = quote(address, address);
                add(field, said, said);
                break;
              }
              const label = tokenize(field.label).map((token) => stem(token.text));
              const at = stems.findLastIndex((_, i) => label.every((w, n) => stems[i + n] === w));
              if (at < 0) break;
              const start = tokens[at + label.length - 1]?.end as number;
              const rest = text.slice(start);
              const link = LINK.exec(rest);
              if (!link) break;
              // Stop at the end of the clause, but not at the point in "2.5".
              const clause = rest
                .slice(link[0].length)
                .split(
                  field.type === 'string[]' ? /[.;!?](?:\s|$)/ : /[.,;!?](?:\s|$)|\s+and\s+the\s/,
                )[0]
                ?.trim();
              if (!clause) break;
              const others = fields.filter((other) => other !== field);
              const end = endOfAnswer(clause, others, /[.,;!?](?:\s|$)/.test(text));
              if (!end.value) break;
              const value =
                field.type === 'string[]'
                  ? end.value
                      .split(/,|\sand\s/)
                      .map((item) => item.trim())
                      .filter(Boolean)
                  : end.value;
              add(field, value, end.value, end.sure);
              break;
            }
          }
        }
      }
      return found;
    },
  };
}
