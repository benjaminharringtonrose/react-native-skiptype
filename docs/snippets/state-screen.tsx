import { useState } from 'react';
import { Button, Text, View } from 'react-native';
import { fromState, Skiptype, useSkiptype } from 'react-native-skiptype';
import { ChoicesField, NumberField, SwitchField, TextField } from './fields';
import { emptyProfile, interestLabels, type Profile, profileSchema } from './schema';

export function StateScreen({ onSave }: { onSave: (profile: Profile) => Promise<void> }) {
  const [profile, setProfile] = useState(emptyProfile);
  const [problem, setProblem] = useState<string>();
  const skiptype = useSkiptype({ schema: profileSchema, form: fromState(profile, setProfile) });

  const save = async () => {
    const checked = profileSchema.safeParse(profile);
    setProblem(checked.error?.issues[0]?.message);
    if (checked.success) await onSave(checked.data);
  };

  return (
    <View style={{ gap: 20, padding: 20 }}>
      <TextField
        label="Name"
        value={profile.name}
        onChange={(name) => setProfile({ ...profile, name })}
      />
      <ChoicesField
        label="Interests"
        options={interestLabels}
        value={profile.interests}
        onChange={(interests) => setProfile({ ...profile, interests })}
      />
      <NumberField
        label="Age"
        value={profile.age}
        onChange={(age) => setProfile({ ...profile, age })}
      />
      <SwitchField
        label="Newsletter"
        value={profile.newsletter}
        onChange={(newsletter) => setProfile({ ...profile, newsletter })}
      />
      {problem && <Text>{problem}</Text>}
      <Button title="Save" onPress={save} />
      <Skiptype controller={skiptype} />
    </View>
  );
}
