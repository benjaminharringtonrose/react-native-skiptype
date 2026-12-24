# Testing

`react-native-skiptype/testing` has stand-ins for everything that needs a phone or a model. [Testing a screen](/examples/testing) has a complete test file.

```tsx
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { SkiptypeProvider } from 'react-native-skiptype';
import { createMockEngine, createMockVoice } from 'react-native-skiptype/testing';

it('fills in the hours by voice', async () => {
  const voice = createMockVoice();
  const engine = createMockEngine({ hours: { value: 2, quote: 'two hours' } });
  await render(
    <SkiptypeProvider engine={engine} voice={voice}>
      <VisitScreen />
    </SkiptypeProvider>,
  );

  const user = userEvent.setup();
  await user.press(screen.getByLabelText('Fill by voice'));
  await act(async () => voice.say('It took two hours'));
  await user.press(screen.getByLabelText('Stop listening'));
  await user.press(await screen.findByText('Fill 1 field'));

  expect(screen.getByLabelText('Hours').props.value).toBe('2');
});
```

| Helper                    | What it does                                                                  |
| ------------------------- | ----------------------------------------------------------------------------- |
| `createMockEngine(reply)` | Returns `reply`, calls it, or throws it if it's an error. Records `requests`. |
| `createMockVoice()`       | A microphone you drive with `say`, `level`, `end` and `fail`.                 |
| `speak(controller, voice, text)` | Says one thing from start to finish, and waits for the engine. |
| `createMockForm(values)`  | A form in memory, for testing engines.                                        |

## Test your engine's accuracy

Fakes test your app, not the model. Keep a list of real sentences and what they should give, and run them when you change the model, the hints or the instructions:

```ts
import { createSkiptype } from 'react-native-skiptype/core';
import { createMockForm, createMockVoice, speak } from 'react-native-skiptype/testing';

for (const { said, expected } of examples) {
  const form = createMockForm();
  const voice = createMockVoice();
  const skiptype = createSkiptype({ schema, form, engine, voice });
  await speak(skiptype, voice, said);
  skiptype.apply();
  expect(form.values).toEqual(expected);
}
```

Include sentences that say nothing useful. The right answer for those is an empty form.

## A demo mode

A scripted microphone and engine also make a good demo, or a way to work in Expo Go. The [example app](https://github.com/benjaminharringtonrose/react-native-skiptype/blob/main/example/src/demo.ts) has one you can copy.
