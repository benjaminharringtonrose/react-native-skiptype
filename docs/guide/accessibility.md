# Accessibility

Voice and photo input help many people who find typing hard. The components are built to work for everyone else too.

- **Screen readers.** Every control has a label and a role. A row reads out its label, value and warnings together. When the sheet is ready, it's announced.
- **No talking over you.** Live words aren't announced while the microphone is open.
- **Never by color alone.** Every flag has text, and ticked boxes have a tick.
- **Reduced motion.** The sheet stops sliding when the system asks for less motion.
- **Contrast.** Text in the default themes is chosen to meet WCAG AA. If you change colors, check yours.
- **Text size.** Text follows the system setting, and rows grow with it.

## Always leave another way

Some people can't speak, and some places are too loud or too quiet for it. Skiptype adds to your form and never replaces it, so typing always works.

You can also offer a text box that uses the same engine:

```tsx
<TextInput onSubmitEditing={(event) => skiptype.addText(event.nativeEvent.text)} />;
```

If you find something that doesn't work with your setup, please [open an issue](https://github.com/benjaminharringtonrose/react-native-skiptype/issues).
