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
      let settled = '';
      let ended = false;
      const subscriptions: Array<{ remove(): void }> = [];
      const close = () => {
        ended = true;
        for (const subscription of subscriptions.splice(0)) subscription.remove();
      };

      subscriptions.push(
        Speech.addListener('result', (event) => {
          const text = event.results[0]?.transcript.trim() ?? '';
          if (!text) return;
          const whole =
            settled && !text.toLowerCase().startsWith(settled.toLowerCase())
              ? `${settled} ${text}`
              : text;
          if (event.isFinal) settled = whole;
          handlers.onTranscript(whole);
        }),
        // Reported between about -2 and 10.
        Speech.addListener('volumechange', (event) => handlers.onLevel?.((event.value + 2) / 12)),
        Speech.addListener('error', (event) => {
          // Silence is not a failure. `end` follows and closes the session normally.
          if (event.error === 'no-speech' || event.error === 'speech-timeout') return;
          close();
          const denied = event.error === 'not-allowed' || event.error === 'service-not-allowed';
          handlers.onError(
            new SkiptypeError(denied ? 'permission-denied' : 'voice-failed', event.message, event),
          );
        }),
        Speech.addListener('end', () => {
          close();
          handlers.onEnd();
        }),
      );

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
      } catch (error) {
        close();
        throw error;
      }

      return {
        stop: () => {
          if (!ended) Speech.stop();
        },
        abort: () => {
          if (ended) return;
          close();
          Speech.abort();
        },
      };
    },
  };
}
