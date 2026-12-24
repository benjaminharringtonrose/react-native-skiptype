import { fetch } from 'expo/fetch';
import {
  createFallbackEngine,
  createKeywordEngine,
  createRemoteEngine,
  type Engine,
} from 'react-native-skiptype';
import { expoVoice } from 'react-native-skiptype/expo';
import { createOnDeviceEngine } from 'react-native-skiptype/on-device';
import { noteSkipped, startRun } from './trace';

const url = process.env.EXPO_PUBLIC_SKIPTYPE_URL;

// Your server if there is one, then the phone's own model, then plain rules.
const chain = [
  ...(url ? [createRemoteEngine({ url, fetch })] : []),
  createOnDeviceEngine(),
  createKeywordEngine(),
];
export const ENGINES = chain.map((engine) => engine.name);

const fallback = createFallbackEngine(chain, {
  onFallback: (skipped, reason) =>
    noteSkipped(
      skipped.name,
      reason instanceof Error ? reason.message : String(reason),
      ENGINES[ENGINES.indexOf(skipped.name) + 1],
    ),
});

export const engine: Engine = {
  ...fallback,
  extract(request, context) {
    startRun(ENGINES);
    return fallback.extract(request, context);
  },
};

export const voice = expoVoice();
