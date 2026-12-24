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

const pad = (value: number): string => String(value).padStart(2, '0');

/** The local calendar date as `YYYY-MM-DD`. */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** What to write into the form. Dates are local midnight, as date pickers expect. */
export function toFormValue(value: FieldValue, field: Field): unknown {
  if (!field.asDate || typeof value !== 'string') return value;
  const [year = 0, month = 1, day = 1] = value.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** The form's value in the terms Skiptype uses. */
export function fromFormValue(value: unknown, field: Field): unknown {
  if (!field.asDate || !(value instanceof Date)) return value;
  return Number.isNaN(value.getTime()) ? undefined : toIsoDate(value);
}

/**
 * Reads "1,250", "£40" and "2.5 hours". Ranges and part numbers such as "3-4"
 * and "1.2.3" are not one number, so they are refused.
 */
function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return Number.NaN;
  const match = /^[^\d.,+-]{0,3}([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?)\s*[^\d.,+-]*$/.exec(
    value.trim(),
  );
  return match?.[1] ? Number(match[1].replace(/,/g, '')) : Number.NaN;
}

const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .trim();

/** Options match by value or label, ignoring case, spaces, dashes and underscores. */
function matchOption(value: unknown, field: Field): string | undefined {
  if (field.options?.includes(value as string)) return value as string;
  const wanted = plain(String(value));
  return field.options?.find(
    (option) =>
      plain(option) === wanted || plain(field.optionLabels?.[option] ?? option) === wanted,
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
      const number = toNumber(value);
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
