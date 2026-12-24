# What it does

Forms on phones are slow. Someone standing next to a boiler with cold hands would rather say what they did than type it into ten fields.

Skiptype lets them. They speak, and your existing form fills in.

<Shots :shots="[
  { src: '/shots/listening.png', alt: 'The bar at the bottom of a form, showing live speech', caption: 'Say it. Answers are found while you talk.' },
  { src: '/shots/filled.png', alt: 'The form, filled in, with an undo button', caption: 'It’s filled in. Undo is one tap away.' },
]" />

## Checking is optional

By default, answers go straight into the form. If your form needs more care, turn on `review`, and people check the answers in a sheet before anything is written.

<Shots :shots="[
  { src: '/shots/review.png', alt: 'The review sheet with eight answers', caption: 'With review: true. Each answer shows the words behind it.' },
]" />

## What is never filled in

Language models sometimes make things up, and a wrong value that looks right is worse than an empty field. So Skiptype looks at each value itself, with or without a review:

| Question                                     | If not, without a review | If not, with a review                         |
| -------------------------------------------- | ------------------------ | --------------------------------------------- |
| Do the quoted words appear in what was said? | Left out                 | Unticked, marked **You didn't say this**      |
| Does your schema accept the value?           | Left out                 | Unticked, marked with your schema's message   |
| Was the engine sure?                         | Filled in                | Unticked, marked **Not sure**                 |
| Is the field still empty?                    | Replaced                 | Unticked, marked **Replaces your answer**     |

The bar names the fields it left out, so people know what to type. This can't catch everything: a model can still misread words that were really said. Use a review where a wrong answer would be hard to notice or costly.

## What you get

- **A hook and a component** that attach to the form you already have.
- **Voice input** through the phone's own speech recognizer, or one you bring.
- **Engines** for on-device models, your own server and plain rules, plus a small interface for anything else.
- **A server handler** with validation, limits and required authorization.
- **Headless parts** if you want to draw everything yourself.

It is written in TypeScript and has no native code or runtime dependencies of its own. Speech recognition and on-device models come from optional Expo modules.

## What it isn't

- It isn't a chatbot. There is no conversation, only a form getting filled in.
- It doesn't fill lists of objects, such as order lines. Those fields are [skipped](/guide/forms#what-can-be-filled).
- It only listens. There is no photo or document scanning.
