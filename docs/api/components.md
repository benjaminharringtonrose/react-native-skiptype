# Components

## Skiptype

The bar, and the sheet that opens if `review` is on.

| Prop               | Type                                      | Default  |                                                     |
| ------------------ | ----------------------------------------- | -------- | --------------------------------------------------- |
| `controller`       | `SkiptypeController`                      | required | From `useSkiptype`                                  |
| `renderSuggestion` | `(suggestion, controller) => ReactNode`   |          | Replaces a row                                      |
| `bar`              | `SkiptypeBarOptions`                      |          | [Styles and icons of the bar](/guide/customize#the-bar) |
| `renderBar`        | `(bar, controller) => ReactNode`          |          | [Replaces the bar](#your-own-bar)                   |
| `bottomInset`      | `number`                                  | `24`     | Space below the sheet's buttons                     |
| `theme`            | `Partial<SkiptypeTheme>`                  |          | [Colors, corners and fonts](/guide/customize#theme) |
| `strings`          | `Partial<SkiptypeStrings>`                |          | [Text](#strings)                                    |
| `style`            | `ViewStyle`                               |          | Style of the bar                                    |

## SkiptypeBar

Microphone and live status. Takes `controller`, `theme`, `strings` and `style`, and these:

| Prop         | Type                           | Default |                                                      |
| ------------ | ------------------------------ | ------- | ---------------------------------------------------- |
| `styles`     | `SkiptypeBarStyles`            |         | [A style for each part](/guide/customize#the-bar)    |
| `renderIcon` | `(status, color) => ReactNode` |         | Icon in the button. `undefined` keeps the usual one  |
| `lines`      | `number`                       | `2`     | How many lines of speech to show                     |

On `<Skiptype>` and `<SkiptypeSheet>`, these three go in `bar`.

## Your own bar

`renderBar` gets this object. Return `undefined` to keep the usual bar, or `null` for none.

| Property   | Type                                      |                                                                     |
| ---------- | ----------------------------------------- | ------------------------------------------------------------------- |
| `status`   | `Status`                                  | [What is going on](/api/types#skiptypestate)                                      |
| `open`     | `boolean`                                 | The microphone is open, or about to be                              |
| `message`  | `string`                                  | A prompt, the words as they are heard, the outcome or the error     |
| `detail`   | `string`                                  | A second line or `''`: "3 found", or what was not filled in         |
| `button`   | `{ label, onPress, disabled }`            | The microphone button                                               |
| `action`   | `{ kind, label, onPress } \| null`        | `kind` is `'undo'`, `'retry'` or `'cancel'`                         |
| `inSheet`  | `boolean`                                 | Whether this is the bar in the review sheet                         |

### useSkiptypeBar

The same object as a hook, for a bar anywhere on your screen:

```tsx
const bar = useSkiptypeBar(controller, { strings });
```

It renders with every word that is heard, so call it in the bar and not in the form.

## SkiptypeSheet

A sheet that opens when there is something to check. It needs `review`. Takes everything `Skiptype` does except `style`.

## SkiptypeReview

Only the list of suggestions, for a screen of your own. Takes `controller`, `renderSuggestion`, `theme`, `strings` and `style`.

## SkiptypeProvider

Defaults for every form below it: `engine`, `voice`, `locale`, `theme` and `strings`. Options on the hook and props on the components win over it.

## Strings

`defaultStrings` in English:

<<< ../../packages/react-native-skiptype/src/ui/strings.ts#defaults
