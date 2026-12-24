import { z } from 'zod';
import {
  createSkiptype,
  type Engine,
  type RawExtraction,
  SkiptypeError,
  type SkiptypeOptions,
} from '../src/core';
import { createMockEngine, createMockForm, createMockVoice, speak } from '../src/testing';

const schema = z.object({
  make: z.string(),
  work: z.enum(['repair', 'service']),
  hours: z.number().min(0).max(24),
  safe: z.boolean().optional(),
});

const REPLY: RawExtraction = {
  make: { value: 'Vaillant', quote: 'a Vaillant' },
  hours: { value: 2, quote: 'two hours' },
};
const SPEECH = 'It is a Vaillant and took two hours';

function setup(options: Partial<SkiptypeOptions> = {}, values: Record<string, unknown> = {}) {
  const form = createMockForm(values);
  const voice = createMockVoice();
  const engine = options.engine ?? createMockEngine(REPLY);
  const skiptype = createSkiptype({ schema, form, voice, engine, review: true, ...options });
  return { form, voice, engine, skiptype, state: skiptype.getState };
}

/** An engine whose replies are released by hand. */
function manualEngine(speculative = false) {
  const calls: Array<{
    text: string;
    signal: AbortSignal;
    partial: (raw: RawExtraction) => void;
    resolve: (raw: RawExtraction) => void;
    reject: (error: unknown) => void;
  }> = [];
  const engine: Engine = {
    name: 'manual',
    speculative,
    extract: (request, { signal, onPartial }) =>
      new Promise((resolve, reject) => {
        const last = request.inputs.at(-1);
        calls.push({
          text: last?.text ?? '',
          signal,
          partial: onPartial,
          resolve,
          reject,
        });
      }),
  };
  return { engine, calls };
}

const flush = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 0, 31, 9) }));
afterEach(() => jest.useRealTimers());

describe('filling by voice', () => {
  it('goes from speech to a filled form and back', async () => {
    const onApply = jest.fn();
    const { form, voice, skiptype, state } = setup({ onApply }, { make: '' });

    const listening = skiptype.listen();
    expect(state().status).toBe('starting');
    await listening;
    expect(state().status).toBe('listening');

    voice.say('It is a');
    voice.say(SPEECH);
    expect(state().transcript).toBe(SPEECH);
    skiptype.stopListening();
    expect(state().status).toBe('thinking');
    await flush();

    expect(state().status).toBe('review');
    expect(state().paths).toEqual(['make', 'hours']);
    expect(state().suggestions.hours).toMatchObject({
      value: 2,
      included: true,
      flags: [],
      evidence: { quote: 'two hours', inputId: 'speech-1' },
    });
    expect(form.values).toEqual({ make: '' });

    expect(skiptype.apply()).toEqual({ make: 'Vaillant', hours: 2 });
    expect(onApply).toHaveBeenCalledWith({ make: 'Vaillant', hours: 2 });
    expect(form.values).toEqual({ make: 'Vaillant', hours: 2 });
    expect(state().status).toBe('applied');

    skiptype.undo();
    expect(form.values).toEqual({ make: '', hours: undefined });
    expect(state().status).toBe('review');
  });

  it('sends the engine fields, values, date and vocabulary', async () => {
    const engine = createMockEngine({});
    const { voice, skiptype } = setup(
      { engine, instructions: 'Gas boilers only', locale: 'en-GB', fields: { safe: false } },
      { make: 'Ideal' },
    );
    await skiptype.listen();
    expect(voice.options).toEqual({
      locale: 'en-GB',
      vocabulary: ['Make', 'Work', 'repair', 'service', 'Hours'],
    });
    voice.say('hello');
    skiptype.stopListening();
    await flush();
    expect(engine.requests[0]).toMatchObject({
      today: '2026-01-31',
      locale: 'en-GB',
      instructions: 'Gas boilers only',
      values: { make: 'Ideal' },
      inputs: [{ id: 'speech-1', text: 'hello' }],
    });
    expect(engine.requests[0]?.fields.map((field) => field.path)).toEqual([
      'make',
      'work',
      'hours',
    ]);
  });

  it('goes back to idle when nothing was said', async () => {
    const engine = createMockEngine(REPLY);
    const { voice, skiptype, state } = setup({ engine });
    await skiptype.listen();
    voice.end();
    await flush();
    expect(state().status).toBe('idle');
    expect(engine.requests).toHaveLength(0);
  });

  it('does not wait forever for a recognizer that never confirms the end', async () => {
    const voice = {
      start: async (handlers: { onTranscript(text: string): void }) => {
        handlers.onTranscript(SPEECH);
        return { stop() {}, abort() {} };
      },
    };
    const { skiptype, state } = setup({ voice });
    await skiptype.listen();
    skiptype.stopListening();
    await jest.advanceTimersByTimeAsync(1500);
    expect(state().status).toBe('review');
  });

  it('stops cleanly if the user lets go before the microphone opens', async () => {
    const { voice, skiptype, state } = setup();
    const listening = skiptype.listen();
    skiptype.stopListening();
    await listening;
    await flush();
    expect(voice.listening).toBe(false);
    expect(state().status).toBe('idle');
  });

  it('reports microphone levels without touching state', async () => {
    const { voice, skiptype } = setup();
    const onLevel = jest.fn();
    const onState = jest.fn();
    await skiptype.listen();
    skiptype.onLevel(onLevel);
    skiptype.subscribe(onState);
    voice.level(0.5);
    voice.level(9);
    expect(onLevel.mock.calls).toEqual([[0.5], [1]]);
    expect(onState).not.toHaveBeenCalled();
  });

  it('uses a second recording to correct the first', async () => {
    const engine = createMockEngine((request) =>
      request.inputs.length === 1
        ? REPLY
        : { ...REPLY, hours: { value: 3, quote: 'three hours', from: 'speech-2' } },
    );
    const { voice, skiptype, state } = setup({ engine });
    await skiptype.listen();
    voice.say(SPEECH);
    voice.end();
    await flush();
    skiptype.include('hours', false);

    await skiptype.listen();
    voice.say('No, three hours');
    voice.end();
    await flush();
    // The old decision was about the old value.
    expect(state().suggestions.hours).toMatchObject({ value: 3, included: true });
    expect(state().inputs).toHaveLength(2);
  });
});

