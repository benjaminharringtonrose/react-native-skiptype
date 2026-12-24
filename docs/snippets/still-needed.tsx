import { Text } from 'react-native';
import { type SkiptypeController, useSkiptypeState } from 'react-native-skiptype';

/** Tells people what to say next. Empty until they have spoken once. */
export function StillNeeded({ controller }: { controller: SkiptypeController }) {
  const missing = useSkiptypeState(controller, (state) => state.missing);
  if (missing.length === 0) return null;
  return <Text>Still needed: {missing.map((field) => field.label).join(', ')}</Text>;
}
