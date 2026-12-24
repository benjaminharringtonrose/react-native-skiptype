import {
  createFallbackEngine,
  createKeywordEngine,
  type ExtractRequest,
  type Field,
} from '../src/core';
import { createMockEngine } from '../src/testing';

const FIELDS: Field[] = [
  { path: 'boilerMake', type: 'string', label: 'Boiler make' },
  {
    path: 'work',
    type: 'enum',
    label: 'Type of work',
    options: ['repair', 'annual_service'],
    optionLabels: { annual_service: 'Annual service' },
  },
  { path: 'hours', type: 'number', label: 'Hours worked' },
  { path: 'pressure', type: 'number', label: 'Pressure' },
  { path: 'safe', type: 'boolean', label: 'Safe to use' },
  { path: 'nextVisit', type: 'date', label: 'Next visit' },
  { path: 'arrived', type: 'time', label: 'Arrived at' },
  { path: 'parts', type: 'string[]', label: 'Parts' },
];

const request = (...texts: string[]): ExtractRequest => ({
  fields: FIELDS,
  inputs: texts.map((text, index) => ({ id: `speech-${index + 1}`, text })),
  values: {},
  today: '2026-01-31',
});
const context = { signal: new AbortController().signal, onPartial: () => {} };
const extract = async (...texts: string[]) => {
  const raw = await createKeywordEngine().extract(request(...texts), context);
  return Object.fromEntries(Object.entries(raw).map(([path, { value }]) => [path, value]));
};

