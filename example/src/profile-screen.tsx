import { type JSX, useState } from 'react';
import { type Control, Controller, useForm } from 'react-hook-form';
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
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Skiptype, type SkiptypeTheme, useSkiptype } from 'react-native-skiptype';
import {
  FIELD_OVERRIDES,
  INSTRUCTIONS,
  INTEREST_LABELS,
  type Profile,
  profileSchema,
} from './schema';
import { engine, voice } from './speech';
import { usePalette } from './theme';
import { record } from './trace';

export function ProfileScreen(): JSX.Element {
  const [review, setReview] = useState(false);
  const theme = usePalette();
  const { bottom } = useSafeAreaInsets();
  const form = useForm<Profile>({
    defaultValues: { firstName: '', lastName: '', phone: '', city: '', interests: [], about: '' },
  });

  const skiptype = useSkiptype({
    schema: profileSchema,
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
          <Field name="firstName" label="First name" {...fields} />
          <Field name="lastName" label="Last name" {...fields} />
          <Field name="email" label="Email" keyboard="email-address" {...fields} />
          <Field name="phone" label="Phone" keyboard="phone-pad" {...fields} />
          <Field name="age" label="Age" keyboard="number-pad" {...fields} />
          <Field name="city" label="City" last {...fields} />
        </View>
        <View style={[styles.card, { backgroundColor: theme.surface }]}>
          <Interests {...fields} />
          <Newsletter {...fields} />
          <Field name="startDate" label="Start date" {...fields} />
          <Field name="about" label="About you" last {...fields} />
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
  control: Control<Profile>;
  theme: SkiptypeTheme;
}

const toNumber = (text: string) => {
  const number = Number.parseInt(text, 10);
  return Number.isNaN(number) ? undefined : number;
};

function Field({
  control,
  theme,
  name,
  label,
  keyboard = 'default',
  last = false,
}: FieldProps & {
  name: Exclude<keyof Profile, 'interests' | 'newsletter'>;
  label: string;
  keyboard?: KeyboardTypeOptions;
  last?: boolean;
}): JSX.Element {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <View style={[styles.field, { borderColor: theme.border }, last && styles.last]}>
          <Text style={[styles.label, { color: theme.muted }]}>{label}</Text>
          <TextInput
            accessibilityLabel={label}
            autoCapitalize={name === 'email' ? 'none' : undefined}
            keyboardType={keyboard}
            onBlur={field.onBlur}
            onChangeText={(text) =>
              // Unanswered fields are left out, so that speech can fill them.
              field.onChange((name === 'age' ? toNumber(text) : text) || undefined)
            }
            style={[styles.input, { color: theme.text }]}
            value={String(field.value ?? '')}
          />
        </View>
      )}
    />
  );
}

function Interests({ control, theme }: FieldProps): JSX.Element {
  return (
    <Controller
      control={control}
      name="interests"
      render={({ field }) => (
        <View style={[styles.chips, { borderColor: theme.border }]}>
          {Object.entries(INTEREST_LABELS).map(([key, label]) => {
            const option = key as Profile['interests'][number];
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

function Newsletter({ control, theme }: FieldProps): JSX.Element {
  return (
    <Controller
      control={control}
      name="newsletter"
      render={({ field }) => (
        <View style={[styles.field, { borderColor: theme.border }]}>
          <Text style={[styles.label, { color: theme.muted }]}>Newsletter</Text>
          <View style={styles.switch}>
            <Switch
              accessibilityLabel="Newsletter"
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