describe('speculative extraction', () => {
  it('has the answer ready when the user stops', async () => {
    const { engine, calls } = manualEngine(true);
    const onExtract = jest.fn();
    const { voice, skiptype, state } = setup({ engine, onExtract });
    await skiptype.listen();
    voice.say(SPEECH);
    await jest.advanceTimersByTimeAsync(400);
    expect(calls).toHaveLength(1);
    await jest.advanceTimersByTimeAsync(700);
    calls[0]?.resolve(REPLY);
    await flush();
    expect(state()).toMatchObject({ status: 'listening', paths: ['make', 'hours'] });

    // The recognizer tidies up its final transcript.
    voice.say(`${SPEECH}.`.replace('It is', 'it is'));
    skiptype.stopListening();
    expect(state().status).toBe('review');
    await flush();
    expect(calls).toHaveLength(1);
    expect(onExtract).toHaveBeenCalledWith({
      engine: 'manual',
      duration: 700,
      wait: 0,
      suggestions: 2,
    });
  });

  it('joins a run that is still going, and reports the shorter wait', async () => {
    const { engine, calls } = manualEngine(true);
    const onExtract = jest.fn();
    const { voice, skiptype, state } = setup({ engine, onExtract });
    await skiptype.listen();
    voice.say(SPEECH);
    await jest.advanceTimersByTimeAsync(1000);
    skiptype.stopListening();
    expect(state().status).toBe('thinking');
    await jest.advanceTimersByTimeAsync(200);
    calls[0]?.resolve(REPLY);
    await flush();
    expect(calls).toHaveLength(1);
    expect(onExtract.mock.calls[0][0]).toMatchObject({ duration: 800, wait: 200 });
  });

  it('drops a run when the user says more', async () => {
    const { engine, calls } = manualEngine(true);
    const { voice, skiptype, state } = setup({ engine });
    await skiptype.listen();
    voice.say('It is a Vaillant');
    await jest.advanceTimersByTimeAsync(400);
    voice.say(SPEECH);
    skiptype.stopListening();
    expect(calls).toHaveLength(2);
    expect(calls[0]?.signal.aborted).toBe(true);
    calls[0]?.resolve({ make: { value: 'Stale', quote: 'Vaillant' } });
    await flush();
    expect(state().paths).toEqual([]);
    calls[1]?.resolve(REPLY);
    await flush();
    expect(state().suggestions.make?.value).toBe('Vaillant');
  });

  it('keeps quiet when a speculative run fails, then tries again', async () => {
    const { engine, calls } = manualEngine(true);
    const { voice, skiptype, state } = setup({ engine });
    await skiptype.listen();
    voice.say(SPEECH);
    await jest.advanceTimersByTimeAsync(400);
    calls[0]?.reject(new Error('busy'));
    await flush();
    expect(state().status).toBe('listening');
    skiptype.stopListening();
    calls[1]?.resolve(REPLY);
    await flush();
    expect(state().status).toBe('review');
  });

  it('treats a changed decimal as new information', async () => {
    const { engine, calls } = manualEngine(true);
    const { voice, skiptype } = setup({ engine });
    await skiptype.listen();
    voice.say('it took 2.5 hours');
    await jest.advanceTimersByTimeAsync(400);
    voice.say('it took 25 hours');
    skiptype.stopListening();
    expect(calls).toHaveLength(2);
  });

  it('is off for engines that may cost money', async () => {
    const { engine, calls } = manualEngine(false);
    const { voice, skiptype } = setup({ engine });
    await skiptype.listen();
    voice.say(SPEECH);
    await jest.advanceTimersByTimeAsync(5000);
    expect(calls).toHaveLength(0);
  });
});

