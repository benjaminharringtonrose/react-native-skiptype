# Recipes

Short answers to common needs. Each one is an option on `useSkiptype` or a prop, so they combine.

## Save straight away

`onApply` runs after the answers are written. This submits the form as soon as it's filled:

```tsx
const skiptype = useSkiptype({
  schema: profileSchema,
  form,
  review: true,
  onApply: () => form.handleSubmit(onSave)(),
});
```

Keep `review: true` here. Without it, speaking would save the form with nobody having seen it.

If the form isn't valid yet, React Hook Form shows its errors and nothing is saved. Undo changes the form but not what you saved, so either save again after an undo, or hide the bar once saved.

## Never replace an answer

By default, saying something new replaces what the field held. To fill only empty fields:

```tsx
useSkiptype({
  schema,
  form,
  include: ({ flags }) => flags.every((flag) => flag === 'unsure'),
});
```

## Help with names, codes and jargon

Say what each field means and how your users talk. This helps more than a bigger model.

```tsx
useSkiptype({
  schema,
  form,
  fields: {
    interests: { label: 'Interests', optionLabels: { live_events: 'Live events' } },
    memberId: { hint: 'Two letters, then 8 digits. Often spelled out, as in "H for hotel"' },
    height: { hint: 'In centimeters. People often say feet and inches' },
  },
  instructions: 'Someone is signing up. "Gigs" and "concerts" mean live events.',
});
```

## Keep a field private

The engine never sees the field, or what it holds:

```tsx
useSkiptype({ schema, form, fields: { password: false } });
```

## Another language

Set `locale` for the recognizer and dates, and replace the text.

<<< ../snippets/french.ts

```tsx
<SkiptypeProvider engine={engine} voice={voice} locale="fr-FR" strings={french}>
  <App />
</SkiptypeProvider>
```

Translate your field labels too, because people see them in the bar and during a review. The [keyword engine](/guide/engines#keyword-rules) only knows English, so use a model for other languages.

## Nothing leaves the phone

<<< ../snippets/private.ts

```tsx
<SkiptypeProvider {...privateSources}>
  <App />
</SkiptypeProvider>
```

This needs `"onDevice": true` in the [config plugin](/guide/installation#config-plugin), a phone with its own model, and the language installed. Everyone else sees an error and can type instead. Don't add a remote engine as a fallback here.

## Watch how well it works

```tsx
useSkiptype({
  schema,
  form,
  onExtract: ({ engine, wait, suggestions }) => track('voice_filled', { engine, wait, suggestions }),
  onApply: (values) => track('voice_applied', { fields: Object.keys(values).length }),
  onError: (error) => track('voice_failed', { code: error.code }),
});
```

`wait` is how many milliseconds the person waited. Send counts and codes, not `values`, which hold what people said.

## Send people to Settings

Once someone has refused the microphone, only Settings can turn it back on:

```tsx
import { Button, Linking } from 'react-native';

const refused = useSkiptypeState(skiptype, (state) => state.error?.code === 'permission-denied');

return refused ? <Button title="Open Settings" onPress={() => Linking.openSettings()} /> : null;
```
