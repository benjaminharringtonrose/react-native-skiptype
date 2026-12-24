import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import type { JSX } from 'react';
import { Platform, StyleSheet, useColorScheme, View, type ViewStyle } from 'react-native';
import { darkTheme, lightTheme, Skiptype, type SkiptypeProps } from 'react-native-skiptype';

/** The usual bar, on glass. Float it over something, or there is nothing to see through it. */
export function GlassBar(props: SkiptypeProps): JSX.Element {
  const { surface } = useColorScheme() === 'dark' ? darkTheme : lightTheme;
  // `style` leaves the bar in the review sheet as it is.
  const bar = <Skiptype {...props} style={[props.style, styles.clear]} />;

  // iOS 26 and later.
  if (Platform.OS === 'ios' && isGlassEffectAPIAvailable()) {
    return <GlassView style={styles.glass}>{bar}</GlassView>;
  }
  if (Platform.OS === 'web') {
    return (
      <View style={[styles.glass, styles.shadow, styles.blur]}>
        <View style={[styles.tint, { backgroundColor: surface }]} />
        {bar}
      </View>
    );
  }
  // Nothing blurs what's behind, so a clear bar would be hard to read.
  return <View style={[styles.glass, styles.shadow, { backgroundColor: surface }]}>{bar}</View>;
}

const styles = StyleSheet.create({
  clear: { backgroundColor: 'transparent', borderColor: 'transparent' },
  glass: { borderRadius: 32 },
  shadow: { boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)' },
  // Only browsers have this one.
  blur: { backdropFilter: 'blur(16px) saturate(180%)' } as ViewStyle,
  tint: { ...StyleSheet.absoluteFill, borderRadius: 32, opacity: 0.6 },
});
