import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import Flow from './Flow.vue';
import Shots from './Shots.vue';
import './style.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('Flow', Flow);
    app.component('Shots', Shots);
  },
} satisfies Theme;
