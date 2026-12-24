import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

interface FieldProps<T> {
  label: string;
  value: T | undefined;
  onChange: (value: T) => void;
  error?: string | undefined;
}

export function TextField({ label, value = '', onChange, error }: FieldProps<string>) {
  return (
    <View style={styles.field}>
      <Text>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        onChangeText={onChange}
        style={styles.input}
        value={value}
      />
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const toNumber = (text: string) => {
  const number = Number(text.replace(',', '.'));
  return text.trim() === '' || Number.isNaN(number) ? undefined : number;
};

export function NumberField({ label, value, onChange, error }: FieldProps<number | undefined>) {
  // Keeps "1." while someone types 1.5. A value from elsewhere, such as speech, replaces it.
  const [draft, setDraft] = useState('');
  return (
    <View style={styles.field}>
      <Text>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        keyboardType="decimal-pad"
        onChangeText={(text) => {
          setDraft(text);
          onChange(toNumber(text));
        }}
        style={styles.input}
        value={toNumber(draft) === value ? draft : String(value ?? '')}
      />
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

export function SwitchField({ label, value = false, onChange }: FieldProps<boolean>) {
  return (
    <View style={styles.field}>
      <Text>{label}</Text>
      <Switch accessibilityLabel={label} onValueChange={onChange} value={value} />
    </View>
  );
}

export function ChoicesField<T extends string>({
  label,
  options,
  value = [],
  onChange,
  error,
}: FieldProps<T[]> & { options: Record<T, string> }) {
  return (
    <View style={styles.field}>
      <Text>{label}</Text>
      <View style={styles.choices}>
        {(Object.keys(options) as T[]).map((option) => {
          const checked = value.includes(option);
          return (
            <Pressable
              key={option}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              onPress={() =>
                onChange(checked ? value.filter((other) => other !== option) : [...value, option])
              }
              style={[styles.choice, checked && styles.chosen]}
            >
              <Text>{options[option]}</Text>
            </Pressable>
          );
        })}
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  input: { borderWidth: 1, borderColor: '#c5ceca', borderRadius: 10, padding: 12, fontSize: 16 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { borderWidth: 1, borderColor: '#c5ceca', borderRadius: 10, padding: 12 },
  chosen: { backgroundColor: '#d9efe5', borderColor: '#0b6b4f' },
  error: { color: '#b42318' },
});
