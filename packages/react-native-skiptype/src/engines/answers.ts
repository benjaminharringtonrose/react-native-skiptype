import { declines } from '../core/blank';
import type { Field } from '../core/types';
import { findDates, findTimes } from './dates';
import { findNumbers } from './numbers';
import { isDistinct, listen, type Mention, type Speech, sequence, stem, tokenize } from './words';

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
  /(?:[\s,]{1,8}(?:sorry|i mean|scratch that|make (?:that|it)|no,? (?:sorry|wait|actually|i mean|make that))|,\s*(?:no|wait|actually|or rather)(?=,))(?:[\s,]{1,8}(?:no|sorry|wait|i mean|actually|make (?:that|it)|not \p{L}+|it['’]s|it (?:is|was)|that['’]s))*[\s,]{1,8}(?!(?:about|for|if|to|i|can|could|what|the|we|you|hang|hold)\b)/giu;
/** The full stop in "Rome. Actually, make that Milan". A plain "No" may start something else. */
const CONTINUED =
  /[.;](?=\s(?:(?:actually|sorry|wait|no|oh)[\s,]{1,3}){0,3}(?:i mean|scratch that|make (?:that|it))\b)/gi;
const SPELLED =
  /[\s,]{1,8}(?:(?:and )?(?:that['’]s|it['’]s)\s+)?(?:(?:spelled|spelt)[\s,:]{1,8})?((?:\p{L}[\s.,-]{1,8}){2,}\p{L})(?=[\s.,;!?]{0,8}$)/iu;

/** Fields whose answers have commas and several sentences' worth of words. */
const LONG =
  /\b(?:address|street|notes?|details?|description|comments?|message|about|bio|reason|summary|feedback|requests?|instructions?)\b/i;
const ADDRESS = /\b(?:address|street)\b/i;
/** Where something else starts: "Tom, …", "Tom and my …", "Tom and send me …". */
const NEXT =
  /,\s|\s{1,8}and\s{1,8}(?:the|my|i|i['’]\p{L}{1,3}|we|we['’]\p{L}{1,3}|please|send|deliver|do|don['’]t|no|yes|not|it['’]?s|also|then|add|remove|put|pay|make|set|change|leave|keep|skip)\s/iu;
const PHONE = /\b(?:phone|mobile|cell|telephone|fax)\b/i;
const CODE =
  /\b(?:zip|postal|post ?code|postcode|pin|code|number|coupon|plate|passport|serial|reference)\b/i;

/** Without the groups it's in: the city in `address.city` isn't an address. */
const names = (field: Field): string =>
  `${field.label} ${field.path.replace(/^.*\./, '').replace(/([A-Z])/g, ' $1')}`;
