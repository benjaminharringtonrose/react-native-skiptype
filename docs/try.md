# Try it

<script setup>
import { withBase } from 'vitepress';
</script>

This is the [example app](https://github.com/benjaminharringtonrose/react-native-skiptype/tree/main/example), running in your browser with your own microphone. Tap the microphone, allow access, and say something like:

> First name is Maria, last name is Lopez, age 34, city is Austin, I like music and travel, and send me the newsletter

Tap stop, and the form fills in.

<iframe class="try" :src="withBase('/app/index.html')" title="The example app" allow="microphone"></iframe>

[Open it on its own page](/app/index.html){target="_blank" rel="noopener"} if the microphone doesn't work here.

- **Use Chrome, Edge or Safari.** Firefox has no speech recognition.
- **Your browser recognizes the speech.** Chrome sends the audio to Google to do that, and Safari may send it to Apple.
- **Say the name of the field.** Most browsers have no language model of their own, so [simple rules](/guide/engines#keyword-rules) find the answers. A real app would use the phone's model or [your server](/guide/server), which handle the way people really talk.
- **Look inside.** The menu has a page on how it all works, including what happened to the last thing you said.
