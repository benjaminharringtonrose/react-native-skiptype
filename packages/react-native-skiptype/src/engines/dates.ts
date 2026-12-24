import { isDate } from '../core/values';
import type { Span, Speech } from './words';

export interface TextSpan extends Span {
  readonly value: string;
  readonly quote: string;
  readonly sure?: false;
}

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const MONTH =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
// A date without a year, or "3/4/2026", could be two different days, so neither is read.
const DATE = new RegExp(
  `\\b(?:(\\d{4}-\\d{2}-\\d{2})|(today|tomorrow|yesterday)|${MONTH} (?:the )?${DAY},? (\\d{4})|${DAY} (?:of )?${MONTH},? (\\d{4}))\\b`,
  'gi',
);
const HOURS = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');
const TIME = new RegExp(
  `\\b(?:(noon|midday|midnight)|(\\d{1,2}|${HOURS.join('|')})(?::([0-5]\\d)| ([0-5]\\d|fifteen|thirty|forty[ -]five)(?= ?[ap]\\.?\\s?m\\b))?(?: o['’]?clock)?(?:\\s*([ap])\\.?\\s?m\\b\\.?| (?:in the |at )(morning|afternoon|evening|night)\\b)|(\\d{1,2}):([0-5]\\d))`,
  'gi',
);

const SPOKEN_MINUTES: Record<string, string> = { fifte: '15', thirt: '30', forty: '45' };
/** Ends in minutes, as in "ten to 5 pm". */
const COUNTED = new RegExp(`\\b(?:\\d{1,2}|minutes?|${HOURS.join('|')}|twenty)\\s+to\\s$`, 'i');

const pad = (value: number): string => String(value).padStart(2, '0');

function locate({ tokens }: Speech, match: RegExpExecArray): Span {
  const end = match.index + match[0].length;
  const from = tokens.findIndex((token) => token.end > match.index);
  return { from, to: tokens.findLastIndex((token) => token.start < end) };
}

export function findDates(speech: Speech, today: string): TextSpan[] {
  return [...speech.text.matchAll(DATE)].flatMap((match) => {
    const [said, iso, relative, month1, day1, year1, day2, month2, year2] = match;
    let value = iso;
    if (relative) {
      const date = new Date(`${today}T00:00:00Z`);
      const days = { tomorrow: 1, yesterday: -1 }[relative.toLowerCase()] ?? 0;
      date.setUTCDate(date.getUTCDate() + days);
      value = date.toISOString().slice(0, 10);
    }
    const month = month1 ?? month2;
    if (month) {
      const index = MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1;
      value = `${year1 ?? year2}-${pad(index)}-${pad(Number(day1 ?? day2))}`;
    }
    return value && isDate(value) ? [{ ...locate(speech, match), value, quote: said }] : [];
  });
}

const RANGE = new RegExp(`(?:^|\\s)(?:\\d{1,2}|${HOURS.join('|')})\\s?(?:or|to|and|-|–)\\s?$`, 'i');
/** Is this the end of "9 or 10 am"? Then neither hour is certain. */
const ranged = (text: string, index: number): boolean =>
  RANGE.test(text.slice(Math.max(0, index - 12), index));

export function findTimes(speech: Speech): TextSpan[] {
  return [...speech.text.matchAll(TIME)].flatMap((match) => {
    const [said, name, spoken = '', digits, words, half, part, hours, exact] = match;
    let hour: number;
    if (ranged(speech.text, match.index)) return [];
    // "Quarter past 5 pm". Other minutes, and "after 5 pm", aren't read.
    const lead = /(?:\b(half|quarter)\s)?\b(past|to|after|before)\s$/i.exec(
      speech.text.slice(Math.max(0, match.index - 16), match.index),
    );
    const near = lead?.[2]?.toLowerCase();
    const quarter = lead?.[1]?.toLowerCase();
    // "9 am to 5 pm" and "from noon to 5 pm" are a start and an end.
    const range = near === 'to' && !quarter && !COUNTED.test(speech.text.slice(0, match.index));
    if (lead && !quarter && !range) return [];
    if (quarter === 'half' && near !== 'past') return [];
    if (name) hour = name.toLowerCase() === 'midnight' ? 0 : 12;
    else if (hours) hour = Number(hours);
    else {
      hour = Number(spoken) || HOURS.indexOf(spoken.toLowerCase()) + 1;
      if (hour < 1 || hour > 12) return [];
      const night = part?.toLowerCase() === 'night';
      // "2 at night" is early and "12 in the evening" isn't said. Neither is certain.
      if (night && (hour < 6 || hour === 12)) return [];
      const morning = half ? half.toLowerCase() === 'a' : part?.toLowerCase() === 'morning';
      hour = (hour % 12) + (morning ? 0 : 12);
    }
    if (hour > 23) return [];
    const number = words?.toLowerCase();
    let minutes = exact ?? digits ?? (number && (SPOKEN_MINUTES[number.slice(0, 5)] ?? number));
    if (quarter) {
      minutes = quarter === 'half' ? '30' : near === 'to' ? '45' : '15';
      if (near === 'to') hour = (hour + 23) % 24;
    }
    const value = `${pad(hour)}:${minutes ?? '00'}`;
    // "9:30" may well be in the evening.
    const guess = hours !== undefined && hour > 0 && hour < 13;
    return [
      {
        ...locate(speech, match),
        value,
        quote: quarter ? `${lead?.[0]}${said}` : said,
        ...(guess && { sure: false as const }),
      },
    ];
  });
}
