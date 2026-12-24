# Try it

<script setup>
import { withBase } from 'vitepress';
</script>

This is the [example app](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example), running in your browser with your own microphone. Tap the microphone, allow access, and read out one of the sentences under "Try saying". Tap stop, and the form fills in.

The menu has six forms, and each shows something different:

| Form | What to look at |
| --- | --- |
| [Create your profile](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/profile.tsx) | React Hook Form, with and without checking the answers first |
| [Book a table](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/table.tsx) | The smallest setup, with plain React state |
| [Order a pizza](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/pizza.tsx) | Adding to a list and taking from it, and an address inside the order |
| [Add an expense](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/expense.tsx) | Answers to check under each field, instead of in a sheet |
| [See a doctor](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/visit.tsx) | Asking for a check only when something looks off |
| [Apply for a job](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example/src/examples/job.tsx) | One form over three steps |

<iframe class="try" :src="withBase('/app/index.html')" title="The example app" allow="microphone"></iframe>

[Open it on its own page](/app/index.html){target="_blank" rel="noopener"} if the microphone doesn't work here.

- **Use Chrome, Edge or Safari.** Firefox has no speech recognition.
- **On an iPhone or iPad, only the first recording may work.** Since iOS 27, [a bug in Safari](/guide/web#safari-on-iphone-and-ipad) can make it hear nothing after that. Wait a minute, or close the browser and open it again. Apps on the phone don't have this problem.
- **Your browser recognizes the speech.** Chrome sends the audio to Google to do that, and Safari may send it to Apple.
- **Say the name of the field.** Most browsers have no language model of their own, so [simple rules](/guide/engines#keyword-rules) find the answers. A real app would use the phone's model or [your server](/guide/server), which handle the way people really talk.
- **Look inside.** The menu has a page on how it all works, including what happened to the last thing you said.
