# Components

## Skiptype

The bar and the review sheet together.

| Prop               | Type                                      | Default  |                                                     |
| ------------------ | ----------------------------------------- | -------- | --------------------------------------------------- |
| `controller`       | `SkiptypeController`                      | required | From `useSkiptype`                                  |
| `camera`           | `'ask' \| 'camera' \| 'library' \| false` | `'ask'`  | What the camera button opens                        |
| `renderSuggestion` | `(suggestion, controller) => ReactNode`   |          | Replaces a row                                      |
| `bottomInset`      | `number`                                  | `24`     | Space below the sheet's buttons                     |
| `theme`            | `Partial<SkiptypeTheme>`                  |          | [Colors, corners and fonts](/guide/customize#theme) |
| `strings`          | `Partial<SkiptypeStrings>`                |          | [Text](#strings)                                    |
| `style`            | `ViewStyle`                               |          | Style of the bar                                    |

The camera button is hidden when there is no photo source.

## SkiptypeBar

Microphone, camera and live status. Takes `controller`, `camera`, `theme`, `strings` and `style`.

## SkiptypeSheet

A sheet that opens when there is something to check. Takes everything `Skiptype` does except `style`.

## SkiptypeReview

Only the list of suggestions, for a screen of your own. Takes `controller`, `renderSuggestion`, `theme`, `strings` and `style`.

## SkiptypeProvider

Defaults for every form below it: `engine`, `voice`, `photos`, `locale`, `theme` and `strings`. Options on the hook and props on the components win over it.

## Strings

`defaultStrings` in English:

<<< ../../packages/react-native-skiptype/src/ui/strings.ts#defaults
