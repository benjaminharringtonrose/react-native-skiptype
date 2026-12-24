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
import { emptyProfile, profileSchema } from './schema';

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
  const [profile, setProfile] = useState(emptyProfile);
  const skiptype = useSkiptype({
    schema: profileSchema.pick({ name: true, age: true }),
    form: fromState(profile, setProfile),
    review: true,
  });

  return (
    <View style={{ gap: 12, padding: 20 }}>
      <TextField
        label="Name"
        value={profile.name}
        onChange={(name) => setProfile({ ...profile, name })}
      />
      <Heard controller={skiptype} path="name" />
      <NumberField
        label="Age"
        value={profile.age}
        onChange={(age) => setProfile({ ...profile, age })}
      />
      <Heard controller={skiptype} path="age" />
      <UseAnswers controller={skiptype} />
      {/* The bar without the sheet. */}
      <SkiptypeBar controller={skiptype} />
    </View>
  );
}
