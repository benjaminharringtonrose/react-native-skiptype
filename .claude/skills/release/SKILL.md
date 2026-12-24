---
name: release
description: Prepare or troubleshoot a release of react-native-skiptype to npm. Use when asked to release, publish, cut a version, write a changeset, or work out why a release did not go out.
---

# Release

Releases run in GitHub Actions through Changesets. Never run `npm publish` or `npm run release`
yourself: publishing can't be undone, and a maintainer decides when.

1. `git log` since the last `v*` tag, and check each change users would notice has a file in
   `.changeset/`. Add missing ones: `patch` for fixes, `minor` for features and, before 1.0, for
   breaking changes. Write for app developers, and say what to change for a breaking one.
2. Run `npm run check` and `npm run docs:build`.
3. If the voice, photo or on-device code, or `app.plugin.js`, changed, ask for a check on a real
   phone. CI can't test a microphone or camera.
4. If the prompt or reply format changed, ask someone with an API key to run the evals.
5. Push. CI opens a "Version packages" pull request. Merging it publishes.

If nothing happens after a merge, check that the repository variable `NPM_RELEASE` is `true`, that
npm trusts `release.yml` for this package, and that Actions may create pull requests. The first
version has to be published by hand. CONTRIBUTING.md has the steps.
