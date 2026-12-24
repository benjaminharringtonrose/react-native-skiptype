# Forms and schemas

## Your form library

Skiptype needs two things from a form: `getValues()` and `setValue(path, value)`.

::: code-group

```tsx [React Hook Form]
const form = useForm<Profile>();
const skiptype = useSkiptype({ schema, form });
```

```tsx [Formik]
import { fromFormik } from 'react-native-skiptype';

const formik = useFormik<Profile>({ initialValues, onSubmit });
const skiptype = useSkiptype({ schema, form: fromFormik(formik) });
```

```tsx [TanStack Form]
import { fromTanStack } from 'react-native-skiptype';

const form = useForm({ defaultValues });
const skiptype = useSkiptype({ schema, form: fromTanStack(form) });
```

```tsx [useState]
import { fromState } from 'react-native-skiptype';

const [values, setValues] = useState<Profile>(initial);
const skiptype = useSkiptype({ schema, form: fromState(values, setValues) });
```

:::

Creating the adapter on every render is fine. [Form libraries](/examples/form-libraries) has a complete screen for each.

## Your schema

Zod 4.2 or newer and ArkType work as they are, through [Standard Schema](https://standardschema.dev). You can also pass a JSON Schema, or a list of fields:

```tsx
const schema = [
  { path: 'name', type: 'string', label: 'Name', required: true },
  { path: 'age', type: 'integer', label: 'Age', minimum: 18 },
] as const;
```

### What can be filled

| Schema                               | Field type          | Written to the form        |
| ------------------------------------ | ------------------- | -------------------------- |
| `z.string()`                         | `string`            | `string`                   |
| `z.email()`, `z.url()`               | `string`            | `'https://example.com'`    |
| `z.number()`, `z.int()`              | `number`, `integer` | `number`                   |
| `z.literal([1, 2, 3])`               | `integer`           | `number`                   |
| `z.boolean()`, `z.literal(true)`     | `boolean`           | `boolean`                  |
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

Nested objects work, and get paths such as `address.city`. `optional`, `nullable`, `default` and `z.email().or(z.literal(''))` are fine.

Anything else, such as a list of objects, is skipped, with a warning during development. Set the field to `false` to hide the warning.

### Typing while speaking

If someone fills a field by hand while they're speaking, their typing wins. The bar says that the field wasn't filled. With a review, the answer is there but starts unticked.

### Changing a list

"Add food" and "take off the ham" change what's in a list, and "music and travel" replaces it. Emptying a list completely has to be done by hand.

## Help the engine

Labels and hints matter more than anything else for accuracy. Put them in the schema:

```ts
memberId: z.string().describe('8 digits on the front of the card'),
```

Or pass them to the hook, which also lets you rename options and leave fields out:

```tsx
useSkiptype({
  schema,
  form,
  fields: {
    interests: { label: 'Interests', optionLabels: { live_events: 'Live events' } },
    memberId: { hint: '8 digits on the front of the card' },
    internalId: false, // the engine never sees this one
  },
  instructions: 'Someone is signing up and describes themselves.',
});
```

Labels default to the field's name, so `firstName` becomes "First name". When two fields would have the same label, such as `home.city` and `work.city`, they become "Home city" and "Work city".

## Leaving a field empty

People can say "Notes, let's leave it empty" or "skip the phone number". The field is left alone. Every engine is told this, and Skiptype also drops an English answer that only says to leave something empty.

"I don't know" and "I'd rather not say" leave a field alone too, unless that's one of its options.

This doesn't clear a field that already has a value. Undo does, or people can clear it by hand.

## Names and email addresses

Many people have their name in their email address, and recognizers often write the address as separate words. Skiptype puts it back together before any engine reads it:

| Heard | Read as |
| --- | --- |
| my email is ann lee morris@example.com | my email is annleemorris@example.com |
| my email is ann dot lee at example dot com | my email is ann.lee@example.com |

So the email field gets a valid address, and the name fields only get a name that was said as one.

This needs a few English words before the address, such as "my email is" or "email me at". Without them, or when it isn't clear where the address starts, the words stay as they were and the engine decides.

Websites work the same way: "example dot com" fills a `z.url()` field with `https://example.com`.

## Passwords and card numbers

Nobody should say these out loud, so fields named like one of them are skipped, and engines never see them or what they hold:

- passwords, passcodes, PINs, recovery phrases and one-time codes
- card numbers, expiry dates and security codes
- bank account, routing and sort code numbers, and IBANs
- social security and national insurance numbers
- API keys

Skiptype goes by the field's name and title, so check that yours are recognized. A warning during development names each skipped field, except for passwords. Set the field to `false` to hide it. To fill one anyway, give it an entry:

```tsx
fields: {
  accountNumber: {}, // a customer number, not a bank account
}
```

A [list of fields](#your-schema) you write yourself is used as it is. Other private fields, such as a passport number or a diagnosis, are not skipped. Set those to `false` if they should be typed.
