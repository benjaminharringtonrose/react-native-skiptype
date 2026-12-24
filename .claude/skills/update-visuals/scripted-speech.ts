import type { Engine, RawExtraction, RawSuggestion, VoiceSource } from 'react-native-skiptype';

/**
 * Only for taking screenshots, which need the same result every time. Copy it over
 * `example/src/speech.ts`, and never commit it there.
 */

const SPEECH =
  'Annual service for Mrs Okafor, it’s a Halden Comfort. Pressure was low so I topped it up ' +
  'to one point five bar. Flue check done, safe to use. Took about two hours. ' +
  'Next visit December third next year.';

export const ENGINES = ['scripted'];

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

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const voice: VoiceSource = {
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

export const engine: Engine = {
  name: 'scripted',
  speculative: true,
  async extract({ inputs }, { signal, onPartial }) {
    const heard = inputs.map((input) => input.text).join(' ');
    const spoken = Object.entries(SPOKEN).filter(([, { quote }]) =>
      [quote ?? ''].flat().every((words) => heard.includes(words)),
    );
    const result: Record<string, RawSuggestion> = {};
    for (const [path, found] of spoken) {
      if (signal.aborted) break;
      await wait(70);
      result[path] = found;
      onPartial({ ...result });
    }
    return result;
  },
};
