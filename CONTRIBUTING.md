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
| `example`                        | An Expo app with a boiler service form |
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

Merging to `main` opens a "Version packages" pull request. Merging that one publishes to npm.

This needs a one-time setup by a maintainer:

1. Publish the first version by hand, because npm can only trust a workflow for a package that exists:
   - Run `npx changeset pre enter rc`, so that versions are candidates such as `0.1.0-rc.0`.
   - Run `GITHUB_TOKEN=$(gh auth token) npm run version-packages`. The changelog needs the token.
   - Merge the result. Then, on `main`, run `npm run release` and `git push --follow-tags`.
2. On npm, open the package settings and add a trusted publisher: this repository, workflow
   `release.yml`.
3. In the GitHub repository settings, under Actions, allow workflows to create pull requests, and add
   a repository variable `NPM_RELEASE` with the value `true`.

To stop making candidates, run `npx changeset pre exit` and merge the result.
