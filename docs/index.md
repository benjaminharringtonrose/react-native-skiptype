---
layout: home
hero:
  name: react-native-skiptype
  text: Fill forms by voice
  tagline: Add voice input to the React Native form you already have. People check every answer before it is written.
  image:
    src: /shots/review.png
    alt: The review sheet in the example app. Each answer has the words it came from marked below it.
  actions:
    - { theme: brand, text: Quick start, link: /guide/quick-start }
    - { theme: alt, text: Try it here, link: /try }
features:
  - title: Your form stays as it is
    details: Pass the schema and form you already have. Works with React Hook Form, Formik, TanStack Form or plain state.
  - title: Every answer shows its source
    details: The exact words sit under each value. If the words were never said, the value is flagged and left out.
  - title: Any model, or none
    details: Use the phone's own model, your server, or plain rules that need no model. Combine them in one line.
  - title: Fast by design
    details: Answers stream in one by one. On-device engines work during pauses, so results can be ready when talking stops.
---

## The whole integration

```tsx
const form = useForm<Visit>();
const skiptype = useSkiptype({ schema: visitSchema, form, engine, voice });

return (
  <>
    <YourExistingForm form={form} />
    <Skiptype controller={skiptype} />
  </>
);
```

[Set it up in five minutes](/guide/quick-start), copy [a complete example](/examples/), or read [how it works](/guide/how-it-works).
