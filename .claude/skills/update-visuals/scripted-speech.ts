import type { Engine, RawExtraction, RawSuggestion, VoiceSource } from 'react-native-skiptype';

/**
 * Only for taking screenshots, which need the same result every time. Copy it over
 * `example/src/speech.ts`, and never commit it there.
 */

const SPEECH =
  'I’m Maria Lopez, I’m thirty four, and I live in Austin. My email is maria at example dot ' +
  'com. I’m into music, and travel when I can. Send me the newsletter. ' +
  'I’d like to start on the third of March.';

export const ENGINES = ['scripted'];

const nextYear = new Date().getFullYear() + 1;

const SPOKEN: RawExtraction = {
  firstName: { value: 'Maria', quote: 'Maria' },
  lastName: { value: 'Lopez', quote: 'Lopez' },
  email: { value: 'maria@example.com', quote: 'maria at example dot com' },
  age: { value: 34, quote: 'thirty four' },
  city: { value: 'Austin', quote: 'Austin' },
  interests: { value: ['music', 'travel'], quote: ['music', 'travel when I can'] },
  newsletter: { value: true, quote: 'Send me the newsletter' },
  startDate: { value: `${nextYear}-03-03`, quote: 'the third of March', sure: false },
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
