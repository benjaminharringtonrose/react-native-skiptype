import { type JSX, useState } from 'react';
import { type Control, Controller, useForm } from 'react-hook-form';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skiptype, type SkiptypeTheme, useSkiptype } from 'react-native-skiptype';
import { FIELD_OVERRIDES, INSTRUCTIONS, type Visit, visitSchema, WORK_LABELS } from './schema';
import { engine, voice } from './speech';
import { usePalette } from './theme';
import { record } from './trace';

export function VisitScreen(): JSX.Element {
  const [review, setReview] = useState(false);
  const theme = usePalette();
  const { bottom } = useSafeAreaInsets();
  const form = useForm<Visit>({
    defaultValues: { customer: '', make: '', model: '', serialNumber: '', work: [], notes: '' },
  });

  const skiptype = useSkiptype({
    schema: visitSchema,
    form,
    review,
    engine,
    voice,
    fields: FIELD_OVERRIDES,
    instructions: INSTRUCTIONS,
    // "How it works" shows what happened to the last thing said.
    onExtract: (info) => record(info, skiptype.getState(), review),
  });

  const fields = { control: form.control, theme };
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: theme.sunken }]}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View
          accessibilityRole="radiogroup"
          style={[styles.modes, { backgroundColor: theme.surface }]}
        >
          {[false, true].map((option) => (
            <Pressable
              key={String(option)}
              accessibilityRole="radio"
              accessibilityState={{ checked: review === option }}
              onPress={() => {
                skiptype.reset();
                form.reset();
                setReview(option);
              }}
              style={[
                styles.option,
                { backgroundColor: review === option ? theme.accent : 'transparent' },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: review === option ? theme.onAccent : theme.text },
                ]}
              >
                {option ? 'Check first' : 'Fill at once'}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <Field name="customer" label="Customer" {...fields} />
          <Field name="make" label="Make" {...fields} />
          <Field name="model" label="Model" {...fields} />
          <Field name="serialNumber" label="Serial number" last {...fields} />
        </View>
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <Work {...fields} />
          <Field name="pressure" label="Pressure (bar)" numeric {...fields} />
          <Field name="hours" label="Hours" numeric {...fields} />
          <Safe {...fields} />
          <Field name="nextVisit" label="Next visit" {...fields} />
          <Field name="notes" label="Notes" last {...fields} />
        </View>
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: Math.max(bottom, 16) }]}>
        <Skiptype controller={skiptype} bottomInset={Math.max(bottom, 16)} />
      </View>
    </KeyboardAvoidingView>
  );
}

const WEB = Platform.OS === 'web';

interface FieldProps {
  control: Control<Visit>;
  theme: SkiptypeTheme;
}

const toNumber = (text: string) => {
  const number = Number(text.replace(',', '.'));
  return text.trim() === '' || Number.isNaN(number) ? undefined : number;
};

function Field({
  control,
  theme,
  name,
  label,
  numeric = false,
  last = false,
}: FieldProps & {
  name: Exclude<keyof Visit, 'work' | 'safeToUse'>;
  label: string;
  numeric?: boolean;
  last?: boolean;
}): JSX.Element {
  // Keeps "1." while someone types 1.5. A value from elsewhere, such as speech, replaces it.
  const [draft, setDraft] = useState('');
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <View style={[styles.field, { borderColor: theme.border }, last && styles.last]}>
          <Text style={[styles.label, { color: theme.muted }]}>{label}</Text>
          <TextInput
            accessibilityLabel={label}
            keyboardType={numeric ? 'decimal-pad' : 'default'}
            onBlur={field.onBlur}
            onChangeText={(text) => {
              setDraft(text);
              field.onChange(numeric ? toNumber(text) : text);
            }}
            style={[styles.input, { color: theme.text }]}
            value={numeric && toNumber(draft) === field.value ? draft : String(field.value ?? '')}
          />
        </View>
      )}
    />
  );
}

function Work({ control, theme }: FieldProps): JSX.Element {
  return (
    <Controller
      control={control}
      name="work"
      render={({ field }) => (
        <View style={[styles.chips, { borderColor: theme.border }]}>
          {Object.entries(WORK_LABELS).map(([key, label]) => {
            const option = key as Visit['work'][number];
            const on = field.value.includes(option);
            return (
              <Pressable
                key={key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                hitSlop={4}
                onPress={() =>
                  field.onChange(
                    on ? field.value.filter((o) => o !== option) : [...field.value, option],
                  )
                }
                style={[styles.chip, { backgroundColor: on ? theme.accent : theme.sunken }]}
              >
                <Text style={[styles.chipText, { color: on ? theme.onAccent : theme.text }]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    />
  );
}

function Safe({ control, theme }: FieldProps): JSX.Element {
  return (
    <Controller
      control={control}
      name="safeToUse"
      render={({ field }) => (
        <View style={[styles.field, { borderColor: theme.border }]}>
          <Text style={[styles.label, { color: theme.muted }]}>Safe to use</Text>
          <View style={styles.switch}>
            <Switch
              accessibilityLabel="Safe to use"
              onValueChange={field.onChange}
              trackColor={{ true: theme.accent, ...(WEB && { false: theme.border }) }}
              {...(WEB && { activeThumbColor: '#fff' })}
              value={field.value ?? false}
            />
          </View>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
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
  modes: { flexDirection: 'row', borderRadius: 16, padding: 4 },
  option: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  card: { borderRadius: 20, paddingHorizontal: 16 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: { width: 124, fontSize: 15 },
  input: { flex: 1, fontSize: 16, paddingVertical: 10 },
  switch: { flex: 1, alignItems: 'flex-start' },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chip: { borderRadius: 14, paddingHorizontal: 13, paddingVertical: 8 },
  chipText: { fontSize: 14, fontWeight: '600' },
  last: { borderBottomWidth: 0 },
  bar: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
});
