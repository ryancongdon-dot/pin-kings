// Drives the Android app on an emulator and checks the things that only show up
// on a real Android system: the Back button, full screen and cutouts, screen
// sizes, sound stopping in the background, orientation, and the save surviving
// a full close. Run by .github/workflows/android.yml.
//
//   node emulator-test.mjs <debug.apk> <release.apk> <folder for screenshots>
//
// The debug app is used for the checks because its web view can be inspected.
// The release app (the one that goes to Google Play) is then installed and
// started to prove it launches.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(join(process.cwd(), 'x.js'));
const { _android: android } = require('playwright-core');

const [debugApk, releaseApk, outDir = 'shots'] = process.argv.slice(2);
const PKG = 'com.rhinoforge.pinkings';
mkdirSync(outDir, { recursive: true });

const results = [];
const note = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log((ok === true ? 'PASS ' : ok === false ? 'FAIL ' : 'NOTE ') + name + (detail ? '  ->  ' + detail : '')); };
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 120000 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timed out: ' + what)), ms))]);

let device, page;
const sh = async (c) => (await withTimeout(device.shell(c), 45000, 'adb shell ' + c)).toString();
const shot = async (name) => { try { writeFileSync(join(outDir, name + '.png'), await withTimeout(device.shell('screencap -p'), 30000, 'screenshot')); } catch (e) { console.log('no screenshot ' + name + ': ' + e.message); } };
const ev = (fn, arg) => withTimeout(page.evaluate(fn, arg), 15000, 'page.evaluate');
const back = async () => { await sh('input keyevent 4'); await sleep(700); };
const state = () => ev(() => ({
  page: location.pathname.split('/').pop() || 'index.html',
  title: !!(document.getElementById('title') && !document.getElementById('title').classList.contains('hidden')),
  wins: [...document.querySelectorAll('.px-modal:not([id]) .px-title')].map((n) => n.textContent),
  modals: document.querySelectorAll('.px-modal:not([id])').length,
  dlg: !!document.querySelector('.px-dlg:not(.hidden)'),
  choice: !!document.querySelector('.px-choice'),
  fade: !!document.querySelector('.px-fade.on'),
}));
const measure = () => ev(() => {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe), root = getComputedStyle(document.documentElement);
  const env = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].join(' ');
  probe.remove();
  const off = [];
  for (const n of document.querySelectorAll('button, .px-chip, .px-win')) {
    const r = n.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(n).visibility === 'hidden') continue;
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) off.push((n.id || n.className) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(','));
  }
  return { w: innerWidth, h: innerHeight, dpr: devicePixelRatio, env, capVars: ['top', 'right', 'bottom', 'left'].map((s) => root.getPropertyValue('--safe-area-inset-' + s) || '-').join(' '),
    scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, off };
});
async function openApp(fresh) {
  if (fresh) await sh('am force-stop ' + PKG);
  await sh('am start -W -n ' + PKG + '/.MainActivity');
  const wv = await withTimeout(device.webView({ pkg: PKG }), 60000, 'finding the web view');
  page = await wv.page();
  page.on('pageerror', (e) => { pageErrors.push(String(e)); });
  for (let i = 0; i < 40; i++) { try { if (await ev(() => document.readyState === 'complete' && !!window.PinKingsAndroid && !!document.getElementById('title'))) break; } catch (e) { /* loading */ } await sleep(500); }
  await sleep(1200);
}
const pageErrors = [];
const crashLines = () => { try { return adb('logcat', '-d', '-t', '400').split('\n').filter((l) => /FATAL|SIGSEGV|SIGABRT|Renderer process|render process|onRenderProcessGone|lowmemorykiller|Process com\.rhinoforge|died|Force finishing|ANR in/i.test(l)).slice(-12).map((l) => l.slice(0, 260)).join('\n'); } catch (e) { return 'no logcat: ' + e.message; } };
const step = async (name, fn) => { console.log('--- ' + name + ' (' + new Date().toISOString().slice(11, 19) + ')'); try { await withTimeout(fn(), 240000, 'the whole check'); } catch (e) { note(name, false, 'the check itself broke: ' + (e && e.message)); console.log('system log around it:\n' + crashLines()); await shot('broken-' + name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()); } };

