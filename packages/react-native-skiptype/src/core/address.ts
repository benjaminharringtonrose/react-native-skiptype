const WORD = '[\\p{L}\\p{N}-]{1,63}';
const DOT = '(?:\\.|\\s{1,3}dot\\s{1,3})';
/** The second half of an address: "@example.com", "at example.com" or "at example dot com". */
const DOMAIN = new RegExp(
  `(?:\\s{0,3}@\\s{0,3}|\\s{1,3}at\\s{1,3})((?!at\\s)${WORD}(?:\\s(?!at\\s|dot\\s)${WORD}){0,2}(?:${DOT}${WORD}){0,3}${DOT}\\p{L}{2,24})(?![\\p{L}\\p{N}@])`,
  'giu',
);
/** What comes right before an address: "my email is", or a correction such as "sorry, it's". */
const LEAD =
  /(?:\be-?mail(?: address)?(?:['’]s|:|[,:-]?\s+(?:is|was|it['’]?s|me|at|to|um|uh|should be)\b)+|\b(?:sorry|no|actually|wait|i mean|it['’]s|it (?:is|was))\b)[,:]?\s+/giu;
const SYMBOLS: Record<string, string> = {
  dot: '.',
  point: '.',
  underscore: '_',
  dash: '-',
  hyphen: '-',
  plus: '+',
};
/** Signs that the words aren't one address, or can't be written as one for certain. */
const OTHER =
  /^(?:and|not|my|name|am|is|at|the|i|two|three|four|five|six|seven|eight|nine|ten|\p{L}+teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty)$/iu;

/** "example dot com" anywhere. Only with a common ending, because "dot" is also a word. */
const SITE =
  /(?<![\p{L}\p{N}@-])((?:[\p{L}\p{N}-]{1,63}(?:\.|\s{1,3}dot\s{1,3})){1,4})(com|org|net|edu|gov|info|io|co|dev|app|ai|uk|ca|de|fr|es|nl|eu|au|nz|jp|br)(?![\p{L}\p{N}])/giu;

/** "example.com slash ann" */
const PAGE = /(\.\p{L}{2,10})((?:\s{1,3}(?:forward )?slash\s{1,3}[\p{L}\p{N}-]{1,63}){1,4})/giu;

const joinSites = (text: string): string =>
  text
    .replace(SITE, (whole, names: string, ending: string) =>
      /\s/.test(names) ? `${names.replace(/\s+dot\s+/gi, '.')}${ending}`.toLowerCase() : whole,
    )
    .replace(
      PAGE,
      (_, site: string, page: string) =>
        `${site}${page.replace(/\s+(?:forward )?slash\s+/gi, '/').toLowerCase()}`,
    );

/** "Ann Lee" to "annlee", or `undefined` when it isn't certain that it's one name. */
function join(spoken: string): string | undefined {
  const words = spoken
    .replace(/,?\s+all (?:one word|together|(?:in )?lower ?case)\b,?/i, '')
    .trim()
    .split(/\s+/);
  if (words.filter((word) => word.length > 1).length > 8) return undefined;
  // One letter at a time, "i" is a letter.
  const spelled = words.length > 2 && words.every((word) => word.length === 1);
  let result = '';
  for (const word of words) {
    if (!/^[\p{L}\p{N}](?:[\p{L}\p{N}._+-]*[\p{L}\p{N}])?$/u.test(word)) return undefined;
    if (!spelled && OTHER.test(word)) return undefined;
    result += SYMBOLS[word.toLowerCase()] ?? word;
  }
  return result.length <= 64 ? result.toLowerCase() : undefined;
}

/**
 * Write spoken email addresses as addresses: "my email is ann lee at example dot com" becomes
 * "my email is annlee@example.com".
 *
 * Recognizers often split an address into words, and those words are often a person's name. In
 * one piece it's a valid answer for the email field, and no longer looks like a name.
 * Websites are joined too. Anything unclear stays as it was. English only, apart from addresses written with "@".
 */
export function joinAddresses(text: string): string {
  if (!/@|\sat\s/i.test(text)) return joinSites(text);
  const mail = text.search(/\be-?mail/i);
  let result = '';
  let done = 0;
  for (const match of text.matchAll(DOMAIN)) {
    const before = text.slice(done, match.index);
    if (mail < 0 || mail > match.index) continue;
    // An address has at most 64 characters before the "@", after a few words of lead-in.
    const near = Math.max(0, before.length - 200);
    const lead = [...before.slice(near).matchAll(LEAD)].at(-1);
    if (!lead) continue;
    const start = near + lead.index + lead[0].length;
    const name = join(before.slice(start));
    if (!name) continue;
    const domain = (match[1] as string).replace(/\s+dot\s+/gi, '.').replace(/\s+/g, '');
    const whole = `${before.slice(start)}${match[0]}`;
    // Keep the capitals of an address that was already in one piece.
    result +=
      before.slice(0, start) + (/\s/.test(whole) ? `${name}@${domain.toLowerCase()}` : whole);
    done = match.index + match[0].length;
  }
  return joinSites(result + text.slice(done));
}
