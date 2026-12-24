import { Pressable, Text, View } from 'react-native';
import { type SkiptypeController, SkiptypeSheet, useSkiptypeState } from 'react-native-skiptype';

/** Use it in place of `<Skiptype>`. */
export function HoldToTalk({ controller }: { controller: SkiptypeController }) {
  const status = useSkiptypeState(controller, (state) => state.status);
  const transcript = useSkiptypeState(controller, (state) => state.transcript);
  const error = useSkiptypeState(controller, (state) => state.error);

  const label = {
    idle: 'Hold to talk',
    starting: 'Wait…',
    listening: 'Let go when you’re done',
    thinking: 'Filling in…',
    review: 'Hold to talk',
    applied: 'Hold to talk again',
    error: 'Hold to try again',
  }[status];

  return (
    <View>
      <Text>{status === 'listening' ? transcript : error?.message}</Text>
      <Pressable
        accessibilityRole="button"
        // Letting go before the microphone is ready is fine.
        onPressIn={controller.listen}
        onPressOut={controller.stopListening}
        style={{ alignItems: 'center', borderRadius: 30, padding: 20, backgroundColor: '#d9efe5' }}
      >
        <Text>{label}</Text>
      </Pressable>
      {/* Only opens with the `review` option. Leave it out if you don't use that. */}
      <SkiptypeSheet controller={controller} />
    </View>
  );
}
