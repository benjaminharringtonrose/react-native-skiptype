import { type JSX, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import type { SkiptypeController } from '../core/controller';

export const NATIVE_DRIVER: boolean = Platform.OS !== 'web';

export function useReduceMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => active && setReduced(value),
      () => {},
    );
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduced;
}

/** A halo that follows the voice. It animates without rendering anything. */
export function LevelRing({
  controller,
  color,
  radius,
}: {
  controller: SkiptypeController;
  color: string;
  radius: ViewStyle['borderRadius'];
}): JSX.Element {
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(
    () =>
      controller.onLevel((level) => {
        Animated.timing(scale, {
          toValue: 1 + level * 0.45,
          duration: 90,
          easing: Easing.out(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }).start();
      }),
    [controller, scale],
  );
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: radius, backgroundColor: color, opacity: 0.25, transform: [{ scale }] },
      ]}
    />
  );
}

const DOTS = [0, 1, 2];

export function ThinkingDots({ color }: { color: string }): JSX.Element {
  const still = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 900,
        easing: Easing.linear,
        useNativeDriver: NATIVE_DRIVER,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [progress, still]);
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {DOTS.map((dot) => (
        <Animated.View
          key={dot}
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: color,
            opacity: still
              ? 0.8
              : progress.interpolate({
                  inputRange: [0, dot * 0.25 + 0.01, dot * 0.25 + 0.25, 1],
                  outputRange: [0.3, 0.3, 1, 0.3],
                }),
          }}
        />
      ))}
    </View>
  );
}
