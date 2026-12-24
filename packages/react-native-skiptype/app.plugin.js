import { createRequire } from 'node:module';
import { withPlugins } from 'expo/config-plugins';

const MIC = 'Allow $(PRODUCT_NAME) to use the microphone, so you can fill in forms by speaking.';
const SPEECH = 'Allow $(PRODUCT_NAME) to turn what you say into answers.';
const CAMERA = 'Allow $(PRODUCT_NAME) to use the camera, so you can fill in forms from a photo.';
const PHOTOS = 'Allow $(PRODUCT_NAME) to open the photos you choose.';

/**
 * Sets up permissions for whichever of Skiptype's optional modules are installed.
 *
 * Use this instead of listing `expo-speech-recognition` and `expo-image-picker`
 * yourself. Turning the microphone off in one of them blocks it for both on
 * Android, which breaks speech without an error.
 *
 * @type {import('expo/config-plugins').ConfigPlugin<import('./app.plugin').SkiptypePluginOptions | undefined>}
 */
export default function withSkiptype(config, options) {
  const {
    microphonePermission = MIC,
    speechRecognitionPermission = SPEECH,
    cameraPermission = CAMERA,
    photosPermission = PHOTOS,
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

  const speech = has('expo-speech-recognition');
  const plugins = [];
  if (speech) {
    plugins.push([
      'expo-speech-recognition',
      { microphonePermission, speechRecognitionPermission },
    ]);
  }
  if (has('expo-image-picker')) {
    plugins.push([
      'expo-image-picker',
      {
        cameraPermission,
        photosPermission,
        // Only photos are taken, so without speech there is no need for a microphone.
        microphonePermission: speech ? microphonePermission : false,
      },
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
  return withPlugins(config, plugins);
}
