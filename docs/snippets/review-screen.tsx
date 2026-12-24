import { useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { createKeywordEngine, fromState, Skiptype, useSkiptype } from 'react-native-skiptype';
import { expoVoice } from 'react-native-skiptype/expo';
import { z } from 'zod';

const schema = z.object({
  customer: z.string(),
  minutes: z.int().optional(),
  safeToUse: z.boolean().optional(),
});

// Outside the component, so they stay the same between renders.
const engine = createKeywordEngine();
const voice = expoVoice();

export default function VisitScreen() {
  const [visit, setVisit] = useState<z.infer<typeof schema>>({ customer: '' });
  const skiptype = useSkiptype({
    schema,
    form: fromState(visit, setVisit),
    engine,
    voice,
    review: true, // open a sheet to check the answers, and fill the form after that
  });

  return (
    <View style={styles.screen}>
      <Text>Customer</Text>
      <TextInput
        accessibilityLabel="Customer"
        onChangeText={(customer) => setVisit({ ...visit, customer })}
        style={styles.input}
        value={visit.customer}
      />
      <Text>Minutes</Text>
      <TextInput
        accessibilityLabel="Minutes"
        keyboardType="number-pad"
        onChangeText={(text) => setVisit({ ...visit, minutes: Number(text) || undefined })}
        style={styles.input}
        value={String(visit.minutes ?? '')}
      />
      <Text>Safe to use</Text>
      <Switch
        accessibilityLabel="Safe to use"
        onValueChange={(safeToUse) => setVisit({ ...visit, safeToUse })}
        value={visit.safeToUse ?? false}
      />
      <Skiptype controller={skiptype} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', gap: 10, padding: 20 },
  input: { borderWidth: 1, borderColor: '#c5ceca', borderRadius: 10, padding: 12 },
});
