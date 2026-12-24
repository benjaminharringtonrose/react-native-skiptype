# Look and language

## Set it once

```tsx
<SkiptypeProvider
  engine={engine}
  voice={voice}
  locale="en-GB"
  theme={{ accent: '#C2410C', radius: 16 }}
>
  <App />
</SkiptypeProvider>
```

Every form below it uses these, so a screen only needs `useSkiptype({ schema, form })`. Create the objects outside your component, so that they stay the same between renders.

## Theme

Light and dark follow the system. Pass a function to change them separately:

```tsx
const theme = (scheme) =>
  scheme === 'dark' ? { accent: '#FDBA74', onAccent: '#431407' } : { accent: '#C2410C' };
```

| Token                          | Used for                          |
| ------------------------------ | --------------------------------- |
| `accent`, `onAccent`           | Buttons, ticks and the microphone |
| `surface`                      | The bar and the sheet             |
| `sunken`                       | Editors and secondary buttons     |
| `highlight`                    | The marker behind quoted words    |
| `text`, `muted`, `border`      | Text and lines                    |
| `warning`, `warningSurface`    | Flags                             |
| `danger`                       | Error messages                    |
| `backdrop`                     | Behind the sheet                  |
| `radius`                       | Corners                           |
| `fontFamily`, `fontFamilyBold` | Your fonts                        |

`lightTheme` and `darkTheme` are exported if you want to start from them.

<Shots :shots="[
  { src: '/shots/review.png', alt: 'The review sheet in the light theme', caption: 'Light' },
  { src: '/shots/dark.png', alt: 'The review sheet in the dark theme', caption: 'Dark' },
]" />

## Text and translation

```tsx
<Skiptype
  controller={skiptype}
  strings={{
    prompt: 'Touchez pour parler',
    applied: (count) => `${count} champs remplis`,
  }}
/>
```

Every piece of text can be replaced. See [`defaultStrings`](/api/components#strings) for the full list.

## Check before filling

By default, answers are written as soon as they are ready. `review` changes that:

| `review`    | What happens                                                         |
| ----------- | -------------------------------------------------------------------- |
| `false`     | Fills at once. Undo is one tap away. This is the default             |
| `true`      | Opens a sheet, and fills when the person agrees                      |
| `'flagged'` | Fills at once if nothing is doubtful. Otherwise opens the sheet      |

```tsx
useSkiptype({ schema, form, review: true });
```

There is [a complete example](/examples/review).

## What is filled in

Without a review, everything is filled in except values that were never said, or that your schema refuses. With one, anything with a flag starts unticked. `include` replaces either rule. This never replaces an answer the form already has:

```tsx
useSkiptype({
  schema,
  form,
  include: ({ flags }) => flags.every((flag) => flag === 'unsure'),
});
```

## Your own rows

These are the rows of the review sheet, so they need `review`.

```tsx
<Skiptype
  controller={skiptype}
  renderSuggestion={(suggestion, controller) => (
    <MyRow
      label={suggestion.field.label}
      value={String(suggestion.value)}
      quote={suggestion.evidence?.quote}
      checked={suggestion.included}
      onCheck={(on) => controller.include(suggestion.path, on)}
    />
  )}
/>
```

To replace everything, see [Build your own UI](/guide/headless).

## Safe areas

The sheet leaves 24 points below its buttons. With `react-native-safe-area-context`, pass the real value:

```tsx
<Skiptype controller={skiptype} bottomInset={useSafeAreaInsets().bottom} />
```
