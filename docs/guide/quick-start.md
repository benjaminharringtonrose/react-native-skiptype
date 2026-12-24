# Quick start

A working screen in one file, in an Expo app. For React Hook Form, validation and saving, see [a complete app](/examples/complete-app).

## 1. Install

```sh
npx expo install react-native-skiptype zod expo-speech-recognition
```

## 2. Add the config plugin

It sets up microphone and speech permissions for both platforms.

```json
{
  "expo": {
    "plugins": ["react-native-skiptype"]
  }
}
```

Then make a development build with `npx expo run:ios` or `npx expo run:android`. Expo Go doesn't include speech recognition.

## 3. Add a screen

<<< ../snippets/quick-start.tsx{3-4,14-15,19,44}

Tap the microphone and say "Customer is Mrs Okafor, it took 90 minutes, safe to use". Tap stop, check the three answers, and fill the form.

Three lines do the work: `useSkiptype` connects the form, `fromState` lets it read and write your state, and `<Skiptype>` draws the microphone and the review sheet.

## 4. Use a real model

The keyword engine needs no setup, but it only understands simple phrases. For real use, call a model from [your server](/guide/server):

```tsx
import { fetch } from 'expo/fetch';
import { createRemoteEngine } from 'react-native-skiptype';

const engine = createRemoteEngine({ url: 'https://your.app/api/skiptype', fetch });
```

You can also use [the phone's own model](/guide/engines#on-the-phone), or both.

## Next

- [Copy a complete example](/examples/) for your form library, a custom interface or a server.
- [Teach it your fields](/guide/forms#help-the-engine) with labels and hints.
- [Match your app's look](/guide/customize).
- [Set defaults once](/guide/customize#set-it-once) for every form.
