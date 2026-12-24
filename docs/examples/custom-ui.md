# Custom interfaces

Each of these replaces part of what `<Skiptype>` draws. Mix them as you like.

## Review inside the form

Shows each answer under its own field, with no sheet. It needs `review: true`, and uses `<SkiptypeBar>` alone, and `useSuggestion` for each field.

<<< ../snippets/inline-review.tsx

`Heard` only renders again when its own field changes, so long forms stay smooth.

## Floating bar

A form that scrolls under the bar. The bar moves in step with the keyboard, and the last field can still be scrolled clear of it.

React Native's own `KeyboardAvoidingView` only follows once the keyboard is moving, so this uses [`react-native-keyboard-controller`](https://kirillzyusko.github.io/react-native-keyboard-controller/):

```sh
npx expo install react-native-keyboard-controller react-native-reanimated react-native-worklets
```

Build the app again after installing it, and put its `<KeyboardProvider>` around your app.

<<< ../snippets/floating-form.tsx

```tsx
<FloatingForm controller={skiptype}>
  <TextInput value={form.name} onChangeText={(name) => setForm({ ...form, name })} />
</FloatingForm>
```

This is for the usual bar, restyled or not. To float [a bar of your own](#your-own-bar), pass `renderBar` as well.

## Glass bar

The usual bar on glass, from the example app, under "Book a table". It's Liquid Glass on iOS 26 and later, a blur in browsers, and solid on Android and older iPhones, where text over a form would be hard to read.

```sh
npx expo install expo-glass-effect
```

<<< ../../example/src/examples/glass-bar.tsx

Use it in place of `<Skiptype>` in the [floating bar](#floating-bar) above. Glass needs something to scroll behind it.

## Your own bar

A bar with its own look, and lines that move with the voice. This one is from the example app, under "Book a table".

<<< ../../example/src/examples/wave-bar.tsx

```tsx
<Skiptype
  controller={skiptype}
  renderBar={(bar, controller) => <WaveBar bar={bar} controller={controller} />}
/>
```

To only change colors, shapes or icons, [restyle the usual bar](/guide/customize#the-bar) instead.

## Hold to talk

A button to hold while speaking, in place of the bar.

<<< ../snippets/hold-to-talk.tsx

```tsx
<HoldToTalk controller={skiptype} />
```

Holding a button is hard for some people. Offer the normal bar as well, or in a setting.

## Your own rows

Keeps the bar and the [review sheet](/examples/review), but draws each answer your way.

<<< ../snippets/custom-row.tsx

```tsx
const skiptype = useSkiptype({ schema, form, review: true });

<Skiptype controller={skiptype} renderSuggestion={renderRow} />
```

Show the quote and the flags in some form. They are how people notice a wrong answer.

## Say what's missing

Lists required fields that are still empty, anywhere on your screen. The review sheet already shows this at the end of its list.

<<< ../snippets/still-needed.tsx

## Several steps

Call `useSkiptype` above the steps, and one sentence can fill all of them.

<<< ../snippets/steps.tsx{12,41}
