import { leavesBlank } from '../core/blank';
import type { Engine, Field, RawSuggestion } from '../core/types';
import { asksForEmail, isProse, readAnswer } from './answers';
import { findDates, findTimes, type TextSpan } from './dates';
import { findNumbers } from './numbers';
import {
  align,
  between,
  findMentions,
  listen,
  type Mention,
  negation,
  quote,
  type Span,
  type Speech,
  sequence,
} from './words';

/** Options that turn up in any sentence, such as "OR" for Oregon. They need their label. */
const ORDINARY = /^(?:yes|no|other|none|may|any|all|new|one|not|and|the|.{1,2})$/;

const YES = /^(?:yes|yeah|yep|sure|true|on|fine|ok|okay|good|great|correct)$/;
const NO = /^(?:no|nope|not|never|off|false|isn't)$/;
/** After "is", these say nothing about yes or no: "the newsletter is what I want". */
const PLAIN = /^(?:what|something|the|a|an|for|to|in|at|and|all)$/;

const FULL_NAME = /(?:^|\b(?:my|the|full)\s|[.,;!?]\s)name(?:['’]s|\s(?:is|was))\s+/i;

interface Hit extends Span {
  readonly option: string;
}

/** Every place one of the field's options is said, unless it's turned down. */
function findOptions(speech: Speech, field: Field): Hit[] {
  const { stems, tokens } = speech;
  const hits: Hit[] = [];
  for (const option of field.options ?? []) {
    const phrases = new Set([option, field.optionLabels?.[option] ?? option]);
    for (const phrase of phrases) {
      const wanted = sequence(phrase);
      if (wanted.length === 0) continue;
      stems.forEach((_, from) => {
        const to = from + wanted.length - 1;
        if (!wanted.every((word, n) => stems[from + n] === word)) return;
        hits.push({ option, from, to });
      });
    }
  }
  // "Extra large" isn't also "large".
  const covered = (hit: Hit, index: number) =>
    hits.some((other, n) => {
      const longer = other.to - other.from - (hit.to - hit.from);
      const over = other.from <= hit.to && other.to >= hit.from;
      return over && (longer > 0 || (longer === 0 && n < index));
    });
  const whole = hits.filter((hit, index) => !covered(hit, index)).sort((a, b) => a.from - b.from);
  return whole.filter((hit) => {
    const no = negation(speech, hit);
    if (no === undefined) return true;
    // "Black no white" corrects itself.
    return (
      field.type === 'enum' &&
      tokens[no]?.text === 'no' &&
      !between(speech, no - 1, no).includes(',') &&
      whole.some((other) => other.to === no - 1)
    );
  });
}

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
  const no = negation(speech, mention);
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

        const mentions = findMentions(speech, fields);
        /** Words that are someone's answer already: "White" in "last name is White". */
        const used: Span[] = [];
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
          if (!free(mention) || (said !== label.join(' ') && said !== short)) continue;
          if (emails.includes(field) && emails.length === 1 && text.includes('@')) continue;
          const answer = readAnswer(speech, mention, fields);
          if (!answer) continue;
          if (!isProse(field)) {
            const to = tokens.findLastIndex((token) => token.start < answer.end);
            used.push({ from: mention.from, to });
          }
          const value =
            field.type === 'string'
              ? answer.value
              : answer.value
                  .split(/,|\band\b/)
                  .map((item) => item.replace(/^\s*(?:(?:um+|uh+|also)\b[\s,]*)+/i, '').trim())
                  .filter(Boolean);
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

        const dates = findDates(speech, today).filter(free);
        const times = findTimes(speech).filter(free);
        for (const [type, spans] of [
          ['date', dates],
          ['time', times],
        ] as const) {
          const list = only(type);
          const put = (field: Field, span: TextSpan) =>
            add(field, span.value, span.quote, span.sure !== false);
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

        const choices = [...only('enum'), ...only('enum[]')];
        const hits = new Map(
          choices.map((field) => [field, findOptions(speech, field).filter(free)] as const),
        );
        // An option that several fields have, or an everyday word, needs its label close by.
        const name = (option: string) => sequence(option).join(' ');
        const shared = (field: Field, option: string) =>
          ORDINARY.test(option.toLowerCase()) ||
          choices.some((o) => o !== field && o.options?.some((x) => name(x) === name(option)));
        const contested = [...hits]
          .flatMap(([field, list]) => list.filter((hit) => shared(field, hit.option)))
          .filter((hit, index, all) => all.findIndex((other) => other.from === hit.from) === index)
          .sort((a, b) => a.from - b.from);
        const settled = align(speech, about(choices), contested);
        for (const [field, all] of hits) {
          const list = all.filter(
            (hit) =>
              !shared(field, hit.option) ||
              settled.some(({ mention, value }) => {
                return mention.field === field && value.from === hit.from;
              }),
          );
          const first = list[0];
          const last = list.at(-1);
          if (!first || !last) continue;
          if (field.type === 'enum') add(field, last.option, quote(speech, last));
          else {
            // "Add food", "I also like food": keep what's there.
            const said =
              text
                .slice(0, tokens[last.to + 2]?.end)
                .split(/[.;!?]\s/)
                .at(-1) ?? '';
            const more = /\b(?:add|also|too|as well)\b/i.test(said) ? values[field.path] : [];
            const before = Array.isArray(more) ? more : [];
            const options = [...new Set([...before, ...list.map((hit) => hit.option)])];
            add(field, options, quote(speech, { from: first.from, to: last.to }));
          }
        }

        const switches = about(only('boolean'));
        for (const mention of switches) {
          const answer = readBoolean(speech, mention, switches);
          if (answer) add(mention.field, answer.value, quote(speech, answer.at));
        }
      }
      return found;
    },
  };
}
