# Examples

Most of these are whole files you can copy. The library's own checks compile them, and its tests run the screens and the server code, so they keep working as the library changes.

| I want to… | Example |
| --- | --- |
| Get something working now | [Quick start](/guide/quick-start) |
| See a complete screen, with validation and saving | [A complete app](/examples/complete-app) |
| Let people check the answers first | [Check before filling](/examples/review) |
| Use Formik, TanStack Form or `useState` | [Form libraries](/examples/form-libraries) |
| Check answers inside my form instead of in a sheet | [Review inside the form](/examples/custom-ui#review-inside-the-form) |
| Float the bar over the form | [Floating bar](/examples/custom-ui#floating-bar) |
| Make the bar see-through | [Glass bar](/examples/custom-ui#glass-bar) |
| Draw my own bar | [Your own bar](/examples/custom-ui#your-own-bar) |
| Hold a button to talk | [Hold to talk](/examples/custom-ui#hold-to-talk) |
| Change how each answer looks | [Your own rows](/examples/custom-ui#your-own-rows) |
| Fill a form that has several steps | [Several steps](/examples/custom-ui#several-steps) |
| Save as soon as the form is filled | [Save straight away](/examples/recipes#save-straight-away) |
| Translate everything | [Another language](/examples/recipes#another-language) |
| Keep everything on the phone | [Nothing leaves the phone](/examples/recipes#nothing-leaves-the-phone) |
| Set up a server, with sign-in and limits | [Server](/examples/server) |
| Use a model I host myself | [Your own model](/examples/server#your-own-model) |
| Test my screen | [Testing a screen](/examples/testing) |

## The example app

The [example app](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example) puts it all together. It uses a real microphone, so it needs a phone and a development build. Its menu has six forms, and each shows something different:

| Form | What to look at |
| --- | --- |
| [Create your profile](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/profile.tsx) | React Hook Form, with and without checking the answers first |
| [Book a table](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/table.tsx) | The smallest setup, with plain React state |
| [Order a pizza](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/pizza.tsx) | Adding to a list and taking from it, and an address inside the order |
| [Add an expense](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/expense.tsx) | Answers to check under each field, instead of in a sheet |
| [See a doctor](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/visit.tsx) | Asking for a check only when something looks off |
| [Apply for a job](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/job.tsx) | One form over three steps |
