import { z } from 'zod';
import { getFields, humanize } from '../src/core/fields';

const types = (schema: Parameters<typeof getFields>[0]) =>
  Object.fromEntries(getFields(schema).map((field) => [field.path, field.type]));

describe('getFields', () => {
  let warn: jest.SpyInstance;
  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => warn.mockRestore());

  it('reads every supported Zod type', () => {
    expect(
      types(
        z.object({
          text: z.string(),
          email: z.email(),
          number: z.number(),
          coerced: z.coerce.number(),
          integer: z.int(),
          boolean: z.boolean(),
          kind: z.enum(['a', 'b']),
          literals: z.union([z.literal('a'), z.literal('b')]),
          one: z.literal('only'),
          date: z.iso.date(),
          time: z.iso.time(),
          datetime: z.iso.datetime(),
          tags: z.array(z.string()),
          kinds: z.array(z.enum(['a', 'b'])),
          optional: z.string().optional(),
          nullable: z.iso.date().nullable(),
          withDefault: z.number().default(1),
        }),
      ),
    ).toEqual({
      text: 'string',
      email: 'string',
      number: 'number',
      coerced: 'number',
      integer: 'integer',
      boolean: 'boolean',
      kind: 'enum',
      literals: 'enum',
      one: 'enum',
      date: 'date',
      time: 'time',
      datetime: 'datetime',
      tags: 'string[]',
      kinds: 'enum[]',
      optional: 'string',
      nullable: 'date',
      withDefault: 'number',
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it('flattens nested objects and tracks whether they are required', () => {
    const fields = getFields(
      z.object({
        customer: z.object({ name: z.string() }),
        site: z.object({ code: z.string() }).optional(),
      }),
    );
    expect(fields).toEqual([
      { path: 'customer.name', type: 'string', label: 'Name', required: true },
      { path: 'site.code', type: 'string', label: 'Code' },
    ]);
  });

  it('uses titles, descriptions and limits', () => {
    const [field] = getFields(
      z.object({
        hours: z.number().min(0.5).max(12).meta({ title: 'Hours worked', description: 'On site' }),
      }),
    );
    expect(field).toEqual({
      path: 'hours',
      type: 'number',
      label: 'Hours worked',
      hint: 'On site',
      required: true,
      minimum: 0.5,
      maximum: 12,
    });
  });

  it('leaves out the safe-integer limits Zod adds', () => {
    expect(getFields(z.object({ count: z.int() }))[0]).not.toHaveProperty('maximum');
  });

  it('applies overrides', () => {
    const schema = z.object({
      make: z.string(),
      secret: z.string(),
      card: z.object({ no: z.string() }),
    });
    const fields = getFields(schema, {
      make: { label: 'Manufacturer', hint: 'On the front panel' },
      secret: false,
      card: false,
    });
    expect(fields).toEqual([
      {
        path: 'make',
        type: 'string',
        label: 'Manufacturer',
        hint: 'On the front panel',
        required: true,
      },
    ]);
  });

  it('warns about fields it cannot fill and overrides that match nothing', () => {
    getFields(z.object({ parts: z.array(z.object({ id: z.string() })) }), { typo: { label: 'x' } });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"parts" cannot be filled'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('fields["typo"]'));
  });

  it('follows references in plain JSON Schema', () => {
    expect(
      types({
        type: 'object',
        properties: { a: { $ref: '#/$defs/Kind' }, b: { allOf: [{ type: 'boolean' }] } },
        $defs: { Kind: { enum: ['x', 'y'] } },
      }),
    ).toEqual({ a: 'enum', b: 'boolean' });
  });

  it('survives a schema that refers to itself', () => {
    const Node: z.ZodType = z.object({
      name: z.string(),
      get child() {
        return Node.optional();
      },
    });
    const paths = getFields(z.object({ root: Node })).map((field) => field.path);
    expect(paths).toContain('root.name');
    expect(paths.length).toBeLessThan(12);
  });

  it('accepts a list of fields', () => {
    const list = [
      { path: 'a', type: 'string', label: 'A' },
      { path: 'b', type: 'string', label: 'B' },
    ] as const;
    expect(getFields(list, { b: false, a: { label: 'First' } })).toEqual([
      { path: 'a', type: 'string', label: 'First' },
    ]);
  });

  it('explains itself when a schema library is too old', () => {
    const old = { '~standard': { vendor: 'zod' } } as never;
    expect(() => getFields(old)).toThrow(/Zod 4\.2/);
  });
});

test.each([
  ['serialNumber', 'Serial number'],
  ['customer.first_name', 'First name'],
  ['x', 'X'],
])('humanize(%s)', (path, label) => expect(humanize(path)).toBe(label));