describe('streaming', () => {
  it('shows suggestions as they arrive and keeps untouched rows identical', async () => {
    const { engine, calls } = manualEngine();
    const { voice, skiptype, state } = setup({ engine });
    void speak(skiptype, voice, SPEECH);
    await flush();
    calls[0]?.partial({ make: REPLY.make as never });
    expect(state()).toMatchObject({ status: 'thinking', paths: ['make'] });
    const make = state().suggestions.make;
    calls[0]?.partial(REPLY);
    expect(state().paths).toEqual(['make', 'hours']);
    expect(state().suggestions.make).toBe(make);
    calls[0]?.resolve(REPLY);
    await flush();
    expect(state().suggestions.make).toBe(make);
    expect(state().status).toBe('review');
  });

  it('ignores partials that arrive after a cancel', async () => {
    const { engine, calls } = manualEngine();
    const { voice, skiptype, state } = setup({ engine });
    void speak(skiptype, voice, SPEECH);
    await flush();
    skiptype.cancel();
    calls[0]?.partial(REPLY);
    calls[0]?.resolve(REPLY);
    await flush();
    expect(state()).toMatchObject({ status: 'idle', paths: [] });
  });
});

describe('trust', () => {
  const flagsFor = async (raw: RawExtraction, values = {}) => {
    const { voice, skiptype, state } = setup({ engine: createMockEngine(raw) }, values);
    await speak(skiptype, voice, SPEECH);
    return state().suggestions;
  };

  it('leaves invented values unticked', async () => {
    const { hours } = await flagsFor({ hours: { value: 3, quote: 'three hours' } });
    expect(hours).toMatchObject({ flags: ['ungrounded'], included: false });
  });

  it('leaves guesses unticked', async () => {
    const { make } = await flagsFor({
      make: { value: 'Vaillant', quote: 'Vaillant', sure: false },
    });
    expect(make).toMatchObject({ flags: ['unsure'], included: false });
  });

  it('asks before replacing an answer, and skips one that already matches', async () => {
    const { make, hours } = await flagsFor(REPLY, { make: 'Ideal', hours: 2 });
    expect(make).toMatchObject({ flags: ['overwrites'], included: false });
    expect(hours).toBeUndefined();
  });

  it('shows schema problems', async () => {
    const { hours } = await flagsFor({ hours: { value: 90, quote: 'two hours' } });
    expect(hours).toMatchObject({ flags: ['invalid'], included: false });
    expect(hours?.issue).toMatch(/24/);
  });

  it('drops values of the wrong type and fields that do not exist', async () => {
    const suggestions = await flagsFor({
      hours: { value: 'a while', quote: 'two hours' },
      work: { value: 'demolition', quote: 'took' },
      nonsense: { value: 1, quote: 'two' },
      make: null as never,
    });
    expect(suggestions).toEqual({});
  });

  it('runs asynchronous validation without blocking the first result', async () => {
    const asyncSchema = z.object({
      make: z.string().refine(async (make) => make !== 'Vaillant', 'Discontinued'),
    });
    const { voice, skiptype, state } = setup({ schema: asyncSchema });
    await speak(skiptype, voice, SPEECH);
    await flush();
    expect(state().suggestions.make).toMatchObject({ flags: ['invalid'], issue: 'Discontinued' });
  });

  it('lets the app decide what starts ticked', async () => {
    const { voice, skiptype, state } = setup({ include: () => false });
    await speak(skiptype, voice, SPEECH);
    expect(state().suggestions.make?.included).toBe(false);
  });

  it('lists required fields that are still empty', async () => {
    const { voice, skiptype, state } = setup();
    await speak(skiptype, voice, SPEECH);
    expect(state().missing.map((field) => field.path)).toEqual(['work']);
    skiptype.include('make', false);
    expect(state().missing.map((field) => field.path)).toEqual(['make', 'work']);
  });
});

