import * as fc from 'fast-check';
import { findEvidence } from '../src/core/evidence';
import { getPath, isEmpty, setPath } from '../src/core/paths';
import type { Field, Input } from '../src/core/types';
import { coerce, formatValue } from '../src/core/values';

const field = (type: Field['type'], extra: Partial<Field> = {}): Field => ({
  path: 'x',
  label: 'X',
  type,
  ...extra,
});

describe('coerce', () => {
  test.each<[Field['type'], unknown, unknown]>([
    ['string', '  hi ', 'hi'],
    ['string', 42, '42'],
    ['string', '  ', undefined],
    ['string', { a: 1 }, undefined],
    ['number', '2.5', 2.5],
    ['number', '', undefined],
    ['number', 'two', undefined],
    ['number', true, undefined],
    ['number', Number.POSITIVE_INFINITY, undefined],
    ['integer', 3, 3],
    ['integer', 3.5, undefined],
    ['boolean', 'Yes', true],
    ['boolean', false, false],
    ['boolean', 'maybe', undefined],
    ['date', '2026-02-28', '2026-02-28'],
    ['date', '2026-02-28T10:00:00Z', '2026-02-28'],
    ['date', '2026-02-30', undefined],
    ['date', 'tomorrow', undefined],
    ['time', '09:30', '09:30'],
    ['time', '25:00', undefined],
    ['datetime', '2026-01-02T10:00:00Z', '2026-01-02T10:00:00Z'],
    ['datetime', '2026-01-02Tnope', undefined],
    ['string[]', ['a', ' ', 'b', 'a'], ['a', 'b']],
    ['string[]', 'a', ['a']],
    ['string[]', [], undefined],
    ['number', null, undefined],
  ])('%s from %j', (type, input, expected) => expect(coerce(input, field(type))).toEqual(expected));

  it('matches options by value or label, whatever the case', () => {
    const kind = field('enum', { options: ['REPAIR'], optionLabels: { REPAIR: 'Repair visit' } });
    expect(coerce('repair', kind)).toBe('REPAIR');
    expect(coerce('Repair Visit', kind)).toBe('REPAIR');
    expect(coerce('other', kind)).toBeUndefined();
    expect(coerce(['repair', 'nope'], { ...kind, type: 'enum[]' })).toEqual(['REPAIR']);
    expect(formatValue(['REPAIR'], kind)).toBe('Repair visit');
  });
});

describe('findEvidence', () => {
  const said = (text: string, id = 'speech-1'): Input => ({ kind: 'speech', id, text });
  const photo: Input = { kind: 'photo', id: 'photo-2', uri: 'file://x.jpg' };

  it('finds the quote whatever the case and punctuation', () => {
    const text = 'Right — I didn’t finish. It took TWO hours, roughly.';
    const { evidence, grounded } = findEvidence({ value: 2, quote: 'took two hours' }, [
      said(text),
    ]);
    expect(grounded).toBe(true);
    expect(text.slice(...(evidence?.range as [number, number]))).toBe('took TWO hours');
  });

  it('rejects words that were never said', () => {
    expect(findEvidence({ value: 3, quote: 'three hours' }, [said('two hours')]).grounded).toBe(
      false,
    );
    expect(findEvidence({ value: 3 }, [said('two hours')]).grounded).toBe(false);
  });

  it('does not match part of a word', () => {
    expect(findEvidence({ value: 1, quote: 'one' }, [said('the phone rang')]).grounded).toBe(false);
  });

  it('prefers the latest input, because people correct themselves', () => {
    const inputs = [said('two hours', 'speech-1'), said('no, two hours', 'speech-2')];
    expect(findEvidence({ value: 2, quote: 'two hours' }, inputs).evidence?.inputId).toBe(
      'speech-2',
    );
  });

  it('trusts quotes from photos, but not photo claims about speech', () => {
    const inputs = [said('two hours'), photo];
    expect(findEvidence({ value: 'x', quote: 'SN 123', from: 'photo-2' }, inputs)).toEqual({
      grounded: true,
      evidence: { quote: 'SN 123', inputId: 'photo-2', kind: 'photo' },
    });
    expect(findEvidence({ value: 'x', quote: 'SN 123', from: 'speech-1' }, inputs).grounded).toBe(
      false,
    );
    expect(findEvidence({ value: 'x', quote: 'SN 123' }, inputs).evidence?.kind).toBe('photo');
  });

  it('works in other scripts', () => {
    expect(findEvidence({ value: 2, quote: 'два часа' }, [said('Заняло Два часа.')]).grounded).toBe(
      true,
    );
    expect(
      findEvidence({ value: 'x', quote: '2時間' }, [said('修理は 2時間 でした')]).grounded,
    ).toBe(true);
  });

  it('always reports a range that contains the quoted words', async () => {
    const word = fc.stringMatching(/^[a-zA-ZÀ-ÖØ-öø-ž0-9]{1,8}$/);
    await fc.assert(
      fc.property(
        fc.array(word, { minLength: 1, maxLength: 12 }),
        fc.nat(),
        fc.nat(),
        (words, a, b) => {
          const from = a % words.length;
          const to = from + 1 + (b % (words.length - from));
          const text = `“${words.join(', ')}!”`;
          const quote = words.slice(from, to).join(' ');
          const { evidence, grounded } = findEvidence({ value: 1, quote }, [said(text)]);
          expect(grounded).toBe(true);
          const found = text.slice(...(evidence?.range as [number, number]));
          expect(found.toLowerCase()).toBe(words.slice(from, to).join(', ').toLowerCase());
        },
      ),
    );
  });
});

describe('paths', () => {
  it('reads and writes without touching the source', () => {
    const source = { a: { b: 1 }, keep: {} };
    const next = setPath(source, 'a.c', 2);
    expect(next).toEqual({ a: { b: 1, c: 2 }, keep: {} });
    expect(source.a).toEqual({ b: 1 });
    expect(next.keep).toBe(source.keep);
    expect(setPath({ list: [1, 2] }, 'list.1', 3)).toEqual({ list: [1, 3] });
    expect(getPath(null, 'a.b')).toBeUndefined();
  });

  it('refuses paths that reach the prototype', () => {
    setPath({}, '__proto__.polluted', true);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });

  it('counts false and zero as answers', () => {
    expect([false, 0].some(isEmpty)).toBe(false);
    expect([undefined, null, '', []].every(isEmpty)).toBe(true);
  });
});
