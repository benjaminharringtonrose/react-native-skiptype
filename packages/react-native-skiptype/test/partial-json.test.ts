import * as fc from 'fast-check';
import { parsePartialJson } from '../src/core/partial-json';

describe('parsePartialJson', () => {
  it('parses complete JSON', () => {
    expect(parsePartialJson('{"a":{"value":1}}')).toEqual({ a: { value: 1 } });
  });

  it('ignores Markdown fences and prose around the object', () => {
    expect(parsePartialJson('Sure!\n```json\n{"a":1}\n```\nDone.')).toEqual({ a: 1 });
    expect(parsePartialJson('{"a":1} and {that} is it')).toEqual({ a: 1 });
  });

  it('returns undefined before an object starts', () => {
    expect(parsePartialJson('')).toBeUndefined();
    expect(parsePartialJson('Let me see')).toBeUndefined();
  });

  it('keeps a suggestion back until all of it has arrived', () => {
    const text = '{"make":{"value":"Vaillant","quote":"a Vaillant"},"hours":{"value":2,"quo';
    expect(parsePartialJson(text)).toEqual({ make: { value: 'Vaillant', quote: 'a Vaillant' } });
  });

  it('never shows a number that could still grow', () => {
    expect(parsePartialJson('{"a":12')).toEqual({});
    expect(parsePartialJson('{"a":12,')).toEqual({ a: 12 });
  });

  it('handles escapes that are cut in half', () => {
    expect(parsePartialJson('{"a":"x\\')).toEqual({});
    expect(parsePartialJson('{"a":"x\\u00')).toEqual({});
    expect(parsePartialJson('{"a":"\\"}","b":1,')).toEqual({ a: '"}', b: 1 });
  });

  it('cannot be used to set a prototype', () => {
    const result = parsePartialJson('{"__proto__":{"evil":true},"a":1,');
    expect((result as { evil?: boolean }).evil).toBeUndefined();
  });

  it('gives up on absurd nesting instead of overflowing the stack', () => {
    expect(parsePartialJson(`{"a":${'['.repeat(100_000)}`)).toEqual({ a: [] });
  });

  it('only ever reports values from the final object, wherever the text is cut', async () => {
    // `__proto__` is dropped on purpose, at any depth.
    const objects = fc
      .dictionary(fc.string({ minLength: 1 }), fc.jsonValue())
      .filter((object) => !JSON.stringify(object).includes('__proto__'));
    await fc.assert(
      fc.property(objects, fc.nat(), (object, cut) => {
        const text = JSON.stringify(object);
        const partial = parsePartialJson(text.slice(0, cut % (text.length + 1))) ?? {};
        const whole = JSON.parse(text);
        for (const [name, value] of Object.entries(partial)) {
          // A list directly inside the object may still be growing.
          const sofar = Array.isArray(value) ? whole[name].slice(0, value.length) : whole[name];
          expect(value).toEqual(sofar);
        }
      }),
      { numRuns: 500 },
    );
  });
});
