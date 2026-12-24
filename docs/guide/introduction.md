# What it does

Forms on phones are slow. Someone standing next to a boiler with cold hands would rather say what they did than type it into ten fields.

Skiptype lets them. They speak, or photograph a label, and your existing form fills in.

<Shots :shots="[
  { src: '/shots/listening.png', alt: 'The bar at the bottom of a form, showing live speech', caption: 'Say it. Answers are found while you talk.' },
  { src: '/shots/review.png', alt: 'The review sheet with eight answers', caption: 'Check it. Each answer shows the words behind it.' },
  { src: '/shots/filled.png', alt: 'The form, filled in, with an undo button', caption: 'Fill it. Undo is one tap away.' },
]" />

## Why review matters

Language models are good at this job, but they sometimes make things up. In a form, a wrong value that looks right is worse than an empty field.

So Skiptype never trusts an engine. It checks each value three ways:

| Question                                     | If not                                 |
| -------------------------------------------- | -------------------------------------- |
| Do the quoted words appear in what was said? | Flagged as **You didn't say this**     |
| Does your schema accept the value?           | Flagged with your schema's own message |
| Is the field still empty?                    | Flagged as **Replaces your answer**    |

Flagged values start unticked. Nothing reaches your form until the person taps the button.

## What you get

- **A hook and a component** that attach to the form you already have.
- **Voice, camera, photos and text** as sources, together or alone.
- **Engines** for on-device models, your own server and plain rules, plus a small interface for anything else.
- **A server handler** with validation, limits and required authorization.
- **Headless parts** if you want to draw everything yourself.

It is written in TypeScript and has no native code or runtime dependencies of its own. Speech, camera and on-device models come from optional Expo modules.

## What it isn't

- It isn't a chatbot. There is no conversation, only a form getting filled in.
- It doesn't fill lists of objects, such as order lines. Those fields are [skipped](/guide/forms#what-can-be-filled).
- It can't check a photo the way it checks speech. It shows the photo next to the value instead.
