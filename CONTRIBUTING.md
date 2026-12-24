# Contributing

```bash
npm install
npm run check
```

`npm run check` runs everything CI does for the library: lint, build, types, tests, bundle size and
package checks.

| Folder                           | What is in it                          |
| -------------------------------- | -------------------------------------- |
| `packages/react-native-skiptype` | The library                            |
| `example`                        | An Expo app with a sign-up form        |
| `docs`                           | The documentation site                 |

## Running the example

```bash
npm run build
npm run ios -w skiptype-example -- --device      # or: npm run android
npm run web -w skiptype-example                  # in Chrome, Edge or Safari
```

It uses a real microphone, so run it on a phone. Expo Go has no speech recognition, and it often
fails in simulators too. To use Claude, see the top of [`example/server.ts`](example/server.ts).

## Making a change

1. Add a test that fails without your change.
2. Update the docs if behavior changed.
3. Run `npm run changeset` if users will notice the change. Describe it for them, not for us.

`npm run eval -w react-native-skiptype` measures accuracy. Run it with an API key when you touch the
prompt.

`npm run bench` compares hot paths with their time budgets. Please run it when you touch `src/core`.

## Releasing

Merging a change that has a changeset to `main` opens a "Version packages" pull request. Merging that
one publishes to npm, and creates the GitHub release.

GitHub holds the checks on that pull request, because a workflow opened it. Press **Approve workflows
to run** on it first.

This relies on three settings:

- On npm, the package trusts this repository's `release.yml`, and allows it to `npm publish`.
- In the repository settings, under Actions, workflows may create pull requests.
- The repository variable `NPM_RELEASE` is `true`. Set it to anything else to stop releases.

To stop making candidates, run `npx changeset pre exit` and merge the result.
