import type { Evidence, Input, RawSuggestion } from './types';

interface Normalized {
  /** Lowercase words separated and surrounded by single spaces. */
  readonly text: string;
  /** For each character of `text`, its position in the original. */
  readonly map: readonly number[];
}

// Letters, marks and digits in any script. Everything else separates words.
const WORD = /[\p{L}\p{M}\p{N}]/u;

/** Scripts that don't put spaces between words, or attach endings to them, so match any part. */
const UNSPACED =
  /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff\u{20000}-\u{3ffff}]/u;

interface Leniency {
  /** Recognizers drop accents, so "Jose" may be "José". */
  readonly accents: boolean;
  /**
   * "don't" and "dont" should match, so apostrophes vanish. But "Ann" should also be found
   * in "Ann's", so here they separate words instead.
   */
  readonly split: boolean;
}

/** From strict to lenient. The first that finds the words decides. */
const PASSES: readonly Leniency[] = [
  { accents: false, split: false },
  { accents: true, split: false },
  { accents: true, split: true },
];

function normalize(source: string, { accents, split }: Leniency): Normalized {
  let text = ' ';
  const map = [0];
  let index = 0;
  const add = (part: string) => {
    text += part;
    for (let n = 0; n < part.length; n++) map.push(index);
  };
  for (const char of source) {
    // The same letter can be one character, or a letter and an accent.
    const bare = accents ? char.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : char;
    const apostrophe = !split && (char === "'" || char === '’');
    // In "1,250" the comma isn't the end of a word.
    const grouping = char === ',' && /^\d,\d{3}(?!\d)/.test(source.slice(index - 1, index + 5));
    if (bare && !apostrophe && !grouping) {
      if (UNSPACED.test(char)) add(text.endsWith(' ') ? `${char} ` : ` ${char} `);
      else if (WORD.test(char))
        add(accents ? bare.toLowerCase().replace('ß', 'ss') : bare.toLowerCase());
      else if (!text.endsWith(' ')) add(' ');
    }
    index += char.length;
  }
  if (!text.endsWith(' ')) add(' ');
  return { text, map };
}

const caches = new Map(PASSES.map((pass) => [pass, new WeakMap<Input, Normalized>()] as const));

function normalizeInput(input: Input, pass: Leniency): Normalized {
  const cache = caches.get(pass);
  let normalized = cache?.get(input);
  if (!normalized) {
    normalized = normalize(input.text, pass);
    cache?.set(input, normalized);
  }
  return normalized;
}

/** Is this part of an email address, such as "ann" in "ann@example.com"? */
function inAddress(text: string, [start, end]: readonly [number, number]): boolean {
  const before = /\S*$/.exec(text.slice(Math.max(0, start - 64), start))?.[0] ?? '';
  const after = /^\S*/.exec(text.slice(end, end + 64))?.[0] ?? '';
  return /\S@\S/.test(before + text.slice(start, end) + after);
}

/**
 * Where a quote appears in a text, ignoring case and punctuation. Having a name in your email
 * address isn't saying your name, so only an address may come from inside one.
 */
function findRange(
  input: Input,
  quote: string,
  address: boolean,
  pass: Leniency,
): [number, number] | null {
  const { text, map } = normalizeInput(input, pass);
  const needle = normalize(quote, { ...pass, split: false }).text;
  for (let at = text.lastIndexOf(needle); at >= 0; at = text.lastIndexOf(needle, at - 1)) {
    const last = map[at + needle.length - 2] as number;
    const lastChar = String.fromCodePoint(input.text.codePointAt(last) as number);
    const range: [number, number] = [map[at + 1] as number, last + lastChar.length];
    if (address || !inAddress(input.text, range)) return range;
    if (at === 0) break;
  }
  return null;
}

/** A long number, however its digits are grouped: "555-010-0199" for "5550100199". */
function findDigits(input: Input, quote: string): [number, number] | null {
  const digits = quote.replace(/[\s().-]/g, '');
  if (!/^\d{7,20}$/.test(digits)) return null;
  const match = new RegExp(`(?<!\\d)${[...digits].join('[\\s().-]{0,3}')}(?!\\d)`).exec(input.text);
  return match && [match.index, match.index + match[0].length];
}

/**
 * Match a suggestion to the words it came from.
 *
 * `grounded` is `false` when a quote should be in the transcript but is not,
 * which is the clearest sign of an invented value.
 */
export function findEvidence(
  raw: RawSuggestion,
  inputs: readonly Input[],
): { evidence?: Evidence; grounded: boolean } {
  if (Array.isArray(raw.quote)) {
    const found = raw.quote.map((quote) => findEvidence({ ...raw, quote }, inputs));
    const first = found[0]?.evidence;
    // One invented item is enough to make the whole list worth a look.
    const grounded = found.length > 0 && found.every((item) => item.grounded);
    if (!first) return { grounded };
    const quotes = found.flatMap((item) => item.evidence?.quote ?? []);
    return { evidence: { ...first, quote: [...new Set(quotes)].join(' … ') }, grounded };
  }
  const quote = typeof raw.quote === 'string' ? raw.quote.trim() : '';
  if (!WORD.test(quote)) return { grounded: false };

  const claimed = inputs.find((input) => input.id === raw.from);
  // Later inputs win, because people correct themselves.
  const reversed = [...inputs].reverse();
  const candidates = claimed ? [claimed, ...reversed] : reversed;
  for (const input of candidates) {
    const address = String(raw.value).includes('@');
    let range: [number, number] | null = null;
    for (const pass of PASSES) range ??= findRange(input, quote, address, pass);
    range ??= findDigits(input, quote);
    if (range) {
      return { evidence: { quote, inputId: input.id, range }, grounded: true };
    }
  }
  return { evidence: { quote }, grounded: false };
}
