---
'react-native-skiptype': minor
---

Works in browsers. `expoVoice` uses the browser's recognizer and language, and reports the new
`voice-unavailable` error where there is none, as in Firefox. The keyword engine now copes with
speech that has no punctuation.
