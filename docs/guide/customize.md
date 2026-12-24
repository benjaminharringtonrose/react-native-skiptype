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

## The bar

`bar` changes the parts of the bar, and keeps how it works:

```tsx
<Skiptype
  controller={skiptype}
  bar={{
    styles: {
      bar: { flexDirection: 'row-reverse', borderRadius: 14 }, // button on the right
      button: { width: 56, height: 56, borderRadius: 10 },
      text: { fontSize: 18 },
    },
    renderIcon: (status, color) =>
      status === 'idle' ? <Icon name="mic" color={color} /> : undefined,
    lines: 1,
  }}
/>
```

<Shots :shots="[
  { src: '/shots/bar-restyled.png', alt: 'The bar with square corners, and the microphone on the right', caption: 'Restyled with bar' },
  { src: '/shots/bar-own.png', alt: 'A dark, rounded bar with an orange button', caption: 'Drawn with renderBar' },
]" />

| Style                   | Part                                             |
| ----------------------- | ------------------------------------------------ |
| `bar`                   | The whole row                                    |
| `button`                | The microphone button                            |
| `message`               | The box around the text                          |
| `text`, `detail`        | The text, and the smaller line under it          |
| `action`, `actionLabel` | The Undo, Try again and Cancel button, and its text |

`renderIcon` is called with each [status](/api/types#skiptypestate). Return `undefined` to keep the usual icon for that one.

The review sheet has a bar too, and it changes along. `style` only applies to the bar in your form, so use that for its place on the screen.

### Around the bar

`<Skiptype>` draws only the bar. What's behind and beside it is your own view, so give that any color you like:

```tsx
<View style={{ padding: 12, backgroundColor: '#F1F5F2' }}>
  <Skiptype controller={skiptype} />
</View>
```

The bar's own background is `surface` in the [theme](#theme), which the review sheet shares. To change only the bar, set `backgroundColor` in `styles.bar`.

### A floating bar

Put the bar in a view with `position: 'absolute'`, and the form scrolls under it:

<Shots :shots="[
  { src: '/shots/bar-floating.png', alt: 'A rounded bar with a shadow, over the fields of a form', caption: 'Floating' },
]" />

[The complete layout](/examples/custom-ui#floating-bar) also leaves room to scroll past the bar, and keeps it above the keyboard.

### A glass bar

`style` can make the bar clear, so anything can go behind it. This is Apple's Liquid Glass, through [`expo-glass-effect`](https://docs.expo.dev/versions/latest/sdk/glass-effect/):

```tsx
<GlassView style={{ borderRadius: 32 }}>
  <Skiptype
    controller={skiptype}
    style={{ backgroundColor: 'transparent', borderColor: 'transparent' }}
  />
</GlassView>
```

<Shots :shots="[
  { src: '/shots/bar-glass.png', alt: 'A see-through bar, with the fields of a form showing behind it', caption: 'Glass, on iOS 26' },
]" />

Only iOS 26 and later have it. [The complete bar](/examples/custom-ui#glass-bar) also covers browsers, Android and older iPhones.

## A bar of your own

`renderBar` replaces the bar. It gets the text to show and what the buttons do, so you only draw:

```tsx
<Skiptype
  controller={skiptype}
  renderBar={({ message, button, action }) => (
    <View style={styles.bar}>
      <MyButton title={button.label} onPress={button.onPress} disabled={button.disabled} />
      <Text accessibilityLiveRegion="polite">{message}</Text>
      {action && <MyButton title={action.label} onPress={action.onPress} />}
    </View>
  )}
/>
```

See [a complete one](/examples/custom-ui#your-own-bar) that moves with the voice, and [everything it gets](/api/components#your-own-bar).

- Show `message` somewhere. It has the errors, and says what was not filled in.
- With `review`, the sheet draws your bar as well. Check `inSheet` if yours floats over the screen, and return `undefined` to use the normal bar there.
- Return `null` for no bar at all, and call `skiptype.listen()` from a button of your own.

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
