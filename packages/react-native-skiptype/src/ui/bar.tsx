import type { JSX } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import type { SkiptypeController } from '../core/controller';
import { useSkiptypeState } from '../react/hooks';
import { CameraIcon, MicIcon, StopIcon } from './icons';
import { LevelRing, ThinkingDots } from './motion';
import { type SkiptypeStrings, useStrings } from './strings';
import { type SkiptypeTheme, useTheme } from './theme';

export interface SkiptypeBarProps {
  controller: SkiptypeController;
  /**
   * What the camera button opens. `ask` (default) lets the user choose between
   * the camera and their photos. `false` hides the button. It is also hidden
   * when no photo source is configured.
   */
  camera?: 'ask' | 'camera' | 'library' | false;
  theme?: Partial<SkiptypeTheme>;
  strings?: Partial<SkiptypeStrings>;
  style?: StyleProp<ViewStyle>;
}

/** Microphone, camera and live status in one row. */
export function SkiptypeBar({
  controller,
  camera = 'ask',
  theme: themeOverride,
  strings: stringsOverride,
  style,
}: SkiptypeBarProps): JSX.Element {
  const theme = useTheme(themeOverride);
  const strings = useStrings(stringsOverride);
  const status = useSkiptypeState(controller, (state) => state.status);

  const open = status === 'listening' || status === 'starting';
  const busy = status === 'thinking';

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: theme.surface, borderColor: theme.border, borderRadius: theme.radius },
        style,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open ? strings.stop : strings.speak}
        accessibilityState={{ busy, disabled: busy }}
        disabled={busy}
        hitSlop={8}
        onPress={open ? controller.stopListening : controller.listen}
        style={({ pressed }) => [
          styles.round,
          { backgroundColor: theme.accent, opacity: pressed ? 0.8 : 1 },
        ]}
        testID="skiptype-mic"
      >
        {status === 'listening' && <LevelRing controller={controller} color={theme.accent} />}
        {busy ? (
          <ThinkingDots color={theme.onAccent} />
        ) : open ? (
          <StopIcon color={theme.onAccent} />
        ) : (
          <MicIcon color={theme.onAccent} />
        )}
      </Pressable>

      <View style={styles.message}>
        <Message controller={controller} strings={strings} theme={theme} />
      </View>

      {status === 'applied' ? (
        <TextButton label={strings.undo} onPress={controller.undo} theme={theme} />
      ) : status === 'error' ? (
        <TextButton label={strings.retry} onPress={controller.retry} theme={theme} />
      ) : open || busy ? (
        <TextButton label={strings.cancel} onPress={controller.reset} theme={theme} />
      ) : camera && controller.hasPhotos ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.takePhoto}
          hitSlop={8}
          onPress={() => openCamera(controller, camera, strings)}
          style={({ pressed }) => [
            styles.round,
            { backgroundColor: theme.sunken, opacity: pressed ? 0.7 : 1 },
          ]}
          testID="skiptype-camera"
        >
          <CameraIcon color={theme.text} />
        </Pressable>
      ) : null}
    </View>
  );
}

function openCamera(
  controller: SkiptypeController,
  camera: 'ask' | 'camera' | 'library',
  strings: SkiptypeStrings,
): void {
  if (camera === 'camera') return void controller.takePhoto();
  // Browsers have one file picker for both, and no `Alert`.
  if (camera === 'library' || Platform.OS === 'web') return void controller.pickPhoto();
  Alert.alert(
    strings.takePhoto,
    undefined,
    [
      { text: strings.useCamera, onPress: () => void controller.takePhoto() },
      { text: strings.useLibrary, onPress: () => void controller.pickPhoto() },
      { text: strings.cancel, style: 'cancel' },
    ],
    { cancelable: true },
  );
}

function Message({
  controller,
  strings,
  theme,
}: {
  controller: SkiptypeController;
  strings: SkiptypeStrings;
  theme: SkiptypeTheme;
}): JSX.Element {
  const state = useSkiptypeState(controller, (current) => current);
  const { status, transcript, paths, error, suggestions } = state;
  const { fontScale } = useWindowDimensions();

  const main: StyleProp<TextStyle> = [
    styles.text,
    { color: status === 'error' ? theme.danger : theme.text, fontFamily: theme.fontFamily },
  ];
  const applied = paths.filter((path) => suggestions[path]?.included).length;
  const text = {
    idle: strings.prompt,
    starting: strings.starting,
    listening: transcript || strings.listening,
    thinking: transcript || strings.thinking,
    review: paths.length > 0 ? strings.title(paths.length) : strings.nothingFound,
    applied: strings.applied(applied),
    error: error ? strings.error(error) : '',
  }[status];

  return (
    <>
      {/* Long speech matters most at the end, so the window shows its last two lines. */}
      <View style={[styles.window, { maxHeight: LINE * 2 * fontScale }]}>
        <Text
          style={main}
          // Announcing every interim word would talk over the user.
          accessibilityLiveRegion={status === 'listening' ? 'none' : 'polite'}
        >
          {text}
        </Text>
      </View>
      {status === 'listening' && paths.length > 0 && (
        <Text style={[styles.found, { color: theme.accent, fontFamily: theme.fontFamilyBold }]}>
          {strings.found(paths.length)}
        </Text>
      )}
    </>
  );
}

export function TextButton({
  label,
  onPress,
  theme,
  muted = false,
}: {
  label: string;
  onPress: () => unknown;
  theme: SkiptypeTheme;
  muted?: boolean;
}): JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      onPress={() => void onPress()}
      style={({ pressed }) => [styles.textButton, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Text
        style={[
          styles.textButtonLabel,
          { color: muted ? theme.muted : theme.accent, fontFamily: theme.fontFamilyBold },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const LINE = 21;

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderWidth: 1 },
  round: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: { flex: 1, minHeight: 48, justifyContent: 'center' },
  window: { overflow: 'hidden', justifyContent: 'flex-end' },
  text: { flexShrink: 0, fontSize: 16, lineHeight: LINE },
  found: { fontSize: 13, fontWeight: '600', marginTop: 1 },
  textButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  textButtonLabel: { fontSize: 16, fontWeight: '600' },
});
