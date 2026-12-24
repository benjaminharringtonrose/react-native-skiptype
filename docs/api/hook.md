# useSkiptype and controller

```ts
function useSkiptype(options: SkiptypeOptions): SkiptypeController;
```

Connects a form. The controller stays the same object and never causes a render.

## Options

| Option            | Type                      | Default                |                                                                 |
| ----------------- | ------------------------- | ---------------------- | --------------------------------------------------------------- |
| `schema`          | `SchemaInput`             | required               | Zod, ArkType, JSON Schema or a list of fields                   |
| `form`            | `FormAdapter`             | required               | `useForm()` from React Hook Form, or an [adapter](/guide/forms) |
| `engine`          | `Engine`                  | from the provider      | Turns inputs into values                                        |
| `voice`           | `VoiceSource`             | from the provider      | The microphone                                                  |
| `photos`          | `PhotoSource`             | from the provider      | The camera and photo library                                    |
| `fields`          | `FieldOverrides`          |                        | Labels, hints, or `false` to leave a field out                  |
| `instructions`    | `string`                  |                        | Guidance for the engine about this form                         |
| `locale`          | `string`                  | from the provider      | Language tag, such as `en-GB`                                   |
| `review`          | `'always' \| 'flagged'`   | `'always'`             | `flagged` fills at once when nothing is flagged                 |
| `include`         | `(suggestion) => boolean` | no flags               | Which suggestions start ticked                                  |
| `speculative`     | `boolean`                 | the engine's           | Extract during pauses                                           |
| `pause`           | `number`                  | `400`                  | How long a pause must last, in milliseconds                     |
| `timeout`         | `number`                  | `30000`                | Give up after this many milliseconds                            |
| `setValueOptions` | `unknown`                 | dirty, touch, validate | Passed to the form's `setValue`                                 |
| `onApply`         | `(values) => void`        |                        | After values are written                                        |
| `onError`         | `(error) => void`         |                        | On any failure                                                  |
| `onExtract`       | `(info) => void`          |                        | Timings of each extraction                                      |

## Controller

### Input

| Method                       |                                                       |
| ---------------------------- | ----------------------------------------------------- |
| `listen()`                   | Ask for permission if needed, and open the microphone |
| `stopListening()`            | Close it and extract                                  |
| `takePhoto()`, `pickPhoto()` | Open the camera or the photo library, then extract    |
| `addText(text)`              | Extract from typed text                               |
| `addPhoto(photo)`            | Extract from a photo you already have                 |
| `retry()`                    | Run the engine again on everything collected          |

### Review

| Method                     |                                                             |
| -------------------------- | ----------------------------------------------------------- |
| `include(path, included?)` | Tick or untick a suggestion                                 |
| `edit(path, value)`        | Correct a value. One that doesn't fit the field unticks it. |
| `apply()`                  | Write ticked suggestions to the form, and return them       |
| `undo()`                   | Put the old values back, except in fields edited since      |

### Control

| Method                |                                                           |
| --------------------- | --------------------------------------------------------- |
| `cancel()`            | Stop what is running, and keep what was found             |
| `reset()`             | Forget everything                                         |
| `getState()`          | The current [state](/api/types#skiptypestate)             |
| `subscribe(listener)` | Called on every change. Returns a function that stops it. |
| `onLevel(listener)`   | Microphone level from 0 to 1                              |
| `getFields()`         | The fields the engine is told about                       |
| `hasPhotos`           | Whether a photo source is set                             |

Methods don't use `this`, so you can pass them straight to `onPress`.

## useSkiptypeState

```ts
function useSkiptypeState<T>(
  controller: SkiptypeController,
  selector: (state: SkiptypeState) => T,
): T;
```

Reads part of the state, and renders again only when that part changes.

## useSuggestion

```ts
function useSuggestion(controller: SkiptypeController, path: string): Suggestion | undefined;
```

The suggestion for one field.

## createSkiptype

The same controller without React, from `react-native-skiptype/core`. Call `configure(options)` to change its options.
