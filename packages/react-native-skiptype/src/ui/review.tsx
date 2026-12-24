import { type JSX, memo, type ReactNode, useState } from 'react';
import {
  Image,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import type { SkiptypeController } from '../core/controller';
import type { Suggestion } from '../core/types';
import { formatValue } from '../core/values';
import { useSkiptypeState, useSuggestion } from '../react/hooks';
import { TextButton } from './bar';
import { CheckIcon } from './icons';
import { type SkiptypeStrings, useStrings } from './strings';
import { type SkiptypeTheme, useTheme } from './theme';

export interface SkiptypeReviewProps {
  controller: SkiptypeController;
  /** Replace a row. Call `controller.include` and `controller.edit` from it. */
  renderSuggestion?: (suggestion: Suggestion, controller: SkiptypeController) => ReactNode;
  theme?: Partial<SkiptypeTheme>;
  strings?: Partial<SkiptypeStrings>;
  style?: StyleProp<ViewStyle>;
}

/** The list of suggestions, each with the words it came from. */
export function SkiptypeReview({
  controller,
  renderSuggestion,
  theme: themeOverride,
  strings: stringsOverride,
  style,
}: SkiptypeReviewProps): JSX.Element {
  const theme = useTheme(themeOverride);
  const strings = useStrings(stringsOverride);
  const paths = useSkiptypeState(controller, (state) => state.paths);
  const missing = useSkiptypeState(controller, (state) => state.missing);

  return (
    <View style={style}>
      {paths.map((path) => (
        <Row
          key={path}
          path={path}
          controller={controller}
          theme={theme}
          strings={strings}
          render={renderSuggestion}
        />
      ))}
      {missing.length > 0 && (
        <Text style={[styles.missing, { color: theme.muted, fontFamily: theme.fontFamily }]}>
          {strings.missing(missing.map((field) => field.label).join(', '))}
        </Text>
      )}
    </View>
  );
}

interface RowProps {
  path: string;
  controller: SkiptypeController;
  theme: SkiptypeTheme;
  strings: SkiptypeStrings;
  render: SkiptypeReviewProps['renderSuggestion'];
}

/** Subscribes to one suggestion, so a change elsewhere does not render it. */
const Row = memo(function Row({ path, controller, theme, strings, render }: RowProps): ReactNode {
  const suggestion = useSuggestion(controller, path);
  const [editing, setEditing] = useState(false);
  const source = suggestion?.evidence?.inputId;
  const photo = useSkiptypeState(controller, (state) => {
    const input = state.inputs.find(({ id }) => id === source);
    return input?.kind === 'photo' ? input.uri : undefined;
  });
  if (!suggestion) return null;
  if (render) return render(suggestion, controller);

  const { field, value, evidence, flags, included, issue } = suggestion;
  const text = displayValue(suggestion, strings);
  const warnings = flags.map((flag) => (flag === 'invalid' && issue) || strings.flags[flag]);

  return (
    <View style={[styles.row, { borderColor: theme.border }]} testID={`skiptype-row-${path}`}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: included }}
        accessibilityLabel={[field.label, text, ...warnings].join(', ')}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 6 }}
        onPress={() => controller.include(path, !included)}
        style={[
          styles.check,
          included
            ? { backgroundColor: theme.accent, borderColor: theme.accent }
            : { borderColor: theme.muted },
        ]}
      >
        {included && <CheckIcon color={theme.onAccent} />}
      </Pressable>

      <View style={styles.body}>
        <Text style={[styles.label, { color: theme.muted, fontFamily: theme.fontFamily }]}>
          {field.label}
        </Text>
        {editing ? (
          <Editor
            suggestion={suggestion}
            theme={theme}
            strings={strings}
            onDone={(next) => {
              setEditing(false);
              if (next !== undefined) controller.edit(path, next);
            }}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.edit(field.label)}
            accessibilityValue={{ text }}
            hitSlop={{ top: 4, bottom: 4, right: 12 }}
            onPress={() => {
              // A yes or no has only one other answer, so there is nothing to open.
              if (typeof value === 'boolean') controller.edit(path, !value);
              else setEditing(true);
            }}
          >
            <Text style={[styles.value, { color: theme.text, fontFamily: theme.fontFamilyBold }]}>
              {text}
            </Text>
          </Pressable>
        )}

        {evidence && !suggestion.edited && (
          <View style={styles.evidence}>
            {photo && (
              <Image
                accessibilityIgnoresInvertColors
                accessible={false}
                source={{ uri: photo }}
                style={[styles.thumbnail, { backgroundColor: theme.sunken }]}
              />
            )}
            <Text style={[styles.quote, { color: theme.text, fontFamily: theme.fontFamily }]}>
              {evidence.kind === 'photo' && (
                <Text style={{ color: theme.muted }}>{strings.fromPhoto}: </Text>
              )}
              {/* The marker only covers words that were really there. */}
              <Text
                style={
                  flags.includes('ungrounded')
                    ? { color: theme.muted }
                    : { backgroundColor: theme.highlight }
                }
              >
                “{evidence.quote}”
              </Text>
            </Text>
          </View>
        )}
        {warnings.length > 0 && (
          <View style={styles.flags}>
            {warnings.map((warning) => (
              <View key={warning} style={[styles.flag, { backgroundColor: theme.warningSurface }]}>
                <Text
                  style={[
                    styles.flagText,
                    { color: theme.warning, fontFamily: theme.fontFamilyBold },
                  ]}
                >
                  {warning}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
});

function displayValue({ value, field }: Suggestion, strings: SkiptypeStrings): string {
  if (typeof value === 'boolean') return value ? strings.yes : strings.no;
  return formatValue(value, field);
}

function Editor({
  suggestion,
  theme,
  strings,
  onDone,
}: {
  suggestion: Suggestion;
  theme: SkiptypeTheme;
  strings: SkiptypeStrings;
  onDone: (value: unknown) => void;
}): JSX.Element {
  const { field, value } = suggestion;
  const [draft, setDraft] = useState(() =>
    Array.isArray(value) ? value.join(', ') : String(value),
  );
  const [chosen, setChosen] = useState<readonly string[]>(() =>
    ([] as string[]).concat(value as string),
  );

  if (field.options) {
    const many = field.type === 'enum[]';
    return (
      <View>
        <View style={styles.options}>
          {field.options.map((option) => {
            const selected = chosen.includes(option);
            return (
              <Pressable
                key={option}
                accessibilityRole={many ? 'checkbox' : 'radio'}
                accessibilityState={many ? { checked: selected } : { selected }}
                onPress={() => {
                  if (!many) return onDone(option);
                  setChosen(selected ? chosen.filter((o) => o !== option) : [...chosen, option]);
                }}
                style={[
                  styles.option,
                  selected
                    ? { backgroundColor: theme.accent, borderColor: theme.accent }
                    : { borderColor: theme.border },
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    {
                      color: selected ? theme.onAccent : theme.text,
                      fontFamily: theme.fontFamily,
                    },
                  ]}
                >
                  {field.optionLabels?.[option] ?? option}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {many && <TextButton label={strings.done} onPress={() => onDone(chosen)} theme={theme} />}
      </View>
    );
  }

  const numeric = field.type === 'number' || field.type === 'integer';
  const submit = () => onDone(field.type === 'string[]' ? draft.split(/\s*,\s*/) : draft);
  return (
    <TextInput
      autoFocus
      accessibilityLabel={field.label}
      value={draft}
      onChangeText={setDraft}
      onBlur={submit}
      submitBehavior="blurAndSubmit"
      returnKeyType="done"
      keyboardType={numeric ? 'decimal-pad' : 'default'}
      style={[
        styles.input,
        {
          color: theme.text,
          backgroundColor: theme.sunken,
          borderColor: theme.accent,
          fontFamily: theme.fontFamily,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  check: {
    width: 26,
    height: 26,
    marginTop: 8,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1 },
  label: { fontSize: 14, lineHeight: 19 },
  value: { fontSize: 18, lineHeight: 25, fontWeight: '600' },
  evidence: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  thumbnail: { width: 32, height: 32, borderRadius: 6 },
  quote: { flexShrink: 1, fontSize: 14, lineHeight: 21 },
  flags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  flag: { borderRadius: 7, paddingHorizontal: 8, paddingVertical: 3 },
  flagText: { fontSize: 13, fontWeight: '600' },
  input: {
    fontSize: 17,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginVertical: 4,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 6 },
  option: {
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 14,
  },
  optionText: { fontSize: 15 },
  missing: { fontSize: 14, lineHeight: 20, paddingVertical: 14 },
});
