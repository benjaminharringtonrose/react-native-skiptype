import {
  type ExpoSpeechRecognitionOptions,
  ExpoSpeechRecognitionModule as Speech,
} from 'expo-speech-recognition';
import { Platform } from 'react-native';
import { SkiptypeError, type VoiceSource } from './core/types';

export interface ExpoVoiceOptions {
  /**
   * Refuse to send audio to Apple or Google. Fails if the language is not on the phone,
   * and always fails in browsers, which can't promise it.
   */
  onDevice?: boolean;
  /** Anything else `expo-speech-recognition` accepts. */
  recognizer?: Partial<ExpoSpeechRecognitionOptions>;
}

/** Ends the recording that has the microphone. The phone has only one, and everyone hears it. */
let active: (() => void) | null = null;
/** A cancelled recording still has to report its end, which may take until the next has begun. */
let ending = false;

/**
 * Safari on iOS 27 can go deaf once a recording was stopped: later ones open the microphone and
 * hear nothing. Pages can't prevent it, only say so. https://bugs.webkit.org/show_bug.cgi?id=321436
 * Every browser on an iPhone or iPad is Safari inside, and an iPad may call itself a Mac.
 */
const goesDeaf = (): boolean =>
  /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/** How long a later recording may hear nothing before it counts as deaf. */
const DEAF_MS = 10_000;
/** The same after `stop`, which a deaf recognizer may never answer. */
const DEAF_STOP_MS = 1000;
/** Whether this page has recorded before. */
let recorded = false;

/** For comparing what was said, whatever the recognizer makes of its punctuation. */
const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[.,!?;:]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Speech recognition through `expo-speech-recognition`, including browsers that have it. */
export function expoVoice(options: ExpoVoiceOptions = {}): VoiceSource {
  const web = Platform.OS === 'web';
  return {
    async start(handlers, { locale, vocabulary }) {
      if (web && (options.onDevice || !Speech.isRecognitionAvailable())) {
        throw new SkiptypeError(
          'voice-unavailable',
          options.onDevice
            ? 'Browsers can’t promise to keep audio on the device.'
            : 'This browser has no speech recognition.',
        );
      }
      // Browsers ask by themselves when recognition starts.
      if (!web && !(await Speech.requestPermissionsAsync()).granted) {
        throw new SkiptypeError(
          'permission-denied',
          'Microphone or speech recognition access was refused.',
        );
      }

      // Android may deliver each phrase as its own final result, while iOS keeps
      // revising one growing transcript. Handle both.
      active?.();

      let settled = '';
      let ended = false;
      const deafens = web && goesDeaf();
      const later = recorded;
      let heard = false;
      let deafTimer: ReturnType<typeof setTimeout> | undefined;
      const subscriptions: Array<{ remove(): void }> = [];
      const close = () => {
        ended = true;
        clearTimeout(deafTimer);
        if (active === replace) active = null;
        for (const subscription of subscriptions.splice(0)) subscription.remove();
      };

      const abort = () => {
        if (ended) return;
        close();
        // In a browser, each recording has listeners of its own.
        ending = !web;
        Speech.abort();
      };
      const replace = () => {
        abort();
        handlers.onEnd();
      };
      active = replace;
      const reportUnheard = (cause?: unknown) => {
        close();
        handlers.onError(
          new SkiptypeError('voice-unheard', 'The browser’s recognizer heard nothing.', cause),
        );
      };
      const expectSpeech = (ms: number) => {
        clearTimeout(deafTimer);
        deafTimer = setTimeout(() => {
          Speech.abort();
          reportUnheard();
        }, ms);
      };

      const subscribe = () => {
        subscriptions.push(
          Speech.addListener('start', () => {
            ending = false;
            if (ended) return;
            recorded = true;
            // Not the first one: it does hear, and cutting it short is what deafens the next.
            if (deafens && later) expectSpeech(DEAF_MS);
          }),
          Speech.addListener('result', (event) => {
            if (ended) return;
            const text = event.results[0]?.transcript.trim() ?? '';
            if (!text) return;
            heard = true;
            clearTimeout(deafTimer);
            ending = false;
            const whole =
              settled && !plain(text).startsWith(plain(settled)) ? `${settled} ${text}` : text;
            if (event.isFinal) settled = whole;
            handlers.onTranscript(whole);
          }),
          // Reported between about -2 and 10.
          Speech.addListener('volumechange', (event) => handlers.onLevel?.((event.value + 2) / 12)),
          Speech.addListener('error', (event) => {
            // Browsers keep calling listeners that were removed.
            if (ended) return;
            // Silence is not a failure. `end` follows and closes the session normally.
            if (ending && event.error === 'aborted') return;
            if (event.error === 'no-speech' || event.error === 'speech-timeout') return;
            if (deafens && !heard && event.error === 'aborted') return reportUnheard(event);
            close();
            const denied = event.error === 'not-allowed' || event.error === 'service-not-allowed';
            handlers.onError(
              new SkiptypeError(
                denied ? 'permission-denied' : 'voice-failed',
                event.message,
                event,
              ),
            );
          }),
          Speech.addListener('end', () => {
            if (ended) return;
            if (ending) {
              ending = false;
              return;
            }
            close();
            handlers.onEnd();
          }),
        );
      };

      // Browsers have a recognizer for each recording, and a listener added before `start` would
      // also hear the one before. Its late `end` would then end this recording as well.
      if (!web) subscribe();
      try {
        Speech.start({
          interimResults: true,
          // Android 12 and older cannot, and end at the first long pause instead.
          continuous: Platform.OS !== 'android' || Number(Platform.Version) >= 33,
          addsPunctuation: true,
          contextualStrings: vocabulary.slice(0, 100),
          requiresOnDeviceRecognition: options.onDevice ?? false,
          volumeChangeEventOptions: { enabled: true, intervalMillis: 80 },
          // Browsers would otherwise expect American English from everyone.
          ...((locale || web) && { lang: locale ?? navigator.language }),
          ...options.recognizer,
        });
        if (web) subscribe();
      } catch (error) {
        close();
        throw error;
      }

      return {
        stop: () => {
          if (ended) return;
          if (deafens && !heard) expectSpeech(DEAF_STOP_MS);
          Speech.stop();
        },
        abort,
      };
    },
  };
}
