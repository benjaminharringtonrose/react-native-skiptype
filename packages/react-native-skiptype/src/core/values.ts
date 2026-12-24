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

const SCALES: Record<string, number> = {
  dozen: 12,
  hundred: 100,
  k: 1e3,
  thousand: 1e3,
  million: 1e6,
  mn: 1e6,
  billion: 1e9,
  bn: 1e9,
};

/**
 * Reads "1,250", "£40", "2.5 hours" and "2 million". Ranges and part numbers such as "3-4"
 * and "1.2.3" are not one number, so they are refused. So is "5M", which may be metres.
 */
function toNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return Number.NaN;
  const match = /^[^\d.,+-]{0,3}([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?)([^\d.,+-]*)$/.exec(
    value.trim().replace(/^[−–]/, '-'),
  );
  if (!match?.[1]) return Number.NaN;
  const unit = (match[2] ?? '').trim();
  if (/^[MB]\b|\b(?:half|quarters?|thirds?)\b/.test(unit)) return Number.NaN;
  const scale = SCALES[/^\p{L}*/u.exec(unit.toLowerCase())?.[0] ?? ''] ?? 1;
  // 1.1 * 1000 is 1100.0000000000002 in binary.
  return Number((Number(match[1].replace(/,/g, '')) * scale).toPrecision(15));
}

/** "9:30", "9 pm" and "9:30 p.m." as `HH:MM`. */
function toTime(value: string): string | undefined {
  const text = value.trim();
  if (TIME.test(text)) return text;
  const match = /^(\d{1,2})(?::([0-5]\d))?(?:\s*([ap])\.?m\.?)?$/i.exec(text);
  if (!match || (!match[2] && !match[3])) return undefined;
  let hour = Number(match[1]);
  if (match[3]) {
    if (hour < 1 || hour > 12) return undefined;
    hour = (hour % 12) + (match[3].toLowerCase() === 'p' ? 12 : 0);
  }
  return hour < 24 ? `${pad(hour)}:${match[2] ?? '00'}` : undefined;
}

/** Give text the shape its field needs, where there is only one way to do that. */
function toFormat(text: string, format: Field['format']): string {
  if (!format) return text;
  const tidy = text.replace(/\s{1,8}dot\s{1,8}/gi, '.').replace(/[.,\s]{1,8}$/, '');
  if (format === 'email') return tidy.replace(/\s{1,8}at\s{1,8}/i, '@').replace(/\s+/g, '');
  const site = tidy.replace(/\s/g, '');
  if (/^(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}(?:[/?#:]\S*)?$/u.test(site)) return `https://${site}`;
  // Schemas accept "javascript:" links, and an app may open whatever is in the field.
  return /^(?!https?:)[a-z][a-z\d+.-]*:/i.test(site) ? '' : tidy;
}

const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[.,!?]{1,8}$/, '')
    // Only between words: "A-" isn't "A", and "-5" isn't "5".
    .replace(/(?<=[^\s_-])[\s_-]+(?=[^\s_-])/g, ' ')
    .trim();

/** Options match by value or label, ignoring case, accents, spaces, dashes and underscores. */
function matchOption(value: unknown, field: Field): string | undefined {
  if (field.options?.includes(value as string)) return value as string;
  const wanted = plain(String(value));
  const matches = field.options?.filter(
    (option) =>
      plain(option) === wanted || plain(field.optionLabels?.[option] ?? option) === wanted,
  );
  return matches?.length === 1 ? matches[0] : undefined;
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
      return toFormat(String(value).trim(), field.format) || undefined;
    }
    case 'number':
    case 'integer': {
      const number = toNumber(value);
      if (!Number.isFinite(number)) return undefined;
      return field.type === 'integer' && !Number.isInteger(number) ? undefined : number;
    }
    case 'boolean': {
      if (typeof value === 'boolean') return value;
      const text = plain(String(value));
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
      return toTime(String(value));
    }
    case 'datetime': {
      const text = String(value).trim();
      return isDate(text.slice(0, 10)) && !Number.isNaN(Date.parse(text)) ? text : undefined;
    }
    case 'string[]':
    case 'enum[]': {
      const items = (Array.isArray(value) ? value : [value])
        .flatMap((item) => {
          if (field.type === 'string[]') return String(item ?? '').trim();
          const whole = matchOption(item, field);
          // Some models put a whole list in one item.
          return (
            whole ??
            String(item)
              .split(/[,;]/)
              .map((part) => matchOption(part, field))
          );
        })
        .filter((item): item is string => Boolean(item));
      return items.length > 0 ? [...new Set(items)] : undefined;
    }
  }
}

export function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => item === b[index]);
  }
  return Object.is(a, b);
}

/** Text for a value, using option labels where there are any. */
export function formatValue(value: unknown, field: Field): string {
  if (Array.isArray(value)) {
    return value.map((item) => field.optionLabels?.[item] ?? String(item)).join(', ');
  }
  return field.optionLabels?.[value as string] ?? String(value ?? '');
}
