# Recipes

Short answers to common needs. Each one is an option on `useSkiptype` or a prop, so they combine.

## Save straight away

`onApply` runs after the answers are written. This submits the form as soon as someone taps Fill:

```tsx
const skiptype = useSkiptype({
  schema: visitSchema,
  form,
  onApply: () => form.handleSubmit(onSave)(),
});
```

If the form isn't valid yet, React Hook Form shows its errors and nothing is saved. Undo changes the form but not what you saved, so either save again after an undo, or hide the bar once saved.

## Skip the review when nothing is doubtful

```tsx
useSkiptype({ schema, form, review: 'flagged' });
```

Answers are written at once if none has a flag. Otherwise the sheet opens as usual.

## Let new answers replace old ones

By default, an answer that would replace another starts unticked. To tick those, but nothing else that is flagged:

```tsx
useSkiptype({
  schema,
  form,
  include: ({ flags }) => flags.every((flag) => flag === 'overwrites'),
});
```

## Help with names, codes and jargon

Say what each field means and how your users talk. This helps more than a bigger model.

```tsx
useSkiptype({
  schema,
  form,
  fields: {
    work: { label: 'Work done', optionLabels: { flue_check: 'Flue check' } },
    serialNumber: { hint: 'Two letters, then 8 digits. Often spelled out, as in "H for hotel"' },
    pressure: { hint: 'In bar, usually between 1 and 2' },
  },
  instructions: 'A heating engineer describes a visit. "Did the flue" means a flue check.',
});
```

## Keep a field private

The engine never sees the field, or what it holds:

```tsx
useSkiptype({ schema, form, fields: { alarmCode: false } });
```

## Another language

Set `locale` for the recognizer and dates, and replace the text.

<<< ../snippets/french.ts

```tsx
<SkiptypeProvider engine={engine} voice={voice} locale="fr-FR" strings={french}>
  <App />
</SkiptypeProvider>
```

Translate your field labels too, because people see them during review. The [keyword engine](/guide/engines#keyword-rules) only knows English, so use a model for other languages.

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