describe('review', () => {
  it('writes only what is included, including edits', async () => {
    const { voice, form, skiptype, state } = setup();
    await speak(skiptype, voice, SPEECH);
    skiptype.include('make', false);
    skiptype.edit('hours', '2.5');
    expect(state().suggestions.hours).toMatchObject({ value: 2.5, edited: true, included: true });
    skiptype.apply();
    expect(form.values).toEqual({ hours: 2.5 });
  });

  it('keeps an edit when later speech is about something else', async () => {
    const engine = createMockEngine((request) => (request.inputs.length > 1 ? {} : REPLY));
    const { voice, skiptype, state } = setup({ engine });
    await speak(skiptype, voice, SPEECH);
    skiptype.edit('make', 'Worcester');
    await speak(skiptype, voice, 'It is safe');
    expect(state().paths).toEqual(['make']);
    expect(state().suggestions.make?.value).toBe('Worcester');
  });

  it('flags an edit the schema rejects, and unticks one that is emptied', async () => {
    const { voice, skiptype, state } = setup();
    await speak(skiptype, voice, SPEECH);
    skiptype.edit('hours', 99);
    expect(state().suggestions.hours).toMatchObject({ flags: ['invalid'], included: false });
    skiptype.edit('make', '   ');
    expect(state().suggestions.make?.included).toBe(false);
  });

  it('can skip review when nothing needs attention', async () => {
    const clean = setup({ review: 'flagged' });
    await speak(clean.skiptype, clean.voice, SPEECH);
    expect(clean.state().status).toBe('applied');
    expect(clean.form.values).toEqual({ make: 'Vaillant', hours: 2 });

    const flagged = setup({ review: 'flagged' }, { make: 'Ideal' });
    await speak(flagged.skiptype, flagged.voice, SPEECH);
    expect(flagged.state().status).toBe('review');
    expect(flagged.form.values).toEqual({ make: 'Ideal' });
  });

  it('starts fresh after applying', async () => {
    const engine = createMockEngine(REPLY);
    const { voice, skiptype, state } = setup({ engine });
    await speak(skiptype, voice, SPEECH);
    skiptype.apply();
    await speak(skiptype, voice, 'Something else');
    expect(engine.requests[1]?.inputs).toHaveLength(1);
    expect(state().paths).toEqual([]);
  });

  it('ignores actions that make no sense right now', () => {
    const { skiptype, state, form } = setup();
    skiptype.undo();
    skiptype.cancel();
    skiptype.stopListening();
    skiptype.include('make');
    skiptype.edit('make', 'x');
    expect(skiptype.apply()).toEqual({});
    expect(state().status).toBe('idle');
    expect(form.values).toEqual({});
  });
});

