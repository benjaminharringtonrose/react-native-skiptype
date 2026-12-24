---
name: update-visuals
description: Retake the screenshots and hero image used by the README and docs. Use after changing the bar, sheet, rows, theme or example app, or when an image looks out of date.
---

# Update the visuals

Screenshots are of the real example app, with scripted speech so that they come out the same each
time. Copy `scripted-speech.ts` from this folder over `example/src/speech.ts` first, and run
`git checkout example/src/speech.ts` when you're done.

1. `npm run build`, then in `example`: `npx expo prebuild --platform ios` and a Release build for a
   simulator. Use one you created, not one that is already in use.
2. Fix the clock: `xcrun simctl status_bar <id> override --time 9:41 --batteryLevel 100`.
3. Go through a round and capture each step with `xcrun simctl io <id> screenshot`:
   `listening` and `filled` with "Fill at once", then `review` and `dark` with "Check first"
   (`xcrun simctl ui <id> appearance dark`).
   For `bar-floating` and `bar-glass`, open "Book a table" and crop to the bar and what's behind it.
   Glass needs iOS 26 and something colorful under it.
4. Resize to 603 pixels wide (`sips --resampleWidth 603`) into `docs/public/shots/`,
   and the bars to 786.
5. `node scripts/hero.mjs` draws the hero, in light and dark. It needs Google Chrome, not the
   screenshots. Keep it to one sentence and its answers: no slogans, no phones.
   The docs' home page has its own, `docs/.vitepress/theme/Hero.vue`, with the same answers.
6. `node scripts/icons.mjs` draws the app icons and the site's logo. Only run it if the icon changes.
7. Look at every image before committing. Check for banners, a keyboard, or cut-off text.
