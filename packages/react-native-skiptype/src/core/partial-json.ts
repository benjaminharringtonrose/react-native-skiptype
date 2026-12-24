/** Marks a value that has not finished arriving. */
const CUT = Symbol();

/**
 * Parse a JSON object that may have been cut off anywhere.
 *
 * Only the outermost object, and a list directly inside it, may be incomplete.
 * They contain finished values only: a suggestion never appears before its quote
 * has arrived. Text around the object, such as a Markdown fence, is ignored.
 *
 * Returns `undefined` until an object has started.
 */
export function parsePartialJson(text: string): Record<string, unknown> | undefined {
  const start = text.indexOf('{');
  if (start < 0) return undefined;

  // Complete JSON is by far the most common case, and the native parser is faster.
  const end = text.lastIndexOf('}');
  if (end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      // Still streaming, or followed by prose.
    }
  }

  const length = text.length;
  let i = start;

  const skip = (comma: boolean): void => {
    while (i < length && (text.charCodeAt(i) <= 32 || (comma && text[i] === ','))) i++;
  };

  const string = (): string | typeof CUT => {
    const from = i++;
    while (i < length) {
      const code = text.charCodeAt(i);
      if (code === 34) {
        i++;
        return literal(from) as string;
      }
      i += code === 92 ? 2 : 1;
    }
    return CUT;
  };

  const literal = (from: number): unknown => {
    try {
      return JSON.parse(text.slice(from, i));
    } catch {
      return CUT;
    }
  };

  const value = (depth: number): unknown => {
    skip(false);
    const char = text[i];
    if (char === undefined || depth > 32) return CUT;
    if (char === '"') return string();
    if (char === '{') {
      const object: Record<string, unknown> = {};
      const cut = depth === 0 ? object : CUT;
      i++;
      for (;;) {
        skip(true);
        if (text[i] === '}') {
          i++;
          return object;
        }
        const key = text[i] === '"' ? string() : CUT;
        skip(false);
        if (key === CUT || text[i] !== ':') return cut;
        i++;
        const child = value(depth + 1);
        if (child === CUT) return cut;
        if (key !== '__proto__') object[key as string] = child;
      }
    }
    if (char === '[') {
      const array: unknown[] = [];
      i++;
      for (;;) {
        skip(true);
        if (text[i] === ']') {
          i++;
          return array;
        }
        const child = value(depth + 1);
        if (child === CUT) return depth === 1 ? array : CUT;
        array.push(child);
      }
    }
    const from = i;
    while (i < length && /[\w.+-]/.test(text[i] as string)) i++;
    // `12` might still become `125`, so a literal needs something after it.
    return i >= length || i === from ? CUT : literal(from);
  };

  return value(0) as Record<string, unknown>;
}