/** "Home address city" is a city, when there are two of them. */
const PART = /\b(?:city|town|state|province|county|country|zip|post ?code|code|name)$/i;
const matches = (field: Field, kind: RegExp): boolean =>
  kind.test(names(field)) && !((kind === LONG || kind === ADDRESS) && PART.test(field.label));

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
      /^(?:and|an?|the|for|with|no|not|my|our|but|also|please)$/.test(tokens[last]?.text ?? '')
    ) {
      last--;
    }
    return clause.slice(0, tokens[last]?.end ?? 0).trim();
  };

  const capital = (index: number) => /^\p{Lu}/u.test(clause.slice(tokens[index]?.start));
  const known = others.map((field) => ({
    field,
    label: sequence(field.label),
    // "A" is also a blood type, but not in "a cough and a fever".
    choices: (field.options ?? [])
      .filter(isDistinct)
      .flatMap((option) => [sequence(option), sequence(field.optionLabels?.[option] ?? option)]),
  }));

  // "Lee at half past two", when the form asks for a time.
  const speech = listen(clause);
  const asks = (type: Field['type']) => !prose && others.some((field) => field.type === type);
  const moments = [
    ...(asks('date') ? findDates(speech, '2000-01-01') : []),
    ...(asks('time') ? findTimes(speech) : []),
  ].map(({ from }) => from);
  for (let index = 1; index < tokens.length; index++) {
    if (
      !punctuated &&
      /^(?:i|i'm|i've|i'd|i'll|we|we'll|my|let's|leave|skip|add|remove|send|please|don't|pay|deliver)$/.test(
        tokens[index]?.text ?? '',
      )
    ) {
      return { value: cut(index), sure: false };
    }
    if (moments.some((from) => from === index)) {
      const lead = /^(?:at|on|by|for|from)$/.test(tokens[index - 1]?.text ?? '');
      return { value: cut(lead && index > 1 ? index - 1 : index), sure: false };
    }
    for (const { field, label, choices } of known) {
      if (at(label, index)) {
        const next = index + label.length;
        const rest = clause.slice(tokens[next - 1]?.end);
        const following = listen(clause.slice(tokens[next]?.start ?? clause.length).slice(0, 80));
        const follows =
          field.type === 'boolean' ||
          LINK.test(rest) ||
          // "Last name's Lee", "last name Lee", "colors green"
          tokens[next - 1]?.text.endsWith("'s") ||
          (field.type === 'string' && label.length > 1 && next < tokens.length && !prose) ||
          choices.some((option) => at(option, next)) ||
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
      // The color in "a blue shirt" isn't the end of it.
      const bare = index === 1 && /^(?:an?|the)$/.test(tokens[0]?.text ?? '');
      // "Big Go Meetup" is one name.
      const name = capital(index) && capital(index - 1);
      if (!punctuated && !bare && !name && choices.some((option) => at(option, index))) {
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

/**
 * "First name Ann last name Lee", as people fill in a form out loud. A label of one word is
 * too common for this: "city council". So is a label on its own: "my last name changed".
 */
function readBare(
  { text, tokens }: Speech,
  { field, from, to }: Mention,
  fields: readonly Field[],
): Answer | undefined {
  const several = (other: Field) => other.type === 'string' && sequence(other.label).length > 1;
  if (!several(field) || matches(field, LONG)) return undefined;
  const stems = tokens.map((token) => stem(token.text));
  const pair = fields.some((other) => {
    const label = sequence(other.label);
    return (
      other !== field &&
      several(other) &&
      stems.some((_, index) => label.every((word, n) => stems[index + n] === word))
    );
  });
  const before = text.slice(0, tokens[from]?.start).slice(-20);
  if (!pair && !/(?:^|[.,;!?]\s)$/.test(before)) return undefined;

  const start = tokens[to + 1]?.start;
  if (start === undefined || !/^\s+$/.test(text.slice(tokens[to]?.end, start))) return undefined;
  const others = fields.filter((other) => other !== field);
  const clause = sentence(text.slice(start), false);
  const [part = ''] = clause.split(NEXT);
  if (
    others.some((other) => sequence(other.label).every((word, n) => stems[to + 1 + n] === word))
  ) {
    return undefined;
  }
  const { value } = endOfAnswer(part, others, false);
  const words = value.split(/\s+/);
  if (words.length > 3 || !value || declines(value)) return undefined;
  if (
    /^(?:is|was|are|and|or|but|not|no|field|for|of|to|in|on|at|the|a|i|my|with|has|please|sorry|should|goes|comes)$|n['’]t$|[a-z]{2}ed$/.test(
      words[0] ?? '',
    )
  ) {
    return undefined;
  }
  return { value, quote: value, end: start + value.length, sure: false };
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
    if (field.type !== 'string') return undefined;
    // "Phone 555 010 0199" needs no "is".
    if (!matches(field, PHONE)) return readBare(speech, { field, from, to }, fields);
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

  if (!long) tail = tail.replace(CONTINUED, ',');
  tail = sentence(tail, matches(field, ADDRESS));
  if (declines(tail)) return undefined;
  const others = fields.filter((other) => other !== field);
  // "St. Louis" and "March 9, 2026" have some even when the recognizer adds none.
  const punctuated = /[.,;!?](?:\s|$)/.test(
    text.replace(/\b(?:st|mt|ft|dr|mrs?|ms)\.|(?<=\d),(?= \d{4})/gi, ''),
  );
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
      const end = NEXT.exec(tail);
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