describe('without a review', () => {
  const setupDirect = (raw: RawExtraction, options: Partial<SkiptypeOptions> = {}, values = {}) =>
    setup({ review: undefined, engine: createMockEngine(raw), ...options }, values);

  it('is the default: fills the form at once, and undoes in one step', async () => {
    const onApply = jest.fn();
    const { form, voice, skiptype, state } = setupDirect(REPLY, { onApply }, { make: '' });
    const seen = new Set<string>();
    skiptype.subscribe(() => seen.add(state().status));
    await speak(skiptype, voice, SPEECH);
    expect(form.values).toEqual({ make: 'Vaillant', hours: 2 });
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(state().status).toBe('applied');
    expect(seen).not.toContain('review');
    skiptype.undo();
    expect(form.values).toEqual({ make: '', hours: undefined });
    expect(state()).toMatchObject({ status: 'idle', paths: [] });
  });

  it('writes guesses and corrections, but nothing invented or refused', async () => {
    const { form, voice, skiptype, state } = setupDirect(
      {
        make: { value: 'Vaillant', quote: 'Vaillant', sure: false },
        work: { value: 'repair', quote: 'never said' },
        hours: { value: 90, quote: 'two hours' },
      },
      {},
      { make: 'Ideal' },
    );
    await speak(skiptype, voice, SPEECH);
    expect(form.values).toEqual({ make: 'Vaillant' });
    expect(state().paths).toEqual(['make', 'work', 'hours']);
    skiptype.undo();
    expect(form.values).toEqual({ make: 'Ideal' });
  });

  it('writes nothing until the last word, even when answers arrive early', async () => {
    const { engine, calls } = manualEngine(true);
    const { form, voice, skiptype, state } = setupDirect({}, { engine });
    await skiptype.listen();
    voice.say(SPEECH);
    await jest.advanceTimersByTimeAsync(400);
    calls[0]?.partial(REPLY);
    calls[0]?.resolve(REPLY);
    await flush();
    expect(state().status).toBe('listening');
    expect(form.values).toEqual({});
    voice.end();
    expect(state().status).toBe('applied');
    expect(form.values).toEqual({ make: 'Vaillant', hours: 2 });
  });

  it('ends the round when there is nothing to write', async () => {
    const onApply = jest.fn();
    const { form, voice, skiptype, state } = setupDirect({}, { onApply });
    await speak(skiptype, voice, SPEECH);
    expect(state()).toMatchObject({ status: 'applied', paths: [] });
    expect(onApply).not.toHaveBeenCalled();
    skiptype.undo();
    expect(form.values).toEqual({});
    expect(state().status).toBe('idle');
  });

  it('writes nothing after a cancel', async () => {
    const { engine, calls } = manualEngine();
    const { form, voice, skiptype, state } = setupDirect({}, { engine });
    void speak(skiptype, voice, SPEECH);
    await flush();
    calls[0]?.partial(REPLY);
    skiptype.cancel();
    calls[0]?.resolve(REPLY);
    await flush();
    expect(form.values).toEqual({});
    expect(state()).toMatchObject({ status: 'idle', paths: [] });
  });

  it('lets the app decide what is written', async () => {
    const { form, voice, skiptype } = setupDirect(
      REPLY,
      { include: ({ flags }) => flags.length === 0 },
      { make: 'Ideal' },
    );
    await speak(skiptype, voice, SPEECH);
    expect(form.values).toEqual({ make: 'Ideal', hours: 2 });
  });

  describe.each([false, 'flagged'] as const)('asynchronous schemas, review %s', (review) => {
    const slow = (check: () => Promise<boolean>) =>
      z.object({ make: z.string().refine(check, 'Discontinued') });
    const wait = (ok: boolean) => () =>
      new Promise<boolean>((resolve) => setTimeout(() => resolve(ok), 500));

    it('waits for the schema before writing', async () => {
      const { form, voice, skiptype, state } = setupDirect(REPLY, {
        review,
        schema: slow(wait(true)),
      });
      void speak(skiptype, voice, SPEECH);
      await jest.advanceTimersByTimeAsync(400);
      expect(form.values).toEqual({});
      expect(state().status).toBe('thinking');
      await jest.advanceTimersByTimeAsync(200);
      expect(form.values).toEqual({ make: 'Vaillant' });
    });

    it('does not write what the schema refuses', async () => {
      const { form, voice, skiptype, state } = setupDirect(REPLY, {
        review,
        schema: slow(wait(false)),
      });
      void speak(skiptype, voice, SPEECH);
      await jest.advanceTimersByTimeAsync(600);
      expect(form.values).toEqual({});
      expect(state().status).toBe(review ? 'review' : 'applied');
    });

    it('writes nothing if cancelled while the schema is checking', async () => {
      const { form, voice, skiptype } = setupDirect(REPLY, { review, schema: slow(wait(true)) });
      void speak(skiptype, voice, SPEECH);
      await jest.advanceTimersByTimeAsync(100);
      skiptype.reset();
      await jest.advanceTimersByTimeAsync(600);
      expect(form.values).toEqual({});
    });

    it('reports a schema that breaks, and writes nothing', async () => {
      const working = z.object({ make: z.string() })['~standard'];
      const broken = {
        '~standard': { ...working, validate: () => Promise.reject(new Error('offline')) },
      };
      const { form, voice, skiptype, state } = setupDirect(REPLY, {
        review,
        schema: broken,
      });
      await speak(skiptype, voice, SPEECH);
      expect(form.values).toEqual({});
      expect(state()).toMatchObject({ status: 'error', error: { message: 'offline' } });
    });
  });
});

