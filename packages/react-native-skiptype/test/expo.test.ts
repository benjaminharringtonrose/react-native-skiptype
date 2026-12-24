import type { ExtractRequest } from '../src/core';
import { expoPhotos, expoVoice } from '../src/expo';
import { createOnDeviceEngine } from '../src/on-device';

type Listener = (event: unknown) => void;
const mockListeners = new Map<string, Set<Listener>>();
const emit = (name: string, event: unknown = null) => {
  for (const listener of [...(mockListeners.get(name) ?? [])]) listener(event);
};
const mockSpeech = {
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

const mockPicker = {
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
};
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: () => mockPicker.requestCameraPermissionsAsync(),
  launchCameraAsync: (options: unknown) => mockPicker.launchCameraAsync(options),
  launchImageLibraryAsync: (options: unknown) => mockPicker.launchImageLibraryAsync(options),
}));

const mockContext = { resize: jest.fn(), renderAsync: jest.fn() };
jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: () => mockContext },
  SaveFormat: { JPEG: 'jpeg' },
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

describe('expoPhotos', () => {
  const picked = (width: number, height: number) => ({
    canceled: false,
    assets: [{ uri: 'file://big.heic', width, height }],
  });
  const saveAsync = jest.fn(async () => ({
    uri: 'file://s.jpg',
    width: 1280,
    height: 960,
    base64: 'AA',
  }));
  beforeEach(() => mockContext.renderAsync.mockResolvedValue({ saveAsync }));

  it('shrinks the longest side and returns a JPEG', async () => {
    mockPicker.launchCameraAsync.mockResolvedValue(picked(4000, 3000));
    await expect(expoPhotos().capture('camera')).resolves.toEqual({
      uri: 'file://s.jpg',
      width: 1280,
      height: 960,
      mimeType: 'image/jpeg',
      base64: 'AA',
    });
    expect(mockContext.resize).toHaveBeenCalledWith({ width: 1280 });
    expect(saveAsync).toHaveBeenCalledWith({ base64: true, compress: 0.7, format: 'jpeg' });
  });

  it('handles portrait photos and never enlarges small ones', async () => {
    mockPicker.launchImageLibraryAsync.mockResolvedValue(picked(3000, 4000));
    await expoPhotos({ maxSize: 800 }).capture('library');
    expect(mockContext.resize).toHaveBeenCalledWith({ height: 800 });
    mockContext.resize.mockClear();
    mockPicker.launchImageLibraryAsync.mockResolvedValue(picked(600, 400));
    await expoPhotos().capture('library');
    expect(mockContext.resize).not.toHaveBeenCalled();
    expect(mockPicker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
  });

  it('returns null when the user backs out, and an error when access is refused', async () => {
    mockPicker.launchCameraAsync.mockResolvedValue({ canceled: true, assets: null });
    await expect(expoPhotos().capture('camera')).resolves.toBeNull();
    mockPicker.requestCameraPermissionsAsync.mockResolvedValueOnce({ granted: false });
    await expect(expoPhotos().capture('camera')).rejects.toMatchObject({
      code: 'permission-denied',
    });
  });
});

describe('createOnDeviceEngine', () => {
  const request: ExtractRequest = {
    fields: [
      { path: 'customer.name', type: 'string', label: 'Name' },
      { path: 'customer_name', type: 'string', label: 'Other name' },
    ],
    inputs: [{ kind: 'photo', id: 'photo-1', uri: 'file://x.jpg' }],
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
    expect(options.images).toEqual([{ uri: 'file://x.jpg', label: 'photo-1' }]);
  });

  it('knows when it cannot help', async () => {
    const engine = createOnDeviceEngine();
    const available = (images: string) => ({ status: 'available', capabilities: { images } });
    mockModel.getAvailabilityAsync.mockResolvedValueOnce({ status: 'unavailable', reason: 'old' });
    await expect(engine.isAvailable?.(request)).resolves.toBe(false);
    mockModel.getAvailabilityAsync.mockResolvedValueOnce(available('unsupported'));
    await expect(engine.isAvailable?.(request)).resolves.toBe(false);
    mockModel.getAvailabilityAsync.mockResolvedValueOnce(available('unknown'));
    await expect(engine.isAvailable?.(request)).resolves.toBe(false);
    mockModel.getAvailabilityAsync.mockResolvedValueOnce(available('supported'));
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
