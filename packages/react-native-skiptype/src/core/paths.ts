/** Read a dotted path. */
export function getPath(source: unknown, path: string): unknown {
  let current = source;
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);

/** Set a dotted path without mutating the source. Untouched branches are shared. */
export function setPath<T>(source: T, path: string, value: unknown): T {
  const keys = path.split('.');
  if (keys.some((key) => UNSAFE.has(key))) return source;
  const write = (node: unknown, index: number): unknown => {
    if (index === keys.length) return value;
    const key = keys[index] as string;
    const copy: Record<string, unknown> = Array.isArray(node)
      ? ([...node] as unknown as Record<string, unknown>)
      : { ...(node as Record<string, unknown> | null) };
    copy[key] = write(copy[key], index + 1);
    return copy;
  };
  return write(source, 0) as T;
}

/**
 * Empty means a person would see a blank input. `false` and `0` are answers. `NaN` isn't:
 * React Hook Form uses it for an empty number input.
 */
export function isEmpty(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    Number.isNaN(value) ||
    (typeof value === 'string' && value.trim() === '') ||
    (value instanceof Date && Number.isNaN(value.getTime())) ||
    (Array.isArray(value) && value.length === 0)
  );
}
