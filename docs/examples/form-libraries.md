# Form libraries

The same form in each library. They share [`schema.ts`](/examples/complete-app#_2-describe-the-form) and [`fields.tsx`](/examples/complete-app#_6-the-inputs), and take their engine and voice from the [provider](/examples/complete-app#_4-set-it-up-once).

## React Hook Form

Pass the result of `useForm()` as it is. See [the complete app](/examples/complete-app#_5-build-the-screen).

## Formik

Wrap the result of `useFormik()` or `useFormikContext()` in `fromFormik`.

<<< ../snippets/formik-screen.tsx{3,9,32}

## TanStack Form

Wrap the form in `fromTanStack`.

<<< ../snippets/tanstack-screen.tsx{3,13,49}

## useState

No library needed. Wrap the value and its setter in `fromState`.

<<< ../snippets/state-screen.tsx{3,10,43}

## Something else

Anything with a way to read all the values and write one works. This connects a Zustand store:

```ts
import type { FormAdapter } from 'react-native-skiptype';

const form: FormAdapter = {
  getValues: () => useProfileStore.getState().profile,
  setValue: (path, value) => useProfileStore.getState().setField(path, value),
};
```

`path` is dotted for nested fields, such as `address.city`.
