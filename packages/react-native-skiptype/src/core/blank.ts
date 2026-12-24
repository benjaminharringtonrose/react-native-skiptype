const LEAD =
  "(?:(?:let's|lets|let|us|please|just|we|you|i|can|should|want|to|i'd|like|would|is|field|one|so|um|and) )*";
const EMPTY = '(?:empty|blank)';
const LEAVE = `(?:(?:leave|keep) (?:(?:it|that|this|them|as) )*${EMPTY}|skip (?:it|that|this)|(?:don't|do not) fill (?:(?:it|that|this) )?(?:in|out))`;
const ALONE = new RegExp(`^${LEAD}${LEAVE}(?: (?:for now|please|then|thanks))?$`);

/** Not knowing, or not wanting to say. An option such as "Prefer not to say" can still match these. */
const NO_ANSWER = new RegExp(
  "^(?:(?:um|uh|well|sorry|honestly|i think|it's) )*(?:" +
    [
      "(?:i )?(?:don't|do not|can't|cannot) (?:know|remember|recall)(?: (?:it|that|yet|right now|off the top of my head))?",
      "(?:i'm |i am )?not (?:sure|certain)(?: yet)?",
      '(?:i have )?no idea',
      '(?:i )?forgot(?: it)?',
      "(?:i'd |i would |i )?(?:rather|prefer) not(?: to)?(?: say| answer| tell you)?",
      "(?:i )?(?:don't|do not) (?:want to say|have (?:one|it|that|any))",
      "(?:that's )?none of your business",
    ].join('|') +
    ')$',
);
/** What models write when they should have left a field out. */
const PLACEHOLDER =
  /^(?:null|undefined|nil|n a|na|unknown|unspecified|not (?:specified|provided|given|mentioned|stated|available|applicable|said))$/;

const words = (text: string): string =>
  (
    text
      .toLowerCase()
      .replace(/’/g, "'")
      .match(/[\p{L}\p{M}\p{N}']+/gu) ?? []
  ).join(' ');

/**
 * Is this "let's leave it empty", and nothing else? Then it says what to do with a field, and
 * isn't its answer. English only. "Empty" by itself can be an answer, so it doesn't count.
 */
export function asksForBlank(text: unknown): boolean {
  return typeof text === 'string' && text.length < 80 && ALONE.test(words(text));
}

/** "I don't know" and "none of your business" answer the person asking, not the field. */
export function declines(text: unknown): boolean {
  return typeof text === 'string' && text.length < 80 && NO_ANSWER.test(words(text));
}

/** Is this value a stand-in for "nothing was said"? Not if the person used that very word. */
export function isPlaceholder(value: unknown, quote: unknown): boolean {
  if (typeof value !== 'string') return false;
  const written = words(value);
  return PLACEHOLDER.test(written) && ` ${words(String(quote ?? ''))} `.indexOf(` ${written} `) < 0;
}

/** Does someone ask to leave this field empty, as in "skip the phone" or "notes, leave it blank"? */
export function leavesBlank(text: string, label: string): boolean {
  const name = words(label);
  if (!name) return false;
  const the = '(?:(?:the|my|your) )?';
  const after = `${name} ${LEAD}${LEAVE}`;
  const around = `(?:leave|keep) ${the}${name} (?:field )?${EMPTY}`;
  const before = `(?:skip|(?:don't|do not) fill(?: in| out)?) ${the}${name}`;
  return new RegExp(`(?:^| )(?:${after}|${around}|${before})(?: |$)`).test(words(text));
}