describe('keyword engine', () => {
  test.each<[string, Record<string, unknown>]>([
    ['The boiler make is Worcester Bosch, all good', { boilerMake: 'Worcester Bosch' }],
    ['I did the annual service', { work: 'annual_service' }],
    ['It took two and a half hours', { hours: 2.5 }],
    ['Hours worked: 3.5. Pressure was 1.2 bar', { hours: 3.5, pressure: 1.2 }],
    ['twenty one hours', { hours: 21 }],
    ['It is safe', { safe: true }],
    ['It is not safe', { safe: false }],
    ['Come back tomorrow', { nextVisit: '2026-02-01' }],
    ['Next visit 2026-03-04', { nextVisit: '2026-03-04' }],
    ['I arrived at 9:15 am', { arrived: '09:15' }],
    ['got here at 2pm', { arrived: '14:00' }],
    ['The parts were a valve, a pump and a seal.', { parts: ['a valve', 'a pump', 'a seal'] }],
    ['Lovely weather today', { nextVisit: '2026-01-31' }],
    ['Hello there', {}],
    // As browsers write it: no punctuation anywhere.
    [
      'the boiler make is Worcester Bosch and the pressure was 1.2 hours worked 3 safe to use',
      { boilerMake: 'Worcester Bosch', pressure: 1.2, hours: 3, safe: true },
    ],
    ['boiler make is Ideal I also changed a part', { boilerMake: 'Ideal' }],
    ['boiler make is Ideal not safe to use', { boilerMake: 'Ideal', safe: false }],
    // A label only ends an answer when a value follows it.
    ['boiler make is High Pressure Systems', { boilerMake: 'High Pressure Systems' }],
  ])('%s', async (text, expected) => expect(await extract(text)).toEqual(expected));

  it('lets later inputs correct earlier ones', async () => {
    expect(await extract('It took two hours', 'no, three hours')).toEqual({ hours: 3 });
  });

  it('is unsure when an option ends a name, and never cuts a punctuated one', async () => {
    const make = async (text: string) =>
      (await createKeywordEngine().extract(request(text), context)).boilerMake;
    expect(await make('boiler make is Ideal repair')).toMatchObject({
      value: 'Ideal',
      sure: false,
    });
    expect(await make('The boiler make is Acme Repair.')).toMatchObject({ value: 'Acme Repair' });
  });

  it('stays fast on long runs of spaces', async () => {
    const started = performance.now();
    await extract(`parts were a${' '.repeat(100_000)}b pressure 1`);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it.each([
    'Notes - let’s leave it empty',
    'Notes, let’s leave it empty.',
    'Leave the notes blank',
    'skip the notes',
    'don’t fill in the notes',
    'notes is leave it blank for now',
  ])('leaves a field empty when asked: %s', async (text) => {
    const fields: Field[] = [{ path: 'notes', type: 'string', label: 'Notes' }];
    const raw = await createKeywordEngine().extract(
      { ...request('Notes: bring a ladder', text), fields },
      context,
    );
    expect(raw).toEqual({});
  });

  it('ends an answer where the email address starts', async () => {
    const fields: Field[] = [
      { path: 'last', type: 'string', label: 'Last name' },
      { path: 'email', type: 'string', label: 'Email' },
    ];
    const text = 'last name is Morris email annmorris@example.com';
    const raw = await createKeywordEngine().extract({ ...request(text), fields }, context);
    expect(raw).toMatchObject({
      last: { value: 'Morris' },
      email: { value: 'annmorris@example.com' },
    });
  });

  it('reads nothing from inside an email address', async () => {
    const fields: Field[] = [
      { path: 'email', type: 'string', label: 'Email' },
      { path: 'age', type: 'integer', label: 'Age' },
      { path: 'likes', type: 'enum[]', label: 'Likes', options: ['music'] },
    ];
    const text = 'Email is sam.music34@example.com age 40';
    const raw = await createKeywordEngine().extract({ ...request(text), fields }, context);
    expect(raw).toMatchObject({ email: { value: 'sam.music34@example.com' }, age: { value: 40 } });
    expect(raw).not.toHaveProperty('likes');
  });

  it('quotes words that are really there', async () => {
    const text = 'Annual service on site; took two hours, and it is not safe';
    const raw = await createKeywordEngine().extract(request(text), context);
    for (const { quote } of Object.values(raw)) expect(text).toContain(quote);
    expect(Object.keys(raw)).toHaveLength(3);
  });
});

describe('fallback engine', () => {
  const reply = { hours: { value: 1 } };

  it('skips engines that are unavailable or fail', async () => {
    const onFallback = jest.fn();
    const missing = { ...createMockEngine({}), name: 'missing', isAvailable: () => false };
    const broken = { ...createMockEngine(new Error('x')), name: 'broken' };
    const engine = createFallbackEngine([missing, broken, createMockEngine(reply)], { onFallback });
    expect(engine.name).toBe('missing → broken → mock');
    await expect(engine.extract(request('hi'), context)).resolves.toBe(reply);
    expect(onFallback.mock.calls.map(([skipped]) => skipped.name)).toEqual(['missing', 'broken']);
  });

  it('throws the last failure when nothing works', async () => {
    await expect(
      createFallbackEngine([
        createMockEngine(new Error('first')),
        createMockEngine(new Error('last')),
      ]).extract(request('hi'), context),
    ).rejects.toThrow('last');
    await expect(createFallbackEngine([]).extract(request('hi'), context)).rejects.toThrow(
      'No engine',
    );
  });

  it('moves on from an engine that never answers, and ignores it from then on', async () => {
    jest.useFakeTimers();
    try {
      let late: ((partial: object) => void) | undefined;
      let signal: AbortSignal | undefined;
      const hangs = {
        name: 'hangs',
        extract: (_: unknown, given: typeof context) => {
          late = given.onPartial;
          signal = given.signal;
          return new Promise<never>(() => {});
        },
      };
      const onPartial = jest.fn();
      const onFallback = jest.fn();
      const answer = createFallbackEngine([hangs, createMockEngine(reply, { delay: 5000 })], {
        timeout: 2000,
        onFallback,
      }).extract(request('hi'), { ...context, onPartial });
      await jest.advanceTimersByTimeAsync(1999);
      expect(onFallback).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      expect(onFallback).toHaveBeenCalledWith(hangs, expect.objectContaining({ code: 'timeout' }));
      expect(signal?.aborted).toBe(true);
      const before = onPartial.mock.calls.length;
      late?.({ hours: { value: 1 } });
      expect(onPartial).toHaveBeenCalledTimes(before);
      // The last engine isn't held to the limit.
      await jest.advanceTimersByTimeAsync(5000);
      await expect(answer).resolves.toBe(reply);
    } finally {
      jest.useRealTimers();
    }
  });

  it('gives up on an availability check that never answers', async () => {
    const hangs = createMockEngine(reply);
    const engine = createFallbackEngine(
      [{ ...hangs, isAvailable: () => new Promise<boolean>(() => {}) }, createMockEngine(reply)],
      { timeout: 5 },
    );
    await expect(engine.extract(request('hi'), context)).resolves.toBe(reply);
    expect(hangs.requests).toHaveLength(0);
  });

  it('passes a cancel on to the engine that is running', async () => {
    const abort = new AbortController();
    const stops = {
      name: 'stops',
      extract: (_: unknown, { signal }: typeof context) =>
        new Promise<never>((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('stopped'))),
        ),
    };
    const second = createMockEngine(reply);
    const answer = createFallbackEngine([stops, second]).extract(request('hi'), {
      ...context,
      signal: abort.signal,
    });
    abort.abort();
    await expect(answer).rejects.toThrow('stopped');
    expect(second.requests).toHaveLength(0);
  });

  it('does not move on after a cancel', async () => {
    const abort = new AbortController();
    abort.abort();
    const second = createMockEngine(reply);
    const engine = createFallbackEngine([createMockEngine(new Error('aborted')), second]);
    await expect(
      engine.extract(request('hi'), { ...context, signal: abort.signal }),
    ).rejects.toThrow('aborted');
    expect(second.requests).toHaveLength(0);
  });

  it('only speculates when every engine is free', async () => {
    const [free, paid] = [true, false].map((speculative) =>
      createMockEngine(reply, { speculative }),
    );
    expect(createFallbackEngine([free, free] as never).speculative).toBe(true);
    expect(createFallbackEngine([free, paid] as never).speculative).toBe(false);
    const warmup = jest.fn();
    await createFallbackEngine([{ ...free, warmup } as never]).warmup?.();
    expect(warmup).toHaveBeenCalled();
  });
});
