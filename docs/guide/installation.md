# Installation

## Requirements

|              | Version                                                           |
| ------------ | ----------------------------------------------------------------- |
| React Native | 0.81 or newer                                                     |
| React        | 19 or newer                                                       |
| Schema       | Zod 4.2 or newer, ArkType, plain JSON Schema, or a list of fields |

## With Expo

```sh
npx expo install react-native-skiptype
```

Then add only what you use. All of these are optional.

| For                   | Install                                          | Import from                       |
| --------------------- | ------------------------------------------------ | --------------------------------- |
| Voice                 | `expo-speech-recognition`                        | `react-native-skiptype/expo`      |
| Photos                | `expo-image-picker` and `expo-image-manipulator` | `react-native-skiptype/expo`      |
| The phone's own model | `expo-ai` and `expo-build-properties`            | `react-native-skiptype/on-device` |

::: warning Both, or neither
`react-native-skiptype/expo` imports the voice and photo modules together, so install all three even if you only use one of them.
:::

### Config plugin

Add the plugin once. It configures whichever modules are installed.

```json
{
  "expo": {
    "plugins": [
      [
        "react-native-skiptype",
        {
          "microphonePermission": "Speak to fill in your report.",
          "speechRecognitionPermission": "Turns what you say into answers.",
          "cameraPermission": "Photograph a label to fill in its details.",
          "photosPermission": "Choose a photo to fill in its details."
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
| `cameraPermission`            | Shown by iOS when it asks for the camera                                 |
| `photosPermission`            | Shown by iOS when it asks for photos                                     |
| `onDevice`                    | Raises Android's build settings to what `expo-ai` needs. Default `false` |

Remove `expo-speech-recognition` and `expo-image-picker` from your `plugins` list if they are only there for Skiptype. If the picker's entry has `"microphonePermission": false`, Android blocks the microphone for the whole app and speech stops working.

After changing plugins, make a new development build.

### Expo Go

The hook, the components and the engines on `react-native-skiptype` all run in Expo Go. Speech recognition doesn't, because Expo Go doesn't include it. Use a [mock microphone](/guide/testing#a-demo-mode) there, or a development build.

## Without Expo

The main package has no native code, so it works in any React Native app.

```sh
npm install react-native-skiptype
```

For voice and photos, either [install Expo modules](https://docs.expo.dev/bare/installing-expo-modules/) in your app, or write a small adapter for the library you already use. See [Voice](/guide/voice#bring-your-own-recognizer) and [Photos](/guide/photos#bring-your-own-camera).
