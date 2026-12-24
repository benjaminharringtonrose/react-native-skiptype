import { fetch } from 'expo/fetch'; // React Native's own fetch can't stream
import {
  createFallbackEngine,
  createKeywordEngine,
  createRemoteEngine,
} from 'react-native-skiptype';
import { getToken } from './session';

export const engine = createFallbackEngine(
  [
    createRemoteEngine({
      url: 'https://your.app/api/skiptype',
      headers: async () => ({ authorization: `Bearer ${await getToken()}` }),
      fetch,
    }),
    // Without a signal, simple phrases still work.
    createKeywordEngine(),
  ],
  { onFallback: (engine, reason) => console.warn(`${engine.name} was skipped`, reason) },
);
