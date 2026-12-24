# Troubleshooting

## "Cannot find native module 'ExpoSpeechRecognition'"

You're running in Expo Go, or your build is older than the install. Speech recognition needs a development build: `npx expo run:ios` or `npx expo run:android`.

## Speech does nothing on Android

Check that no plugin blocks the microphone. If your app uses `expo-image-picker`, `"microphonePermission": false` in its plugin options blocks the microphone for the whole app. Remove it, and build again.

Some Android phones and most emulators have no speech service. Install or update the Google app.

## The simulator hears nothing

Choose your microphone under **I/O → Audio Input** in the Simulator menu. Some simulators also ship with a speech model that iOS can't load, and then every attempt ends in "Couldn't hear you". Test speech on a phone.

## All the answers arrive at once

React Native's `fetch` can't stream. Pass the one from Expo:

```tsx
import { fetch } from 'expo/fetch';
createRemoteEngine({ url, fetch });
```

If you already do, a proxy or host may be holding the response back.

## A field never fills

1. Look for a warning in the console. Lists of objects and a few other types [can't be filled](/guide/forms#what-can-be-filled).
2. Run `console.log(skiptype.getFields())` to see what the engine is told.
3. Add a [label or hint](/guide/forms#help-the-engine). This is the most common fix.

## A correct value is flagged "You didn't say this"

The engine changed the words when it quoted them. With your own engine, make sure `quote` is copied exactly and not cleaned up.

## Errors

Every error has a `code`. `onError` receives them, and `state.error` holds the latest.

| Code                 | Meaning                                                                       |
| -------------------- | ----------------------------------------------------------------------------- |
| `permission-denied`  | Microphone or speech access was refused. Only Settings can change it. |
| `voice-unavailable`  | There is no speech recognizer, as in Firefox, or the browser can't meet `onDevice` |
| `voice-failed`       | The recognizer stopped with an error                                          |
| `voice-unheard`      | The browser opened the microphone but [heard nothing](/guide/web#safari-on-iphone-and-ipad) |
| `engine-unavailable` | No engine can run on this device                                              |
| `engine-failed`      | The model or the connection failed                                            |
| `bad-response`       | The reply was cut off or malformed                                            |
| `timeout`            | No answer within `timeout`, 30 seconds by default                             |
| `not-configured`     | An engine or voice source is missing                                                |
