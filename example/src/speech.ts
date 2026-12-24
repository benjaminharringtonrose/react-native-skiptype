import { fetch } from 'expo/fetch';
import {
  createFallbackEngine,
  createKeywordEngine,
  createRemoteEngine,
} from 'react-native-skiptype';
import { expoVoice } from 'react-native-skiptype/expo';
import { createOnDeviceEngine } from 'react-native-skiptype/on-device';

const url = process.env.EXPO_PUBLIC_SKIPTYPE_URL;

// The phone's own model, then your server if there is one, then plain rules.
export const engine = createFallbackEngine([
  createOnDeviceEngine(),
  ...(url ? [createRemoteEngine({ url, fetch })] : []),
  createKeywordEngine(),
]);

export const voice = expoVoice();
