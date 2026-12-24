# How it works

<Flow />

## 1. Read the form

Skiptype turns your schema into a flat list of fields. Each has a path, a type, a label and maybe options or limits. That list tells the engine what to look for, and tells the speech recognizer which words to expect.

## 2. Collect inputs

Speech, typed text and photos are all inputs. They add up: someone can describe a visit, photograph a label, then correct one detail. Every run sees all of them, and later ones win.

## 3. Extract

An [engine](/guide/engines) turns inputs into values. For each one it returns the value, the exact words it came from, and whether it was guessing.

Engines can stream, so answers appear one at a time. A half-finished answer is never shown.

## 4. Check

Each value passes through the same steps, whatever engine it came from:

1. **Convert** it to the field's type. "1,250" becomes `1250`. A value that doesn't fit is dropped, never rounded or guessed.
2. **Trace** its quote back to the input, ignoring case and punctuation.
3. **Validate** the form as it would be with every answer filled in, using your schema.
4. **Compare** it with what the form holds now.

What fails is flagged:

| Flag         | Meaning                                  | Ticked at first |
| ------------ | ---------------------------------------- | --------------- |
| `ungrounded` | The quote isn't in what was said         | No              |
| `unsure`     | The engine said it was guessing          | No              |
| `invalid`    | Your schema refuses the value            | No              |
| `overwrites` | The field already has a different answer | No              |

You can [change which start ticked](/guide/customize#what-starts-ticked).

## 5. Review, fill, undo

The person ticks, edits and confirms. Then the values are written with your form's own `setValue`, so dirty state and validation work as usual.

Undo puts the old values back. It leaves alone any field that was edited by hand in the meantime.

## States

```text
idle → starting → listening → thinking → review → applied
                                  ↘ error (retry) ↗
```

`starting` covers the permission prompt and opening the microphone. Speech isn't captured yet, so the interface says so.
