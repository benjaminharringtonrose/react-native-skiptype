# Choosing an engine

An engine turns words into values.

|                                 | Cost| Works offline | Understands |
| --- | --- | --- | --- |
| [Your server](#your-server)     | Per request | No            | Natural speech, any language the model knows |
| [On the phone](#on-the-phone)   | Free        | Yes           | Natural speech, with more mistakes |
| [Keyword rules](#keyword-rules) | Free        | Yes           | Simple English phrases |

**Most apps should use their server**, with the keyword rules behind it for when there's no signal.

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

**Try it with your own form before relying on it.** These models are small. On an iPhone 17, we ran the 25 sentences in the library's `evals` folder and counted what would be written to the form:

| | Right | Missed | Wrong or invented |
| --- | --- | --- | --- |
| Apple's model | 25 | 9 | 10 |
| Keyword rules | 32 | 5 | 1 |

The keyword rules were written with these sentences in mind, so expect them to do less well on yours. If you use the phone's model, consider turning on [`review`](/examples/review).

The model sometimes gets stuck repeating itself. Skiptype notices, stops it, and moves on to the next engine.

## Several, in order

```tsx
import { createFallbackEngine, createKeywordEngine } from 'react-native-skiptype';

const engine = createFallbackEngine([
  createRemoteEngine({ url, fetch }),
  createKeywordEngine(),
]);
```

The first available engine runs. If it fails, or takes longer than 10 seconds, the next one takes over. Change the limit with `timeout`.

If a remote engine is in the list, words can leave the phone. Make sure [your users know](/guide/privacy).

## Keyword rules

```tsx
const engine = createKeywordEngine();
```

Plain rules, with no model. They're instant and good for demos, tests and as a last resort. They only know English, and most answers need the field's name:

| Kind | Understood | Left out, because it isn't certain |
| --- | --- | --- |
| Text | "city is Austin", "city is Austin, no, Boston", "last name is Smith, spelled S M Y T H", "my name is Ann Lee", "change the city to Boston" | "I live in Austin", "my name is Mary Ann Lee" |
| Numbers | "1,250", "two and a half thousand", "5k", "23 dollars and 50 cents" | "10 to 12", "45 plus 5", "one fifty", "5 foot 11" |
| Yes or no | "newsletter: no", "I don't want the newsletter" | "I'm not sure about the newsletter" |
| Options | "music and travel, but not sport", "add food", "take off the ham" | "small or medium". An option two fields share, without either field's name |
| Dates | "the day after tomorrow", "in two weeks", "March 4, 2026" | "March 4", "3/4/2026", "next Friday" |
| Times | "9:30 p.m.", "quarter past 5 pm", "noon" | "9 or 10 am" |

An answer ends at the end of the clause, or where the next field's name begins. Addresses and notes run to the end of the sentence.

## Your own

An engine is an object with one required method.

```ts
import type { Engine } from 'react-native-skiptype';

export const myEngine: Engine = {
  name: 'my-model',
  async extract({ fields, inputs, today }, { signal, onPartial }) {
    const result = await myModel.run({ fields, inputs, today, signal });
    return {
      age: { value: result.age, quote: result.ageQuote },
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
