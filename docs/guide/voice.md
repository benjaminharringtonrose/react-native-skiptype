# Voice

```tsx
import { expoVoice } from 'react-native-skiptype/expo';

const voice = expoVoice();
```

This uses the phone's own speech recognizer, through `expo-speech-recognition`. The [config plugin](/guide/installation#config-plugin) sets up its permissions. Skiptype asks for them on the first tap.

Set `locale` on the hook to the language people speak:

```tsx
useSkiptype({ schema, form, voice, locale: 'en-GB' });
```

Field labels and options are passed to the recognizer as words to expect, so unusual names in your options are heard more reliably.

## Keep audio on the phone

By default, Apple or Google may process the audio on their servers. To rule that out:

```tsx
const voice = expoVoice({ onDevice: true });
```

This fails if the phone doesn't have the language installed. It always fails [in browsers](/guide/web), because they can't promise it.

## Long pauses

People stop to think. The microphone stays open until they tap stop. Android 12 and older can't do that, and end at the first long pause.

## Bring your own recognizer

```ts
import type { VoiceSource } from 'react-native-skiptype';

export const myVoice: VoiceSource = {
  async start({ onTranscript, onLevel, onEnd, onError }, { locale, vocabulary }) {
    const session = await recognizer.open({ locale, vocabulary });
    session.on('text', onTranscript); // everything so far, not just the new words
    session.on('level', onLevel); // 0 to 1
    session.on('end', onEnd);
    session.on('error', onError);
    return {
      stop: () => session.finish(), // a last transcript and `onEnd` follow
      abort: () => session.cancel(), // nothing follows
    };
  },
};
```

Throw a `SkiptypeError` with the code `permission-denied` if the user refuses, so that the message tells them what to do.

## When people leave the screen

Skiptype stops listening when the screen unmounts, and when the app goes to the background. Tabs and drawers keep hidden screens mounted, so there, stop it yourself. With React Navigation:

```tsx
useFocusEffect(useCallback(() => () => skiptype.cancel(), [skiptype]));
```
