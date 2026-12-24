import { Platform } from 'react-native';
import type { ExtractRequest } from '../src/core';
import { expoVoice } from '../src/expo';
import { createOnDeviceEngine } from '../src/on-device';

type Listener = (event: unknown) => void;
const mockListeners = new Map<string, Set<Listener>>();
const emit = (name: string, event: unknown = null) => {
  for (const listener of [...(mockListeners.get(name) ?? [])]) listener(event);
};
const mockSpeech = {
  isRecognitionAvailable: jest.fn(() => true),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  start: jest.fn(),
  stop: jest.fn(),
  abort: jest.fn(),
  addListener: (name: string, listener: Listener) => {
    const set = mockListeners.get(name) ?? new Set();
    mockListeners.set(name, set.add(listener));
    return { remove: () => set.delete(listener) };
  },
};
jest.mock('expo-speech-recognition', () => ({
  get ExpoSpeechRecognitionModule() {
    return mockSpeech;
  },
}));

const mockModel = {
  getAvailabilityAsync: jest.fn(),
  prepareAsync: jest.fn(),
  generateAsync: jest.fn(),
};
jest.mock('expo-ai', () => ({
  getAvailabilityAsync: () => mockModel.getAvailabilityAsync(),
  prepareAsync: (options: unknown) => mockModel.prepareAsync(options),
  generateAsync: (prompt: string, options: unknown) => mockModel.generateAsync(prompt, options),
}));

const handlers = () => ({
  onTranscript: jest.fn(),
  onLevel: jest.fn(),
  onEnd: jest.fn(),
  onError: jest.fn(),
});
const result = (transcript: string, isFinal = false) => ({ isFinal, results: [{ transcript }] });
const open = () => [...mockListeners.values()].reduce((sum, set) => sum + set.size, 0);

beforeEach(() => {
  mockListeners.clear();
  jest.clearAllMocks();
});

