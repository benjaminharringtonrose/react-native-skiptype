import { useState } from 'react';
import { Button, View } from 'react-native';
import { fromState, Skiptype, useSkiptype } from 'react-native-skiptype';
import { ChoicesField, NumberField, TextField } from './fields';
import { emptyVisit, visitSchema, workLabels } from './schema';

/** One form over two steps. Speaking on either step can fill both. */
export function StepsScreen() {
  const [step, setStep] = useState(1);
  const [visit, setVisit] = useState(emptyVisit);
  // Above the steps, so nothing is lost when the step changes.
  const skiptype = useSkiptype({ schema: visitSchema, form: fromState(visit, setVisit) });

  return (
    <View style={{ gap: 20, padding: 20 }}>
      {step === 1 ? (
        <>
          <TextField
            label="Customer"
            value={visit.customer}
            onChange={(customer) => setVisit({ ...visit, customer })}
          />
          <Button title="Next" onPress={() => setStep(2)} />
        </>
      ) : (
        <>
          <ChoicesField
            label="Work"
            options={workLabels}
            value={visit.work}
            onChange={(work) => setVisit({ ...visit, work })}
          />
          <NumberField
            label="Hours"
            value={visit.hours}
            onChange={(hours) => setVisit({ ...visit, hours })}
          />
          <Button title="Back" onPress={() => setStep(1)} />
        </>
      )}
      <Skiptype controller={skiptype} />
    </View>
  );
}
