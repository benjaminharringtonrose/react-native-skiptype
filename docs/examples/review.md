# Check before filling

By default, the form fills in as soon as someone stops talking. Here are both versions of the same screen.

## Without a check

This is the default, and the same file as in the [quick start](/guide/quick-start).

<<< ../snippets/quick-start.tsx{19}

<Shots :shots="[
  { src: '/shots/listening.png', alt: 'Speaking into the form', caption: 'Speak.' },
  { src: '/shots/filled.png', alt: 'The form, filled in, with an undo button', caption: 'It’s filled in.' },
]" />

Values that were never said, or that your schema refuses, are left out. The bar names them, as in "Not filled: Minutes".

## With a check

Add `review: true`. Nothing reaches the form until the person taps **Fill**.

<<< ../snippets/review-screen.tsx{19-25}

<Shots :shots="[
  { src: '/shots/listening.png', alt: 'Speaking into the form', caption: 'Speak.' },
  { src: '/shots/review.png', alt: 'The review sheet with eight answers', caption: 'Check, edit or untick.' },
  { src: '/shots/filled.png', alt: 'The form, filled in, with an undo button', caption: 'Then fill it.' },
]" />

Anything doubtful starts unticked, with the reason beside it.

## Only when something is doubtful

```tsx
useSkiptype({ schema, form, review: 'flagged' });
```

This fills the form at once when every answer is clear, and opens the sheet when one isn't.

## Which to choose

| Use                | When                                                                      |
| ------------------ | ------------------------------------------------------------------------- |
| No check           | People see the form fill in, and a wrong value is easy to spot and fix    |
| `review: true`     | A wrong value could do harm, or the fields are off screen                 |
| `review: 'flagged'` | You want speed most of the time, and a second look when it matters       |
