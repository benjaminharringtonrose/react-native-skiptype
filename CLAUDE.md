# react-native-skiptype

Fills an app's existing form from speech, and only speech. An engine proposes values, Skiptype
checks them, then they are written. With `review` on, a person checks them first. TypeScript only, no native code.

## Layout

| Path                                       | What                                                                                                                                                                                                                                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/react-native-skiptype/src/core/` | Everything without React. `controller.ts` is the state machine, `fields.ts` reads schemas, `reconcile.ts` turns engine output into flagged suggestions, `evidence.ts` traces quotes, `values.ts` converts, `prompt.ts` holds the prompt, reply schema and reply parser |
| `.../src/engines/`                         | Remote, fallback and keyword engines. The keyword rules are in `keyword.ts`, with `words`, `numbers`, `dates` and `answers` beside it. New sentences go in `test/spoken-forms.test.ts` first. `check.ts` drops answers from the phone's model that don't hold up, and `test/on-device-answers.test.ts` replays what a real iPhone answered                                                                                                                                                                                                                                   |
| `.../src/react/`, `.../src/ui/`            | Hooks, provider, bar, sheet, review rows                                                                                                                                                                                                                               |
| `.../src/expo.ts`, `on-device.ts`          | The only files that import Expo modules                                                                                                                                                                                                                                |
| `.../src/server.ts`, `server/anthropic.ts` | Handler for the developer's server. Web standards only                                                                                                                                                                                                                 |
| `.../app.plugin.js`                        | Expo config plugin: speech permissions and on-device build settings                                                                                                                                                                                                              |
| `.../test/`, `bench/`, `evals/`            | Tests, time budgets, accuracy against a real model                                                                                                                                                                                                                     |
| `example/`                                 | Expo app with a real microphone, for iOS, Android and web. Needs a development build, not Expo Go. The forms are in `src/examples/`, and `test/example-app.test.ts` checks that the sentences they suggest work. Its "How it works" page describes the internals, so update `src/how/` when they change                                                                                                                                                                                    |
| `docs/`                                    | VitePress site. Its "Try it" page shows the web version of `example/`, built by `npm run docs:build` |

Whole-file examples in the docs live in `docs/snippets/`. Pages include them, `npm run typecheck`
checks them, and `test/examples.test.tsx` runs them. Edit the file, not the page, and update the
highlighted line numbers where it is included.

## Commands

```sh
npm run check        # what CI runs: lint, build, types, tests, size, package
npm test             # tests only
npm run format       # fix lint and formatting
npm run bench        # hot paths against their budgets
npm run docs         # docs with live reload
npm run bundle -w skiptype-example
```

The example, docs and size check read `dist/`, so run `npm run build` after changing `src/`.

## Rules that are easy to break

- **Review is optional and off by default.** Examples show the default first, then the version with
  `review: true`. Never open the sheet when it's off.
- **Values nobody said, or that the schema refuses, are never written without a person agreeing.**
  With no review they are left out and the bar names them. Asynchronous schemas must finish first.
- **Drop, don't guess.** `coerce` returns `undefined` for a value that doesn't fit. It never
  rounds, clamps or picks the nearest option.
- **Never show half a value.** `parsePartialJson` only returns finished ones. A property test cuts
  replies at every position.
- **Replies are a flat list of entries**, not an object with a key per field. Providers limit
  optional keys, and some models write keys only in schema order and lose late ones.
  `buildOutputSchema` must stay free of `minimum`, `maximum` and `oneOf`, which Claude refuses.
- **`src/core` and `src/engines` never import React, React Native or Expo.** Servers
  run them.
- **`src/index.ts` never imports an optional module.** Apps that skip one must still load.
- **`useSkiptype` must not cause renders.** Live data goes through selectors, and `reconcile`
  returns the same object for a suggestion that hasn't changed.
- **Async work checks that it's still wanted** (`epoch`, `run === current`) before touching state.
- **Private fields are left out by default.** `SECRET` in `fields.ts` matches passwords, card and account
  numbers. Never put what someone said, or a model's reply, in an error: errors end up in logs.
- **API keys never go in an app,** including examples and docs. `authorize` stays required.
- **The phone's model invents answers.** `createOnDeviceEngine` runs the keyword rules first and passes
  the rest through `checkAnswers`. Never use its output directly, or stream it before the check.
- **`await` every `fc.assert`.** It's asynchronous, and passes silently without it.
- **Voice is the only input.** No photos, files or typed text. That was a deliberate choice.

## Style

Biome formats. Comments say why, not what. Text for users is plain and short, in sentence case.
Add a changeset (`npm run changeset`) when users will notice a change, and update the docs with it.
