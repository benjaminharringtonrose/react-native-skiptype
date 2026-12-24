import { isRunningInExpoGo } from 'expo';
import { StatusBar } from 'expo-status-bar';
import { type JSX, useState } from 'react';
import { type Control, Controller, useForm } from 'react-hook-form';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { darkTheme, lightTheme, Skiptype, useSkiptype } from 'react-native-skiptype';
import { demoEngine, demoVoice } from './demo';
import { type Visit, visitSchema, WORK_LABELS } from './schema';

/**
 * Speech recognition is native code that Expo Go doesn't have, so only load it
 * when it is asked for. The demo needs nothing native and runs in Expo Go.
 */
const loadLive = (): typeof import('./live') => require('./live');

const demo = { engine: demoEngine, voice: demoVoice };

export function App(): JSX.Element {
  const [live, setLive] = useState(false);
  const [review, setReview] = useState(false);
  const theme = useColorScheme() === 'dark' ? darkTheme : lightTheme;
  const form = useForm<Visit>({
    defaultValues: { customer: '', make: '', model: '', serialNumber: '', work: [], notes: '' },
  });

  const skiptype = useSkiptype({
    schema: visitSchema,
    form,
    review,
    ...(live ? loadLive().live : demo),
    fields: { work: { label: 'Work done', optionLabels: WORK_LABELS } },
    instructions: 'A heating engineer describes a visit to service a boiler.',
  });

  const fields = { control: form.control, theme };
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: theme.sunken }]}
    >
      <StatusBar style="auto" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
            Service visit
          </Text>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: live }}
            hitSlop={10}
            onPress={() => {
              if (isRunningInExpoGo()) {
                Alert.alert('Demo only', 'A real microphone needs a development build.');
                return;
              }
              skiptype.reset();
              setLive(!live);
            }}
          >
            <Text style={[styles.mode, { color: theme.accent }]}>{live ? 'Live' : 'Demo'}</Text>
          </Pressable>
        </View>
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
          <Field name="serialNumber" label="Serial number" {...fields} />
        </View>
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <Work {...fields} />
          <Field name="pressure" label="Pressure (bar)" numeric {...fields} />
          <Field name="hours" label="Hours" numeric {...fields} />
          <Safe {...fields} />
          <Field name="nextVisit" label="Next visit" {...fields} />
          <Field name="notes" label="Notes" {...fields} />
        </View>
      </ScrollView>
      <View style={styles.bar}>
        <Skiptype controller={skiptype} />
      </View>
    </KeyboardAvoidingView>
  );
}

interface FieldProps {
  control: Control<Visit>;
  theme: typeof lightTheme;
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
}: FieldProps & {
  name: Exclude<keyof Visit, 'work' | 'safeToUse'>;
  label: string;
  numeric?: boolean;
}): JSX.Element {
  // Keeps "1." while someone types 1.5. A value from elsewhere, such as speech, replaces it.
  const [draft, setDraft] = useState('');
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <View style={[styles.field, { borderColor: theme.border }]}>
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
              trackColor={{ true: theme.accent }}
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
  content: { gap: 16, paddingHorizontal: 16, paddingTop: 68, paddingBottom: 24 },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  title: { fontSize: 32, fontWeight: '700' },
  mode: { fontSize: 16, fontWeight: '600' },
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
  bar: { paddingHorizontal: 12, paddingBottom: 28, paddingTop: 8 },
});
