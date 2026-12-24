# Quick start

A working screen in one file, in an Expo app. For React Hook Form, validation and saving, see [a complete app](/examples/complete-app).

## 1. Install

```sh
npx expo install react-native-skiptype zod expo-speech-recognition
```

## 2. Add the config plugin

It sets up microphone and speech permissions for both platforms. Expo may have added `expo-speech-recognition` to the list already. That can stay.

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

Tap the microphone and say "My name is Maria Lopez, age 34, and send me the newsletter". Tap stop, and the form fills in. Undo is in the same place.

Three lines do the work: `useSkiptype` connects the form, `fromState` lets it read and write your state, and `<Skiptype>` draws the microphone.

## 4. Check first, if you want

To let people check the answers before they reach the form, add one option:

```tsx
useSkiptype({ schema, form, engine, voice, review: true });
```

Now a sheet opens with each answer and the words it came from. See [the whole file](/examples/review).

## 5. Use a real model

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
