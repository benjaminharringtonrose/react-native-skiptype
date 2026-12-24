# Web

Skiptype runs in browsers through [React Native for Web](https://necolas.github.io/react-native-web/). The same screen works without changes. [Try it here](/try).

```sh
npx expo install react-dom react-native-web @expo/metro-runtime
npx expo start --web
```

## Speech

`expoVoice()` uses the browser's own recognizer.

| Browser      | Speech | Where audio goes          |
| ------------ | ------ | ------------------------- |
| Chrome, Edge | Yes    | Google or Microsoft       |
| Safari       | Yes    | Apple, or stays on device |
| Firefox      | No     |                           |

Without a recognizer, listening ends with the error `voice-unavailable`, and the bar says so. People can still type.

A few things differ from a phone:

- The page must use `https`, or `localhost`.
- `onDevice: true` always fails, because a browser can't promise to keep audio on the device.
- Without a `locale`, the browser's language is used.
- There is no loudness, so the ring around the microphone stays still.
- The words to expect are ignored, so unusual names are recognized less well.
- Chrome writes no punctuation.
- Listening stops when someone switches to another tab.

## Engines

- `createRemoteEngine` works, and streams with the browser's own `fetch`. If your server is on another domain, add the CORS headers for your site yourself. The handler doesn't.
- `createOnDeviceEngine` uses the model built into Chrome on some computers. Elsewhere it reports that it isn't available, so put another engine after it.
- `createKeywordEngine` works everywhere.
