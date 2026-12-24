# Performance

People notice two delays: how long until the first answer, and whether the screen stutters.

## A faster first answer

**Stream.** Pass `fetch` from `expo/fetch` to `createRemoteEngine`. Answers then appear one at a time.

**Work during pauses.** On-device engines start each time someone pauses, so the result can be ready when they stop talking. If nothing changed after the last pause, there is nothing left to wait for.

This is off for remote engines, because every pause can cost a request. To turn it on:

```tsx
createRemoteEngine({ url, fetch, speculative: true });
```

**Warm up.** Models load and connections open as soon as someone starts talking. This happens by itself.

**Send less.** Leave out fields nobody would say aloud, with `fields: { internalId: false }`.

## No stutter

- `useSkiptype` never renders your screen. Only components that show live data update.
- The microphone level skips React entirely and drives a native animation.
- When one answer changes, only its row renders.

## Measure it

```tsx
useSkiptype({
  schema,
  form,
  onExtract: ({ engine, duration, wait, suggestions }) => {
    analytics.track('skiptype', { engine, duration, wait, suggestions });
  },
});
```

`wait` is how long the person waited after they finished. `duration` is how long the engine ran. Neither contains what they said.

## Our own budget

Every change runs these in CI, on a form with 40 fields. They fail the build if they go over. The times are from a laptop, and phones are slower.

<!--@include: ./.bench.md-->

The size limits, compressed and without React, are enforced too:

| Import                             | Limit |
| ---------------------------------- | ----- |
| Hook, components and remote engine | 11.75 kB |
| Core without UI                    | 7.25 kB  |
| Everything                         | 15.25 kB |
