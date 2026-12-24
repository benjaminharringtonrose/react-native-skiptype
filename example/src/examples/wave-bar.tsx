import { type JSX, useEffect, useState } from 'react';
import { Animated, PixelRatio, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { SkiptypeBarState, SkiptypeController } from 'react-native-skiptype';

/** Pass it to `<Skiptype renderBar={(bar, controller) => <WaveBar … />}>`. */
export function WaveBar({
  bar,
  controller,
}: {
  bar: SkiptypeBarState;
  controller: SkiptypeController;
}): JSX.Element {
  const { status, message, detail, button, action } = bar;
  return (
    <View style={styles.pill}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={button.label}
        accessibilityState={{ disabled: button.disabled }}
        disabled={button.disabled}
        onPress={button.onPress}
        style={styles.main}
      >
        <Wave controller={controller} on={status === 'listening'} />
      </Pressable>
      {/* Android reads the outcome out because of this. On iOS, Skiptype does. */}
      <View
        style={styles.words}
        accessibilityLiveRegion={status === 'listening' ? 'none' : 'polite'}
      >
        {/* Room for two lines, and the latest words are in the last ones. Errors show in full. */}
        <View style={[styles.window, status !== 'error' && styles.latest]}>
          <Text style={styles.message}>{message}</Text>
        </View>
        {detail !== '' && <Text style={styles.detail}>{detail}</Text>}
      </View>
      {action && (
        <Pressable accessibilityRole="button" onPress={action.onPress} style={styles.action}>
          <Text style={styles.actionLabel}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** How much each line moves with the voice. */
const LINES = [0.4, 0.75, 1, 0.6, 0.35];

/** The level never causes a render: it goes straight to the animation. */
function Wave({ controller, on }: { controller: SkiptypeController; on: boolean }): JSX.Element {
  const [level] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const move = (toValue: number) =>
      Animated.timing(level, {
        toValue,
        duration: 90,
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    if (on) return controller.onLevel(move);
    move(0);
  }, [controller, level, on]);

  return (
    <View style={styles.wave}>
      {LINES.map((amount) => (
        <Animated.View
          key={amount}
          style={[
            styles.line,
            {
              opacity: on ? 1 : 0.7,
              transform: [
                {
                  scaleY: level.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.15 + amount * 0.35, 0.3 + amount * 0.7],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 8,
    borderRadius: 32,
    backgroundColor: '#1D1B2E',
  },
  main: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FF7A59',
  },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 24 },
  line: { width: 3, height: 24, borderRadius: 2, backgroundColor: '#1D1B2E' },
  words: { flex: 1, paddingVertical: 10 },
  window: {
    // Phones would lay the text out no taller than a `hidden` view, and never show the latest words.
    overflow: Platform.OS === 'web' ? 'hidden' : 'scroll',
    justifyContent: 'flex-end',
  },
  latest: { maxHeight: 42 * PixelRatio.getFontScale() },
  message: { flexShrink: 0, color: '#FFFFFF', fontSize: 16, lineHeight: 21 },
  detail: { color: '#FFC4B3', fontSize: 13, marginTop: 1 },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  actionLabel: { color: '#FF9B80', fontSize: 16, fontWeight: '600' },
});
