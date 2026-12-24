import { fetch } from 'expo/fetch';
import {
  createFallbackEngine,
  createKeywordEngine,
  createRemoteEngine,
} from 'react-native-skiptype';
import { expoPhotos, expoVoice } from 'react-native-skiptype/expo';
import { createOnDeviceEngine } from 'react-native-skiptype/on-device';

const url = process.env.EXPO_PUBLIC_SKIPTYPE_URL;

export const live = {
  // The phone's own model, then your server if there is one, then plain rules.
  engine: createFallbackEngine([
    createOnDeviceEngine(),
    ...(url ? [createRemoteEngine({ url, fetch })] : []),
    createKeywordEngine(),
  ]),
  voice: expoVoice(),
  photos: expoPhotos(),
};