describe('failures', () => {
  it('reports an engine error and recovers with retry', async () => {
    let healthy = false;
    const engine = createMockEngine(() => {
      if (!healthy) throw new Error('offline');
      return REPLY;
    });
    const onError = jest.fn();
    const { voice, skiptype, state } = setup({ engine, onError });
    await speak(skiptype, voice, SPEECH);
    expect(state()).toMatchObject({ status: 'error', error: { code: 'engine-failed' } });
    expect(onError).toHaveBeenCalledWith(expect.any(SkiptypeError));
    healthy = true;
    await skiptype.retry();
    expect(state()).toMatchObject({ status: 'review', error: null });
  });

  it('gives up after the timeout and aborts the engine', async () => {
    const { engine, calls } = manualEngine();
    const { voice, skiptype, state } = setup({ engine, timeout: 1000 });
    void speak(skiptype, voice, SPEECH);
    await flush();
    await jest.advanceTimersByTimeAsync(1000);
    expect(state().error?.code).toBe('timeout');
    expect(calls[0]?.signal.aborted).toBe(true);
  });

  it('reports a refused microphone', async () => {
    const voice = {
      start: () => Promise.reject(new SkiptypeError('permission-denied', 'Refused')),
    };
    const { skiptype, state } = setup({ voice });
    await skiptype.listen();
    expect(state().error?.code).toBe('permission-denied');
    skiptype.cancel();
    expect(state().status).toBe('idle');
  });

  it('reports a recognizer that breaks midway', async () => {
    const { voice, skiptype, state } = setup();
    await skiptype.listen();
    voice.fail(new Error('interrupted'));
    expect(state().error).toMatchObject({ code: 'voice-failed', message: 'interrupted' });
  });

  it('says what is missing before the user starts talking', async () => {
    const skiptype = createSkiptype({ schema, form: createMockForm(), voice: createMockVoice() });
    await skiptype.listen();
    expect(skiptype.getState().error).toMatchObject({
      code: 'not-configured',
      message: expect.stringContaining('`engine`'),
    });
  });

  it('reports an engine that is unavailable', async () => {
    const engine = { ...createMockEngine(REPLY), isAvailable: () => false };
    const { voice, skiptype, state } = setup({ engine });
    await speak(skiptype, voice, SPEECH);
    expect(state().error?.code).toBe('engine-unavailable');
  });

  it('does not let a failed warm-up get in the way', async () => {
    const engine = { ...createMockEngine(REPLY), warmup: () => Promise.reject(new Error('cold')) };
    const { skiptype, state } = setup({ engine });
    await skiptype.listen();
    await flush();
    expect(state().status).toBe('listening');
  });
});

describe('options', () => {
  it('rereads fields only when they really change', () => {
    const { skiptype } = setup();
    const base = { schema, form: createMockForm() };
    const fields = skiptype.getFields();
    skiptype.configure({ ...base });
    expect(skiptype.getFields()).toBe(fields);
    skiptype.configure({ ...base, fields: { make: { label: 'Maker' } } });
    const relabelled = skiptype.getFields();
    expect(relabelled[0]?.label).toBe('Maker');
    skiptype.configure({ ...base, fields: { make: { label: 'Maker' } } });
    expect(skiptype.getFields()).toBe(relabelled);
  });

  it('forgets everything on reset', async () => {
    const { voice, skiptype, state } = setup();
    await speak(skiptype, voice, SPEECH);
    await skiptype.listen();
    skiptype.reset();
    expect(voice.listening).toBe(false);
    expect(state()).toMatchObject({ status: 'idle', inputs: [], paths: [], transcript: '' });
  });
});

