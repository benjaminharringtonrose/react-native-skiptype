import type { Field } from '../core/types';
import { isDate } from '../core/values';
import { BETWEEN, CORRECTION } from './numbers';
import type { Span, Speech } from './words';

export interface TextSpan extends Span {
  readonly value: string;
  readonly quote: string;
  readonly sure?: false;
  /** Said without a year. `value` is the next such day, which only suits a date ahead. */
  readonly next?: true;
}

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const MONTH =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
// "3/4/2026" could be two different days, so it isn't read.
const HOURS = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');
const DATE = new RegExp(
  `\\b(?:(\\d{4}-\\d{2}-\\d{2})|(?:(in)\\s)?(\\d{1,3}|an?|${HOURS.join('|')}) (day|week)s?(?: (ago|from (?:now|today|tomorrow)))?|(day after tomorrow|day before yesterday|today|tonight|tomorrow|yesterday)|${MONTH} (?:the )?${DAY},? (\\d{4})|${DAY} (?:of )?${MONTH},? (\\d{4}))\\b`,
  'gi',
);
/** "April 3rd" and "the 3rd of April", maybe with "next year". */
const NO_YEAR = new RegExp(
  `\\b(?:${MONTH} (?:the )?${DAY}|${DAY} (?:of )?${MONTH})(?! ?[-–/:]?\\w*[/:-]\\d)\\b(?:,? (last|this|next) year\\b)?`,
  'gi',
);
/** Then it's a range, one of two days, or a year said in a way that isn't read. */
const OPEN_END =
  /^(?:,? (?:['’]?\d\d(?=\s*(?:$|[.,;!?]))|years? old)|\s?[-–]\s?\d| (?:to|through|until|till|or|and) (?:the )?\d)/i;
const OPEN_START =
  /(?:\d(?:st|nd|rd|th)?\s?(?:or|to|and|-|–)|\b(?:before|after|around|since|between|until|till))\s(?:the )?$/i;
const PAST =
  /\b(?:was|were|did|went|paid|bought|spent|started|began|left|arrived|returned|happened|hurt|fell|ago|since|born|last|birthday)\b/i;

/** Plans, by the words in a label or its hint. */
const AHEAD =
  /\b(?:depart(?:ure|ing|s)?|leav(?:e|ing)|return|arrival|check ?(?:in|out)|pick ?up|drop ?off|delivery|due|deadline|appointment|booking|reservation|scheduled?|move ?in|moving|start(?:ing)?|available|availability|expir(?:y|es|ation)|renewal|next|upcoming|planned|follow ?up)\b/i;
/** These are over, even in "last appointment" and "start of symptoms". */
const BEHIND =
  /\b(?:birth(?:day)?|born|dob|last|previous|former|past|issued?|purchased?|paid|hired|joined|accident|incident|symptoms?|injury|history|employment|tax)\b/i;

/** Does this field ask for a day that is still to come? If its words don't say so, it's a no. */
export function isAhead({ label, path, hint }: Field): boolean {
  const said = `${label} ${path.replace(/([a-z])([A-Z])/g, '$1 $2')} ${hint ?? ''}`.replace(
    /[-_.]/g,
    ' ',
  );
  return AHEAD.test(said) && !BEHIND.test(said);
}

const DAYS: Record<string, number> = {
  'day before yesterday': -2,
  yesterday: -1,
  tomorrow: 1,
  'day after tomorrow': 2,
};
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

/** Leaves out "not tomorrow", "7 or 8 pm" and, in "7 pm, no, 8 pm", the first one. */
function decide({ tokens }: Speech, spans: readonly TextSpan[]): TextSpan[] {
  const word = (index: number): string => tokens[index]?.text ?? '';
  const refused = ({ from }: Span) =>
    word(from - 1) === 'not' ||
    (word(from - 2) === 'not' && /^(?:on|at|the)$/.test(word(from - 1)));
  const open = ({ from, to }: Span) =>
    word(from - 1) === 'or' ||
    (word(to + 1) === 'or' && !/^(?:so|something|thereabouts)$/.test(word(to + 2)));
  let start: number | undefined;
  return spans.flatMap((span, index) => {
    const from = start ?? span.from;
    start = undefined;
    const next = spans[index + 1];
    const gap = next && tokens.slice(span.to + 1, next.from).map((token) => token.text);
    if (gap?.length && gap.every((said) => BETWEEN.test(said))) {
      if (refused(span) || gap.some((said) => CORRECTION.test(said))) {
        // The next one is the answer, in the place of this one.
        start = from;
        return [];
      }
    }
    return refused(span) || open(span) ? [] : [{ ...span, from }];
  });
}

export function findDates(speech: Speech, today: string): TextSpan[] {
  const spans = [...speech.text.matchAll(DATE)].flatMap((match): TextSpan[] => {
    const [
      said,
      iso,
      ahead,
      count,
      unit,
      side,
      relative,
      month1,
      day1,
      year1,
      day2,
      month2,
      year2,
    ] = match;
    let value = iso;
    // "Two weeks" is how long something takes. "In two weeks" is a day.
    if (count && ((!ahead && !side) || ranged(speech.text, match.index))) return [];
    if (count || relative) {
      const date = new Date(`${today}T00:00:00Z`);
      let days = DAYS[relative?.toLowerCase() ?? ''] ?? 0;
      if (count) {
        const number = Number(count) || HOURS.indexOf(count.toLowerCase()) + 1 || 1;
        days = number * (unit?.toLowerCase() === 'week' ? 7 : 1);
        if (side === 'ago') days = -days;
        if (side?.endsWith('tomorrow')) days++;
      }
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
  const whole = (span: Span) => spans.every((at) => at.to < span.from || at.from > span.to);
  const all = [...spans, ...findDaysAhead(speech, today).filter(whole)];
  return decide(
    speech,
    all.sort((a, b) => a.from - b.from),
  );
}

/** Dates without a year, as the next such day. */
function findDaysAhead(speech: Speech, today: string): TextSpan[] {
  const { text } = speech;
  return [...text.matchAll(NO_YEAR)].flatMap((match): TextSpan[] => {
    const [said, month1, day1, day2, month2, side] = match;
    const month = month1 ?? month2 ?? '';
    const end = match.index + said.length;
    if (OPEN_END.test(text.slice(end)) || OPEN_START.test(text.slice(0, match.index).slice(-20))) {
      return [];
    }
    // "You may 3 times" isn't a day in May.
    if (/^may$/.test(month) && !/\d(?:st|nd|rd|th)\b/i.test(said)) return [];
    const day = `${pad(MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1)}-${pad(Number(day1 ?? day2))}`;
    const year = Number(today.slice(0, 4));
    const at = locate(speech, match);
    if (side) {
      const value = `${year + { last: -1, this: 0, next: 1 }[side.toLowerCase() as 'last']}-${day}`;
      return isDate(value) ? [{ ...at, value, quote: said }] : [];
    }
    const before =
      text
        .slice(0, match.index)
        .split(/[.;!?]\s/)
        .at(-1) ?? '';
    if (PAST.test(before.slice(-80))) return [];
    const value = `${`${year}-${day}` < today ? year + 1 : year}-${day}`;
    return isDate(value) ? [{ ...at, value, quote: said, sure: false, next: true }] : [];
  });
}

const RANGE = new RegExp(`(?:^|\\s)(?:\\d{1,2}|${HOURS.join('|')})\\s?(?:or|to|and|-|–)\\s?$`, 'i');
/** Is this the end of "9 or 10 am"? Then neither hour is certain. */
const ranged = (text: string, index: number): boolean =>
  RANGE.test(text.slice(Math.max(0, index - 12), index));

export function findTimes(speech: Speech): TextSpan[] {
  const spans = [...speech.text.matchAll(TIME)].flatMap((match): TextSpan[] => {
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
    const at = locate(speech, match);
    return [
      {
        ...at,
        from: quarter ? at.from - 2 : at.from,
        value,
        quote: quarter ? `${lead?.[0]}${said}` : said,
        ...(guess && { sure: false as const }),
      },
    ];
  });
  return decide(speech, spans);
}
