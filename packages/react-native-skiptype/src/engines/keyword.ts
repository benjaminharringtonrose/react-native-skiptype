import { leavesBlank } from '../core/blank';
import type { Engine, Field, RawSuggestion } from '../core/types';
import { asksForEmail, isProse, readAnswer } from './answers';
import { findDates, findTimes, isAhead, type TextSpan } from './dates';
import { findNumbers } from './numbers';
import {
  align,
  between,
  findMentions,
  isDistinct,
  listen,
  type Mention,
  negation,
  quote,
  type Span,
  type Speech,
  sequence,
} from './words';

const YES = /^(?:yes|yeah|yep|sure|true|on|fine|ok|okay|good|great|correct)$/;
const NO = /^(?:no|nope|not|never|off|false|isn't)$/;
/** After "is", these say nothing about yes or no: "the newsletter is what I want". */
const PLAIN = /^(?:what|something|the|a|an|for|to|in|at|and|all)$/;

/** When it's the only name in the form, "my name is" is enough. */
const FULL_LABEL = /^(?:full|your|legal) name$/i;
const FULL_NAME = /(?:^|\b(?:my|the|full)\s|[.,;!?]\s)name(?:['’]s|\s(?:is|was))\s+/i;

interface Hit extends Span {
  readonly option: string;
  /** "No olives", "remove the olives", "instead of olives". */
  readonly out: boolean;
}

const REMOVES = /\b(?:remove|delete|drop|skip|take (?:off|out|away)|get rid of|swap|replace)\b/i;
const INSTEAD = /\b(?:instead of|rather than)\b/i;

/** Is this option on its way out? `listed` when the field has it now. */
function isRemoved({ text, tokens }: Speech, hit: Span, listed: boolean): boolean {
  const start = tokens[hit.from]?.start ?? 0;
  // "Remove the olives and add ham" removes only the olives.
  const clause =
    text
      .slice(Math.max(0, start - 80), start)
      .split(/[.;!?]\s|\b(?:add|with|for|but|to|use|put|i|we)\b/i)
      .at(-1) ?? '';
  if (INSTEAD.test(clause)) return true;
  // "Replace the boiler" is a job to do, unless it's about something on the list.
  if (!listed) return false;
  const after = text.slice(tokens[hit.to]?.end);
  return (
    REMOVES.test(clause) || (/\btake\b/i.test(clause) && /^\s+(?:off|out|away)\b/i.test(after))
  );
}

const SIGNS: ReadonlyArray<readonly [sign: string, spoken: RegExp]> = [
  ['++', /^(?:\+\+|\s?plus plus\b)/i],
  ['+', /^(?:\+|\s?(?:plus|positive)\b)/i],
  ['-', /^(?:[-−](?!\w)|\s?(?:minus|negative)\b)/i],
  ['#', /^(?:#|\s?sharp\b)/i],
];

/**
 * "A+" and "A-" are the same word, and so are "C" and "C#". Only what comes after it tells
 * them apart. Likewise, "B plus" isn't "B".
 */
function hasItsSign({ text, tokens }: Speech, hit: Omit<Hit, 'out'>, options: readonly string[]) {
  const signOf = (option: string) => (/[-+#−]{1,2}$/.exec(option)?.[0] ?? '').replace('−', '-');
  if (!options.some(signOf)) return true;
  const after = text.slice(tokens[hit.to]?.end).slice(0, 12);
  const said = SIGNS.find(([, spoken]) => spoken.test(after))?.[0] ?? '';
  return signOf(hit.option) === said;
}

/** Every place one of the field's options is said. */
function findOptions(
  speech: Speech,
  field: Field,
  chosen: readonly unknown[],
  mentions: readonly Mention[],
  /** Options of the other fields. */
  elsewhere: ReadonlyArray<readonly string[]>,
): Hit[] {
  const { stems, tokens } = speech;
  const said = (phrase: readonly string[], from: number) =>
    phrase.every((word, n) => stems[from + n] === word);
  const span = (phrase: readonly string[], from: number) => ({
    from,
    to: from + phrase.length - 1,
  });
  const hits: Array<Omit<Hit, 'out'>> = [];
  for (const option of field.options ?? []) {
    const phrases = new Set([option, field.optionLabels?.[option] ?? option]);
    for (const phrase of phrases) {
      const wanted = sequence(phrase);
      if (wanted.length === 0) continue;
      stems.forEach((_, from) => {
        if (said(wanted, from)) hits.push({ option, ...span(wanted, from) });
      });
    }
  }
  // "Extra large" isn't also "large".
  const covered = (all: readonly Span[], hit: Span, index: number) =>
    all.some((other, n) => {
      const longer = other.to - other.from - (hit.to - hit.from);
      const over = other.from <= hit.to && other.to >= hit.from;
      return over && (longer > 0 || (longer === 0 && n < index));
    });
  const whole = hits
    .filter((hit) => hasItsSign(speech, hit, field.options ?? []))
    .filter((hit, index, all) => !covered(all, hit, index))
    .sort((a, b) => a.from - b.from);
  // "Small or medium" isn't a choice yet.
  const or = (a: Span | undefined, b: Span | undefined) =>
    field.type === 'enum' && a && b && b.from - a.to === 2 && tokens[a.to + 1]?.text === 'or';
  return whole
    .filter((hit, index) => !or(whole[index - 1], hit) && !or(hit, whole[index + 1]))
    .map((hit) => {
      if (isRemoved(speech, hit, chosen.includes(hit.option))) return { ...hit, out: true };
      let no = negation(speech, hit);
      // In "no gift wrap extra large", the "no" is about the gift wrap.
      const about = (at: Span) => no !== undefined && at.from > no && at.to < hit.from;
      if (mentions.some((at) => at.field !== field && about(at))) no = undefined;
      if (
        elsewhere.some((phrase) =>
          stems.some((_, from) => said(phrase, from) && about(span(phrase, from))),
        )
      ) {
        no = undefined;
      }
      // "Black no white" corrects itself.
      const corrects =
        no !== undefined &&
        field.type === 'enum' &&
        tokens[no]?.text === 'no' &&
        !between(speech, no - 1, no).includes(',') &&
        whole.some((other) => other.to === no - 1);
      return { ...hit, out: no !== undefined && !corrects };
    });
}

/** "Add Go to my skills" and "remove Go from my skills", for lists of anything. */
function changeList(
  { text, tokens }: Speech,
  { from, to }: Mention,
  chosen: readonly unknown[],
): { value: unknown[]; quote: string } | undefined {
  const start = tokens[from]?.start ?? 0;
  const near = Math.max(0, start - 120);
  const said =
    /\b(add|remove|delete)\s+([^.;!?]{1,90})\s(?:to|from)\s+(?:(?:the|my|our)\s+)?$/i.exec(
      text.slice(near, start),
    );
  if (!said?.[1] || !said[2]) return undefined;
  const items = listItems(said[2]);
  const same = (a: unknown, b: unknown) => String(a).toLowerCase() === String(b).toLowerCase();
  const rest = chosen.filter((item) => !items.some((other) => same(item, other)));
  const adds = said[1].toLowerCase() === 'add';
  return {
    value: adds ? [...rest, ...items] : rest,
    quote: text.slice(near + said.index, tokens[to]?.end),
  };
}

const listItems = (text: string): string[] =>
  text
    .split(/,|\band\b/)
    .map((item) => item.replace(/^\s*(?:(?:um+|uh+|also)\b[\s,]*)+/i, '').trim())
    .filter(Boolean);

/** "My name is Ann Lee", for a form that asks for the first and last name separately. */
function findFullName(
  { text, tokens }: Speech,
  fields: readonly Field[],
  mentions: readonly Mention[],
): Array<readonly [Field, string | undefined]> {
  const labelled = (label: RegExp) =>
    fields.find((field) => field.type === 'string' && label.test(field.label));
  const first = labelled(/^(?:first|given) name$/i);
  const last = labelled(/^(?:last|family) name$|^surname$/i);
  const said = FULL_NAME.exec(text);
  if (!first || !last || !said) return [];
  // The name ends where the sentence does, or the next field begins.
  const start = said.index + said[0].length;
  const starts = mentions.map(({ from }) => tokens[from]?.start ?? 0);
  const until = starts.find((at) => at > start) ?? text.length;
  const rest = text.slice(start, until).split(/[.,;!?]|\b(?:and|my|i|i['’]m|the)\b/i)[0] ?? '';
  const parts = rest.trim().split(/\s+/);
  // With three words, nobody can tell where the last name starts.
  if (
    parts.length > 2 ||
    !parts.every((part) => /^(?!not$|a$)\p{L}[\p{L}\p{M}'’-]*$/iu.test(part))
  ) {
    return [];
  }
  return [
    [first, parts[0]],
    [last, parts[1]],
  ];
}

/** Yes or no, from the words around a mention of the field. */
function readBoolean(
  speech: Speech,
  mention: Mention,
  mentions: readonly Mention[],
  options: readonly Span[],
): { value: boolean; at: Span } | undefined {
  const { tokens, text } = speech;
  const word = (index: number) => tokens[index]?.text ?? '';
  const next = mentions.find((other) => other.from > mention.to)?.from ?? tokens.length;

  // "Newsletter: no", "newsletter is off".
  let after = mention.to + 1;
  const linked = /^(?:is|are|was|were|should|be|looks?|seems?)$/.test(word(after));
  if (linked) after++;
  const gap = between(speech, mention.to, after);
  if (after < next && !/[.;!]\s/.test(gap)) {
    const at = { from: mention.from, to: after };
    if (YES.test(word(after))) return { value: true, at };
    if (NO.test(word(after))) {
      // Is the "no" in "it works, no damage" about what follows? The comma decides.
      if (linked || next === tokens.length || next - after > 2) return { value: false, at };
      if (!gap.includes(',')) return undefined;
    } else if (linked && !PLAIN.test(word(after))) {
      // "The detector is broken" isn't a yes to "Detector works", nor to "Detector broken".
      return undefined;
    }
  }

  const before =
    text
      .slice(0, tokens[mention.from]?.start)
      .slice(-200)
      .split(/[.;!?]\s/)
      .at(-1) ?? '';
  const end = /[.;!?](?:\s|$)/.exec(text.slice(tokens[mention.to]?.end));
  // "Can you send me the newsletter?" is a yes. Other questions are just questions.
  if (end?.[0].startsWith('?') && !/^\s*(?:can|could|would|will) you\b|\bplease\b/i.test(before)) {
    return undefined;
  }
  // "I used to be a smoker" could go either way.
  if (
    /\bused to\b|\bformer|\bex[\s-]|\bnot sure\b|n['’]t know\b|\bwonder|^\s*(?:what|when|how|why|who|where)\b/i.test(
      before,
    )
  ) {
    return undefined;
  }
  let no = negation(speech, mention);
  // In "but no blue and gift wrap it", the "no" is about the color.
  if (options.some(({ from, to }) => no !== undefined && from > no && to < mention.from)) {
    no = undefined;
  }
  return { value: no === undefined, at: { from: no ?? mention.from, to: mention.to } };
}

/**
 * Matches options, numbers, dates and "label is value" phrases with plain rules.
 *
 * It is instant, free, works offline and needs no model. It also understands far
 * less than one: English only, and no paraphrasing. Use it for demos,
 * tests, or as the last step of `createFallbackEngine`.
 */
export function createKeywordEngine(): Engine {
  return {
    name: 'keyword',
    speculative: true,

    async extract({ fields, inputs, today, values }) {
      const found: Record<string, RawSuggestion> = {};
      const only = (type: Field['type']) => fields.filter((field) => field.type === type);
      const emails = fields.filter(asksForEmail);

      for (const { text, id } of inputs) {
        const speech = listen(text);
        const { tokens } = speech;
        const skipped = new Set(fields.filter((field) => leavesBlank(text, field.label)));
        for (const field of skipped) delete found[field.path];
        const add = (field: Field, value: unknown, source: string, sure = true) => {
          if (skipped.has(field)) return;
          found[field.path] = { value, quote: source, from: id, ...(!sure && { sure }) };
        };

        /** What a list holds now, including what earlier recordings said. */
        const chosen = (field: Field): readonly unknown[] => {
          const now = found[field.path]?.value ?? values[field.path];
          return Array.isArray(now) ? now : [];
        };

        const mentions = findMentions(speech, fields);
        /** Words that are someone's answer already: "White" in "last name is White". */
        const used: Span[] = [];
        /** Notes and comments. "Never had a problem" says nothing about other fields. */
        const prose: Span[] = [];
        const free = (span: Span) => used.every((at) => at.to < span.from || at.from > span.to);

        const left = new Map<Field, number>();
        for (const { field } of mentions) left.set(field, (left.get(field) ?? 0) + 1);
        for (const mention of mentions) {
          const { field } = mention;
          // The last answer counts, so there's no need to read a hundred of them.
          const remaining = left.get(field) ?? 0;
          left.set(field, remaining - 1);
          if (remaining > 20) continue;
          if (field.type !== 'string' && field.type !== 'string[]') continue;
          // The whole label has to be there, and not inside another answer.
          const label = sequence(field.label);
          const said = speech.stems.slice(mention.from, mention.to + 1).join(' ');
          const short = label.join(' ').replace(/ (?:number|address|code)$/, '');
          const full =
            FULL_LABEL.test(field.label) &&
            said === 'name' &&
            !fields.some((other) => other !== field && /name$/i.test(other.label));
          const reason = said === 'reason' && short.startsWith('reason for ');
          const whole = said === label.join(' ') || said === short || full || reason;
          if (!free(mention) || !whole) continue;
          const change = field.type === 'string[]' && changeList(speech, mention, chosen(field));
          if (change) {
            add(field, change.value, change.quote);
            continue;
          }
          if (emails.includes(field) && emails.length === 1 && text.includes('@')) continue;
          const answer = readAnswer(speech, mention, fields);
          if (!answer) continue;
          const to = tokens.findLastIndex((token) => token.start < answer.end);
          (isProse(field) ? prose : used).push({ from: mention.from, to });
          // "Allergies: none" is an empty list.
          if (
            field.type === 'string[]' &&
            /^(?:none|nothing|nope|no$|n\/a$)\b/i.test(answer.value)
          ) {
            continue;
          }
          const value = field.type === 'string' ? answer.value : listItems(answer.value);
          add(field, value, answer.quote, answer.sure);
        }

        const named = findFullName(speech, fields, mentions);
        for (const [field, part] of named) {
          if (!found[field.path] && part) add(field, part, part, false);
        }

        // An address can only be the answer to the one field that asks for it.
        const address = tokens.findLast((token) => token.text.includes('@'));
        if (address && emails.length === 1) {
          const said = text.slice(address.start, address.end);
          add(emails[0] as Field, said, said);
        }

        const spoken = mentions.filter(free);
        const about = (list: readonly Field[]) =>
          spoken.filter((mention) => list.includes(mention.field));

        const dates = only('date').length > 0 ? findDates(speech, today).filter(free) : [];
        const times = findTimes(speech).filter(free);
        for (const [type, spans] of [
          ['date', dates],
          ['time', times],
        ] as const) {
          const list = only(type);
          const put = (field: Field, span: TextSpan) => {
            // "April 3rd" is this year's or next year's only when the date is still to come.
            if (!span.next || isAhead(field))
              add(field, span.value, span.quote, span.sure !== false);
          };
          const pairs = align(speech, about(list), spans);
          for (const { mention, value } of pairs) put(mention.field, value);
          // With one date field, a date can only be for that.
          const last = spans.at(-1);
          if (list.length === 1 && pairs.length === 0 && last) put(list[0] as Field, last);
        }

        const numeric = [...only('number'), ...only('integer')];
        const numbers = findNumbers(speech).filter(
          (span) =>
            free(span) &&
            [...dates, ...times, ...spoken].every((at) => at.to < span.from || at.from > span.to),
        );
        for (const { mention, value } of align(speech, about(numeric), numbers)) {
          const span = {
            from: Math.min(mention.from, value.from),
            to: Math.max(mention.to, value.to),
          };
          add(mention.field, value.value, quote(speech, span));
        }

        // "I'm 34 years old". Someone else's age is somebody else's answer.
        const ages = numeric.filter((field) => /^(?:your )?age$/i.test(field.label));
        const age = numbers.find(({ from, to }) => {
          const start = tokens[from]?.start ?? 0;
          const after = text.slice(tokens[to]?.end).slice(0, 20);
          return (
            /\bi(?:['’]m| am) $/i.test(text.slice(Math.max(0, start - 6), start)) &&
            /^[ -]years? (?:old|of age)\b/i.test(after)
          );
        });
        if (ages[0] && !found[ages[0].path] && age) {
          add(ages[0], age.value, quote(speech, { from: age.from, to: age.to + 2 }));
        }

        const choices = [...only('enum'), ...only('enum[]')];
        const phrases = (field: Field) =>
          (field.options ?? [])
            .filter(isDistinct)
            .map(sequence)
            .filter((phrase) => phrase.length > 0);
        const hits = new Map(
          choices.map((field) => {
            const own = new Set(phrases(field).map(String));
            const elsewhere = choices
              .filter((other) => other !== field)
              .flatMap(phrases)
              .filter((phrase) => !own.has(String(phrase)));
            const all = findOptions(speech, field, chosen(field), mentions, elsewhere);
            return [field, all.filter(free)] as const;
          }),
        );
        // An option that several fields have, or an everyday word, needs its label close by.
        const name = (option: string) => sequence(option).join(' ');
        const shared = (field: Field, option: string) =>
          !isDistinct(option) ||
          choices.some((o) => o !== field && o.options?.some((x) => name(x) === name(option)));
        const vague = (field: Field, hit: Hit) =>
          shared(field, hit.option) || prose.some((at) => hit.from >= at.from && hit.to <= at.to);
        const contested = [...hits]
          .flatMap(([field, list]) => list.filter((hit) => !hit.out && vague(field, hit)))
          .filter((hit, index, all) => all.findIndex((other) => other.from === hit.from) === index)
          .sort((a, b) => a.from - b.from);
        const settled = align(speech, about(choices), contested);
        for (const [field, all] of hits) {
          const certain = new Set(
            all.filter(
              (hit) =>
                !vague(field, hit) ||
                settled.some(({ mention, value }) => {
                  return mention.field === field && value.from === hit.from;
                }),
            ),
          );
          if (field.type === 'enum[]') {
            // "Languages are Java and C": next to one that counts, the "C" does too.
            const beside = (a: Hit | undefined, b: Hit | undefined) =>
              a !== undefined &&
              b !== undefined &&
              /^\W*(?:(?:and|sharp|plus plus)\W*)*$/.test(between(speech, a.to, b.from));
            const spread = (hit: Hit, near: Hit | undefined, joined: boolean) => {
              if (near && joined && certain.has(near)) certain.add(hit);
            };
            for (const [index, hit] of all.entries()) {
              spread(hit, all[index - 1], beside(all[index - 1], hit));
            }
            for (const [index, hit] of [...all.entries()].reverse()) {
              spread(hit, all[index + 1], beside(hit, all[index + 1]));
            }
          }
          const list = all.filter((hit) => certain.has(hit));
          const wanted = list.filter((hit) => !hit.out);
          if (field.type === 'enum') {
            const last = wanted.at(-1);
            if (last) add(field, last.option, quote(speech, last));
          } else {
            const now = chosen(field);
            const gone = new Set<unknown>(list.filter((hit) => hit.out).map((hit) => hit.option));
            const removes = now.some((option) => gone.has(option));
            const first = list[0];
            const last = list.at(-1);
            if (!first || !last || (wanted.length === 0 && !removes)) continue;
            // "Add food", "I also like food": keep what's there.
            const said =
              text
                .slice(0, tokens[last.to + 2]?.end)
                .split(/[.;!?]\s/)
                .at(-1) ?? '';
            // "Only ham, no olives" says all there is to it. "Remove the olives" doesn't.
            const edits =
              wanted.length === 0 ||
              /\b(?:add|also|too|as well)\b/i.test(said) ||
              (removes && (REMOVES.test(said) || INSTEAD.test(said)));
            const kept = edits ? now.filter((option) => !gone.has(option)) : [];
            const options = [...new Set([...kept, ...wanted.map((hit) => hit.option)])];
            add(field, options, quote(speech, { from: first.from, to: last.to }));
          }
        }

        const switches = about(only('boolean'));
        const options = [...hits.values()].flat().filter((hit) => isDistinct(hit.option));
        for (const mention of switches) {
          const answer = readBoolean(speech, mention, switches, options);
          if (answer) add(mention.field, answer.value, quote(speech, answer.at));
        }
      }
      return found;
    },
  };
}
