// Draws the README and social images from the real screenshots, with headless Chrome.
//   node scripts/hero.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const root = resolve(import.meta.dirname, '..');
const shot = (name) => pathToFileURL(join(root, `docs/public/shots/${name}.png`)).href;

const html = `<!doctype html><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0 }
  body { width: 1280px; height: 640px; overflow: hidden; position: relative; background: #0b3d2e;
    color: #fff; font-family: -apple-system, system-ui, sans-serif }
  .copy { position: absolute; left: 80px; top: 170px; width: 560px }
  h1 { font-size: 76px; line-height: 1.02; letter-spacing: -0.035em; font-weight: 700 }
  mark { background: #fff0a3; color: #14201b; padding: 0 0.12em; margin-left: -0.12em }
  p { margin-top: 28px; font-size: 27px; line-height: 1.4; color: #cfe5da }
  code { display: block; margin-top: 34px; font: 500 22px ui-monospace, Menlo, monospace; color: #6fd6ae }
  img { position: absolute; width: 292px; border-radius: 44px; border: 7px solid #07130f;
    background: #07130f; box-shadow: 0 30px 60px rgb(0 0 0 / 0.35) }
</style><div class="copy"><h1>Say it or<br>show it.<br><mark>It’s filled in.</mark></h1>
<p>Voice and photo input for the React Native form you already have.</p>
<code>react-native-skiptype</code></div>
<img src="${shot('listening')}" style="left:660px;top:150px">
<img src="${shot('review')}" style="left:930px;top:46px">`;

const dir = mkdtempSync(join(tmpdir(), 'skiptype-hero-'));
try {
  const page = join(dir, 'hero.html');
  writeFileSync(page, html);
  for (const [file, scale] of [
    ['.github/hero.png', 2],
    ['docs/public/hero.png', 1],
  ]) {
    execFileSync(
      chrome,
      [
        '--headless',
        '--allow-file-access-from-files',
        '--hide-scrollbars',
        `--user-data-dir=${join(dir, 'profile')}`,
        `--force-device-scale-factor=${scale}`,
        '--window-size=1280,640',
        `--screenshot=${join(root, file)}`,
        pathToFileURL(page).href,
      ],
      { stdio: 'ignore' },
    );
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
