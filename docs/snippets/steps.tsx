import { useState } from 'react';
import { Button, View } from 'react-native';
import { fromState, Skiptype, useSkiptype } from 'react-native-skiptype';
import { ChoicesField, NumberField, TextField } from './fields';
import { emptyProfile, interestLabels, profileSchema } from './schema';

/** One form over two steps. Speaking on either step can fill both. */
export function StepsScreen() {
  const [step, setStep] = useState(1);
  const [profile, setProfile] = useState(emptyProfile);
  // Above the steps, so nothing is lost when the step changes.
  const skiptype = useSkiptype({ schema: profileSchema, form: fromState(profile, setProfile) });

  return (
    <View style={{ gap: 20, padding: 20 }}>
      {step === 1 ? (
        <>
          <TextField
            label="Name"
            value={profile.name}
            onChange={(name) => setProfile({ ...profile, name })}
          />
          <Button title="Next" onPress={() => setStep(2)} />
        </>
      ) : (
        <>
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
          <Button title="Back" onPress={() => setStep(1)} />
        </>
      )}
      <Skiptype controller={skiptype} />
    </View>
  );
}
