import { useState } from 'react';
import { Button, Text, View } from 'react-native';
import { fromState, Skiptype, useSkiptype } from 'react-native-skiptype';
import { ChoicesField, NumberField, SwitchField, TextField } from './fields';
import { emptyVisit, type Visit, visitSchema, workLabels } from './schema';

export function StateScreen({ onSave }: { onSave: (visit: Visit) => Promise<void> }) {
  const [visit, setVisit] = useState(emptyVisit);
  const [problem, setProblem] = useState<string>();
  const skiptype = useSkiptype({ schema: visitSchema, form: fromState(visit, setVisit) });

  const save = async () => {
    const checked = visitSchema.safeParse(visit);
    setProblem(checked.error?.issues[0]?.message);
    if (checked.success) await onSave(checked.data);
  };

  return (
    <View style={{ gap: 20, padding: 20 }}>
      <TextField
        label="Customer"
        value={visit.customer}
        onChange={(customer) => setVisit({ ...visit, customer })}
      />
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
      <SwitchField
        label="Safe to use"
        value={visit.safeToUse}
        onChange={(safeToUse) => setVisit({ ...visit, safeToUse })}
      />
      {problem && <Text>{problem}</Text>}
      <Button title="Save" onPress={save} />
      <Skiptype controller={skiptype} />
    </View>
  );
}
