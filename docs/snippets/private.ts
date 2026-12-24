import { expoVoice } from 'react-native-skiptype/expo';
import { createOnDeviceEngine } from 'react-native-skiptype/on-device';

/** Nothing said leaves the phone. Phones without a model of their own show an error instead. */
export const privateSources = {
  voice: expoVoice({ onDevice: true }),
  engine: createOnDeviceEngine(),
};
