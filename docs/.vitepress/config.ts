import { defineConfig } from 'vitepress';

const repo = 'https://github.com/benjaminharringtonrose/react-native-skiptype';
const site = 'https://benjaminharringtonrose.github.io/react-native-skiptype';
const description = 'Fill any React Native form by voice.';

export default defineConfig({
  title: 'react-native-skiptype',
  description,
  base: '/react-native-skiptype/',
  outDir: './dist',
  lang: 'en-US',
  cleanUrls: true,
  lastUpdated: true,
  sitemap: { hostname: `${site}/` },
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/react-native-skiptype/logo.svg' }],
    ['meta', { name: 'theme-color', content: '#0B6B4F' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:title', content: 'react-native-skiptype' }],
    ['meta', { property: 'og:description', content: description }],
    ['meta', { property: 'og:image', content: `${site}/hero.png` }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
  ],
  themeConfig: {
    logo: '/logo.svg',
    siteTitle: 'skiptype',
    nav: [
      { text: 'Guide', link: '/guide/introduction', activeMatch: '/guide/' },
      { text: 'Examples', link: '/examples/', activeMatch: '/examples/' },
      { text: 'API', link: '/api/hook', activeMatch: '/api/' },
      { text: 'Try it', link: '/try' },
    ],
    sidebar: [
      {
        text: 'Start here',
        items: [
          { text: 'What it does', link: '/guide/introduction' },
          { text: 'Quick start', link: '/guide/quick-start' },
          { text: 'Installation', link: '/guide/installation' },
          { text: 'How it works', link: '/guide/how-it-works' },
          { text: 'Try it', link: '/try' },
        ],
      },
      {
        text: 'Examples',
        items: [
          { text: 'All examples', link: '/examples/' },
          { text: 'A complete app', link: '/examples/complete-app' },
          { text: 'Check before filling', link: '/examples/review' },
          { text: 'Form libraries', link: '/examples/form-libraries' },
          { text: 'Custom interfaces', link: '/examples/custom-ui' },
          { text: 'Recipes', link: '/examples/recipes' },
          { text: 'Server', link: '/examples/server' },
          { text: 'Testing a screen', link: '/examples/testing' },
        ],
      },
      {
        text: 'Guides',
        items: [
          { text: 'Forms and schemas', link: '/guide/forms' },
          { text: 'Choosing an engine', link: '/guide/engines' },
          { text: 'Your server', link: '/guide/server' },
          { text: 'Voice', link: '/guide/voice' },
          { text: 'Web', link: '/guide/web' },
          { text: 'Look and language', link: '/guide/customize' },
          { text: 'Build your own UI', link: '/guide/headless' },
          { text: 'Testing', link: '/guide/testing' },
        ],
      },
      {
        text: 'In production',
        items: [
          { text: 'Performance', link: '/guide/performance' },
          { text: 'Privacy and security', link: '/guide/privacy' },
          { text: 'Accessibility', link: '/guide/accessibility' },
          { text: 'Troubleshooting', link: '/guide/troubleshooting' },
        ],
      },
      {
        text: 'API',
        items: [
          { text: 'useSkiptype and controller', link: '/api/hook' },
          { text: 'Components', link: '/api/components' },
          { text: 'Engines', link: '/api/engines' },
          { text: 'Server', link: '/api/server' },
          { text: 'Types', link: '/api/types' },
        ],
      },
    ],
    socialLinks: [{ icon: 'github', link: repo }],
    search: { provider: 'local' },
    editLink: { pattern: `${repo}/edit/main/docs/:path`, text: 'Edit this page' },
    footer: { message: 'Released under the MIT License.' },
    outline: { level: [2, 3] },
  },
});
