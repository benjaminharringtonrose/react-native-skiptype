import type { ConfigPlugin } from 'expo/config-plugins';

export interface SkiptypePluginOptions {
  /** Why the app uses the microphone, as shown by iOS. */
  microphonePermission?: string;
  /** Why the app uses speech recognition, as shown by iOS. */
  speechRecognitionPermission?: string;
  /** Raise Android's build settings to what `expo-ai` needs. Default false. */
  onDevice?: boolean;
}

declare const withSkiptype: ConfigPlugin<SkiptypePluginOptions | undefined>;
export default withSkiptype;
