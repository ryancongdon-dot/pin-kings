// Copies the playable game out of ../games/bowling into ./www for the app bundle.
// Only the files the game loads are shipped: dev previews, the service worker
// (not used inside the app) and old uploaded art are left out.
import { cpSync, mkdirSync, rmSync, readdirSync, statSync } from 'node:fs';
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

let n = 0, bytes = 0;
const walk = (dir) => { for (const e of readdirSync(dir)) { const p = join(dir, e), s = statSync(p); if (s.isDirectory()) walk(p); else { n++; bytes += s.size; } } };
walk(out);
console.log(`www ready: ${n} files, ${(bytes / 1024).toFixed(0)} KB`);
