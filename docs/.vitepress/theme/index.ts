import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import Demo from './Demo.vue';
import Flow from './Flow.vue';
import Shots from './Shots.vue';
import './style.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('Demo', Demo);
    app.component('Flow', Flow);
    app.component('Shots', Shots);
  },
} satisfies Theme;
