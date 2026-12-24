# Quick start

This adds voice and photos to a React Hook Form screen in an Expo app.

## 1. Install

```sh
npx expo install react-native-skiptype zod react-hook-form \
  expo-speech-recognition expo-image-picker expo-image-manipulator
```

## 2. Add the config plugin

It sets up microphone, speech, camera and photo permissions for both platforms.

```json
{
  "expo": {
    "plugins": ["react-native-skiptype"]
  }
}
```

Then make a development build with `npx expo run:ios` or `npx expo run:android`. Expo Go doesn't include speech recognition.

## 3. Connect your form

```tsx
import { useForm } from 'react-hook-form';
import { createKeywordEngine, Skiptype, useSkiptype } from 'react-native-skiptype';
import { expoPhotos, expoVoice } from 'react-native-skiptype/expo';
import { z } from 'zod';

const visitSchema = z.object({
  customer: z.string(),
  hours: z.number().max(24),
  safeToUse: z.boolean(),
});

const engine = createKeywordEngine();
const voice = expoVoice();
const photos = expoPhotos();

export function VisitScreen() {
  const form = useForm<z.infer<typeof visitSchema>>();
  const skiptype = useSkiptype({ schema: visitSchema, form, engine, voice, photos });

  return (
    <>
      <VisitForm form={form} />
      <Skiptype controller={skiptype} />
    </>
  );
}
```

Tap the microphone and say "Customer is Mrs Okafor, it took two hours, safe to use".

## 4. Use a real model

The keyword engine needs no setup, but it only understands simple phrases and can't read photos. For real use, call a model from [your server](/guide/server):

```tsx
import { fetch } from 'expo/fetch';
import { createRemoteEngine } from 'react-native-skiptype';

const engine = createRemoteEngine({ url: 'https://your.app/api/skiptype', fetch });
```

You can also use [the phone's own model](/guide/engines#on-the-phone), or both.

## Next

- [Teach it your fields](/guide/forms#help-the-engine) with labels and hints.
- [Match your app's look](/guide/customize).
- [Set defaults once](/guide/customize#set-it-once) for every form.
