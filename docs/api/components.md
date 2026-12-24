# Components

## Skiptype

The bar, and the sheet that opens if `review` is on.

| Prop               | Type                                      | Default  |                                                     |
| ------------------ | ----------------------------------------- | -------- | --------------------------------------------------- |
| `controller`       | `SkiptypeController`                      | required | From `useSkiptype`                                  |
| `renderSuggestion` | `(suggestion, controller) => ReactNode`   |          | Replaces a row                                      |
| `bottomInset`      | `number`                                  | `24`     | Space below the sheet's buttons                     |
| `theme`            | `Partial<SkiptypeTheme>`                  |          | [Colors, corners and fonts](/guide/customize#theme) |
| `strings`          | `Partial<SkiptypeStrings>`                |          | [Text](#strings)                                    |
| `style`            | `ViewStyle`                               |          | Style of the bar                                    |

## SkiptypeBar

Microphone and live status. Takes `controller`, `theme`, `strings` and `style`.

## SkiptypeSheet

A sheet that opens when there is something to check. It needs `review`. Takes everything `Skiptype` does except `style`.

## SkiptypeReview

Only the list of suggestions, for a screen of your own. Takes `controller`, `renderSuggestion`, `theme`, `strings` and `style`.

## SkiptypeProvider

Defaults for every form below it: `engine`, `voice`, `locale`, `theme` and `strings`. Options on the hook and props on the components win over it.

## Strings

`defaultStrings` in English:

<<< ../../packages/react-native-skiptype/src/ui/strings.ts#defaults
