import { type ReactNode, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skiptype, type SkiptypeController } from 'react-native-skiptype';

const IOS = Platform.OS === 'ios';

/** A form that scrolls under a floating bar. */
export function FloatingForm({
  controller,
  headerHeight = 0,
  children,
}: {
  controller: SkiptypeController;
  /** Everything above the form. With React Navigation, that's `useHeaderHeight()`. */
  headerHeight?: number;
  children: ReactNode;
}) {
  const bottom = Math.max(useSafeAreaInsets().bottom, 16);
  const [height, setHeight] = useState(0);

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      // Without this, the keyboard covers the bar by as much as the header is tall.
      keyboardVerticalOffset={headerHeight}
      behavior={IOS ? 'padding' : undefined}
    >
      {/* The keyboard makes this view shorter, and the bar moves up with its bottom edge. */}
      <View style={styles.fill}>
        <ScrollView
          // Room to scroll the last field clear of the bar.
          // iOS also uses it to keep the field being typed in above the bar.
          contentInset={{ bottom: IOS ? height : 0 }}
          contentContainerStyle={{ paddingBottom: IOS ? 16 : height + 16 }}
          scrollIndicatorInsets={{ bottom: height }}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
        <View
          // Touches beside the bar still reach the form.
          pointerEvents="box-none"
          onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
          style={[styles.float, { paddingBottom: bottom }]}
        >
          <Skiptype controller={controller} bottomInset={bottom} style={styles.bar} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  float: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  bar: { borderRadius: 32, boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)' },
});
