# Testing a screen

These tests cover [the complete app](/examples/complete-app). They press real buttons, but the microphone and the model are stand-ins, so they are fast and give the same result every time.

```sh
npx expo install jest-expo jest @testing-library/react-native -- --save-dev
```

<<< ../snippets/profile-screen.test.tsx

They check the three things most likely to matter: that answers reach your save function, that an invented answer is left out, and that a refused microphone is explained.

`createMockEngine` returns exactly what you give it, so these tests say nothing about how good your model is. For that, see [Test your engine's accuracy](/guide/testing#test-your-engine-s-accuracy).
