---
name: react-native-skiptype
description: Add voice and photo filling to a React Native form with react-native-skiptype, or fix an integration. Use when a project depends on react-native-skiptype, or someone wants a form filled by speech, camera or AI in React Native or Expo.
---

# react-native-skiptype

Docs: https://benjaminharringtonrose.github.io/react-native-skiptype/

## Add it to a form

1. `npx expo install react-native-skiptype expo-speech-recognition expo-image-picker expo-image-manipulator`
2. Add `"react-native-skiptype"` to `plugins` in `app.json`. Remove separate entries for
   `expo-speech-recognition` and `expo-image-picker` unless something else needs them. Never set the
   picker's `microphonePermission` to `false`: it blocks speech on Android.
3. Make a new development build. Expo Go has no speech recognition.
4. In the screen that owns the form:

```tsx
import { fetch } from 'expo/fetch'; // React Native's own fetch can't stream
import { createRemoteEngine, Skiptype, useSkiptype } from 'react-native-skiptype';
import { expoPhotos, expoVoice } from 'react-native-skiptype/expo';

// Outside the component, so they stay the same between renders.
const engine = createRemoteEngine({ url: 'https://your.app/api/skiptype', fetch });
const voice = expoVoice();
const photos = expoPhotos();

const skiptype = useSkiptype({ schema, form, engine, voice, photos });
<Skiptype controller={skiptype} />;
```

`form` is React Hook Form's `useForm()` result, or `fromFormik(formik)`, `fromTanStack(form)`,
`fromState(values, setValues)`. `schema` is Zod 4.2+, ArkType, JSON Schema or a list of fields.

5. On the server:

```ts
import { anthropic, createSkiptypeHandler } from 'react-native-skiptype/server';

export const POST = createSkiptypeHandler({
  generate: anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! }),
  authorize: async (request) => Boolean(await getUser(request)), // use the app's real check
});
```

## Rules

- Never put a model API key in the app, or in an `EXPO_PUBLIC_` variable.
- Never make `authorize` return `true` for everyone in production.
- Improve accuracy with labels, `hint`s and `instructions` before changing models.
- Leave private fields out with `fields: { ssn: false }`. Current values are sent to the engine.
- Select small pieces with `useSkiptypeState`. A selector that returns a new object loops.
- In tests, use `createMockEngine` and `createMockVoice` from `react-native-skiptype/testing`.
- With no key or server yet, start with `createKeywordEngine()`. It needs no setup.
