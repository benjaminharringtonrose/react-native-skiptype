# Forms and schemas

## Your form library

Skiptype needs two things from a form: `getValues()` and `setValue(path, value)`.

::: code-group

```tsx [React Hook Form]
const form = useForm<Visit>();
const skiptype = useSkiptype({ schema, form });
```

```tsx [Formik]
import { fromFormik } from 'react-native-skiptype';

const formik = useFormik<Visit>({ initialValues, onSubmit });
const skiptype = useSkiptype({ schema, form: fromFormik(formik) });
```

```tsx [TanStack Form]
import { fromTanStack } from 'react-native-skiptype';

const form = useForm({ defaultValues });
const skiptype = useSkiptype({ schema, form: fromTanStack(form) });
```

```tsx [useState]
import { fromState } from 'react-native-skiptype';

const [values, setValues] = useState<Visit>(initial);
const skiptype = useSkiptype({ schema, form: fromState(values, setValues) });
```

:::

Creating the adapter on every render is fine. [Form libraries](/examples/form-libraries) has a complete screen for each.

## Your schema

Zod 4.2 or newer and ArkType work as they are, through [Standard Schema](https://standardschema.dev). You can also pass a JSON Schema, or a list of fields:

```tsx
const schema = [
  { path: 'customer', type: 'string', label: 'Customer', required: true },
  { path: 'hours', type: 'number', label: 'Hours', maximum: 24 },
] as const;
```

### What can be filled

| Schema                               | Field type          | Written to the form        |
| ------------------------------------ | ------------------- | -------------------------- |
| `z.string()`                         | `string`            | `string`                   |
| `z.number()`, `z.int()`              | `number`, `integer` | `number`                   |
| `z.boolean()`                        | `boolean`           | `boolean`                  |
| `z.enum([...])`, a union of literals | `enum`              | the option                 |
| `z.iso.date()`                       | `date`              | `'2026-03-04'`             |
| `z.date()`                           | `date`              | a `Date` at local midnight |
| `z.iso.time()`                       | `time`              | `'14:30'`                  |
| `z.iso.datetime()`                   | `datetime`          | ISO text                   |
| `z.array(z.string())`                | `string[]`          | `string[]`                 |
| `z.array(z.enum([...]))`             | `enum[]`            | `string[]`                 |

::: tip Leave unanswered fields out
`false` and `0` count as answers, so a new value counts as replacing one. With a [review](/guide/customize#check-before-filling), it's flagged and starts unticked. Start with `undefined` or `null`. Empty text and empty lists are fine.
:::

Nested objects work, and get paths such as `customer.name`. `optional`, `nullable` and `default` are fine.

Anything else, such as a list of objects, is skipped, with a warning during development. Set the field to `false` to hide the warning.

## Help the engine

Labels and hints matter more than anything else for accuracy. Put them in the schema:

```ts
serialNumber: z.string().describe('8 digits under the barcode'),
```

Or pass them to the hook, which also lets you rename options and leave fields out:

```tsx
useSkiptype({
  schema,
  form,
  fields: {
    work: { label: 'Work done', optionLabels: { flue_check: 'Flue check' } },
    serialNumber: { hint: '8 digits under the barcode' },
    internalId: false, // the engine never sees this one
  },
  instructions: 'A heating engineer describes a visit. Pressure is in bar.',
});
```

Labels default to the field's name, so `serialNumber` becomes "Serial number".
