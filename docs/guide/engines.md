# Choosing an engine

An engine turns words and photos into values.

|                                 | Cost        | Works offline | Understands                                  | Photos      |
| ------------------------------- | ----------- | ------------- | -------------------------------------------- | ----------- |
| [Your server](#your-server)     | Per request | No            | Natural speech, any language the model knows | Yes         |
| [On the phone](#on-the-phone)   | Free        | Yes           | Natural speech                               | Some phones |
| [Keyword rules](#keyword-rules) | Free        | Yes           | Simple English phrases                       | No          |

**Most apps should start with their server**, then add the phone's model in front of it.

## Your server

```tsx
import { fetch } from 'expo/fetch';
import { createRemoteEngine } from 'react-native-skiptype';

const engine = createRemoteEngine({
  url: 'https://your.app/api/skiptype',
  headers: async () => ({ authorization: `Bearer ${await getToken()}` }),
  fetch,
});
```

Pass `fetch` from `expo/fetch`. React Native's own `fetch` can't stream, so without it all the answers arrive at once, at the end.

See [Your server](/guide/server) for the other half.

## On the phone

::: warning Experimental
`expo-ai` is a preview, and its API may change.
:::

```tsx
import { createOnDeviceEngine } from 'react-native-skiptype/on-device';

const engine = createOnDeviceEngine();
```

This uses Apple Foundation Models on iOS 26 and newer, and Gemini Nano on supported Android phones. Nothing leaves the device.

Set `onDevice: true` in the [config plugin](/guide/installation#config-plugin). Many phones have no such model, so combine it with a fallback.

## Several, in order

```tsx
import { createFallbackEngine, createKeywordEngine } from 'react-native-skiptype';

const engine = createFallbackEngine([
  createOnDeviceEngine(),
  createRemoteEngine({ url, fetch }),
  createKeywordEngine(),
]);
```

The first available engine runs. If it fails, the next one takes over.

If a remote engine is in the list, words and photos can leave the phone. Make sure [your users know](/guide/privacy).

## Keyword rules

```tsx
const engine = createKeywordEngine();
```

Plain rules that find options, numbers, dates and phrases like "the make is Halden". It's instant and good for demos, tests and as a last resort. It only knows English and can't read photos.

## Your own

An engine is an object with one required method.

```ts
import type { Engine } from 'react-native-skiptype';

export const myEngine: Engine = {
  name: 'my-model',
  async extract({ fields, inputs, today }, { signal, onPartial }) {
    const result = await myModel.run({ fields, inputs, today, signal });
    return {
      hours: { value: result.hours, quote: result.hoursQuote },
    };
  },
};
```

| Property |                                                     |
| -------- | --------------------------------------------------- |
| `value`  | Text is fine for any type. Skiptype converts it.    |
| `quote`  | The exact words. Without one, the value is flagged. |
| `from`   | The `id` of the input, when there are several.      |
| `sure`   | `false` when the model is guessing.                 |

Call `onPartial` with everything found so far to show answers early. Add `speculative: true` if a wasted run costs nothing.

To build a prompt the way the built-in engines do, use [`buildPrompt`, `buildOutputSchema` and `parseReply`](/api/engines#building-blocks).
