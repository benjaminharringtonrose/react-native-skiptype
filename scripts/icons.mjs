// Draws the example app's icons and the site's logo with headless Chrome.
//   node scripts/icons.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root = resolve(import.meta.dirname, '..');
const assets = join(root, 'example/assets');

const bar = (x, y, width, height, color) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${Math.min(width, height) / 2}" fill="${color}"/>`;

/** A text cursor in a sound wave: speaking in place of typing. */
const mark = (wave, cursor) =>
  [
    bar(166, 437, 68, 150, wave),
    bar(298, 352, 68, 320, wave),
    bar(658, 352, 68, 320, wave),
    bar(790, 437, 68, 150, wave),
    bar(478, 232, 68, 560, cursor),
    bar(402, 212, 220, 64, cursor),
    bar(402, 748, 220, 64, cursor),
  ].join('');

const svg = (content) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${content}</svg>`;
const green = `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0F7D5D"/><stop offset="1" stop-color="#085740"/></linearGradient></defs>`;
const color = mark('#fff', '#FFE98A');
// Android may crop everything outside the middle two thirds.
const inset = (content) => `<g transform="translate(174 174) scale(0.66)">${content}</g>`;

const icons = {
  icon: `${green}<rect width="1024" height="1024" fill="url(#g)"/>${color}`,
  'icon-dark': mark('#E8EFEB', '#6FD6AE'),
  'icon-tinted': mark('#B4B4B4', '#fff'),
  'android-foreground': inset(color),
  'android-monochrome': inset(mark('#fff', '#fff')),
  favicon: `${green}<rect width="1024" height="1024" rx="230" fill="url(#g)"/>${color}`,
};

const work = mkdtempSync(join(tmpdir(), 'icons-'));
mkdirSync(assets, { recursive: true });
for (const [name, content] of Object.entries(icons)) {
  const page = join(work, `${name}.html`);
  writeFileSync(page, `<body style="margin:0;overflow:hidden">${svg(content)}`);
  execFileSync(
    chrome,
    [
      '--headless',
      `--user-data-dir=${join(work, 'profile')}`,
      '--default-background-color=00000000',
      '--window-size=1024,1024',
      `--screenshot=${join(assets, `${name}.png`)}`,
      pathToFileURL(page).href,
    ],
    { stdio: 'ignore' },
  );
}
writeFileSync(join(root, 'docs/public/logo.svg'), `${svg(icons.favicon)}\n`);
rmSync(work, { recursive: true, force: true });
