import { useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { createKeywordEngine, fromState, Skiptype, useSkiptype } from 'react-native-skiptype';
import { expoVoice } from 'react-native-skiptype/expo';
import { z } from 'zod';

const schema = z.object({
  name: z.string(),
  age: z.int().optional(),
  newsletter: z.boolean().optional(),
});

// Outside the component, so they stay the same between renders.
const engine = createKeywordEngine();
const voice = expoVoice();

export default function ProfileScreen() {
  const [profile, setProfile] = useState<z.infer<typeof schema>>({ name: '' });
  const skiptype = useSkiptype({
    schema,
    form: fromState(profile, setProfile),
    engine,
    voice,
    review: true, // open a sheet to check the answers, and fill the form after that
  });

  return (
    <View style={styles.screen}>
      <Text>Name</Text>
      <TextInput
        accessibilityLabel="Name"
        onChangeText={(name) => setProfile({ ...profile, name })}
        style={styles.input}
        value={profile.name}
      />
      <Text>Age</Text>
      <TextInput
        accessibilityLabel="Age"
        keyboardType="number-pad"
        onChangeText={(text) => setProfile({ ...profile, age: Number(text) || undefined })}
        style={styles.input}
        value={String(profile.age ?? '')}
      />
      <Text>Newsletter</Text>
      <Switch
        accessibilityLabel="Newsletter"
        onValueChange={(newsletter) => setProfile({ ...profile, newsletter })}
        value={profile.newsletter ?? false}
      />
      <Skiptype controller={skiptype} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', gap: 10, padding: 20 },
  input: { borderWidth: 1, borderColor: '#c5ceca', borderRadius: 10, padding: 12 },
});
