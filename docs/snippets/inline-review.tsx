import { useState } from 'react';
import { Button, Text, View } from 'react-native';
import {
  formatValue,
  fromState,
  SkiptypeBar,
  type SkiptypeController,
  useSkiptype,
  useSkiptypeState,
  useSuggestion,
} from 'react-native-skiptype';
import { NumberField, TextField } from './fields';
import { emptyVisit, visitSchema } from './schema';

/** Shows what was heard for one field. Only this renders when that changes. */
function Heard({ controller, path }: { controller: SkiptypeController; path: string }) {
  const suggestion = useSuggestion(controller, path);
  const applied = useSkiptypeState(controller, (state) => state.status === 'applied');
  if (!suggestion || applied) return null;
  const { field, value, evidence, included } = suggestion;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text>
        {formatValue(value, field)}
        {evidence && ` (you said “${evidence.quote}”)`}
      </Text>
      <Button
        title={included ? 'Skip' : 'Use'}
        accessibilityLabel={`${included ? 'Skip' : 'Use'} ${field.label}`}
        onPress={() => controller.include(path, !included)}
      />
    </View>
  );
}

function UseAnswers({ controller }: { controller: SkiptypeController }) {
  const count = useSkiptypeState(controller, ({ status, paths, suggestions }) =>
    status === 'review' ? paths.filter((path) => suggestions[path]?.included).length : 0,
  );
  return count > 0 ? <Button title={`Use ${count}`} onPress={controller.apply} /> : null;
}

export function InlineReviewScreen() {
  const [visit, setVisit] = useState(emptyVisit);
  const skiptype = useSkiptype({
    schema: visitSchema.pick({ customer: true, hours: true }),
    form: fromState(visit, setVisit),
    review: true,
  });

  return (
    <View style={{ gap: 12, padding: 20 }}>
      <TextField
        label="Customer"
        value={visit.customer}
        onChange={(customer) => setVisit({ ...visit, customer })}
      />
      <Heard controller={skiptype} path="customer" />
      <NumberField
        label="Hours"
        value={visit.hours}
        onChange={(hours) => setVisit({ ...visit, hours })}
      />
      <Heard controller={skiptype} path="hours" />
      <UseAnswers controller={skiptype} />
      {/* The bar without the sheet. */}
      <SkiptypeBar controller={skiptype} />
    </View>
  );
}
