# Security

Please report vulnerabilities privately through
[GitHub security advisories](https://github.com/benjaminharringtonrose/react-native-skiptype/security/advisories/new),
not in public issues. Fixes go into the latest release.

Good to know when using the library:

- Never ship a model API key in an app. Use `createRemoteEngine` with your own server.
- `createSkiptypeHandler` requires `authorize`. Pair it with rate limiting.
- Text and photos can contain instructions aimed at the model. Skiptype only accepts values for
  fields in your schema and shows them for review, but treat them as user input all the same.