describe('expoVoice', () => {
  const start = async (on = handlers(), options = {}) => ({
    on,
    session: await expoVoice(options).start(on, { vocabulary: ['Make'], locale: 'en-GB' }),
  });

  // Each test gets a phone that has nothing left to report.
  beforeEach(async () => {
    await start();
    emit('start');
    emit('end');
    jest.clearAllMocks();
  });

  it('passes the vocabulary and options to the recognizer', async () => {
    await start(handlers(), { onDevice: true, recognizer: { iosTaskHint: 'dictation' } });
    expect(mockSpeech.start).toHaveBeenCalledWith(
      expect.objectContaining({
        lang: 'en-GB',
        contextualStrings: ['Make'],
        requiresOnDeviceRecognition: true,
        interimResults: true,
        iosTaskHint: 'dictation',
      }),
    );
  });

  it('joins separate phrases, as Android reports them', async () => {
    const { on } = await start();
    emit('result', result('It is a Vaillant', true));
    emit('result', result('took'));
    emit('result', result('took two hours', true));
    expect(on.onTranscript.mock.calls.map(([text]) => text)).toEqual([
      'It is a Vaillant',
      'It is a Vaillant took',
      'It is a Vaillant took two hours',
    ]);
  });

  it('follows one growing transcript, as iOS reports it', async () => {
    const { on } = await start();
    emit('result', result('It is a', true));
    emit('result', result('it is a Vaillant', true));
    emit('result', { isFinal: true, results: [] });
    expect(on.onTranscript).toHaveBeenLastCalledWith('it is a Vaillant');
  });

  it('maps the volume to a level from 0 to 1', async () => {
    const { on } = await start();
    emit('volumechange', { value: 4 });
    expect(on.onLevel).toHaveBeenCalledWith(0.5);
  });

  it('removes its listeners at the end', async () => {
    const { on, session } = await start();
    session.stop();
    expect(mockSpeech.stop).toHaveBeenCalled();
    emit('error', { error: 'no-speech', message: '' });
    expect(on.onError).not.toHaveBeenCalled();
    emit('end');
    expect(on.onEnd).toHaveBeenCalledTimes(1);
    expect(open()).toBe(0);
    session.stop();
    session.abort();
    expect(mockSpeech.stop).toHaveBeenCalledTimes(1);
    expect(mockSpeech.abort).not.toHaveBeenCalled();
  });

  it('is silent after an abort', async () => {
    const { on, session } = await start();
    session.abort();
    expect(mockSpeech.abort).toHaveBeenCalled();
    emit('end');
    expect(on.onEnd).not.toHaveBeenCalled();
  });

  it('is not disturbed by the end of a recording that was cancelled', async () => {
    const { session } = await start();
    emit('start');
    session.abort();
    const { on } = await start();
    // iOS reports these late, when the next recording has its listeners already.
    emit('error', { error: 'aborted', message: '' });
    emit('end');
    expect(on.onError).not.toHaveBeenCalled();
    expect(on.onEnd).not.toHaveBeenCalled();
    emit('start');
    emit('result', result('hello'));
    expect(on.onTranscript).toHaveBeenCalledWith('hello');
    emit('end');
    expect(on.onEnd).toHaveBeenCalledTimes(1);
  });

  it('gives the microphone to one form at a time', async () => {
    const { on: first } = await start();
    emit('start');
    emit('result', result('for the first form'));
    const { on: second } = await start();
    expect(first.onEnd).toHaveBeenCalledTimes(1);
    emit('end');
    emit('start');
    emit('result', result('for the second'));
    expect(first.onTranscript).toHaveBeenCalledTimes(1);
    expect(second.onTranscript).toHaveBeenCalledWith('for the second');
    expect(second.onEnd).not.toHaveBeenCalled();
  });

  it('does not repeat a phrase whose punctuation changed', async () => {
    const { on } = await start();
    emit('result', result('My name is Ann.', true));
    emit('result', result('My name is Ann, and I live in Austin'));
    expect(on.onTranscript).toHaveBeenLastCalledWith('My name is Ann, and I live in Austin');
  });

  it('reports errors with a code', async () => {
    const { on } = await start();
    emit('error', { error: 'not-allowed', message: 'No' });
    expect(on.onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'permission-denied' }));
    expect(open()).toBe(0);
    const second = await start();
    emit('error', { error: 'network', message: 'Offline' });
    expect(second.on.onError).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'voice-failed' }),
    );
  });

  it('stops at a refused permission', async () => {
    mockSpeech.requestPermissionsAsync.mockResolvedValueOnce({ granted: false });
    await expect(start()).rejects.toMatchObject({ code: 'permission-denied' });
    expect(mockSpeech.start).not.toHaveBeenCalled();
  });

  it('cleans up when the recognizer refuses to start', async () => {
    mockSpeech.start.mockImplementationOnce(() => {
      throw new Error('busy');
    });
    await expect(start()).rejects.toThrow('busy');
    expect(open()).toBe(0);
  });
});

