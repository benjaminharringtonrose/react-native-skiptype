// Draws the README and social images with headless Chrome.
//   node scripts/hero.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root = resolve(import.meta.dirname, '..');

// GitHub's own backgrounds, so the README image has no visible edge.
const light = {
  page: '#ffffff',
  text: '#14201b',
  muted: '#5b6b64',
  line: '#0b6b4f',
  quiet: '#cbd8d1',
};
const dark = {
  page: '#0d1117',
  text: '#e8efeb',
  muted: '#8b9a93',
  line: '#6fd6ae',
  quiet: '#3b4a43',
};

/** The same wave and answers as the docs' home page, which `Hero.vue` draws. */
const parts = JSON.parse(readFileSync(join(root, 'docs/.vitepress/theme/hero.json'), 'utf8'));
const wave = parts
  .map(
    ({
      bars,
      label,
      value,
    }) => `<div class="part ${label ? 'answer' : ''}" style="flex-grow: ${bars.length}">
      <div class="wave">${bars.map((height) => `<i style="height: ${height}%"></i>`).join('')}</div>
      ${label ? `<div class="line"></div><small>${label}</small><b>${value}</b>` : ''}
    </div>`,
  )
  .join('');

const page = (color, width, height, name) => `<!doctype html><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0 }
  body { width: ${width}px; height: ${height}px; background: ${color.page}; color: ${color.text};
    display: flex; flex-direction: column; justify-content: center; align-items: center;
    font-family: -apple-system, system-ui, sans-serif; -webkit-font-smoothing: antialiased }
  .name { font-size: 28px; font-weight: 500; color: ${color.muted}; margin-bottom: 56px }
  .hero { display: flex; width: 780px }
  .part { flex-basis: 0; min-width: 0; white-space: nowrap }
  .wave { display: flex; align-items: center; height: 210px }
  i { flex: 1; margin: 0 6.5px; border-radius: 99px; background: ${color.quiet} }
  .answer i { background: ${color.line} }
  .line { height: 50px; margin: 22px 6.5px 14px; border: solid ${color.line};
    border-width: 3px 0 0 3px }
  small, b { display: block; margin-left: 6.5px; line-height: 1.3 }
  small { font-size: 22px; color: ${color.muted} }
  b { font-size: 36px; font-weight: 600; letter-spacing: -0.02em }
</style>${name ? '<p class="name">react-native-skiptype</p>' : ''}<div class="hero">${wave}</div>`;

const dir = mkdtempSync(join(tmpdir(), 'skiptype-hero-'));
try {
  for (const [file, color, width, height, scale, name] of [
    ['.github/hero-light.png', light, 900, 440, 2, false],
    ['.github/hero-dark.png', dark, 900, 440, 2, false],
    ['docs/public/hero.png', light, 1280, 640, 1, true],
  ]) {
    const source = join(dir, 'hero.html');
    writeFileSync(source, page(color, width, height, name));
    execFileSync(
      chrome,
      [
        '--headless',
        '--hide-scrollbars',
        `--user-data-dir=${join(dir, 'profile')}`,
        `--force-device-scale-factor=${scale}`,
        `--window-size=${width},${height}`,
        `--screenshot=${join(root, file)}`,
        pathToFileURL(source).href,
      ],
      { stdio: 'ignore' },
    );
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
