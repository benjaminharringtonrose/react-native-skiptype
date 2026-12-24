<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/benjaminharringtonrose/react-native-skiptype/main/.github/hero-dark.png">
  <img src="https://raw.githubusercontent.com/benjaminharringtonrose/react-native-skiptype/main/.github/hero-light.png" alt="A sound wave. Parts of it become the answers in a form. Name: Maria Lopez. Age: 34. Newsletter: Yes.">
</picture>

# react-native-skiptype

[![npm](https://img.shields.io/npm/v/react-native-skiptype)](https://www.npmjs.com/package/react-native-skiptype)
[![CI](https://github.com/benjaminharringtonrose/react-native-skiptype/actions/workflows/ci.yml/badge.svg)](https://github.com/benjaminharringtonrose/react-native-skiptype/actions/workflows/ci.yml)

Fill the React Native form you already have by voice. Answers go straight in, with one tap to undo. Add `review: true` if people should check them first.

```sh
npx expo install react-native-skiptype
```

```tsx
const form = useForm<Profile>();
const skiptype = useSkiptype({ schema, form, engine, voice });

<Skiptype controller={skiptype} />;
```

**[Quick start](https://benjaminharringtonrose.github.io/react-native-skiptype/guide/quick-start)** · **[Documentation](https://benjaminharringtonrose.github.io/react-native-skiptype/)** · [Example app](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example) · [Contributing](https://github.com/benjaminharringtonrose/react-native-skiptype/blob/main/CONTRIBUTING.md)

This is a release candidate. Please [report anything that breaks](https://github.com/benjaminharringtonrose/react-native-skiptype/issues).

MIT licensed.