describe('expoVoice in a browser', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web' as 'ios');
    jest.spyOn(navigator, 'language', 'get').mockReturnValue('fr-FR');
  });
  afterEach(() => jest.restoreAllMocks());
  const start = (options = {}) => expoVoice(options).start(handlers(), { vocabulary: [] });

  it('uses the browser’s language, and leaves permission to the browser', async () => {
    await start();
    expect(mockSpeech.start).toHaveBeenCalledWith(expect.objectContaining({ lang: 'fr-FR' }));
    expect(mockSpeech.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('says so when the browser cannot recognize speech', async () => {
    mockSpeech.isRecognitionAvailable.mockReturnValueOnce(false);
    await expect(start()).rejects.toMatchObject({ code: 'voice-unavailable' });
  });

  it('refuses when audio has to stay on the device', async () => {
    await expect(start({ onDevice: true })).rejects.toMatchObject({ code: 'voice-unavailable' });
    expect(mockSpeech.start).not.toHaveBeenCalled();
  });
});

/** Listeners the way `expo-speech-recognition` keeps them in a browser. */
describe('expoVoice, twice in a browser', () => {
  type Recognizer = Map<string, Set<Listener>>;
  const recognizers: Recognizer[] = [];
  const send = (index: number, name: string, event: unknown = null) => {
    for (const listener of [...(recognizers[index]?.get(name) ?? [])]) listener(event);
  };
  beforeEach(() => {
    recognizers.length = 0;
    jest.replaceProperty(Platform, 'OS', 'web' as 'ios');
    const waiting = new Map<string, Set<Listener>>();
    const add = (to: Recognizer, name: string, listener: Listener) =>
      to.set(name, (to.get(name) ?? new Set()).add(listener));
    jest.spyOn(mockSpeech, 'addListener').mockImplementation((name, listener) => {
      // It goes to the latest recognizer, and is never taken off it again.
      const latest = recognizers.at(-1);
      if (latest) add(latest, name, listener);
      add(waiting, name, listener);
      return { remove: () => waiting.get(name)?.delete(listener) ?? false };
    });
    mockSpeech.start.mockImplementation(() => {
      const next: Recognizer = new Map();
      for (const [name, list] of waiting) for (const listener of list) add(next, name, listener);
      recognizers.push(next);
    });
  });
  afterEach(() => {
    mockSpeech.start.mockReset();
    jest.restoreAllMocks();
  });

  it('is not ended by the recording before it', async () => {
    const [first, second] = [handlers(), handlers()];
    await expoVoice().start(first, { vocabulary: [] });
    send(0, 'start');
    mockSpeech.abort.mockClear();
    // The first one is still closing when the second one begins.
    const session = await expoVoice().start(second, { vocabulary: [] });
    expect(mockSpeech.abort).toHaveBeenCalledTimes(1);
    send(0, 'error', { error: 'aborted', message: '' });
    send(0, 'result', result('too late'));
    send(0, 'end');
    send(1, 'start');
    expect(second.onEnd).not.toHaveBeenCalled();
    expect(second.onError).not.toHaveBeenCalled();
    send(1, 'result', result('hello again'));
    expect(second.onTranscript.mock.calls).toEqual([['hello again']]);
    session.stop();
    send(1, 'end');
    expect(second.onEnd).toHaveBeenCalledTimes(1);
    expect(first.onEnd).toHaveBeenCalledTimes(1);
    // The next one has nothing left over to trip on.
    const third = handlers();
    await expoVoice().start(third, { vocabulary: [] });
    send(2, 'end');
    expect(third.onEnd).toHaveBeenCalledTimes(1);
  });
});

describe('expoVoice in Safari on an iPhone', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Version/27.2 Safari/604.1';
  let agent: jest.SpyInstance;
  const start = async () => {
    const on = handlers();
    const session = await expoVoice().start(on, { vocabulary: [] });
    emit('start');
    return { on, session };
  };
  const unheard = expect.objectContaining({ code: 'voice-unheard' });

  beforeEach(async () => {
    jest.useFakeTimers();
    jest.replaceProperty(Platform, 'OS', 'web' as 'ios');
    agent = jest.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
    // The first recording, which hears.
    const { on, session } = await start();
    emit('result', result('my first name is Ann'));
    session.stop();
    emit('end');
    expect(on.onEnd).toHaveBeenCalledTimes(1);
    expect(on.onError).not.toHaveBeenCalled();
    jest.clearAllMocks();
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('says so when a stopped recording comes back as aborted', async () => {
    const { on, session } = await start();
    jest.advanceTimersByTime(4000);
    session.stop();
    emit('error', { error: 'aborted', message: 'No speech detected' });
    emit('end');
    jest.runAllTimers();
    expect(on.onError.mock.calls).toEqual([[unheard]]);
    expect(on.onEnd).not.toHaveBeenCalled();
  });

  it('says so when stopping is never answered', async () => {
    const { on, session } = await start();
    session.stop();
    jest.advanceTimersByTime(1000);
    expect(on.onError.mock.calls).toEqual([[unheard]]);
    expect(mockSpeech.abort).toHaveBeenCalledTimes(1);
  });

  it('does not let people talk to a deaf microphone for long', async () => {
    const { on } = await start();
    jest.advanceTimersByTime(9999);
    expect(on.onError).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(on.onError.mock.calls).toEqual([[unheard]]);
    expect(open()).toBe(0);
  });

  it('leaves a recording that hears alone', async () => {
    const { on, session } = await start();
    jest.advanceTimersByTime(5000);
    emit('result', result('the city is Austin'));
    jest.advanceTimersByTime(60_000);
    session.stop();
    jest.advanceTimersByTime(5000);
    emit('end');
    expect(on.onError).not.toHaveBeenCalled();
    expect(on.onEnd).toHaveBeenCalledTimes(1);
  });

  it('says nothing after cancelling', async () => {
    const { on, session } = await start();
    session.abort();
    emit('error', { error: 'aborted', message: '' });
    jest.runAllTimers();
    expect(on.onError).not.toHaveBeenCalled();
  });

  it('knows an iPad that calls itself a Mac, and leaves real computers alone', async () => {
    agent.mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15');
    const touch = Object.getOwnPropertyDescriptor(navigator, 'maxTouchPoints');
    const points = (value: number) =>
      Object.defineProperty(navigator, 'maxTouchPoints', { value, configurable: true });
    points(0);
    const mac = await start();
    jest.advanceTimersByTime(60_000);
    expect(mac.on.onError).not.toHaveBeenCalled();
    mac.session.abort();
    points(5);
    const ipad = await start();
    jest.advanceTimersByTime(10_000);
    expect(ipad.on.onError.mock.calls).toEqual([[unheard]]);
    if (touch) Object.defineProperty(navigator, 'maxTouchPoints', touch);
    else Reflect.deleteProperty(navigator, 'maxTouchPoints');
  });
});

describe('createOnDeviceEngine', () => {
  const request: ExtractRequest = {
    fields: [
      { path: 'name', type: 'string', label: 'Name' },
      { path: 'age', type: 'integer', label: 'Age' },
      { path: 'seating', type: 'enum', label: 'Seating', options: ['indoors', 'outdoors'] },
      { path: 'skills', type: 'string[]', label: 'Skills' },
      { path: 'at', type: 'datetime', label: 'Moment' },
    ],
    inputs: [{ id: 'speech-1', text: 'Age is 34. We’d like to sit outside, it’s under Patel.' }],
    values: { name: 'Ann' },
    today: '2026-01-31',
  };
  const age = { age: { value: 34, quote: 'Age is 34', from: 'speech-1' } };
  const run = (given = request, signal = new AbortController().signal, options = {}) => {
    const onPartial = jest.fn();
    const answer = createOnDeviceEngine(options).extract(given, { signal, onPartial });
    return { answer, onPartial };
  };
  /** Nothing the rules can read. */
  const free = { ...request, inputs: [{ id: 'speech-1', text: 'It’s under Patel.' }] };

  it('asks the model only for what the rules left, and checks its answers', async () => {
    mockModel.generateAsync.mockResolvedValueOnce({
      value: {
        name: { quote: 'under Patel', value: 'Patel' },
        seating: { quote: 'sit outside', value: 'outdoors' },
        skills: { quote: 'music', value: ['music'] },
      },
    });
    const { answer, onPartial } = run();
    await expect(answer).resolves.toEqual({
      ...age,
      name: { quote: 'Patel', value: 'Patel', from: 'speech-1' },
      seating: { quote: 'sit outside', value: 'outdoors', from: 'speech-1' },
    });
    // The model's own answers aren't shown until they are checked.
    expect(onPartial.mock.calls).toEqual([[age]]);
    const [prompt, { schema }] = mockModel.generateAsync.mock.calls[0];
    expect(prompt).toContain('Current value: "Ann"');
    expect(Object.keys(schema.properties)).toEqual(['name', 'seating', 'skills']);
    expect(schema.properties.seating.properties.value).toEqual({
      type: 'string',
      enum: ['indoors', 'outdoors'],
    });
    expect(schema.properties.skills.properties.value).toEqual({
      type: 'array',
      items: { type: 'string' },
    });
  });

  it('leaves the model alone when the rules found everything', async () => {
    const { answer } = run({ ...request, fields: request.fields.slice(1, 2) });
    await expect(answer).resolves.toEqual(age);
    expect(mockModel.generateAsync).not.toHaveBeenCalled();
  });

  // Both came from a real iPhone, which kept going for 30 seconds.
  it.each([
    ['a digit', '32', '0'],
    ['a phrase', 'Bo', ', it was Bo, sorry, not Cy'],
  ])('stops a model that repeats %s for ever', async (_, start, again) => {
    let updates = 0;
    const forever = async (
      _prompt: string,
      { onUpdate, signal }: { onUpdate(update: { text: string }): void; signal: AbortSignal },
    ) => {
      for (let value = start; updates < 1000; value += again) {
        if (signal.aborted) throw new Error('cancelled');
        updates++;
        onUpdate({ text: JSON.stringify({ name: { value, quote: 'Bo' } }) });
      }
      return { value: {} };
    };
    mockModel.generateAsync.mockImplementationOnce(forever);
    // What the rules found is still good.
    await expect(run().answer).resolves.toEqual(age);
    expect(updates).toBeLessThan(80);
    mockModel.generateAsync.mockImplementationOnce(forever);
    updates = 0;
    await expect(run(free).answer).rejects.toMatchObject({ code: 'bad-response' });
  });

  it('stops waiting for a model that never answers', async () => {
    let given: AbortSignal | undefined;
    mockModel.generateAsync.mockImplementation((_: string, options: { signal: AbortSignal }) => {
      given = options.signal;
      return new Promise(() => {});
    });
    await expect(run(request, undefined, { timeout: 5 }).answer).resolves.toEqual(age);
    expect(given?.aborted).toBe(true);
    await expect(run(free, undefined, { timeout: 5 }).answer).rejects.toMatchObject({
      code: 'timeout',
    });
  });

  it('passes on other failures when there is nothing else to show', async () => {
    mockModel.generateAsync.mockRejectedValue(new Error('busy'));
    await expect(run(free).answer).rejects.toThrow('busy');
    await expect(run().answer).resolves.toEqual(age);
  });

  it('stops the model when the run is cancelled', async () => {
    const abort = new AbortController();
    mockModel.generateAsync.mockImplementationOnce(
      (_: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('cancelled')));
          setTimeout(() => abort.abort());
        }),
    );
    await expect(run(request, abort.signal).answer).rejects.toThrow('cancelled');
  });

  it('knows when it cannot help', async () => {
    const engine = createOnDeviceEngine();
    mockModel.getAvailabilityAsync.mockResolvedValueOnce({ status: 'unavailable', reason: 'old' });
    await expect(engine.isAvailable?.(request)).resolves.toBe(false);
    mockModel.getAvailabilityAsync.mockResolvedValueOnce({ status: 'available' });
    await expect(engine.isAvailable?.(request)).resolves.toBe(true);
  });

  it('only downloads a model when told to', async () => {
    await createOnDeviceEngine().warmup?.();
    await createOnDeviceEngine({ allowDownload: true }).warmup?.();
    expect(mockModel.prepareAsync.mock.calls).toEqual([
      [{ allowDownload: false }],
      [{ allowDownload: true }],
    ]);
  });
});
