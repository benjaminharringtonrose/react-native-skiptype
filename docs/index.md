---
layout: home
hero:
  name: react-native-skiptype
  text: Fill forms by voice
  tagline: Add voice input to the React Native form you already have. It fills in at once, or after a check if you want one.
  image:
    src: /shots/filled.png
    alt: The example app after speaking. The form is filled in, with an undo button below it.
  actions:
    - { theme: brand, text: Quick start, link: /guide/quick-start }
    - { theme: alt, text: Try it here, link: /try }
features:
  - title: Your form stays as it is
    details: Pass the schema and form you already have. Works with React Hook Form, Formik, TanStack Form or plain state.
  - title: Checking is up to you
    details: Answers fill in at once, and undo is one tap. For forms that need more care, one option lets people check them first.
  - title: Any model, or none
    details: Use the phone's own model, your server, or plain rules that need no model. Combine them in one line.
  - title: Fast by design
    details: Answers stream in one by one. On-device engines work during pauses, so results can be ready when talking stops.
---

## The whole integration

```tsx
const form = useForm<Profile>();
const skiptype = useSkiptype({ schema: profileSchema, form, engine, voice });

return (
  <>
    <YourExistingForm form={form} />
    <Skiptype controller={skiptype} />
  </>
);
```

Speak, and the form fills in. To let people check the answers first, add `review: true`.

[Set it up in five minutes](/guide/quick-start), copy [a complete example](/examples/), or read [how it works](/guide/how-it-works).
