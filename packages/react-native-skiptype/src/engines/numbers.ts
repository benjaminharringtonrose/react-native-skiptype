import { between, type Span, type Speech } from './words';

export interface NumberSpan extends Span {
  readonly value: number;
}

const list = (words: string): string[] => words.split(' ');
const UNITS = list('zero one two three four five six seven eight nine');
const TEENS = list(
  'ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen',
);
const TENS = list('twenty thirty forty fifty sixty seventy eighty ninety');
const WORDS = new Map([
  ...[...UNITS, ...TEENS].map((word, value) => [word, value] as const),
  ...TENS.map((word, index) => [word, (index + 2) * 10] as const),
]);
const SCALES = new Map([
  ['thousand', 1e3],
  ['million', 1e6],
  ['billion', 1e9],
]);
export const CORRECTION: RegExp = /^(?:no|sorry|wait|mean|actually|rather|scratch)$/;
/** Words that can stand between a mistake and its correction. */
export const BETWEEN: RegExp =
  /^(?:dollars?|bucks|euros?|pounds?|years?|percent|no|sorry|wait|i|mean|actually|rather|scratch|that|it's|it|is|was|make|not)$/;
/** Larger and smaller units that are said together: "5 foot 11", "2 hours and 30 minutes". */
const PAIRS: ReadonlyArray<readonly [RegExp, RegExp]> = [
  [/^(?:foot|feet|ft)$/, /./],
  [/^stone$/, /./],
  [/^(?:hours?|hrs?)$/, /^(?:minutes?|mins?)$/],
  [/^(?:pounds?|lbs?)$/, /^(?:ounces?|oz)$/],
  [/^years?$/, /^months?$/],
];

/**
 * Every number in the text, in digits or words. A number that could be read in two ways,
 * such as "ten to twelve", "one fifty" or "5 foot 11", is left out.
 */
export function findNumbers(speech: Speech): NumberSpan[] {
  const { text, tokens } = speech;
  const word = (index: number): string => tokens[index]?.text ?? '';
  const digits = (index: number): number | undefined =>
    /^(?:[\d,]+(?:\.\d+)?|\.\d+)$/.test(word(index))
      ? Number(word(index).replace(/,/g, ''))
      : undefined;
  /** Nothing but a space or a hyphen before this token. */
  const joined = (index: number): boolean => /^[\s-]*$/.test(between(speech, index - 1, index));

  const read = (from: number): (NumberSpan & { simple: boolean }) | null => {
    let index = from;
    if (/^an?$/.test(word(index)) && /^(?:dozen|hundred|thousand|million)$/.test(word(index + 1))) {
      index++;
    }
    const article = index > from;
    let total = 0;
    let group: number | undefined = article ? 1 : (digits(index) ?? WORDS.get(word(index)));
    if (group === undefined) return null;
    if (!article) index++;
    let previous = article ? '' : word(index - 1);
    let simple = true;

    for (; joined(index); index++) {
      const next = word(index);
      const value: number | undefined = WORDS.get(next);
      if (next === 'hundred' && group > 0 && group < 100) {
        group *= 100;
      } else if (next === 'dozen') {
        group *= 12;
      } else if (SCALES.has(next) || (next === 'k' && digits(index - 1) !== undefined)) {
        total += group * (SCALES.get(next) ?? 1000);
        group = 0;
      } else if (
        value !== undefined &&
        ((TENS.includes(previous) && value > 0 && value < 10) ||
          /^(?:hundred|thousand|million|billion|and)$/.test(previous))
      ) {
        group += value;
        if (!TENS.includes(previous)) simple = false;
        previous = next;
        continue;
      } else if (next === 'and' && /^(?:hundred|thousand)$/.test(previous)) {
        const after = WORDS.get(word(index + 1));
        if (!after) break;
      } else break;
      simple = false;
      previous = next;
    }
    let result = total + group;

    if (word(index) === 'point' && joined(index)) {
      let decimals = '';
      let next = index + 1;
      for (; joined(next); next++) {
        const said = /^\d+$/.test(word(next)) ? word(next) : UNITS.indexOf(word(next));
        if (said === -1) break;
        decimals += said;
      }
      if (decimals) {
        result = Number(`${result}.${decimals}`);
        index = next;
        simple = false;
      }
    }
    if (word(index) === 'and' && word(index + 1) === 'a') {
      const part = { half: 0.5, quarter: 0.25 }[word(index + 2)];
      if (part) {
        result += part;
        index += 3;
        const scale = joined(index) && SCALES.get(word(index));
        if (scale) {
          result *= scale;
          index++;
        }
        simple = false;
      }
    }
    return { value: result, from, to: index - 1, simple };
  };

  const found: Array<NumberSpan & { clear: boolean }> = [];
  for (let index = 0; index < tokens.length; index++) {
    // "An hour and a half" is one and a half hours.
    const half = [1, 2, 3, 4].map((offset) => word(index + offset)).join(' ');
    if (/^(?:an?|one)$/.test(word(index)) && /^\S+ and a half$/.test(half)) {
      found.push({ value: 1.5, from: index, to: index + 4, clear: true });
      index += 4;
      continue;
    }
    const first = read(index);
    if (!first) {
      // "9:30" is a time.
      continue;
    }
    let { value, from, to } = first;
    let clear = true;

    // "Nineteen ninety", "twenty oh four": only for years people really say like that.
    const rest = joined(to + 1) ? (word(to + 1) === 'oh' ? read(to + 2) : read(to + 1)) : null;
    if (rest) {
      const small = word(to + 1) === 'oh' ? rest.value < 10 : rest.value > 9 && rest.value < 100;
      const spoken = digits(from) === undefined && digits(rest.from) === undefined;
      clear = first.simple && rest.simple && spoken && small && value >= 18 && value <= 21;
      value = value * 100 + rest.value;
      to = rest.to;
      while (joined(to + 1)) {
        const more = read(to + 1);
        if (!more) break;
        clear = false;
        to = more.to;
      }
    }

    const start = tokens[from]?.start ?? 0;
    if (/^(?:minus|negative)$/.test(word(from - 1)) && joined(from)) {
      value = -value;
      from--;
    } else if (/(?:^|\s)[$£€]?[-−]$/.test(text.slice(Math.max(0, start - 3), start)))
      value = -value;

    // "4 out of 5" is a four.
    const [out, of] = [word(to + 1), word(to + 2)];
    const scale = out === 'out' && of === 'of' ? to + 3 : out === 'of' ? to + 2 : 0;
    const maximum = scale ? read(scale) : null;
    if (maximum) to = maximum.to;

    // "A4", "5th", "9pm", "5M" and "1/2" aren't plain amounts.
    const before = text.slice(Math.max(0, start - 4), start);
    const after = text.slice(tokens[to]?.end).slice(0, 8);
    if (/[\p{L}\d][-/]?$|\d[.,:'’]$/u.test(before) && digits(from) !== undefined) clear = false;
    if (/^(?:[/:]\d|\s?(?:[ap]\.?m\b)|(?:st|nd|rd|th)\b|[-–'’]\s?\d|,\d)/i.test(after))
      clear = false;
    if (/^[MB]\b/.test(after)) clear = false;
    // The field is probably in dollars. "18 or older" and "forty something" are more than one.
    const [unit, more] = [word(to + 1), word(to + 2)];
    if (/^(?:cents?|pence|something|ish)$/.test(unit)) clear = false;
    if (unit === 'or' && /^(?:older|more|over|above|under|less|younger|fewer)$/.test(more)) {
      clear = false;
    }
    found.push({ value, from, to, clear });
    index = to;
  }

  for (let index = 1; index < found.length; index++) {
    const a = found[index - 1];
    const b = found[index];
    if (!a || !b) continue;
    const gap = tokens.slice(a.to + 1, b.from).map((token) => token.text);
    const unclear = () => {
      found[index - 1] = { ...a, clear: false };
      found[index] = { ...b, clear: false };
    };
    // "23 dollars and 50 cents" and "23 dollars 50" are one amount.
    const money = /^(?:dollars?|bucks|euros?|pounds?)(?: and)?$/.test(gap.join(' '));
    const cents = /^(?:cents?|pence|p)$/.test(word(b.to + 1));
    const last = b.to + 1 === tokens.length || /^\s*[.,;!?]/.test(text.slice(tokens[b.to]?.end));
    if (money && (cents || (gap.length === 1 && last)) && b.value > 0 && b.value < 100) {
      found[index - 1] = { ...a, clear: false };
      const value = Number((a.value + b.value / 100).toFixed(2));
      found[index] = { value, from: a.from, to: b.to + (cents ? 1 : 0), clear: a.clear };
    } else if (/^(?:to|or|through|until)$/.test(gap.join(' '))) unclear();
    // "45 plus 5" and "3 times 15" are sums.
    else if (/^(?:\S+ )?(?:plus|minus|times|less)$/.test(gap.join(' '))) unclear();
    else if (gap.length === 0 && /^\s?[-–/'’]\s?$/.test(between(speech, a.to, b.from))) unclear();
    else if (word(a.from - 1) === 'between' && gap.join() === 'and') unclear();
    else if (
      gap.length > 0 &&
      gap.length < 3 &&
      (gap.length === 1 || gap[1] === 'and') &&
      PAIRS.some(([large, small]) => large.test(gap[0] ?? '') && small.test(word(b.to + 1) || '-'))
    ) {
      unclear();
    } else if (
      (gap.some((said) => CORRECTION.test(said)) ||
        (word(a.from - 1) === 'not' && gap.some((said) => /^it/.test(said)))) &&
      gap.every((s) => BETWEEN.test(s))
    ) {
      // "34, no, 35": the second one, in the place of the first.
      found[index - 1] = { ...a, clear: false };
      found[index] = { ...b, from: word(a.from - 1) === 'not' ? a.from - 1 : a.from };
    }
  }
  // "3, not 4"
  return found.filter((span) => span.clear && word(span.from - 1) !== 'not');
}
