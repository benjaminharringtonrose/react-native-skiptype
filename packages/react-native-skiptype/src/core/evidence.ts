import type { Evidence, Input, RawSuggestion } from './types';

interface Normalized {
  /** Lowercase words separated and surrounded by single spaces. */
  readonly text: string;
  /** For each character of `text`, its position in the original. */
  readonly map: readonly number[];
}

// Letters, marks and digits in any script. Everything else separates words.
const WORD = /[\p{L}\p{M}\p{N}]/u;

function normalize(source: string): Normalized {
  let text = ' ';
  const map = [0];
  let index = 0;
  for (const char of source) {
    // "don't" and "dont" should match, so apostrophes vanish instead of splitting.
    if (char !== "'" && char !== '’') {
      if (WORD.test(char)) {
        const lower = char.toLowerCase();
        text += lower;
        for (let n = 0; n < lower.length; n++) map.push(index);
      } else if (!text.endsWith(' ')) {
        text += ' ';
        map.push(index);
      }
    }
    index += char.length;
  }
  if (!text.endsWith(' ')) {
    text += ' ';
    map.push(index);
  }
  return { text, map };
}

const cache = new WeakMap<Input, Normalized>();

function normalizeInput(input: Input & { text: string }): Normalized {
  let normalized = cache.get(input);
  if (!normalized) {
    normalized = normalize(input.text);
    cache.set(input, normalized);
  }
  return normalized;
}

/** Where a quote appears in a text, ignoring case and punctuation. */
function findRange(input: Input & { text: string }, needle: string): [number, number] | null {
  const { text, map } = normalizeInput(input);
  const at = text.lastIndexOf(needle);
  if (at < 0) return null;
  const last = map[at + needle.length - 2] as number;
  const lastChar = String.fromCodePoint(input.text.codePointAt(last) as number);
  return [map[at + 1] as number, last + lastChar.length];
}

/**
 * Match a suggestion to the words it came from.
 *
 * `grounded` is `false` when a quote should be in the transcript but is not,
 * which is the clearest sign of an invented value. Photos cannot be checked this
 * way, so a quote from a photo is taken at its word.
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
  const needle = normalize(quote).text;
  if (needle.length < 2) return { grounded: false };

  const claimed = inputs.find((input) => input.id === raw.from);
  if (claimed?.kind === 'photo') {
    return { evidence: { quote, inputId: claimed.id, kind: 'photo' }, grounded: true };
  }

  // Later inputs win, because people correct themselves.
  const reversed = [...inputs].reverse();
  const candidates = claimed ? [claimed, ...reversed] : reversed;
  for (const input of candidates) {
    if (input.kind === 'photo') continue;
    const range = findRange(input, needle);
    if (range) {
      return { evidence: { quote, inputId: input.id, kind: input.kind, range }, grounded: true };
    }
  }

  const photos = inputs.filter((input) => input.kind === 'photo');
  if (photos.length > 0 && !claimed) {
    const only = photos.length === 1 ? photos[0]?.id : undefined;
    return { evidence: { quote, inputId: only, kind: 'photo' }, grounded: true };
  }
  return { evidence: { quote, kind: claimed?.kind ?? 'speech' }, grounded: false };
}
