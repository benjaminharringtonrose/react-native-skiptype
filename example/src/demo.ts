import { Image } from 'react-native';
import type {
  Engine,
  PhotoSource,
  RawExtraction,
  RawSuggestion,
  VoiceSource,
} from 'react-native-skiptype';

/**
 * A scripted microphone, camera and model, so the example works in a simulator
 * with no API key. Everything between them and the form is the real library.
 */

const SPEECH =
  'Annual service for Mrs Okafor, it’s a Halden Comfort. Pressure was low so I topped it up ' +
  'to one point five bar. Flue check done, safe to use. Took about two hours. ' +
  'Next visit December third next year.';

const nextYear = new Date().getFullYear() + 1;

const SPOKEN: RawExtraction = {
  customer: { value: 'Mrs Okafor', quote: 'Mrs Okafor' },
  make: { value: 'Halden', quote: 'Halden' },
  model: { value: 'Comfort', quote: 'Comfort' },
  work: { value: ['service', 'flue_check'], quote: ['Annual service', 'Flue check done'] },
  pressure: { value: 1.5, quote: 'one point five bar' },
  hours: { value: 2, quote: 'about two hours', sure: false },
  safeToUse: { value: true, quote: 'safe to use' },
  nextVisit: { value: `${nextYear}-12-03`, quote: 'December third next year' },
};

const PRINTED: RawExtraction = {
  make: { value: 'Halden', quote: 'HALDEN' },
  model: { value: 'Comfort 30', quote: 'Comfort 30' },
  serialNumber: { value: 'HC30-0092417', quote: 'S/N HC30-0092417' },
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const demoVoice: VoiceSource = {
  async start({ onTranscript, onLevel, onEnd }) {
    const words = SPEECH.split(' ');
    let count = 0;
    const finish = () => {
      clearInterval(timer);
      onEnd();
    };
    const timer = setInterval(() => {
      count++;
      onTranscript(words.slice(0, count).join(' '));
      onLevel?.(0.45 + 0.4 * Math.sin(count * 1.9));
      if (count === words.length) finish();
    }, 170);
    return { stop: finish, abort: () => clearInterval(timer) };
  },
};

export const demoPhotos: PhotoSource = {
  async capture() {
    return { uri: DATA_PLATE, mimeType: 'image/png', width: 960, height: 640 };
  },
};

export const demoEngine: Engine = {
  name: 'demo',
  speculative: true,
  async extract({ inputs }, { signal, onPartial }) {
    const heard = inputs.map((input) => (input.kind === 'photo' ? '' : input.text)).join(' ');
    const photo = inputs.find((input) => input.kind === 'photo');
    const spoken = Object.entries(SPOKEN).filter(([, { quote }]) =>
      [quote ?? ''].flat().every((words) => heard.includes(words)),
    );
    const printed = photo
      ? Object.entries(PRINTED).map(
          ([path, found]) => [path, { ...found, from: photo.id }] as const,
        )
      : [];

    const result: Record<string, RawSuggestion> = {};
    for (const [path, found] of [...spoken, ...printed]) {
      if (signal.aborted) break;
      await wait(70);
      result[path] = found as RawSuggestion;
      onPartial({ ...result });
    }
    return result;
  },
};

const DATA_PLATE = Image.resolveAssetSource(require('../assets/plate.png'))?.uri ?? '';
