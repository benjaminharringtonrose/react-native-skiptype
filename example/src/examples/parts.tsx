import { createContext, type JSX, type ReactNode, useContext, useState } from 'react';
import {
  KeyboardAvoidingView,
  type KeyboardTypeOptions,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skiptype, type SkiptypeController, type SkiptypeProps } from 'react-native-skiptype';
import { usePalette } from '../theme';

const WEB = Platform.OS === 'web';
const IOS = Platform.OS === 'ios';

/** How tall the header above the page is. */
export const HeaderHeight = createContext(0);

/** The page around a form: something to say, the form, and the bar at the bottom. */
export function Screen({
  controller,
  about,
  say,
  onClear,
  bar,
  look,
  floating = false,
  children,
}: {
  controller: SkiptypeController;
  about: string;
  say: readonly string[];
  onClear: () => void;
  /** Goes in place of `<Skiptype>`. */
  bar?: ReactNode;
  look?: Pick<SkiptypeProps, 'bar' | 'renderBar'>;
  /** Lets the form scroll under the bar. */
  floating?: boolean;
  children: ReactNode;
}): JSX.Element {
  const theme = usePalette();
  const { bottom } = useSafeAreaInsets();
  const inset = Math.max(bottom, 16);
  const [height, setHeight] = useState(0);
  // The keyboard is measured from the top of the window, and the header is above this.
  const header = useContext(HeaderHeight);
  return (
    <KeyboardAvoidingView
      keyboardVerticalOffset={header}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: theme.sunken }]}
    >
      {/* The keyboard makes this view shorter, which also moves a floating bar up. */}
      <View style={styles.screen}>
        <ScrollView
          // iOS keeps the field being typed in clear of this, and not of padding.
          contentInset={{ bottom: floating && IOS ? height : 0 }}
          contentContainerStyle={[
            styles.content,
            floating && { paddingBottom: IOS ? 16 : height + 16 },
          ]}
          scrollIndicatorInsets={{ bottom: floating ? height : 0 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.intro}>
            <Text style={[styles.about, { color: theme.muted }]}>{about}</Text>
            <Text style={[styles.try, { color: theme.text }]}>Try saying</Text>
            {say.map((sentence) => (
              <Text key={sentence} style={[styles.about, { color: theme.text }]}>
                “{sentence}”
              </Text>
            ))}
          </View>
          {children}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              controller.reset();
              onClear();
            }}
            style={({ pressed }) => [styles.clear, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.chipText, { color: theme.muted }]}>Clear the form</Text>
          </Pressable>
        </ScrollView>
        <View
          pointerEvents="box-none"
          onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
          style={[styles.bar, { paddingBottom: inset }, floating && styles.floating]}
        >
          {bar ?? (
            <Skiptype
              controller={controller}
              bottomInset={inset}
              style={floating && styles.floatingBar}
              {...look}
            />
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export function Card({ children }: { children: ReactNode }): JSX.Element {
  const theme = usePalette();
  return <View style={[styles.card, { backgroundColor: theme.surface }]}>{children}</View>;
}

/** One choice out of a few, side by side. */
export function Tabs<T extends string | number | boolean>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<readonly [value: T, label: string]>;
  value: T;
  onChange: (value: T) => void;
}): JSX.Element {
  const theme = usePalette();
  return (
    <View accessibilityRole="radiogroup" style={[styles.tabs, { backgroundColor: theme.surface }]}>
      {options.map(([option, label]) => (
        <Pressable
          key={String(option)}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === option }}
          onPress={() => onChange(option)}
          style={[styles.tab, { backgroundColor: value === option ? theme.accent : 'transparent' }]}
        >
          <Text
            style={[styles.chipText, { color: value === option ? theme.onAccent : theme.text }]}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

interface RowProps<T> {
  label: string;
  value: T | undefined;
  onChange: (value: T | undefined) => void;
}

function Row({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  const theme = usePalette();
  return (
    <View style={[styles.row, { borderColor: theme.border }]}>
      <Text style={[styles.label, { color: theme.muted }]}>{label}</Text>
      {children}
    </View>
  );
}

export function TextRow({
  label,
  value,
  onChange,
  onBlur,
  keyboard = 'default',
  placeholder,
  autoComplete,
}: RowProps<string> & {
  onBlur?: () => void;
  keyboard?: KeyboardTypeOptions;
  placeholder?: string;
  autoComplete?: TextInputProps['autoComplete'];
}): JSX.Element {
  const theme = usePalette();
  return (
    <Row label={label}>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize={keyboard === 'email-address' || keyboard === 'url' ? 'none' : undefined}
        autoComplete={autoComplete}
        keyboardType={keyboard}
        onBlur={onBlur}
        // Unanswered fields are left out, so that speech can fill them.
        onChangeText={(text) => onChange(text || undefined)}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        style={[styles.input, { color: theme.text }]}
        value={value ?? ''}
      />
    </Row>
  );
}

/** Text that stands for something else. Half-typed text, such as "4.", stays as it is. */
function useDraft<T>(
  value: T | undefined,
  read: (text: string) => T | undefined,
  write: (value: T | undefined) => string,
): [text: string, setText: (text: string) => void] {
  const [draft, setDraft] = useState('');
  return [write(read(draft)) === write(value) ? draft : write(value), setDraft];
}

const readNumber = (text: string): number | undefined => {
  const number = Number(text.replace(',', '.'));
  return text.trim() === '' || Number.isNaN(number) ? undefined : number;
};
const writeNumber = (value: number | undefined): string => (value === undefined ? '' : `${value}`);

export function NumberRow({ label, value, onChange }: RowProps<number>): JSX.Element {
  const [text, setText] = useDraft(value, readNumber, writeNumber);
  return (
    <TextRow
      label={label}
      keyboard="decimal-pad"
      value={text}
      onChange={(next = '') => {
        setText(next);
        onChange(readNumber(next));
      }}
    />
  );
}

const readList = (text: string): string[] =>
  text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
const writeList = (value: readonly string[] | undefined): string => (value ?? []).join(', ');

/** A list of anything, with commas between. */
export function ListRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
}): JSX.Element {
  const [text, setText] = useDraft(value, readList, writeList);
  return (
    <TextRow
      label={label}
      value={text}
      onChange={(next = '') => {
        setText(next);
        onChange(readList(next));
      }}
    />
  );
}

export function SwitchRow({ label, value, onChange }: RowProps<boolean>): JSX.Element {
  const theme = usePalette();
  return (
    <Row label={label}>
      <View style={styles.switch}>
        <Switch
          accessibilityLabel={label}
          onValueChange={onChange}
          trackColor={{ true: theme.accent, ...(WEB && { false: theme.border }) }}
          {...(WEB && { activeThumbColor: '#fff' })}
          value={value ?? false}
        />
      </View>
    </Row>
  );
}

/** "extra_cheese" as "Extra cheese", which is also how the library reads it. */
const readable = (option: string): string =>
  option.charAt(0).toUpperCase() + option.slice(1).replace(/_/g, ' ');

/** Choices as chips. Pass a list as `value` to let people choose several. */
export function ChoiceRow<T extends string>({
  label,
  options,
  value,
  onToggle,
}: {
  label: string;
  options: readonly T[];
  value: T | readonly T[] | undefined;
  onToggle: (option: T, on: boolean) => void;
}): JSX.Element {
  const theme = usePalette();
  const many = Array.isArray(value);
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole={many ? undefined : 'radiogroup'}
      style={[styles.choices, { borderColor: theme.border }]}
    >
      <Text style={[styles.label, { color: theme.muted }]}>{label}</Text>
      <View style={styles.chips}>
        {options.map((option) => {
          const on = many ? value.includes(option) : value === option;
          return (
            <Pressable
              key={option}
              accessibilityRole={many ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: on }}
              hitSlop={4}
              onPress={() => onToggle(option, !on)}
              style={[styles.chip, { backgroundColor: on ? theme.accent : theme.sunken }]}
            >
              <Text style={[styles.chipText, { color: on ? theme.onAccent : theme.text }]}>
                {readable(option)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Add an option to a list, or take it out. */
export const toggle = <T,>(list: readonly T[], option: T, on: boolean): T[] =>
  on ? [...list, option] : list.filter((other) => other !== option);

export const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 24,
  },
  intro: { gap: 4, paddingHorizontal: 4 },
  about: { fontSize: 15, lineHeight: 21 },
  note: { paddingVertical: 10 },
  try: { fontSize: 15, lineHeight: 21, fontWeight: '600', paddingTop: 8 },
  tabs: { flexDirection: 'row', borderRadius: 16, padding: 4 },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  // Every row has a line below it. This hides the last one.
  card: { borderRadius: 20, paddingHorizontal: 16, paddingBottom: 1, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: -StyleSheet.hairlineWidth,
  },
  label: { width: 124, fontSize: 15 },
  input: { flex: 1, fontSize: 16, paddingVertical: 10 },
  switch: { flex: 1, alignItems: 'flex-start' },
  choices: { gap: 10, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 14, paddingHorizontal: 13, paddingVertical: 8 },
  chipText: { fontSize: 14, fontWeight: '600' },
  clear: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  bar: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
  floating: { position: 'absolute', bottom: 0, paddingHorizontal: 16 },
  floatingBar: { borderRadius: 32, boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)' },
});
