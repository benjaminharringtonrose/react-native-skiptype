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
</SkiptypeProvider>;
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
    apply: (count) => `Remplir ${count} champs`,
  }}
/>;
```

Every piece of text can be replaced. See [`defaultStrings`](/api/components#strings) for the full list.

## What starts ticked

By default, anything with a flag starts unticked. To let replacements through:

```tsx
useSkiptype({
  schema,
  form,
  include: ({ flags }) => flags.every((flag) => flag === 'overwrites'),
});
```

## Skip the review when nothing needs it

```tsx
useSkiptype({ schema, form, review: 'flagged' });
```

Values are written at once if none of them is flagged. Undo still works. Use it where a wrong value is easy to spot and cheap to fix.

## Your own rows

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
/>;
```

To replace everything, see [Build your own UI](/guide/headless).

## Safe areas

The sheet leaves 24 points below its buttons. With `react-native-safe-area-context`, pass the real value:

```tsx
<Skiptype controller={skiptype} bottomInset={useSafeAreaInsets().bottom} />;
```
