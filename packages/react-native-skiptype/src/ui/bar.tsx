import { type JSX, useEffect } from 'react';
import {
  AccessibilityInfo,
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
import { MicIcon, StopIcon } from './icons';
import { LevelRing, ThinkingDots } from './motion';
import { type SkiptypeStrings, useStrings } from './strings';
import { type SkiptypeTheme, useTheme } from './theme';

export interface SkiptypeBarProps {
  controller: SkiptypeController;
  theme?: Partial<SkiptypeTheme>;
  strings?: Partial<SkiptypeStrings>;
  style?: StyleProp<ViewStyle>;
}

/** Microphone and live status in one row. */
export function SkiptypeBar({
  controller,
  theme: themeOverride,
  strings: stringsOverride,
  style,
}: SkiptypeBarProps): JSX.Element {
  const theme = useTheme(themeOverride);
  const strings = useStrings(stringsOverride);
  const status = useSkiptypeState(controller, (state) => state.status);
  const filled = useSkiptypeState(controller, (state) =>
    state.paths.some((path) => state.suggestions[path]?.included),
  );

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

      {status === 'applied' && filled ? (
        <TextButton label={strings.undo} onPress={controller.undo} theme={theme} />
      ) : status === 'error' ? (
        <TextButton label={strings.retry} onPress={controller.retry} theme={theme} />
      ) : open || busy ? (
        <TextButton label={strings.cancel} onPress={controller.cancel} theme={theme} />
      ) : null}
    </View>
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
  const left = paths.flatMap((path) => {
    const suggestion = suggestions[path];
    return !suggestion || suggestion.included ? [] : suggestion.field.label;
  });
  const applied = paths.length - left.length;
  // Only worth saying when nobody had the chance to untick them.
  const skipped =
    status === 'applied' && !controller.getReview() && left.length > 0
      ? strings.skipped(left.join(', '))
      : '';
  const text = {
    idle: strings.prompt,
    starting: strings.starting,
    listening: transcript || strings.listening,
    thinking: transcript || strings.thinking,
    review: paths.length > 0 ? strings.title(paths.length) : strings.nothingFound,
    applied: applied > 0 ? strings.applied(applied) : skipped || strings.nothingFound,
    error: error ? strings.error(error) : '',
  }[status];

  const detail =
    status === 'listening' && paths.length > 0
      ? strings.found(paths.length)
      : applied > 0
        ? skipped
        : '';

  // Android reads live regions out by itself. iOS has none.
  const outcome = status === 'applied' ? [text, detail].filter(Boolean).join('. ') : '';
  useEffect(() => {
    if (outcome && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(outcome);
  }, [outcome]);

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
      {detail !== '' && (
        <Text
          accessibilityLiveRegion={status === 'applied' ? 'polite' : 'none'}
          style={[
            styles.found,
            {
              color: status === 'applied' ? theme.warning : theme.accent,
              fontFamily: theme.fontFamilyBold,
            },
          ]}
        >
          {detail}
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
