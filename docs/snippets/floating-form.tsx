import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skiptype, type SkiptypeController } from 'react-native-skiptype';

/** Between the bar and the keyboard. */
const GAP = 12;

/** A form that scrolls under a floating bar. */
export function FloatingForm({
  controller,
  children,
}: {
  controller: SkiptypeController;
  children: ReactNode;
}) {
  const bottom = Math.max(useSafeAreaInsets().bottom, 16);
  const [height, setHeight] = useState(0);

  return (
    <View style={styles.fill}>
      <KeyboardAwareScrollView
        // Keeps the field being typed in above the bar, and not only above the keyboard.
        bottomOffset={height - bottom + 2 * GAP}
        // Room to scroll the last field clear of the bar.
        contentContainerStyle={{ paddingBottom: height + 16 }}
        scrollIndicatorInsets={{ bottom: height }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </KeyboardAwareScrollView>
      <KeyboardStickyView
        // Moves in step with the keyboard, and ends up just above it.
        offset={{ opened: bottom - GAP }}
        // Touches beside the bar still reach the form.
        pointerEvents="box-none"
        onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
        style={[styles.float, { paddingBottom: bottom }]}
      >
        <Skiptype controller={controller} bottomInset={bottom} style={styles.bar} />
      </KeyboardStickyView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  float: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  bar: { borderRadius: 32, boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)' },
});
