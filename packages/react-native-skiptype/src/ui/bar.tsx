import type { JSX, ReactNode } from 'react';
import {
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
import type { Status } from '../core/types';
import { MicIcon, StopIcon } from './icons';
import { LevelRing, ThinkingDots } from './motion';
import { type SkiptypeStrings, useStrings } from './strings';
import { type SkiptypeTheme, useTheme } from './theme';
import {
  type SkiptypeBarState,
  useBarAction,
  useBarButton,
  useBarMessage,
  useSkiptypeBar,
} from './use-bar';

/** A style for each part of the bar. They go on top of the theme. */
export interface SkiptypeBarStyles {
  bar?: StyleProp<ViewStyle>;
  /** The round microphone button. */
  button?: StyleProp<ViewStyle>;
  /** Around the text. */
  message?: StyleProp<ViewStyle>;
  text?: StyleProp<TextStyle>;
  /** The second line: "3 found", or what was not filled in. */
  detail?: StyleProp<TextStyle>;
  /** Undo, Try again and Cancel. */
  action?: StyleProp<ViewStyle>;
  actionLabel?: StyleProp<TextStyle>;
}

/** Changes to the bar that keep its layout. */
export interface SkiptypeBarOptions {
  styles?: SkiptypeBarStyles;
  /** Your own icon in the button. Return `undefined` to keep the usual one. */
  renderIcon?: (status: Status, color: string) => ReactNode;
  /** How many lines of speech to show. Default 2. */
  lines?: number;
}

export interface SkiptypeBarProps extends SkiptypeBarOptions {
  controller: SkiptypeController;
  theme?: Partial<SkiptypeTheme>;
  strings?: Partial<SkiptypeStrings>;
  style?: StyleProp<ViewStyle>;
}

/** Draws a bar of your own. Return `undefined` to keep the usual one, or `null` for none. */
export type RenderBar = (bar: SkiptypeBarState, controller: SkiptypeController) => ReactNode;

/** Microphone and live status in one row. */
export function SkiptypeBar({
  controller,
  theme: themeOverride,
  strings: stringsOverride,
  style,
  styles: custom = {},
  renderIcon,
  lines = 2,
}: SkiptypeBarProps): JSX.Element {
  const theme = useTheme(themeOverride);
  const strings = useStrings(stringsOverride);
  const { status, open, label, onPress, disabled } = useBarButton(controller, strings);
  const action = useBarAction(controller, strings);
  const corners = StyleSheet.flatten(custom.button)?.borderRadius ?? styles.button.borderRadius;

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: theme.surface, borderColor: theme.border, borderRadius: theme.radius },
        custom.bar,
        style,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ busy: disabled, disabled }}
        disabled={disabled}
        hitSlop={8}
        onPress={onPress}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: theme.accent, opacity: pressed ? 0.8 : 1 },
          custom.button,
        ]}
        testID="skiptype-mic"
      >
        {status === 'listening' && (
          <LevelRing controller={controller} color={theme.accent} radius={corners} />
        )}
        {renderIcon?.(status, theme.onAccent) ??
          (disabled ? (
            <ThinkingDots color={theme.onAccent} />
          ) : open ? (
            <StopIcon color={theme.onAccent} />
          ) : (
            <MicIcon color={theme.onAccent} />
          ))}
      </Pressable>

      <View style={[styles.message, custom.message]}>
        <Message
          controller={controller}
          strings={strings}
          theme={theme}
          custom={custom}
          lines={lines}
          status={status}
        />
      </View>

      {action && (
        <TextButton
          label={action.label}
          onPress={action.onPress}
          theme={theme}
          style={custom.action}
          labelStyle={custom.actionLabel}
        />
      )}
    </View>
  );
}

/** Apart from the bar, so that only the text renders with every word. */
function Message({
  controller,
  strings,
  theme,
  custom,
  lines,
  status,
}: {
  controller: SkiptypeController;
  strings: SkiptypeStrings;
  theme: SkiptypeTheme;
  custom: SkiptypeBarStyles;
  lines: number;
  status: Status;
}): JSX.Element {
  const { message, detail } = useBarMessage(controller, strings);
  const { fontScale } = useWindowDimensions();
  const { fontSize, lineHeight } = StyleSheet.flatten(custom.text) ?? {};
  // Bigger text needs taller lines, or its tops are cut off.
  const line = lineHeight ?? (fontSize ? Math.round(fontSize * 1.3) : styles.text.lineHeight);

  return (
    <>
      {/* Long speech matters most at the end, so the window shows its last lines. */}
      <View
        style={[
          styles.window,
          // An error has to be read from its start.
          status !== 'error' && { maxHeight: line * lines * fontScale },
        ]}
      >
        <Text
          style={[
            styles.text,
            { color: status === 'error' ? theme.danger : theme.text, fontFamily: theme.fontFamily },
            custom.text,
            { lineHeight: line },
          ]}
          // Announcing every interim word would talk over the user.
          accessibilityLiveRegion={status === 'listening' ? 'none' : 'polite'}
        >
          {message}
        </Text>
      </View>
      {detail !== '' && (
        <Text
          accessibilityLiveRegion={status === 'applied' ? 'polite' : 'none'}
          style={[
            styles.detail,
            {
              color: status === 'applied' ? theme.warning : theme.accent,
              fontFamily: theme.fontFamilyBold,
            },
            custom.detail,
          ]}
        >
          {detail}
        </Text>
      )}
    </>
  );
}

/** The app's own bar, or the usual one. */
export function BarSlot({
  renderBar,
  inSheet = false,
  ...props
}: SkiptypeBarProps & { renderBar?: RenderBar; inSheet?: boolean }): ReactNode {
  return renderBar ? (
    <OwnBar {...props} renderBar={renderBar} inSheet={inSheet} />
  ) : (
    <SkiptypeBar {...props} />
  );
}

function OwnBar({
  renderBar,
  inSheet,
  ...props
}: SkiptypeBarProps & { renderBar: RenderBar; inSheet: boolean }): ReactNode {
  const bar = useSkiptypeBar(props.controller, { strings: props.strings, inSheet });
  const drawn = renderBar(bar, props.controller);
  return drawn === undefined ? <SkiptypeBar {...props} /> : drawn;
}

export function TextButton({
  label,
  onPress,
  theme,
  muted = false,
  style,
  labelStyle,
}: {
  label: string;
  onPress: () => unknown;
  theme: SkiptypeTheme;
  muted?: boolean;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
}): JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={6}
      onPress={() => void onPress()}
      style={({ pressed }) => [styles.textButton, { opacity: pressed ? 0.6 : 1 }, style]}
    >
      <Text
        style={[
          styles.textButtonLabel,
          { color: muted ? theme.muted : theme.accent, fontFamily: theme.fontFamilyBold },
          labelStyle,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderWidth: 1 },
  button: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: { flex: 1, minHeight: 48, justifyContent: 'center' },
  window: {
    // Phones lay text out no taller than a `hidden` parent, so the latest lines would be missing.
    // A plain view with `scroll` clips just the same, but would get scrollbars in a browser.
    overflow: Platform.OS === 'web' ? 'hidden' : 'scroll',
    justifyContent: 'flex-end',
  },
  text: { flexShrink: 0, fontSize: 16, lineHeight: 21 },
  detail: { fontSize: 13, fontWeight: '600', marginTop: 1 },
  textButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  textButtonLabel: { fontSize: 16, fontWeight: '600' },
});
