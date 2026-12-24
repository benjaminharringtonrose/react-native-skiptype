![react-native-skiptype: say it or show it, and the form fills itself in. A phone shows answers to check, each with the words it came from.](.github/hero.png)

# react-native-skiptype

[![npm](https://img.shields.io/npm/v/react-native-skiptype)](https://www.npmjs.com/package/react-native-skiptype)
[![CI](https://github.com/benjaminharringtonrose/react-native-skiptype/actions/workflows/ci.yml/badge.svg)](https://github.com/benjaminharringtonrose/react-native-skiptype/actions/workflows/ci.yml)

Fill the React Native form you already have by voice or photo. Every answer shows where it came from, and nothing is written until it's checked.

```sh
npx expo install react-native-skiptype
```

```tsx
const form = useForm<Visit>();
const skiptype = useSkiptype({ schema, form, engine, voice, photos });

<Skiptype controller={skiptype} />;
```

**[Quick start](https://benjaminharringtonrose.github.io/react-native-skiptype/guide/quick-start)** · **[Try it in your browser](https://benjaminharringtonrose.github.io/react-native-skiptype/try)** · **[Documentation](https://benjaminharringtonrose.github.io/react-native-skiptype/)** · [Example app](example) · [Contributing](CONTRIBUTING.md)

MIT licensed.
