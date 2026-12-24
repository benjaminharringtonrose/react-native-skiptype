<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/benjaminharringtonrose/react-native-skiptype/main/.github/hero-dark.png">
  <img src="https://raw.githubusercontent.com/benjaminharringtonrose/react-native-skiptype/main/.github/hero-light.png" alt="“Repair for Mrs Okafor, took two hours, safe to use” becomes Customer: Mrs Okafor, Hours: 2, Safe to use: Yes.">
</picture>

# react-native-skiptype

[![npm](https://img.shields.io/npm/v/react-native-skiptype)](https://www.npmjs.com/package/react-native-skiptype)
[![CI](https://github.com/benjaminharringtonrose/react-native-skiptype/actions/workflows/ci.yml/badge.svg)](https://github.com/benjaminharringtonrose/react-native-skiptype/actions/workflows/ci.yml)

Fill the React Native form you already have by voice. Answers go straight in, with one tap to undo. Add `review: true` if people should check them first.

```sh
npx expo install react-native-skiptype
```

```tsx
const form = useForm<Visit>();
const skiptype = useSkiptype({ schema, form, engine, voice });

<Skiptype controller={skiptype} />;
```

**[Quick start](https://benjaminharringtonrose.github.io/react-native-skiptype/guide/quick-start)** · **[Try it in your browser](https://benjaminharringtonrose.github.io/react-native-skiptype/try)** · **[Documentation](https://benjaminharringtonrose.github.io/react-native-skiptype/)** · [Example app](example) · [Contributing](CONTRIBUTING.md)

MIT licensed.
