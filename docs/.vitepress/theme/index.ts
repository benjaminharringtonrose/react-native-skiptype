import type { Theme } from 'vitepress';
import DefaultTheme from 'vitepress/theme';
import { h } from 'vue';
import Flow from './Flow.vue';
import Hero from './Hero.vue';
import Shots from './Shots.vue';
import './style.css';

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, { 'home-hero-image': () => h(Hero) }),
  enhanceApp({ app }) {
    app.component('Flow', Flow);
    app.component('Shots', Shots);
  },
} satisfies Theme;