async function main() {
  console.log('looking for the emulator');
  [device] = await withTimeout(android.devices(), 60000, 'listing devices');
  if (!device) throw new Error('no emulator found');
  console.log('device: ' + device.model() + ', Android ' + (await sh('getprop ro.build.version.release')).trim() + ' (API ' + (await sh('getprop ro.build.version.sdk')).trim() + ')');
  try { adb('uninstall', PKG); } catch (e) { /* not installed */ }
  adb('install', '-r', debugApk);
  await sh('settings put system accelerometer_rotation 0');
  // Android shows a one-time "Viewing full screen" tip over a full-screen app. It
  // takes the Back key until dismissed, so mark it as already seen.
  await sh('settings put secure immersive_mode_confirmations confirmed');
  await sh('logcat -c');

  await step('The app starts', async () => {
    await openApp(true);
    const info = await ev(() => ({ platform: window.Capacitor && Capacitor.getPlatform(), ua: navigator.userAgent, title: document.title }));
    console.log('web view: ' + info.ua);
    note('The app starts and shows the title screen', info.title === 'Pin Kings' && (await state()).title, 'platform ' + info.platform);
    note('The game knows it is on Android', info.platform === 'android');
    await shot('01-title');
  });

  await step('Landscape and full screen', async () => {
    const m = await measure();
    const size = (await sh('wm size')).trim().split('\n').pop().match(/(\d+)x(\d+)/);
    const long = Math.max(+size[1], +size[2]), short = Math.min(+size[1], +size[2]);
    console.log('screen ' + long + 'x' + short + ' px; page ' + m.w + 'x' + m.h + ' css px at ' + m.dpr + '; env insets ' + m.env + '; capacitor insets ' + m.capVars);
    note('The game is in landscape', m.w > m.h, m.w + 'x' + m.h);
    const cut = ((await sh('dumpsys display')).match(/DisplayCutout\{insets=Rect\(([^)]*)\)/) || [])[1] || '';
    const cutPx = cut.split(/[ ,-]+/).map(Number).filter((n) => n > 0).reduce((a, b) => Math.max(a, b), 0);
    const gap = long - m.w * m.dpr, insets = m.env.split(' ').map(parseFloat);
    console.log('camera cutout: ' + (cut || 'none') + '; page is ' + Math.round(gap) + ' px narrower than the screen');
    note('The game fills the screen height (status and navigation bars hidden)', Math.abs(m.h * m.dpr - short) <= 4, Math.round(m.h * m.dpr) + ' of ' + short + ' px');
    note('The game fills the width, or stops beside the camera cutout', gap <= 4 || Math.abs(gap - cutPx) <= 4, Math.round(m.w * m.dpr) + ' of ' + long + ' px; cutout ' + cutPx + ' px');
    if (cutPx > 0) note('Buttons stay clear of the camera cutout (this emulated Pixel 7 has one)', Math.abs(gap - cutPx) <= 4 || Math.max(...insets) * m.dpr >= cutPx - 4, gap > 4 ? 'the page is kept beside the cutout' : 'safe-area insets ' + m.env);
    note('Nothing on the title screen is cut off', m.off.length === 0 && m.scrollW <= m.w && m.scrollH <= m.h, m.off.join(' | '));
  });

  await step('Game Center is hidden', async () => {
    const r = await ev(() => { Ach.open(); const w = document.querySelector('.px-modal:not([id])'); return { native: Ach.native, rows: w.querySelectorAll('.ach-row').length, buttons: [...w.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean) }; });
    await sleep(400); await shot('02-awards');
    note('Awards page has no Game Center button', r.native === false && !r.buttons.some((t) => /game center/i.test(t)), r.rows + ' awards listed; buttons: ' + (r.buttons.join(', ') || 'none'));
    await back();
    note('Back closes the Awards window', (await state()).modals === 0);
  });

  await step('Back button', async () => {
    await ev(() => document.getElementById('btn-new').click());
    await sleep(1500);
    let s = await state(), presses = 0;
    // a new game may ask to overwrite; then the opening scene talks for a while
    console.log('after New Game: ' + JSON.stringify(s));
    while ((s.dlg || s.choice || s.modals || s.fade) && presses < 80) {
      await back(); presses++; s = await state();
      if (presses <= 3 || presses % 20 === 0) console.log('press ' + presses + ': ' + JSON.stringify(s) + ' | ' + (await ev(() => (document.querySelector('.px-dlg-text') || {}).textContent || '')).slice(0, 50) + ' | in front: ' + (await sh('dumpsys window | grep mCurrentFocus || true')).trim());
    }
    console.log('native back log: ' + adb('logcat', '-d', '-s', 'PinKings:D').split('\n').slice(-6).join(' / '));
    note('Back moves the opening conversation along', !s.dlg && !s.title && presses > 0, presses + ' presses');
    await shot('03-alley');
    const m = await measure();
    note('Nothing in the alley is cut off', m.off.length === 0, m.off.join(' | '));
    await back(); s = await state();
    note('Back in the alley opens the menu', s.wins.includes('Menu'), s.wins.join(', '));
    await shot('04-menu');
    await back(); s = await state();
    note('Back closes the menu', s.modals === 0 && !s.title);
  });

  await step('Sound', async () => {
    const m = await measure();
    await sh('input tap ' + Math.round(m.w * m.dpr / 2) + ' ' + Math.round(m.h * m.dpr * 0.55));
    await sleep(1500);
    let a = await ev(() => PinKingsAndroid.audio());
    note('Sound starts after a touch', a.includes('running'), 'audio: ' + (a.join(', ') || 'none opened'));
    await sh('input keyevent 3'); await sleep(2500);
    try { a = await ev(() => PinKingsAndroid.audio()); note('Sound stops when the app leaves the screen', a.length > 0 && a.every((x) => x !== 'running'), 'audio: ' + a.join(', ')); }
    catch (e) { note('Sound stops when the app leaves the screen', null, 'could not ask the page while it was in the background: ' + e.message); }
    await sh('am start -n ' + PKG + '/.MainActivity'); await sleep(2500);
    a = await ev(() => PinKingsAndroid.audio());
    note('Sound comes back with the app', a.includes('running'), 'audio: ' + a.join(', '));
    const s = await state();
    note('The game is where it was left', s.page === 'index.html' && !s.title);
  });

  let saved = null;
  await step('Saved progress', async () => {
    const dump = () => ev(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
    saved = await dump();
    const keys = Object.keys(saved);
    await openApp(true);                       // force-stop, then start again
    const after = await dump();
    const same = keys.length > 0 && keys.every((k) => after[k] === saved[k]);
    const cont = await ev(() => { const b = document.getElementById('btn-continue'); return !!b && !b.classList.contains('hidden') && !b.disabled; });
    note('The save is still there after the app is closed completely', same && cont, keys.length + ' saved items (' + keys.join(', ') + '); Continue button ' + (cont ? 'shown' : 'missing'));
    await shot('05-after-restart');
    await ev(() => document.getElementById('btn-continue').click()); await sleep(1500);
    let s = await state(), n = 0; while ((s.dlg || s.choice || s.modals || s.fade) && n++ < 40) { await back(); s = await state(); }
  });

  await step('Shifts', async () => {
    for (const p of ['pizza.html', 'arcade.html']) {
      await ev((u) => { location.href = u; }, p); await sleep(3500);
      for (let i = 0; i < 20; i++) { try { if (await ev(() => document.readyState === 'complete' && !!document.querySelector('canvas'))) break; } catch (e) { /* loading */ } await sleep(500); }
      await sleep(800); await shot('09-' + p.replace('.html', ''));
      let s = await state(), n = 0;
      while ((s.dlg || s.modals) && n++ < 10) { await back(); s = await state(); }
      const m = await measure();
      await back(); s = await state();
      note('Back during ' + p.replace('.html', '') + ' asks before clocking out', s.wins.some((t) => /clock out/i.test(t)) && m.off.length === 0, s.wins.join(', ') + (m.off.length ? ' cut off: ' + m.off.join(' | ') : ''));
      await back();
    }
    await ev(() => { location.href = 'index.html'; }); await sleep(3000);
  });

  await step('Screen sizes', async () => {
    const sizes = [['small phone', '720x1280', 320], ['tall phone', '1080x2520', 440], ['tablet', '1600x2560', 320], ['unfolded foldable', '1840x2208', 420]];
    for (const [name, size, dens] of sizes) {
      await sh('wm size ' + size); await sh('wm density ' + dens); await sleep(3000);
      let ok = true, detail = '';
      for (const open of ['title', 'journal']) {
        if (open === 'journal') { await ev(() => { document.getElementById('btn-continue').click(); }); await sleep(1500); let s = await state(), n = 0; while ((s.dlg || s.choice || s.modals || s.fade) && n++ < 40) { await back(); s = await state(); } await ev(() => Journal.open()); await sleep(600); }
        const m = await measure();
        if (!(m.w > m.h) || m.off.length || m.scrollW > m.w + 1) ok = false;
        detail += open + ' ' + m.w + 'x' + m.h + ' css px' + (m.off.length ? ' cut off: ' + m.off.join(' | ') : '') + '; ';
        await shot('10-' + name.replace(/ /g, '-') + '-' + open);
      }
      note('Fits a ' + name + ' (' + size + ')', ok, detail);
      await ev(() => { location.reload(); }); await sleep(3000);
    }
    await sh('wm size reset'); await sh('wm density reset'); await sleep(2500);
  });

  await step('Orientation', async () => {
    await sh('settings put system accelerometer_rotation 0'); await sh('settings put system user_rotation 0'); await sleep(2000);
    const m = await measure();
    note('Stays in landscape when the phone is held upright', m.w > m.h, m.w + 'x' + m.h);
  });

  await step('Camera cutout', async () => {
    const list = (await sh('cmd overlay list')).split('\n').map((l) => l.trim().split(/\s+/).pop()).filter((n) => /cutout\.emulation\.(tall|hole|double|corner)/.test(n));
    const pick = list.find((n) => /tall/.test(n)) || list[0];
    if (!pick) { note('Buttons stay clear of a camera cutout', null, 'this emulator has no cutout to switch on, so this was not tested'); return; }
    await sh('cmd overlay enable ' + pick); await sleep(4000);
    await openApp(false);               // switching the cutout restarts the app's screen
    await ev(() => { document.getElementById('btn-continue').click(); }); await sleep(1500);
    let s = await state(), n = 0; while ((s.dlg || s.choice || s.modals || s.fade) && n++ < 40) { await back(); s = await state(); }
    const m = await measure();
    const size = (await sh('wm size')).trim().split('\n').pop().match(/(\d+)x(\d+)/), long = Math.max(+size[1], +size[2]);
    const cut = (await sh('dumpsys display')).match(/DisplayCutout\{insets=Rect\(([^)]*)\)/);
    const px = m.env.split(' ').map(parseFloat), padded = m.w * m.dpr < long - 4;
    console.log('cutout ' + pick + ': system says ' + (cut ? cut[1] : 'unknown') + '; env insets ' + m.env + '; page ' + m.w + 'x' + m.h + ' of ' + long + ' px wide');
    await shot('11-cutout');
    note('Buttons stay clear of a camera cutout', Math.max(...px) > 0 || padded, 'safe-area insets ' + m.env + (padded ? '; the page is kept beside the cutout' : ''));
    await sh('cmd overlay disable ' + pick); await sleep(4000);
    await openApp(false);
  });

  await step('Leaving the app', async () => {
    await openApp(true);
    let s = await state();
    await back(); await sleep(1500);
    const focus = await sh('dumpsys window | grep -E "mCurrentFocus|mFocusedApp" || true');
    const pid = (await sh('pidof ' + PKG + ' || true')).trim();
    note('Back on the title screen leaves the app without closing it', s.title && !focus.includes(PKG) && !!pid, 'title shown ' + s.title + '; app in front ' + focus.includes(PKG) + '; still running ' + !!pid);
  });

  note('No script errors in the game', pageErrors.length === 0, pageErrors.slice(0, 5).join(' | '));
  const crash = adb('logcat', '-d', '-s', 'AndroidRuntime:E').split('\n').filter((l) => /FATAL|rhinoforge/.test(l));
  note('No crashes (debug app)', crash.length === 0, crash.slice(0, 4).join(' | '));

  // ---------- the release app: the one that goes to Google Play ----------
  await step('Release app', async () => {
    adb('uninstall', PKG);
    adb('install', '-r', releaseApk);
    await sh('logcat -c');
    await sh('am start -W -n ' + PKG + '/.MainActivity'); await sleep(12000);
    const pid = (await sh('pidof ' + PKG + ' || true')).trim();
    const focus = await sh('dumpsys window | grep -E "mCurrentFocus" || true');
    await shot('12-release-title');
    const log = adb('logcat', '-d');
    const fatal = log.split('\n').filter((l) => /FATAL EXCEPTION|AndroidRuntime: .*rhinoforge/.test(l));
    const jsErr = log.split('\n').filter((l) => /Capacitor\/Console.*(Error|error)|chromium.*Uncaught/.test(l));
    note('The release app starts and stays open', !!pid && focus.includes(PKG) && fatal.length === 0, fatal.slice(0, 3).join(' | '));
    note('The release app logs no script errors', jsErr.length === 0, jsErr.slice(0, 3).join(' | '));
    // one real touch on Continue/New Game, then a look
    const size = (await sh('wm size')).trim().split('\n').pop().match(/(\d+)x(\d+)/), long = Math.max(+size[1], +size[2]), short = Math.min(+size[1], +size[2]);
    await sh('input tap ' + Math.round(long / 2) + ' ' + Math.round(short * 0.62)); await sleep(4000);
    await shot('13-release-after-tap');
    note('The release app survives a touch', !!(await sh('pidof ' + PKG + ' || true')).trim());
  });

  // Last, because the emulator draws 3D in software and can fall over doing it.
  await step('Bowling lane', async () => {
    adb('uninstall', PKG); adb('install', '-r', debugApk);
    await openApp(true);
    await ev(() => { location.href = 'lanes.html'; });
    await sleep(4000);
    for (let i = 0; i < 20; i++) { try { if (await ev(() => document.readyState === 'complete' && !!document.getElementById('btn-play'))) break; } catch (e) { /* loading */ } await sleep(500); }
    const gl = await ev(() => { const c = document.getElementById('game'); return { w: c.width, h: c.height, gl: !!document.createElement('canvas').getContext('webgl') }; });
    note('The 3D lane loads', gl.gl && gl.w > 0 && gl.h > 0, 'canvas ' + gl.w + 'x' + gl.h + ', WebGL ' + (gl.gl ? 'on' : 'off'));
    await shot('06-lane-card');
    await ev(() => document.getElementById('btn-play').click());
    for (let i = 1; i <= 6; i++) { await sleep(1000); console.log('lane, second ' + i + ': ' + JSON.stringify(await ev(() => ({ lost: (() => { const g = document.getElementById('game').getContext('webgl') || document.getElementById('game').getContext('webgl2'); return g ? g.isContextLost() : 'no context handle'; })() })))); }
    await shot('07-lane');
    let s = await state(), n = 0;
    // Sal's warm-up may be talking; Back is not for that, so end it the game's way
    await ev(() => { const k = document.getElementById('coach-skip'); if (k && k.offsetParent) k.click(); });
    const m = await measure();
    note('Nothing on the lane is cut off', m.off.length === 0, m.off.join(' | '));
    await back(); s = await state();
    note('Back on the lane asks before leaving', s.wins.includes('Leave the lane?'), s.wins.join(', '));
    await shot('08-leave-lane');
    await back(); s = await state();
    note('Back again keeps bowling', s.modals === 0 && s.page === 'lanes.html');
    await back();
    await ev(() => { const b = [...document.querySelectorAll('.px-modal:not([id]) .px-win-foot button')].find((x) => /leave/i.test(x.textContent)); if (b) b.click(); });
    await sleep(2500);
    for (let i = 0; i < 20; i++) { try { if (await ev(() => document.readyState === 'complete' && !!document.getElementById('title'))) break; } catch (e) { /* loading */ } await sleep(500); }
    s = await state();
    note('Leaving the lane returns to the alley', s.page === 'index.html', s.page);
  });

}

let failed = false;
// never let a stuck step hold the GitHub machine: report what was done and stop
const watchdog = setTimeout(() => { console.log('The test run took over 14 minutes and was stopped.'); report(true); }, 14 * 60000);
try { await main(); } catch (e) { failed = true; console.log('The test run stopped early: ' + (e && e.stack || e)); try { await shot('stopped-early'); } catch (x) { /* ignore */ } }
function report(stopped) {
  try { writeFileSync(join(outDir, 'logcat.txt'), adb('logcat', '-d')); } catch (e) { /* ignore */ }
  try { adb('shell', 'wm', 'size', 'reset'); adb('shell', 'wm', 'density', 'reset'); } catch (e) { /* ignore */ }
  const bad = results.filter((r) => r.ok === false), unsure = results.filter((r) => r.ok === null);
  let md = '## Android emulator test\n\n| | Check | Detail |\n| --- | --- | --- |\n';
  for (const r of results) md += '| ' + (r.ok === true ? 'pass' : r.ok === false ? '**FAIL**' : 'not tested') + ' | ' + r.name + ' | ' + String(r.detail || '').replace(/\|/g, '/').slice(0, 300) + ' |\n';
  if (stopped) md += '\nThe run stopped before every check was done.\n';
  writeFileSync(join(outDir, 'results.md'), md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  console.log('\n' + results.filter((r) => r.ok === true).length + ' passed, ' + bad.length + ' failed, ' + unsure.length + ' not tested');
  process.exit(stopped || bad.length ? 1 : 0);
}
clearTimeout(watchdog);
report(failed);
