import { z } from 'zod';
import {
  createSkiptype,
  type Engine,
  type RawExtraction,
  SkiptypeError,
  type SkiptypeOptions,
} from '../src/core';
import {
  createMockEngine,
  createMockForm,
  createMockPhotos,
  createMockVoice,
} from '../src/testing';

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
  const skiptype = createSkiptype({ schema, form, voice, engine, ...options });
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
          text: last && last.kind !== 'photo' ? last.text : '',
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
      evidence: { quote: 'two hours', inputId: 'speech-1', kind: 'speech' },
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
      inputs: [{ kind: 'speech', id: 'speech-1', text: 'hello' }],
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
    const { skiptype, state } = setup({ engine });
    void skiptype.addText(SPEECH);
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
    const { skiptype, state } = setup({ engine });
    void skiptype.addText(SPEECH);
    skiptype.cancel();
    calls[0]?.partial(REPLY);
    calls[0]?.resolve(REPLY);
    await flush();
    expect(state()).toMatchObject({ status: 'idle', paths: [] });
  });
});

describe('trust', () => {
  const flagsFor = async (raw: RawExtraction, values = {}) => {
    const { skiptype, state } = setup({ engine: createMockEngine(raw) }, values);
    await skiptype.addText(SPEECH);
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
    const { skiptype, state } = setup({ schema: asyncSchema });
    await skiptype.addText(SPEECH);
    await flush();
    expect(state().suggestions.make).toMatchObject({ flags: ['invalid'], issue: 'Discontinued' });
  });

  it('lets the app decide what starts ticked', async () => {
    const { skiptype, state } = setup({ include: () => false });
    await skiptype.addText(SPEECH);
    expect(state().suggestions.make?.included).toBe(false);
  });

  it('lists required fields that are still empty', async () => {
    const { skiptype, state } = setup();
    await skiptype.addText(SPEECH);
    expect(state().missing.map((field) => field.path)).toEqual(['work']);
    skiptype.include('make', false);
    expect(state().missing.map((field) => field.path)).toEqual(['make', 'work']);
  });
});

describe('review', () => {
  it('writes only what is included, including edits', async () => {
    const { form, skiptype, state } = setup();
    await skiptype.addText(SPEECH);
    skiptype.include('make', false);
    skiptype.edit('hours', '2.5');
    expect(state().suggestions.hours).toMatchObject({ value: 2.5, edited: true, included: true });
    skiptype.apply();
    expect(form.values).toEqual({ hours: 2.5 });
  });

  it('keeps an edit when later speech is about something else', async () => {
    const engine = createMockEngine((request) => (request.inputs.length > 1 ? {} : REPLY));
    const { skiptype, state } = setup({ engine });
    await skiptype.addText(SPEECH);
    skiptype.edit('make', 'Worcester');
    await skiptype.addText('It is safe');
    expect(state().paths).toEqual(['make']);
    expect(state().suggestions.make?.value).toBe('Worcester');
  });

  it('flags an edit the schema rejects, and unticks one that is emptied', async () => {
    const { skiptype, state } = setup();
    await skiptype.addText(SPEECH);
    skiptype.edit('hours', 99);
    expect(state().suggestions.hours).toMatchObject({ flags: ['invalid'], included: false });
    skiptype.edit('make', '   ');
    expect(state().suggestions.make?.included).toBe(false);
  });

  it('can skip review when nothing needs attention', async () => {
    const clean = setup({ review: 'flagged' });
    await clean.skiptype.addText(SPEECH);
    expect(clean.state().status).toBe('applied');
    expect(clean.form.values).toEqual({ make: 'Vaillant', hours: 2 });

    const flagged = setup({ review: 'flagged' }, { make: 'Ideal' });
    await flagged.skiptype.addText(SPEECH);
    expect(flagged.state().status).toBe('review');
    expect(flagged.form.values).toEqual({ make: 'Ideal' });
  });

  it('starts fresh after applying', async () => {
    const engine = createMockEngine(REPLY);
    const { skiptype, state } = setup({ engine });
    await skiptype.addText(SPEECH);
    skiptype.apply();
    await skiptype.addText('Something else');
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

describe('photos', () => {
  const photo = { uri: 'file://label.jpg', base64: 'AAAA', width: 10, height: 10 };

  it('extracts from a photo', async () => {
    const engine = createMockEngine({ make: { value: 'Vaillant', quote: 'VAILLANT' } });
    const { skiptype, state } = setup({ engine, photos: createMockPhotos(photo) });
    await skiptype.takePhoto();
    expect(state().suggestions.make).toMatchObject({
      flags: [],
      evidence: { kind: 'photo', quote: 'VAILLANT', inputId: 'photo-1' },
    });
  });

  it('combines a photo with what was being said', async () => {
    const engine = createMockEngine(REPLY);
    const { voice, skiptype } = setup({ engine, photos: createMockPhotos(photo) });
    await skiptype.listen();
    voice.say(SPEECH);
    await skiptype.takePhoto();
    expect(voice.listening).toBe(false);
    expect(engine.requests).toHaveLength(1);
    expect(engine.requests[0]?.inputs.map((input) => input.kind)).toEqual(['speech', 'photo']);
  });

  it('still uses the speech if the user backs out of the camera', async () => {
    const engine = createMockEngine(REPLY);
    const { voice, skiptype, state } = setup({ engine, photos: createMockPhotos(null) });
    await skiptype.listen();
    voice.say(SPEECH);
    await skiptype.pickPhoto();
    expect(state().status).toBe('review');

    const idle = setup({ photos: createMockPhotos(null) });
    await idle.skiptype.takePhoto();
    expect(idle.state().status).toBe('idle');
  });

  it('reports a broken camera', async () => {
    const { skiptype, state } = setup({ photos: createMockPhotos(new Error('lens')) });
    await skiptype.takePhoto();
    expect(state().error).toMatchObject({ code: 'photo-failed', message: 'lens' });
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
    const { skiptype, state } = setup({ engine, onError });
    await skiptype.addText(SPEECH);
    expect(state()).toMatchObject({ status: 'error', error: { code: 'engine-failed' } });
    expect(onError).toHaveBeenCalledWith(expect.any(SkiptypeError));
    healthy = true;
    await skiptype.retry();
    expect(state()).toMatchObject({ status: 'review', error: null });
  });

  it('gives up after the timeout and aborts the engine', async () => {
    const { engine, calls } = manualEngine();
    const { skiptype, state } = setup({ engine, timeout: 1000 });
    void skiptype.addText(SPEECH);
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
    await skiptype.addText('hi');
    expect(skiptype.getState().error?.code).toBe('not-configured');
  });

  it('reports an engine that is unavailable', async () => {
    const engine = { ...createMockEngine(REPLY), isAvailable: () => false };
    const { skiptype, state } = setup({ engine });
    await skiptype.addText(SPEECH);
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
    await skiptype.addText(SPEECH);
    await skiptype.listen();
    skiptype.reset();
    expect(voice.listening).toBe(false);
    expect(state()).toMatchObject({ status: 'idle', inputs: [], paths: [], transcript: '' });
  });
});
