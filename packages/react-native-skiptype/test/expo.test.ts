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

describe('createOnDeviceEngine', () => {
  const request: ExtractRequest = {
    fields: [
      { path: 'customer.name', type: 'string', label: 'Name' },
      { path: 'customer_name', type: 'string', label: 'Other name' },
    ],
    inputs: [{ id: 'speech-1', text: 'Bo, and also Cy' }],
    values: { 'customer.name': 'Ann' },
    today: '2026-01-31',
  };

  it('streams and returns entries keyed by path', async () => {
    const bo = { path: 'customer.name', quote: 'Bo', value: 'Bo' };
    mockModel.generateAsync.mockImplementation(
      async (_: string, options: { onUpdate(update: { text: string }): void }) => {
        options.onUpdate({ text: `{"entries":[${JSON.stringify(bo)},{"path":"cust` });
        options.onUpdate({ text: '' });
        return { value: { entries: [bo, { path: 'customer_name', quote: 'Cy', value: 'Cy' }] } };
      },
    );
    const onPartial = jest.fn();
    const signal = new AbortController().signal;
    await expect(createOnDeviceEngine().extract(request, { signal, onPartial })).resolves.toEqual({
      'customer.name': { quote: 'Bo', value: 'Bo' },
      customer_name: { quote: 'Cy', value: 'Cy' },
    });
    expect(onPartial.mock.calls).toEqual([[{ 'customer.name': { quote: 'Bo', value: 'Bo' } }]]);
    const [prompt, options] = mockModel.generateAsync.mock.calls[0];
    expect(prompt).toContain('Current value: "Ann"');
    expect(options.schema.properties.entries.items.properties.path.enum).toEqual([
      'customer.name',
      'customer_name',
    ]);
  });

  // Both came from a real iPhone, which kept going for 30 seconds.
  it.each([
    ['a digit', '32', '0'],
    ['a phrase', 'Bo', ', it was Bo, sorry, not Cy'],
  ])('stops a model that repeats %s for ever', async (_, start, again) => {
    let updates = 0;
    mockModel.generateAsync.mockImplementation(
      async (
        _prompt: string,
        { onUpdate, signal }: { onUpdate(update: { text: string }): void; signal: AbortSignal },
      ) => {
        for (let value = start; updates < 1000; value += again) {
          if (signal.aborted) throw new Error('cancelled');
          updates++;
          onUpdate({
            text: JSON.stringify({ entries: [{ value, path: 'customer.name', quote: 'Bo' }] }),
          });
        }
        return { value: { entries: [] } };
      },
    );
    await expect(
      createOnDeviceEngine().extract(request, {
        signal: new AbortController().signal,
        onPartial() {},
      }),
    ).rejects.toMatchObject({ code: 'bad-response' });
    expect(updates).toBeLessThan(80);
  });

  it('refuses a finished reply that is stuck, and passes on other failures', async () => {
    const context = { signal: new AbortController().signal, onPartial() {} };
    const value = '7'.repeat(80);
    mockModel.generateAsync.mockResolvedValueOnce({
      value: { entries: [{ path: 'customer.name', quote: 'Bo', value }] },
    });
    const engine = createOnDeviceEngine();
    await expect(engine.extract(request, context)).rejects.toMatchObject({ code: 'bad-response' });
    mockModel.generateAsync.mockRejectedValueOnce(new Error('busy'));
    await expect(engine.extract(request, context)).rejects.toThrow('busy');
  });

  it('stops the model when the run is cancelled', async () => {
    const abort = new AbortController();
    mockModel.generateAsync.mockImplementationOnce(
      (_: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(new Error('cancelled'))),
        ),
    );
    const answer = createOnDeviceEngine().extract(request, {
      signal: abort.signal,
      onPartial() {},
    });
    abort.abort();
    await expect(answer).rejects.toThrow('cancelled');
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
