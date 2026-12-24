# Build your own UI

The components are thin. Everything they do is on the controller, so you can replace any part. For whole files to copy, see [Custom interfaces](/examples/custom-ui).

If you only want a different bar, [`renderBar`](/guide/customize#a-bar-of-your-own) is less work.

```tsx
import { Pressable, Text } from 'react-native';
import { useSkiptypeState, type SkiptypeController } from 'react-native-skiptype';

function MicButton({ controller }: { controller: SkiptypeController }) {
  const status = useSkiptypeState(controller, (state) => state.status);
  const listening = status === 'listening';
  return (
    <Pressable onPress={listening ? controller.stopListening : controller.listen}>
      <Text>{listening ? 'Stop' : 'Speak'}</Text>
    </Pressable>
  );
}
```

## Read only what you show

`useSkiptype` never causes a render. A component renders again only when the value it selects changes, so keep selectors small:

```tsx
useSkiptypeState(controller, (state) => state.transcript); // good
useSkiptypeState(controller, (state) => ({ ...state })); // a new object every time: never do this
```

## Mark your own inputs

`useSuggestion` gives you one field's suggestion. This shows it right inside your form, and needs `review: true`, so that there is time to look:

```tsx
function Hint({ controller, path }: { controller: SkiptypeController; path: string }) {
  const suggestion = useSuggestion(controller, path);
  if (!suggestion) return null;
  return <Text>{String(suggestion.value)}?</Text>;
}
```

## Ask for what's missing

```tsx
const missing = useSkiptypeState(controller, (state) => state.missing);
// "Still needed: Name, Age"
```

## Mix and match

`<Skiptype>` is `<SkiptypeBar>` plus `<SkiptypeSheet>`, and the sheet contains `<SkiptypeReview>`. Use any of them alone. The last two need the `review` option. For example, put `<SkiptypeReview>` on a screen of your own instead of in a sheet.

## Without React

```ts
import { createSkiptype } from 'react-native-skiptype/core';

const skiptype = createSkiptype({ schema, form, engine, voice });
const stop = skiptype.subscribe(() => console.log(skiptype.getState().status));
await skiptype.listen();
// …
skiptype.stopListening(); // extracts, then fills the form
```

`react-native-skiptype/core` doesn't import React or React Native.
