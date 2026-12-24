import { type JSX, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSkiptypeState } from '../react/hooks';
import { BarSlot, type RenderBar, type SkiptypeBarOptions, TextButton } from './bar';
import { NATIVE_DRIVER, useReduceMotion } from './motion';
import { SkiptypeReview, type SkiptypeReviewProps } from './review';
import { useStrings } from './strings';
import { useTheme } from './theme';

export interface SkiptypeSheetProps extends Omit<SkiptypeReviewProps, 'style'> {
  /** Space below the buttons, for the home indicator. Pass your safe area inset. Default 24. */
  bottomInset?: number;
  /** Style the parts of the bar, or change its icons. */
  bar?: SkiptypeBarOptions;
  /** Draw your own bar. The sheet has one too: see `inSheet`. */
  renderBar?: RenderBar;
}

/** A bottom sheet that opens when there is something to check. Needs the `review` option. */
export function SkiptypeSheet({
  controller,
  renderSuggestion,
  theme: themeOverride,
  strings: stringsOverride,
  bottomInset = 24,
  bar,
  renderBar,
}: SkiptypeSheetProps): JSX.Element {
  const theme = useTheme(themeOverride);
  const strings = useStrings(stringsOverride);
  const still = useReduceMotion();
  const { height } = useWindowDimensions();
  const status = useSkiptypeState(controller, (state) => state.status);
  const count = useSkiptypeState(controller, (state) => state.paths.length);
  const included = useSkiptypeState(
    controller,
    (state) => state.paths.filter((path) => state.suggestions[path]?.included).length,
  );

  // Opens with the first streamed suggestion, then stays open while the user
  // speaks again to correct something. `flagged` can't know yet if it will be needed.
  const [visible, setVisible] = useState(false);
  const mode = controller.getReview();
  const ready =
    mode && count > 0 && (status === 'review' || (status === 'thinking' && mode === true));
  const closed = status === 'idle' || status === 'applied' || count === 0;
  if (ready && !visible) setVisible(true);
  if (closed && visible) setVisible(false);

  const [slide] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!visible) return slide.setValue(1);
    Animated.spring(slide, {
      toValue: 0,
      speed: 18,
      bounciness: still ? 0 : 3,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [visible, slide, still]);

  const settled = visible && status === 'review';
  useEffect(() => {
    if (settled) AccessibilityInfo.announceForAccessibility(strings.title(count));
  }, [settled, count, strings]);

  const translateY = still
    ? 0
    : slide.interpolate({ inputRange: [0, 1], outputRange: [0, height * 0.5] });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={controller.reset}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.fill, { backgroundColor: theme.backdrop }]}
      >
        {/* A stray tap outside must not throw answers away, so the backdrop does nothing. */}
        <View style={styles.fill} />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              maxHeight: height * 0.85,
              backgroundColor: theme.surface,
              borderTopLeftRadius: theme.radius,
              borderTopRightRadius: theme.radius,
              paddingBottom: bottomInset,
              transform: [{ translateY }],
            },
          ]}
          testID="skiptype-sheet"
        >
          <View style={styles.header}>
            <Text
              accessibilityRole="header"
              style={[styles.title, { color: theme.text, fontFamily: theme.fontFamilyBold }]}
            >
              {strings.title(count)}
            </Text>
            <TextButton label={strings.discard} onPress={controller.reset} theme={theme} muted />
          </View>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
          >
            <SkiptypeReview
              controller={controller}
              renderSuggestion={renderSuggestion}
              theme={themeOverride}
              strings={stringsOverride}
            />
          </ScrollView>

          <View style={styles.footer}>
            <BarSlot
              {...bar}
              inSheet
              renderBar={renderBar}
              controller={controller}
              theme={themeOverride}
              strings={{
                ...stringsOverride,
                prompt: strings.addMore,
                title: () => strings.addMore,
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: included === 0 }}
              disabled={included === 0}
              onPress={controller.apply}
              style={({ pressed }) => [
                styles.apply,
                {
                  backgroundColor: theme.accent,
                  borderRadius: theme.radius * 0.7,
                  opacity: included === 0 ? 0.4 : pressed ? 0.85 : 1,
                },
              ]}
              testID="skiptype-apply"
            >
              <Text
                style={[
                  styles.applyText,
                  { color: theme.onAccent, fontFamily: theme.fontFamilyBold },
                ]}
              >
                {strings.apply(included)}
              </Text>
            </Pressable>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingTop: 10 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 10,
  },
  title: { fontSize: 21, lineHeight: 28, fontWeight: '700', flexShrink: 1 },
  list: { flexShrink: 1 },
  listContent: { paddingHorizontal: 20 },
  footer: { gap: 10, paddingHorizontal: 20, paddingTop: 12 },
  apply: { minHeight: 54, alignItems: 'center', justifyContent: 'center' },
  applyText: { fontSize: 17, fontWeight: '700' },
});
