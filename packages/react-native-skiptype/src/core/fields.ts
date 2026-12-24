import type { JsonSchema, StandardJsonSchema } from './standard';
import { type Field, type FieldOverride, SkiptypeError } from './types';

/** A Standard JSON Schema (Zod 4.2+, ArkType), raw JSON Schema, or a field list. */
export type SchemaInput = StandardJsonSchema | JsonSchema | readonly Field[];

export type FieldOverrides = Readonly<Record<string, FieldOverride>>;

export function isStandard(schema: SchemaInput): schema is StandardJsonSchema {
  return '~standard' in schema;
}

/** `serialNumber` becomes `Serial number`. */
export function humanize(path: string): string {
  const words = path
    .slice(path.lastIndexOf('.') + 1)
    .replace(/([a-z\d])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Nobody should say these out loud, and their current value must not reach an engine. */
const SECRET = new RegExp(
  [
    '\\bpass ?(?:word|wd|code|phrase)|\\bpwd\\b|\\b(?:seed|recovery|secret) phrase\\b',
    '\\bpin(?: number)?$|\\botp\\b|\\b(?:verification|one time|2fa) code\\b',
    '\\b(?:api|secret|private) key\\b',
    '\\b(?:cvv|cvc|csc)\\d?\\b|\\bsecurity code$',
    '\\b(?:card|cc) (?:no|num|number|exp|expiry|expiration)\\b|\\b(?:credit|debit) card$',
    '\\b(?:account|routing) (?:no|num|number)\\b|\\bsort code\\b|\\biban\\b',
    '\\bssn\\b|\\bsocial security\\b|\\bnational insurance\\b|\\bitin\\b',
  ].join('|'),
);

/** Goes by the name and the title. Choices, such as "Pay by credit card", give nothing away. */
function isSecret(path: string, title: string | undefined, { type }: Kind): boolean {
  if (type === 'boolean' || type === 'enum' || type === 'enum[]') return false;
  const words = (text: string) =>
    text
      .replace(/([a-z\d])([A-Z])/g, '$1 $2')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .toLowerCase();
  return SECRET.test(words(path)) || SECRET.test(words(title ?? ''));
}

/** Two fields called "City" become "Home city" and "Work city". */
function tellApart(fields: readonly Field[], overrides: FieldOverrides): Field[] {
  const count = new Map<string, number>();
  for (const { label } of fields) count.set(label, (count.get(label) ?? 0) + 1);
  return fields.map((field) => {
    const { path, label } = field;
    const parent = path.slice(0, Math.max(0, path.lastIndexOf('.')));
    const override = overrides[path];
    if (count.get(label) === 1 || !parent || (override && override.label !== undefined))
      return field;
    // Keep "ZIP" as it is.
    const rest = /^\p{Lu}[^\p{Lu}]*$/u.test(label)
      ? label.charAt(0).toLowerCase() + label.slice(1)
      : label;
    return { ...field, label: `${humanize(parent)} ${rest}` };
  });
}

type Resolved = { schema: JsonSchema; title?: string; hint?: string };

/** Follow references and drop `null` branches until one concrete schema is left. */
function resolve(node: JsonSchema, root: JsonSchema, depth = 0): Resolved | null {
  if (depth > 16) return null;
  const own = { title: node.title, hint: node.description };
  const into = (next: JsonSchema): Resolved | null => {
    const inner = resolve(next, root, depth + 1);
    return inner && { ...inner, title: own.title ?? inner.title, hint: own.hint ?? inner.hint };
  };

  if (node.$ref) {
    const target = root.$defs?.[node.$ref.replace('#/$defs/', '')];
    return target ? into(target) : null;
  }
  const union = node.anyOf ?? node.oneOf;
  if (union) {
    // `z.email().or(z.literal(''))` is how people make an email optional.
    const branches = union.filter((b) => b.type !== 'null' && b.const !== '');
    if (branches.length === 1) return into(branches[0] as JsonSchema);
    // A union of literals is an enum in disguise.
    const values = branches.flatMap((b) => b.enum ?? (b.const === undefined ? [] : [b.const]));
    const literal = branches.every((b) => b.enum || b.const !== undefined);
    return literal ? { schema: { type: 'string', enum: values }, ...own } : null;
  }
  if (node.allOf?.length === 1) return into(node.allOf[0] as JsonSchema);
  return { schema: node, ...own };
}

function stringOptions(schema: JsonSchema): string[] | null {
  const values = schema.enum ?? (schema.const === undefined ? null : [schema.const]);
  if (!values) return null;
  const strings = values.filter((value) => value !== null && value !== '');
  return strings.length > 0 && strings.every((v) => typeof v === 'string')
    ? (strings as string[])
    : null;
}

type Kind = Pick<Field, 'type' | 'options' | 'format' | 'asDate' | 'minimum' | 'maximum'>;

function typeOf(schema: JsonSchema): Kind | null {
  const options = stringOptions(schema);
  if (options) return { type: 'enum', options };
  const literals = schema.enum ?? (schema.const === undefined ? [] : [schema.const]);
  if (literals.length > 0) {
    // The schema still refuses the values it doesn't list, such as `false` for `z.literal(true)`.
    if (literals.every((value) => typeof value === 'boolean')) return { type: 'boolean' };
    const numbers = literals.filter((value) => typeof value === 'number');
    if (numbers.length < literals.length) return null;
    return {
      type: numbers.every(Number.isInteger) ? 'integer' : 'number',
      minimum: Math.min(...numbers),
      maximum: Math.max(...numbers),
    };
  }

  const types = ([] as string[]).concat(schema.type ?? []).filter((type) => type !== 'null');
  if (types.length !== 1) return null;
  switch (types[0]) {
    case 'string':
      if (schema['x-date']) return { type: 'date', asDate: true };
      if (schema.format === 'date') return { type: 'date' };
      if (schema.format === 'time' || isTimePattern(schema.pattern)) return { type: 'time' };
      if (schema.format === 'date-time') return { type: 'datetime' };
      if (schema.format === 'email' || schema.format === 'uri') {
        return { type: 'string', format: schema.format };
      }
      return { type: 'string' };
    case 'number':
    case 'integer':
    case 'boolean':
      return { type: types[0] };
    default:
      return null;
  }
}

/** Zod describes `z.iso.time()` with a pattern and no `format`. */
function isTimePattern(pattern: string | undefined): boolean {
  if (!pattern) return false;
  try {
    const regex = new RegExp(pattern);
    return regex.test('23:59') && !regex.test('24:00') && !regex.test('a');
  } catch {
    return false;
  }
}

/** Zod writes the safe-integer range on every `z.int()`. That is noise to a model. */
function bound(value: number | undefined): number | undefined {
  return value === undefined || Math.abs(value) >= Number.MAX_SAFE_INTEGER ? undefined : value;
}

/** By default Zod throws on types JSON Schema cannot express. Skip those, and mark dates. */
const ZOD_OPTIONS = {
  unrepresentable: 'any',
  override(context: {
    zodSchema: { _zod?: { def?: { type?: string } } };
    jsonSchema: Record<string, unknown>;
  }) {
    if (context.zodSchema._zod?.def?.type === 'date') {
      Object.assign(context.jsonSchema, { type: 'string', format: 'date', 'x-date': true });
    }
  },
};

function warn(message: string): void {
  if (process.env.NODE_ENV !== 'production') console.warn(`[skiptype] ${message}`);
}

/**
 * Read the fillable fields out of a schema.
 *
 * Nested objects become dotted paths. Anything that cannot be filled from a
 * sentence, such as an array of objects, is skipped with a
 * development warning. Pass `false` for a field to skip it silently. Passwords, card and
 * account numbers and the like are skipped too, unless they have an override.
 */
export function getFields(input: SchemaInput, overrides: FieldOverrides = {}): Field[] {
  if (Array.isArray(input)) {
    return (input as readonly Field[]).flatMap((field) => {
      const override = overrides[field.path];
      return override === false ? [] : [{ ...field, ...override }];
    });
  }

  let root: JsonSchema;
  if (isStandard(input as SchemaInput)) {
    const standard = (input as StandardJsonSchema)['~standard'];
    if (!standard.jsonSchema) {
      throw new SkiptypeError(
        'not-configured',
        `This ${standard.vendor} schema cannot describe itself as JSON Schema. Use Zod 4.2 or newer, or pass JSON Schema.`,
      );
    }
    root = standard.jsonSchema.input({
      target: 'draft-2020-12',
      ...(standard.vendor === 'zod' && { libraryOptions: ZOD_OPTIONS }),
    }) as JsonSchema;
  } else {
    root = input as JsonSchema;
  }

  const fields: Field[] = [];
  const visit = (node: JsonSchema, path: string, required: boolean, depth: number): void => {
    const override = overrides[path];
    if (override === false) return;

    const resolved = resolve(node, root);
    const schema = resolved?.schema;

    if (schema?.properties && depth < 8) {
      const names = new Set(schema.required);
      for (const [key, child] of Object.entries(schema.properties)) {
        visit(child, path ? `${path}.${key}` : key, required && names.has(key), depth + 1);
      }
      return;
    }

    let kind = schema ? typeOf(schema) : null;
    if (!kind && schema?.type === 'array' && typeof schema.items === 'object') {
      const item = resolve(schema.items, root);
      const itemKind = item && typeOf(item.schema);
      if (itemKind?.type === 'enum') kind = { type: 'enum[]', options: itemKind.options };
      else if (itemKind?.type === 'string') kind = { type: 'string[]' };
    }
    if (!kind) {
      warn(
        `"${path}" cannot be filled and was skipped. Set fields["${path}"] to false to hide this.`,
      );
      return;
    }

    if (!override && isSecret(path, resolved?.title, kind)) {
      // Nobody expects to say a password, so only the less obvious ones are worth a word.
      if (!/pass/i.test(path)) {
        warn(
          `"${path}" looks private, so it's never filled by voice. Set fields["${path}"] to false to hide this, or to {} to fill it anyway.`,
        );
      }
      return;
    }

    fields.push({
      path,
      label: resolved?.title ?? humanize(path),
      ...(resolved?.hint && { hint: resolved.hint }),
      ...kind,
      // A list that may be empty has no answer missing.
      ...(required && !(kind.type.endsWith('[]') && !schema?.minItems) && { required }),
      ...(bound(schema?.minimum) !== undefined && { minimum: bound(schema?.minimum) }),
      ...(bound(schema?.maximum) !== undefined && { maximum: bound(schema?.maximum) }),
      ...override,
    });
  };
  visit(root, '', true, 0);

  for (const path of Object.keys(overrides)) {
    const known = fields.some((f) => f.path === path || f.path.startsWith(`${path}.`));
    if (overrides[path] !== false && !known) warn(`fields["${path}"] does not match any field.`);
  }
  return tellApart(fields, overrides);
}
