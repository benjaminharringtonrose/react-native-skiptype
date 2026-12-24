import { declines } from '../core/blank';
import type { Field } from '../core/types';
import { findNumbers } from './numbers';
import { listen, type Mention, type Speech, sequence, stem, tokenize } from './words';

export interface Answer {
  readonly value: string;
  /** The words it came from, exactly as in the text. */
  readonly quote: string;
  /** Where in the text the answer ends. */
  readonly end: number;
  readonly sure: boolean;
}

/** Words that link a label to its value: "the city is Austin". */
const LINK =
  /^\s*(?:(?:(?:number|address|code|name|field)\s+)?(?:is|was|are|were|equals|called|named|says|reads|(?:should|will|would) be|it['’]s|:|=|-)[\s,]{1,8})+/i;
const HESITATION =
  /^(?:(?:uh+|um+|er+m?|hmm+|let me (?:see|think)|i think|actually|it['’]s)\b[\s,]*)+/i;
const TRAILING =
  /[\s,]{1,8}(?:uh+|um+|er+m?|hmm+|please|thanks|thank you|okay|ok|i think|actually)$/i;
/** "Tom, no, Tim": only the last one counts. A plain "no" needs commas, as in "No Frills". */
const CORRECTION =
  /(?:[\s,]{1,8}(?:sorry|i mean|scratch that|make that|no,? (?:sorry|wait|actually|i mean|make that))|,\s*(?:no|wait|actually|or rather)(?=,))(?:[\s,]{1,8}(?:no|sorry|wait|i mean|actually|make that|not \p{L}+|it['’]s|it (?:is|was)|that['’]s))*[\s,]{1,8}(?!(?:about|for|if|to|i|can|could|what|the|we|you|hang|hold)\b)/giu;
const SPELLED =
  /[\s,]{1,8}(?:(?:and )?(?:that['’]s|it['’]s)\s+)?(?:(?:spelled|spelt)[\s,:]{1,8})?((?:\p{L}[\s.,-]{1,8}){2,}\p{L})(?=[\s.,;!?]{0,8}$)/iu;

/** Fields whose answers have commas and several sentences' worth of words. */
const LONG =
  /\b(?:address|street|notes?|details?|description|comments?|message|about|bio|reason|summary|feedback|requests?|instructions?)\b/i;
const ADDRESS = /\b(?:address|street)\b/i;
const PHONE = /\b(?:phone|mobile|cell|telephone|fax)\b/i;
const CODE =
  /\b(?:zip|postal|post ?code|postcode|pin|code|number|coupon|plate|passport|serial|reference)\b/i;

const names = (field: Field): string => `${field.label} ${field.path.replace(/([A-Z])/g, ' $1')}`;
const matches = (field: Field, kind: RegExp): boolean => kind.test(names(field));

/** Notes can mention anything, so what's in them may still be meant for other fields. */
export const isProse = (field: Field): boolean => matches(field, LONG) && !matches(field, ADDRESS);

export const asksForEmail = (field: Field): boolean =>
  field.type === 'string' &&
  (field.format === 'email' || /\be-?mail(?: address)?$/i.test(field.label));

/** Cut at the end of the sentence, but not after "St." in "St. Louis". */
function sentence(text: string, address: boolean): string {
  for (const match of text.matchAll(/[.;!?](?=\s|$)/g)) {
    const before = text.slice(0, match.index);
    const word = /[\p{L}\p{M}]+$/u.exec(before.slice(-40))?.[0] ?? '';
    const more = match[0] === '.' && match.index + 1 < text.trimEnd().length;
    const first = word.length === before.trim().length;
    const short =
      /^(?:dr|mr|mrs|ms|prof|\p{Lu})$/iu.test(word) && (word.length > 1 || /\p{Lu}/u.test(word));
    if (more && (short || (first && /^(?:st|ft|mt)$/i.test(word)))) continue;
    if (more && address && /^(?:st|ave|rd|blvd|ln|dr|apt|ste|no)$/i.test(word)) continue;
    return before.replace(/[.;!?]{1,8}$/, '');
  }
  return text;
}

/** Digits said one by one, "oh" for zero and "double five" included. */
function spokenDigits(text: string): { value: string; end: number; words: boolean } | null {
  const tokens = tokenize(text);
  const speech: Speech = { text, tokens, stems: [] };
  let value = '';
  let end = 0;
  /** Where the last word ended, also when it was "double". */
  let last = 0;
  let times = 1;
  let words = false;
  for (const [index, token] of tokens.entries()) {
    const gap = text.slice(last, token.start);
    last = token.end;
    if (index > 0 && !/^[\s().,+-]*$/.test(gap)) break;
    // After a comma, a new number may be the next answer.
    if (gap.includes(',') && value.replace(/\D/g, '').length >= 7) break;
    const digit = /^\d+$/.test(token.text)
      ? token.text
      : ({ oh: '0', o: '0' }[token.text] ??
        listOfDigits.get(token.text) ??
        (token.text === 'plus' && !value ? '+' : undefined));
    if (digit === undefined) {
      const repeat = { double: 2, triple: 3 }[token.text];
      if (!repeat) {
        // "Nine hundred" and "twenty" can be written in more than one way.
        const rest = findNumbers({ ...speech, tokens: tokens.slice(index) });
        const scale = /^(?:hundred|thousand)$/.test(token.text);
        if (words && (scale || (rest[0]?.from === 0 && !/[.;]/.test(gap)))) return null;
        break;
      }
      times = repeat;
      words = true;
      continue;
    }
    if (!/^\d/.test(token.text)) words = true;
    value += digit.repeat(times);
    times = 1;
    end = token.end;
  }
  return /\d/.test(value) ? { value, end, words } : null;
}
const listOfDigits = new Map(
  'zero one two three four five six seven eight nine'
    .split(' ')
    .map((word, value) => [word, String(value)] as const),
);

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
  prose = false,
): { value: string; sure: boolean } {
  const tokens = tokenize(clause);
  const stems = tokens.map((token) => stem(token.text.replace(/'s$/, '')));
  const at = (words: readonly string[], index: number) =>
    words.length > 0 && words.every((word, n) => stems[index + n] === word);
  const cut = (index: number) => {
    let last = index - 1;
    while (
      last >= 0 &&
      /^(?:and|the|for|with|no|not|my|our|but|also)$/.test(tokens[last]?.text ?? '')
    ) {
      last--;
    }
    return clause.slice(0, tokens[last]?.end ?? 0).trim();
  };

  const known = others.map((field) => ({
    field,
    label: sequence(field.label),
    options: punctuated
      ? []
      : (field.options ?? []).flatMap((o) => [sequence(o), sequence(field.optionLabels?.[o] ?? o)]),
  }));

  const dated = others.some((field) => field.type === 'date');
  for (let index = 1; index < tokens.length; index++) {
    if (
      !punctuated &&
      /^(?:i|i'm|i've|i'd|my|let's|leave|skip|add|remove)$/.test(tokens[index]?.text ?? '')
    ) {
      return { value: cut(index), sure: false };
    }
    if (
      !punctuated &&
      dated &&
      /^(?:today|tonight|tomorrow|yesterday)$/.test(tokens[index]?.text ?? '')
    ) {
      return { value: cut(index), sure: false };
    }
    for (const { field, label, options } of known) {
      if (at(label, index)) {
        const next = index + label.length;
        const rest = clause.slice(tokens[next - 1]?.end);
        const following = listen(clause.slice(tokens[next]?.start ?? clause.length).slice(0, 80));
        const follows =
          field.type === 'boolean' ||
          LINK.test(rest) ||
          findNumbers(following)[0]?.from === 0 ||
          tokens[next]?.text.includes('@');
        if (follows) return { value: cut(index), sure: true };
        // "Lee for 4 guests", but not "iPhone 17 quantity is 1".
        const amount = field.type === 'number' || field.type === 'integer';
        const count = listen(tokens[index - 1]?.text ?? '');
        if (amount && !prose && index > 1 && findNumbers(count).length > 0) {
          return { value: cut(index - 1), sure: true };
        }
      }
      if (options.some((option) => at(option, index))) {
        return { value: cut(index), sure: false };
      }
    }
  }
  return { value: clause, sure: true };
}

/** "Smith" and "S M Y T H" make "Smyth", with capitals like the word they replace. */
function spell(answer: string, letters: string): string {
  const joined = letters.replace(/[^\p{L}]/gu, '').toLowerCase();
  const capital = /^\p{Lu}/u.test(answer);
  const word = capital ? joined.charAt(0).toUpperCase() + joined.slice(1) : joined;
  const parts = answer.split(/\s+/);
  const same = (part: string) => part.charAt(0).toLowerCase() === joined.charAt(0);
  const index = parts.length > 1 ? parts.findLastIndex(same) : 0;
  parts[index < 0 ? parts.length - 1 : index] = word;
  return parts.join(' ');
}

/** What comes after "the city is", or `undefined` when that isn't an answer. */
export function readAnswer(
  speech: Speech,
  { field, from, to }: Mention,
  fields: readonly Field[],
): Answer | undefined {
  const { text, tokens } = speech;
  const label = tokens[to];
  if (!label) return undefined;
  const rest = text.slice(label.end);
  const before = text.slice(0, tokens[from]?.start).slice(-40);
  const change = /\b(?:change|set|update|switch|correct)\s+(?:(?:the|my)\s+)?$/i.test(before);
  const link =
    LINK.exec(rest)?.[0] ??
    (change ? /^\s+to\s+/i.exec(rest)?.[0] : undefined) ??
    (label.text.endsWith("'s") ? /^\s*/.exec(rest)?.[0] : null);
  if (link === null || link === undefined) {
    // "Phone 555 010 0199" needs no "is".
    if (field.type !== 'string' || !matches(field, PHONE)) return undefined;
    const digits = spokenDigits(rest.slice(0, 120));
    const gap = /^[\s(+]*/.exec(rest)?.[0].replace(/[(+]/g, '').length ?? 0;
    if (!digits || digits.value.replace(/\D/g, '').length < 7) return undefined;
    const said = rest.slice(gap, digits.end);
    return {
      value: digits.words ? digits.value : said,
      quote: said,
      end: label.end + digits.end,
      sure: true,
    };
  }

  let start = label.end + link.length;
  let tail = text.slice(start);
  const skip = (length: number) => {
    start += length;
    tail = tail.slice(length);
  };
  skip(HESITATION.exec(tail)?.[0].length ?? 0);
  const answer = (value: string, length: number, sure = true): Answer | undefined =>
    value ? { value, quote: tail.slice(0, length), end: start + length, sure } : undefined;

  const long = matches(field, LONG);
  if (matches(field, PHONE)) skip(/^(?:the )?area code\s+/i.exec(tail)?.[0].length ?? 0);
  if (!long && (matches(field, PHONE) || matches(field, CODE))) {
    const digits = spokenDigits(tail.slice(0, 120));
    if (digits?.words) return answer(digits.value, digits.end);
    if (digits && matches(field, PHONE)) {
      const said = tail.slice(0, digits.end);
      return answer(said.replace(/,\s*/g, ' '), digits.end);
    }
    const first = tokenize(tail.slice(0, 40))[0]?.text ?? '';
    if (!digits && (listOfDigits.has(first) || /^(?:plus|double|triple)$/.test(first)))
      return undefined;
  }

  tail = sentence(tail, matches(field, ADDRESS));
  if (declines(tail)) return undefined;
  const others = fields.filter((other) => other !== field);
  const punctuated = /[.,;!?](?:\s|$)/.test(text);
  if (!long) {
    // Look for corrections only up to where the next field starts.
    const own = endOfAnswer(tail, others, true).value;
    const spelled = SPELLED.exec(own);
    if (spelled?.[1] && spelled.index > 0) {
      const before = own.slice(0, spelled.index).split(/[,;]\s/)[0] ?? '';
      return answer(spell(before, spelled[1]), own.length);
    }
    const correction = [...own.matchAll(CORRECTION)].at(-1);
    if (correction) {
      skip(correction.index + correction[0].length);
      skip(/^(?:not [^,]*,\s*)?(?:(?:it['’]s|it (?:is|was))\s+)?/i.exec(tail)?.[0].length ?? 0);
    }
    if (field.type === 'string') {
      const end = /,\s|\s{1,8}and\s{1,8}(?:the|my|i|i['’]\p{L}+|we)\s/iu.exec(tail);
      if (end) tail = tail.slice(0, end.index);
    }
  }
  if (/^(?:not|no longer)\s/i.test(tail) && !long) return undefined;

  const { value, sure } = endOfAnswer(tail, others, punctuated || long, long);
  let said = value;
  while (TRAILING.test(said)) said = said.replace(TRAILING, '');
  said = said.replace(/[\s,]{1,8}$/, '');
  // "The same as billing" isn't an address.
  if (declines(said) || (!isProse(field) && /^(?:the )?same as\b/i.test(said))) return undefined;
  // "S A V E 2 0"
  const letters = /^(?:(?:\p{L}|\d+)[ -]){2,40}(?:\p{L}|\d+)$/u.test(said) && /\p{L}/u.test(said);
  const code = letters && matches(field, CODE) ? said.replace(/ /g, '') : said;
  return answer(code, said.length, sure);
}
