// Copies the playable game out of ../games/bowling into ./www for the app bundle.
// Only the files the game loads are shipped: dev previews, the service worker
// (not used inside the app) and old uploaded art are left out.
//
// With --android it also adds android-web/android.js to every page (the Back
// button and sound handling of the Android app). The iPhone build never passes
// that flag, so its bundle is unchanged.
import { cpSync, mkdirSync, rmSync, readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', '..', 'games', 'bowling');
const out = join(here, '..', 'www');

const FILES = [
  'index.html', 'lanes.html', 'pizza.html', 'arcade.html',
  'main.css', 'style.css', 'mini.css',
  'audio.js', 'league.js', 'achievements.js', 'story.js', 'journal.js', 'claw.js', 'main.js', 'game.js', 'scene3d.js', 'pizza.js', 'arcade.js',
  'manifest.webmanifest',
];
const DIRS = ['px', 'vendor', 'icons'];
const SKIP = new Set(['preview.html', 'preview-world.html', 'appicon.html']);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of FILES) cpSync(join(src, f), join(out, f));
for (const d of DIRS) cpSync(join(src, d), join(out, d), { recursive: true, filter: (p) => !SKIP.has(p.split(/[\\/]/).pop()) });

if (process.argv.includes('--android')) {
  cpSync(join(here, '..', 'android-web', 'android.js'), join(out, 'android.js'));
  for (const f of FILES.filter((f) => f.endsWith('.html'))) {
    const html = readFileSync(join(out, f), 'utf8');
    const at = html.indexOf('<script');
    if (at < 0) throw new Error(f + ' has no <script> tag to put android.js before');
    // first, so it is in place before audio.js opens its audio context
    writeFileSync(join(out, f), html.slice(0, at) + '<script src="android.js"></script>\n  ' + html.slice(at));
  }
}

let n = 0, bytes = 0;
const walk = (dir) => { for (const e of readdirSync(dir)) { const p = join(dir, e), s = statSync(p); if (s.isDirectory()) walk(p); else { n++; bytes += s.size; } } };
walk(out);
console.log(`www ready: ${n} files, ${(bytes / 1024).toFixed(0)} KB`);
