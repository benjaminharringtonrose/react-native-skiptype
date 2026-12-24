import { asksForBlank, declines, isPlaceholder } from './blank';
import { findEvidence } from './evidence';
import { getPath, isEmpty, setPath } from './paths';
import type { StandardJsonSchema, StandardResult } from './standard';
import type { Field, FieldValue, Flag, Input, RawExtraction, Suggestion } from './types';
import { coerce, fromFormValue, sameValue, toFormValue } from './values';

/** What the user decided about a field, and the engine value they were looking at. */
export interface Decision {
  readonly basis: FieldValue;
  readonly included?: boolean;
  readonly value?: FieldValue;
}

export type IncludePolicy = (suggestion: Omit<Suggestion, 'included'>) => boolean;

export interface ReconcileOptions {
  readonly fields: readonly Field[];
  readonly raw: RawExtraction;
  readonly inputs: readonly Input[];
  readonly values: unknown;
  readonly decisions: ReadonlyMap<string, Decision>;
  readonly previous: Readonly<Record<string, Suggestion>>;
  readonly include: IncludePolicy;
  /** Issues by path from validating the form with the suggestions filled in. */
  readonly issues?: ReadonlyMap<string, string>;
}

/** The value a suggestion will have once user edits are taken into account. */
function settle(
  field: Field,
  raw: RawExtraction,
  decision: Decision | undefined,
): { value: FieldValue; basis: FieldValue; decision?: Decision } | null {
  const source = raw[field.path];
  const choice = field.type === 'enum' || field.type === 'enum[]';
  const blank =
    [source?.value, source?.quote].some(
      (said) => asksForBlank(said) || (!choice && declines(said)),
    ) ||
    (!choice && isPlaceholder(source?.value, source?.quote));
  const basis = blank ? undefined : coerce(source?.value, field);
  if (basis === undefined) {
    // An edit survives even if a later run no longer finds the field.
    return decision?.value === undefined
      ? null
      : { value: decision.value, basis: decision.basis, decision };
  }
  // A decision was about a specific value. New information resets it.
  const current = decision && sameValue(decision.basis, basis) ? decision : undefined;
  return { value: current?.value ?? basis, basis, decision: current };
}

/** Turn engine output into suggestions, reusing unchanged objects so rows do not re-render. */
export function reconcile(options: ReconcileOptions): Record<string, Suggestion> {
  const { raw, inputs, values, decisions, previous, include, issues } = options;
  const next: Record<string, Suggestion> = {};

  for (const field of options.fields) {
    const { path } = field;
    const settled = settle(field, raw, decisions.get(path));
    if (!settled) continue;
    const { value, decision } = settled;
    const current = fromFormValue(getPath(values, path), field);
    const edited = decision?.value !== undefined;
    // Keep the row while someone is typing in it, even if they pass through the old value.
    if (!edited && isSame(current, value, field)) continue;
    const source = raw[path];
    const found = source ? findEvidence(source, inputs) : { grounded: true };
    const issue = issues?.get(path) ?? rangeIssue(value, field);

    const flags: Flag[] = [];
    if (issue) flags.push('invalid');
    if (!edited) {
      if (!found.grounded) flags.push('ungrounded');
      if (source?.sure === false) flags.push('unsure');
      if (!isEmpty(current)) flags.push('overwrites');
    }

    const draft = {
      path,
      field,
      value,
      flags,
      edited,
      ...(found.evidence && { evidence: found.evidence }),
      ...(issue && { issue }),
    };
    const suggestion: Suggestion = {
      ...draft,
      included: decision?.included ?? (edited ? !issue : include(draft)),
    };
    const before = previous[path];
    next[path] = before && sameSuggestion(before, suggestion) ? before : suggestion;
  }
  return next;
}

/** Does the form hold this already? Text inputs store "34", and the order of choices is no news. */
function isSame(current: unknown, value: FieldValue, field: Field): boolean {
  if (field.type === 'enum[]' && Array.isArray(current) && Array.isArray(value)) {
    return sameValue([...current].sort(), [...value].sort());
  }
  if (typeof value === 'number' && typeof current === 'string') {
    return sameValue(coerce(current, field), value);
  }
  return sameValue(current, value);
}

function rangeIssue(value: FieldValue, field: Field): string | undefined {
  if (typeof value !== 'number') return undefined;
  if (field.minimum !== undefined && value < field.minimum)
    return `Must be at least ${field.minimum}`;
  if (field.maximum !== undefined && value > field.maximum)
    return `Must be at most ${field.maximum}`;
  return undefined;
}

function sameSuggestion(a: Suggestion, b: Suggestion): boolean {
  return (
    a.field === b.field &&
    a.included === b.included &&
    a.edited === b.edited &&
    a.issue === b.issue &&
    sameValue(a.value, b.value) &&
    sameValue(a.flags, b.flags) &&
    a.evidence?.quote === b.evidence?.quote &&
    a.evidence?.inputId === b.evidence?.inputId &&
    a.evidence?.range?.[0] === b.evidence?.range?.[0]
  );
}

/** Validate the form as it would be with every suggestion filled in. */
export function validate(
  schema: StandardJsonSchema,
  fields: readonly Field[],
  raw: RawExtraction,
  decisions: ReadonlyMap<string, Decision>,
  values: unknown,
): ReadonlyMap<string, string> | Promise<ReadonlyMap<string, string>> {
  const issues = new Map<string, string>();
  const check = schema['~standard'].validate;
  if (!check) return issues;

  let candidate = values ?? {};
  const paths: string[] = [];
  for (const field of fields) {
    const settled = settle(field, raw, decisions.get(field.path));
    if (!settled) continue;
    paths.push(field.path);
    candidate = setPath(candidate, field.path, toFormValue(settled.value, field));
  }

  const collect = (result: StandardResult): ReadonlyMap<string, string> => {
    for (const issue of result.issues ?? []) {
      const path = (issue.path ?? [])
        .map((part) => String(typeof part === 'object' ? part.key : part))
        .join('.');
      // An issue inside an array belongs to the array's field.
      const owner = paths.find((p) => path === p || path.startsWith(`${p}.`));
      if (owner && !issues.has(owner)) issues.set(owner, issue.message);
    }
    return issues;
  };
  const result = check(candidate);
  return result instanceof Promise ? result.then(collect) : collect(result);
}
