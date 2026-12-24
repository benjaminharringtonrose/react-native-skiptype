import { createRequire } from 'node:module';
import { withPlugins } from 'expo/config-plugins';

const MIC = 'Allow $(PRODUCT_NAME) to use the microphone, so you can fill in forms by speaking.';
const SPEECH = 'Allow $(PRODUCT_NAME) to turn what you say into answers.';

/**
 * Sets up the microphone and speech recognition, and Android's build settings
 * for on-device models.
 *
 * @type {import('expo/config-plugins').ConfigPlugin<import('./app.plugin').SkiptypePluginOptions | undefined>}
 */
export default function withSkiptype(config, options) {
  const {
    microphonePermission = MIC,
    speechRecognitionPermission = SPEECH,
    onDevice = false,
  } = options ?? {};

  const project = createRequire(`${config._internal?.projectRoot ?? process.cwd()}/package.json`);
  const has = (name) => {
    try {
      project.resolve(`${name}/app.plugin.js`);
      return true;
    } catch {
      return false;
    }
  };

  const plugins = [];
  if (has('expo-speech-recognition')) {
    plugins.push([
      'expo-speech-recognition',
      { microphonePermission, speechRecognitionPermission },
    ]);
  }
  if (onDevice) {
    if (!has('expo-build-properties')) {
      throw new Error(
        'react-native-skiptype: `onDevice` needs expo-build-properties. Run `npx expo install expo-build-properties`.',
      );
    }
    // What expo-ai needs to build on Android.
    plugins.push([
      'expo-build-properties',
      { android: { minSdkVersion: 26, kotlinVersion: '2.2.21' } },
    ]);
  }
  const result = withPlugins(config, plugins);

  // `expo install` lists expo-speech-recognition too. It only runs once, so if it came first,
  // it left out what this app asked for.
  const infoPlist = result.ios?.infoPlist;
  if (infoPlist && options?.microphonePermission) {
    infoPlist.NSMicrophoneUsageDescription = options.microphonePermission;
  }
  if (infoPlist && options?.speechRecognitionPermission) {
    infoPlist.NSSpeechRecognitionUsageDescription = options.speechRecognitionPermission;
  }
  return result;
}
