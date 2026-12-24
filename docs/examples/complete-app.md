# A complete app

A sign-up form with validation, saving, a real model and a fallback. It uses Expo and React Hook Form.

Say "My name is Maria Lopez, age 34, I like music and live events, send me the newsletter, and start tomorrow", then save.

## 1. Install and configure

```sh
npx expo install react-native-skiptype expo-speech-recognition zod react-hook-form @hookform/resolvers
```

```json
{
  "expo": {
    "plugins": [
      [
        "react-native-skiptype",
        {
          "microphonePermission": "Speak to fill in your profile.",
          "speechRecognitionPermission": "Turns what you say into answers."
        }
      ]
    ]
  }
}
```

Make a development build with `npx expo run:ios` or `npx expo run:android`.

## 2. Describe the form

One schema validates the form and tells Skiptype what to listen for.

<<< ../snippets/schema.ts

::: tip Leave unanswered fields out
`false` and `0` count as answers. Leave the value `undefined` until someone answers. Otherwise required fields look answered when they aren't, and a [check](/examples/review) treats "send me the newsletter" as replacing an answer.
:::

## 3. Choose the engine

This one asks your server first. If that fails, plain rules still catch simple phrases. The [server example](/examples/server) has the other half.

<<< ../snippets/engine.ts

`./session` is your own sign-in code. It returns the token your server checks.

## 4. Set it up once

Every form below the provider uses the same engine, voice, language and look.

<<< ../snippets/app.tsx

## 5. Build the screen

Everything except the highlighted lines is an ordinary React Hook Form screen.

<<< ../snippets/profile-screen.tsx{4,15-20,89}

## 6. The inputs

Nothing here knows about Skiptype. Use your own components instead if you have them.

<<< ../snippets/fields.tsx

## What happens when someone speaks

1. **They tap the microphone.** The phone asks for permission the first time.
2. **Words appear while they talk.** They tap stop when they're done.
3. **The form fills in.** The bar says how many fields were filled, and names any it left out. Values go through `form.setValue`, so errors clear and the form becomes dirty, as if they had typed.
4. **They can undo,** speak again to add or correct something, or edit by hand.

To let people check the answers before step 3, add `review: true` to `useSkiptype`. See [Check before filling](/examples/review).

Next, [test this screen](/examples/testing).
