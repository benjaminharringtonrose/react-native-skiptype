import type { Field, FieldValue } from './types';

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export function isDate(value: string): boolean {
  const match = DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function matchOption(value: unknown, field: Field): string | undefined {
  const wanted = String(value).trim().toLowerCase();
  return field.options?.find(
    (option) =>
      option.toLowerCase() === wanted || field.optionLabels?.[option]?.toLowerCase() === wanted,
  );
}

/**
 * Turn whatever an engine returned into a value of the field's type.
 * Returns `undefined` when that is not possible, so the suggestion is dropped.
 */
export function coerce(value: unknown, field: Field): FieldValue | undefined {
  if (value === null || value === undefined) return undefined;

  switch (field.type) {
    case 'string': {
      if (typeof value === 'object') return undefined;
      return String(value).trim() || undefined;
    }
    case 'number':
    case 'integer': {
      if (typeof value !== 'number' && typeof value !== 'string') return undefined;
      const number = typeof value === 'number' ? value : value.trim() ? Number(value) : Number.NaN;
      if (!Number.isFinite(number)) return undefined;
      return field.type === 'integer' && !Number.isInteger(number) ? undefined : number;
    }
    case 'boolean': {
      if (typeof value === 'boolean') return value;
      const text = String(value).trim().toLowerCase();
      if (text === 'true' || text === 'yes') return true;
      return text === 'false' || text === 'no' ? false : undefined;
    }
    case 'enum':
      return matchOption(value, field);
    case 'date': {
      const text = String(value).trim().slice(0, 10);
      return isDate(text) ? text : undefined;
    }
    case 'time': {
      const text = String(value).trim();
      return TIME.test(text) ? text : undefined;
    }
    case 'datetime': {
      const text = String(value).trim();
      return isDate(text.slice(0, 10)) && !Number.isNaN(Date.parse(text)) ? text : undefined;
    }
    case 'string[]':
    case 'enum[]': {
      const items = (Array.isArray(value) ? value : [value])
        .map((item) =>
          field.type === 'enum[]' ? matchOption(item, field) : String(item ?? '').trim(),
        )
        .filter((item): item is string => Boolean(item));
      return items.length > 0 ? [...new Set(items)] : undefined;
    }
  }
}

export function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => item === b[index]);
  }
  return a === b;
}

/** Text for a value, using option labels where there are any. */
export function formatValue(value: unknown, field: Field): string {
  if (Array.isArray(value)) {
    return value.map((item) => field.optionLabels?.[item] ?? String(item)).join(', ');
  }
  return field.optionLabels?.[value as string] ?? String(value ?? '');
}
