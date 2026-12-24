# Installation

## Requirements

|              | Version                                                           |
| ------------ | ----------------------------------------------------------------- |
| React Native | 0.87 or newer                                                     |
| Expo         | 58 or newer, if you use it                                        |
| React        | 19.2.3 or newer                                                   |
| Schema       | Zod 4.2 or newer, ArkType, plain JSON Schema, or a list of fields |

## With Expo

```sh
npx expo install react-native-skiptype
```

Then add only what you use. Both are optional.

| For                   | Install                                          | Import from                       |
| --------------------- | ------------------------------------------------ | --------------------------------- |
| Voice                 | `expo-speech-recognition`                        | `react-native-skiptype/expo`      |
| The phone's own model | `expo-ai` and `expo-build-properties`            | `react-native-skiptype/on-device` |

### Config plugin

Add the plugin once. It sets up microphone and speech permissions, if `expo-speech-recognition` is installed.

```json
{
  "expo": {
    "plugins": [
      [
        "react-native-skiptype",
        {
          "microphonePermission": "Speak to fill in your report.",
          "speechRecognitionPermission": "Turns what you say into answers."
        }
      ]
    ]
  }
}
```

| Option                        | Meaning                                                                  |
| ----------------------------- | ------------------------------------------------------------------------ |
| `microphonePermission`        | Shown by iOS when it asks for the microphone                             |
| `speechRecognitionPermission` | Shown by iOS when it asks for speech recognition                         |
| `onDevice`                    | Raises Android's build settings to what `expo-ai` needs. Default `false` |

`expo install` may also add `expo-speech-recognition` to your `plugins`. It can stay, or you can remove it.

::: warning If your app also uses expo-image-picker
Don't set `"microphonePermission": false` on it. That blocks the microphone for the whole app on Android, and speech stops working.
:::

After changing plugins, make a new development build.

### Expo Go

Expo Go isn't supported, because it doesn't include speech recognition. Use a development build.

## Without Expo

The main package has no native code, so it works in any React Native app.

```sh
npm install react-native-skiptype
```

For voice, either [install Expo modules](https://docs.expo.dev/bare/installing-expo-modules/) in your app, or write a small adapter for the library you already use. See [Voice](/guide/voice#bring-your-own-recognizer).