describe('recordings that come to nothing', () => {
  const start = (reply: RawExtraction, options: Partial<SkiptypeOptions> = {}) => {
    const voice = createMockVoice();
    const form = createMockForm();
    const engine = createMockEngine(reply, { delay: 50, speculative: true });
    const schema = z.object({ name: z.string().optional(), city: z.string().optional() });
    const controller = createSkiptype({ schema, form, voice, engine, pause: 0, ...options });
    return { voice, form, engine, controller };
  };
  const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);

  it('keeps the sentence before, if nobody says anything else', async () => {
    const { controller, voice, form } = start({ name: { value: 'Ann', quote: 'Ann' } });
    await controller.listen();
    voice.say('Name is Ann');
    controller.stopListening();
    await controller.listen();
    voice.end();
    await wait(100);
    expect(form.values).toEqual({ name: 'Ann' });
  });

  it('forgets words the recognizer took back', async () => {
    const { controller, voice, form } = start({ name: { value: 'Ann', quote: 'Ann' } });
    await controller.listen();
    voice.say('Name is Ann');
    await wait(100);
    expect(controller.getState().paths).toEqual(['name']);
    voice.say('');
    voice.end();
    await wait(100);
    expect(controller.getState()).toMatchObject({ status: 'idle', paths: [], transcript: '' });
    expect(form.values).toEqual({});
  });

  it('writes all of the answers or none, if the form breaks', async () => {
    const values: Record<string, unknown> = { name: 'Zoe' };
    const { controller, voice } = start(
      { name: { value: 'Ann', quote: 'Ann' }, city: { value: 'Rome', quote: 'Rome' } },
      {
        form: {
          getValues: () => values,
          setValue: (path: string, value: unknown) => {
            if (path === 'city') throw new Error('broken');
            values[path] = value;
          },
        },
      },
    );
    await controller.listen();
    voice.say('Ann from Rome');
    voice.end();
    await wait(100);
    expect(controller.getState().status).toBe('error');
    expect(values).toEqual({ name: 'Zoe' });
  });
});

it('forgets the answers of words that were taken back before the microphone failed', async () => {
  const { voice, skiptype, state, form } = setup({
    review: false,
    engine: createMockEngine(REPLY, { speculative: true }),
  });
  await skiptype.listen();
  voice.say(SPEECH);
  await jest.advanceTimersByTimeAsync(1000);
  expect(state().paths).toEqual(['make', 'hours']);
  voice.say('');
  voice.fail(new Error('lost'));
  expect(state()).toMatchObject({ status: 'error', paths: [], inputs: [] });
  await skiptype.listen();
  skiptype.stopListening();
  await flush();
  expect(state()).toMatchObject({ status: 'idle', paths: [] });
  expect(form.values).toEqual({});
});

it('forgets an edited answer too, when its words are taken back', async () => {
  const { voice, skiptype, state, form } = setup({
    review: false,
    engine: createMockEngine(REPLY, { speculative: true }),
  });
  await skiptype.listen();
  voice.say(SPEECH);
  await jest.advanceTimersByTimeAsync(1000);
  skiptype.edit('make', 'Volvo');
  voice.say('');
  skiptype.stopListening();
  await flush();
  expect(state()).toMatchObject({ status: 'idle', paths: [], inputs: [] });
  expect(form.values).toEqual({});
});

it('lets go of a microphone that never says it has stopped', async () => {
  const abort = jest.fn();
  const { skiptype, state } = setup({
    voice: { start: async () => ({ stop() {}, abort }) },
  });
  await skiptype.listen();
  skiptype.stopListening();
  await jest.advanceTimersByTimeAsync(1000);
  expect(abort).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1000);
  expect(abort).toHaveBeenCalledTimes(1);
  expect(state().status).toBe('idle');
});
