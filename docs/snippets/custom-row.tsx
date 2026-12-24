import { Switch, Text, View } from 'react-native';
import {
  defaultStrings,
  formatValue,
  type SkiptypeController,
  type Suggestion,
} from 'react-native-skiptype';

/** Pass it to `<Skiptype renderSuggestion={renderRow}>`, with `review: true` on the hook. */
export function renderRow(suggestion: Suggestion, controller: SkiptypeController) {
  const { path, field, value, evidence, flags, issue, included } = suggestion;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 }}>
      <View>
        <Text>
          {field.label}: {formatValue(value, field)}
        </Text>
        {evidence && <Text>“{evidence.quote}”</Text>}
        {flags.map((flag) => (
          <Text key={flag}>{(flag === 'invalid' && issue) || defaultStrings.flags[flag]}</Text>
        ))}
      </View>
      <Switch
        accessibilityLabel={`Use ${field.label}`}
        onValueChange={(on) => controller.include(path, on)}
        value={included}
      />
    </View>
  );
}
