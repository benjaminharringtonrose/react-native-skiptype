import { createContext, type JSX, type ReactNode, useContext, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { usePalette } from '../theme';

export const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });
const SOURCE =
  'https://github.com/benjaminharringtonrose/react-native-skiptype/blob/main/packages/react-native-skiptype/src/';

/** Tells the page where each section is, so that contents can jump to it. */
export const Place = createContext<(id: string, y: number) => void>(() => {});

export function Section({
  id,
  title,
  source,
  children,
}: {
  id: string;
  title: string;
  /** The file in the library that does this. */
  source?: string;
  children: ReactNode;
}): JSX.Element {
  const theme = usePalette();
  const place = useContext(Place);
  return (
    <View
      onLayout={(event) => place(id, event.nativeEvent.layout.y)}
      style={[styles.section, { borderColor: theme.border }]}
    >
      <Text accessibilityRole="header" style={[styles.h2, { color: theme.text }]}>
        {title}
      </Text>
      {children}
      {source && (
        <Pressable
          accessibilityRole="link"
          hitSlop={10}
          onPress={() => Linking.openURL(SOURCE + source)}
        >
          <Text style={[styles.source, { color: theme.accent }]}>Read the code: {source}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function H3({ children }: { children: ReactNode }): JSX.Element {
  const theme = usePalette();
  return (
    <Text accessibilityRole="header" style={[styles.h3, { color: theme.text }]}>
      {children}
    </Text>
  );
}

export function P({ children }: { children: ReactNode }): JSX.Element {
  return <Text style={[styles.p, { color: usePalette().text }]}>{children}</Text>;
}

/** Code inside a sentence. */
export function C({ children }: { children: ReactNode }): JSX.Element {
  return <Text style={[styles.inline, { color: usePalette().accent }]}>{children}</Text>;
}

export function List({ items, ordered }: { items: ReactNode[]; ordered?: boolean }): JSX.Element {
  const theme = usePalette();
  return (
    <View style={styles.list}>
      {items.map((item, index) => (
        <View key={index} style={styles.item}>
          <Text style={[styles.marker, { color: theme.accent }]}>
            {ordered ? `${index + 1}.` : '•'}
          </Text>
          <Text style={[styles.p, styles.fill, { color: theme.text }]}>{item}</Text>
        </View>
      ))}
    </View>
  );
}

/** Holds a visual, with a line under it saying what it shows. */
export function Figure({
  caption,
  children,
}: {
  caption: string;
  children: ReactNode;
}): JSX.Element {
  const theme = usePalette();
  return (
    <View style={styles.figure}>
      <View style={[styles.panel, { backgroundColor: theme.surface }]}>{children}</View>
      <Text style={[styles.caption, { color: theme.muted }]}>{caption}</Text>
    </View>
  );
}

export function Table({
  head,
  rows,
  widths,
}: {
  head: string[];
  rows: ReactNode[][];
  widths?: number[];
}): JSX.Element {
  const theme = usePalette();
  const cell = (index: number) => ({ flex: widths?.[index] ?? 1, minWidth: 0 });
  return (
    <View style={[styles.panel, styles.table, { backgroundColor: theme.surface }]}>
      <View style={styles.row}>
        {head.map((title, index) => (
          <Text key={title} style={[styles.th, cell(index), { color: theme.muted }]}>
            {title}
          </Text>
        ))}
      </View>
      {rows.map((row, r) => (
        <View
          key={r}
          style={[
            styles.row,
            { borderColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth },
          ]}
        >
          {row.map((content, index) => (
            <Text key={head[index]} style={[styles.td, cell(index), { color: theme.text }]}>
              {content}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Code that can be long, so it starts folded. Lines scroll sideways. */
export function Code({
  children,
  lines = 12,
  wrap = false,
}: {
  children: string;
  lines?: number;
  wrap?: boolean;
}): JSX.Element {
  const theme = usePalette();
  const [open, setOpen] = useState(false);
  const all = children.split('\n');
  const long = all.length > lines;
  const text = (
    <Text selectable style={[styles.code, { color: theme.text }]}>
      {(open ? all : all.slice(0, lines)).join('\n')}
    </Text>
  );
  return (
    <View style={[styles.panel, { backgroundColor: theme.surface }]}>
      {wrap ? text : <ScrollView horizontal>{text}</ScrollView>}
      {long && (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOpen(!open)}>
          <Text style={[styles.more, { color: theme.accent }]}>
            {open ? 'Show less' : `Show all ${all.length} lines`}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export function Note({ children }: { children: ReactNode }): JSX.Element {
  const theme = usePalette();
  return (
    <View style={[styles.note, { backgroundColor: theme.warningSurface }]}>
      <Text style={[styles.p, { color: theme.warning }]}>{children}</Text>
    </View>
  );
}

/** Two or more choices, one of them on. */
export function Switcher<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
}): JSX.Element {
  const theme = usePalette();
  return (
    <View accessibilityRole="radiogroup" style={[styles.switcher, { borderColor: theme.border }]}>
      {options.map((option) => {
        const on = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(option)}
            style={[styles.option, on && { backgroundColor: theme.accent }]}
          >
            <Text style={[styles.optionText, { color: on ? theme.onAccent : theme.text }]}>
              {option}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  section: {
    gap: 16,
    paddingTop: 36,
    marginTop: 36,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  h2: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.4 },
  h3: { marginTop: 8, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  p: { fontSize: 16, lineHeight: 24 },
  inline: { fontFamily: MONO, fontSize: 14 },
  source: { fontSize: 14, fontWeight: '600' },
  list: { gap: 10 },
  item: { flexDirection: 'row', gap: 10 },
  marker: { minWidth: 18, fontSize: 16, lineHeight: 24, fontWeight: '700' },
  figure: { gap: 8 },
  panel: { gap: 12, borderRadius: 18, padding: 16 },
  caption: { paddingHorizontal: 4, fontSize: 14, lineHeight: 20 },
  table: { gap: 0, paddingVertical: 4 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 11 },
  th: { fontSize: 13, fontWeight: '600' },
  td: { fontSize: 14, lineHeight: 20 },
  code: { fontFamily: MONO, fontSize: 12, lineHeight: 18 },
  more: { fontSize: 14, fontWeight: '600' },
  note: { marginVertical: 8, borderRadius: 18, padding: 16 },
  switcher: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, padding: 3 },
  option: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    paddingHorizontal: 6,
  },
  optionText: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
