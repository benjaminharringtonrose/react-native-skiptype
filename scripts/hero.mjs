// Draws the README and social images with headless Chrome.
//   node scripts/hero.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root = resolve(import.meta.dirname, '..');

// GitHub's own backgrounds, so the README image has no visible edge.
const light = { page: '#ffffff', text: '#14201b', muted: '#5b6b64', line: '#0b6b4f' };
const dark = { page: '#0d1117', text: '#e8efeb', muted: '#8b9a93', line: '#6fd6ae' };

/** What was said. Marked words carry the field and value they became. */
const said = [
  'Repair for ',
  ['Mrs Okafor', 'Customer', 'Mrs Okafor'],
  ', took ',
  ['two hours', 'Hours', '2'],
  ', ',
  ['safe to use', 'Safe to use', 'Yes'],
];

const sentence = said
  .map((part) =>
    typeof part === 'string'
      ? part
      : `<span class="from">${part[0]}<span class="to"><small>${part[1]}</small>${part[2]}</span></span>`,
  )
  .join('');

const page = (color, height, name) => `<!doctype html><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0 }
  body { width: 1280px; height: ${height}px; background: ${color.page}; color: ${color.text};
    display: flex; flex-direction: column; justify-content: center; align-items: center;
    font-family: -apple-system, system-ui, sans-serif; -webkit-font-smoothing: antialiased }
  .name { font-size: 26px; font-weight: 500; color: ${color.muted}; margin-bottom: 64px }
  .said { font-size: 46px; font-weight: 500; letter-spacing: -0.022em; white-space: pre;
    padding-bottom: 142px }
  .from { position: relative; padding-bottom: 7px; border-bottom: 2.5px solid ${color.line} }
  .from::after { content: ''; position: absolute; left: 0; top: 100%; width: 2.5px; height: 46px;
    background: ${color.line} }
  .to { position: absolute; left: 0; top: calc(100% + 58px); font-size: 30px; font-weight: 600;
    letter-spacing: -0.01em; line-height: 1.3 }
  small { display: block; font-size: 20px; font-weight: 400; letter-spacing: 0;
    color: ${color.muted} }
</style>${name ? '<p class="name">react-native-skiptype</p>' : ''}<p class="said">${sentence}</p>`;

const dir = mkdtempSync(join(tmpdir(), 'skiptype-hero-'));
try {
  for (const [file, color, height, scale, name] of [
    ['.github/hero-light.png', light, 360, 2, false],
    ['.github/hero-dark.png', dark, 360, 2, false],
    ['docs/public/hero.png', light, 640, 1, true],
  ]) {
    const source = join(dir, 'hero.html');
    writeFileSync(source, page(color, height, name));
    execFileSync(
      chrome,
      [
        '--headless',
        '--hide-scrollbars',
        `--user-data-dir=${join(dir, 'profile')}`,
        `--force-device-scale-factor=${scale}`,
        `--window-size=1280,${height}`,
        `--screenshot=${join(root, file)}`,
        pathToFileURL(source).href,
      ],
      { stdio: 'ignore' },
    );
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
