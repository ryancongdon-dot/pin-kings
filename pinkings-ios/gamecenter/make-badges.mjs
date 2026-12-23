// Draws the Game Center badge for every award, 1024 x 1024, into ./badges.
// The art comes from the game's own icon set, so it is drawn by code like the rest.
//
//   node make-badges.mjs          (needs the "playwright" package and its Chromium)
//
// Run it again after adding an award to games/bowling/achievements.js.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const game = join(here, '..', '..', 'games', 'bowling');
const Ach = require(join(game, 'achievements.js'));
const out = join(here, 'badges');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage();
for (const f of ['px.js', 'icons.js']) await page.addScriptTag({ path: join(game, 'px', f) });
const list = Ach.LIST.map((a) => ({ id: a.id, icon: a.icon, pts: a.pts, group: a.group }));
// Drawn on a 64 x 64 grid, shown at 16x, and saved as a screenshot so the file
// is plain RGB with no transparency, which is what App Store Connect asks for.
await page.setViewportSize({ width: 1024, height: 1024 });
await page.evaluate(() => {
  document.body.style.cssText = 'margin:0;overflow:hidden;background:#1c1432';
  const cv = document.createElement('canvas'); cv.id = 'badge'; cv.width = cv.height = 64;
  cv.style.cssText = 'display:block;width:1024px;height:1024px;image-rendering:pixelated';
  document.body.appendChild(cv);
});
for (const award of list) {
  await page.evaluate((a) => {
    const BG = { Bowling: ['#2a55bd', '#1d2f7a'], League: ['#96203a', '#5a1430'], Story: ['#6b2f8f', '#3d1c5c'], 'The Alley': ['#119c96', '#0b5f66'], Career: ['#2c9150', '#1b5e3a'] };
    const RING = [['#c9773a', '#8a4a1e'], ['#d7d5e4', '#8f8da6'], ['#ffd13d', '#d6951a'], ['#ffd13d', '#d6951a']];
    const N = 64;
    const cv = document.getElementById('badge');
    const tier = a.pts <= 10 ? 0 : a.pts <= 20 ? 1 : a.pts <= 30 ? 2 : 3;
    const g = cv.getContext('2d');
    const [bg, bg2] = BG[a.group] || BG.Bowling;
    // Game Center crops the picture to a circle, so the corners are only backing.
    g.fillStyle = bg2; g.fillRect(0, 0, N, N);
    const disc = (r, col) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = x - 31.5, dy = y - 31.5; if (dx * dx + dy * dy <= r * r) { g.fillStyle = col; g.fillRect(x, y, 1, 1); } } };
    disc(31, '#1c1432'); disc(29.5, RING[tier][1]); disc(28.5, RING[tier][0]); disc(25.5, '#1c1432'); disc(24.5, bg2); disc(23.5, bg);
    // a soft floor under the icon
    g.fillStyle = bg2; for (let y = 40; y < N; y++) for (let x = 0; x < N; x++) { const dx = x - 31.5, dy = y - 31.5; if (dx * dx + dy * dy <= 23.5 * 23.5) g.fillRect(x, y, 1, 1); }
    g.imageSmoothingEnabled = false;
    g.drawImage(Icons.canvas(a.icon, 1), 14, 10, 36, 36);
    // one to four pips say how big the award is
    const pips = tier + 1, w = pips * 5 - 1, x0 = Math.round(32 - w / 2);
    for (let i = 0; i < pips; i++) { g.fillStyle = '#1c1432'; g.fillRect(x0 + i * 5 - 1, 49, 6, 6); g.fillStyle = RING[tier][0]; g.fillRect(x0 + i * 5, 50, 4, 4); g.fillStyle = '#fff6c9'; g.fillRect(x0 + i * 5, 50, 2, 1); }
  }, award);
  await page.screenshot({ path: join(out, award.id + '.png') });
}
await browser.close();
console.log(list.length + ' badges written to ' + out);
