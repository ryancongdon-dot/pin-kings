// arcade.js — Mac's repair bench. Broken cabinets roll in; open the service
// panel and fix whatever is wrong. Five different jobs, five different skills:
//   wires   - drag each plug to its matching colour        (matching)
//   fuses   - watch the test pulse, tap the dead ones      (observation)
//   tune    - step two dials until the waves match         (adjusting)
//   board   - turn the trace tiles until power reaches the chip  (routing puzzle)
//   buttons - watch the lights, then play them back        (memory)
// Later machines have two or three faults each. Clean, fast repairs build a
// streak that pays more.
(() => {
  'use strict';
  const P = PX.P, R = PX.R, M = Mini, st = Mini.st, L = window.League;
  const clamp = Mini.clamp, sfx = Mini.sfx;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // some weeks the bench is different: storm damage, or a tournament to get ready for
  const EV = (L && L.event && L.event.kind === 'repair') ? L.event : null;
  const SHIFT_MS = EV && EV.id === 'tourney' ? 65000 : 80000;
  // every dollar figure lives in League.PAY; your rank with Mac sets how broken the machines are
  const PAYS = (L && L.PAY) ? L.PAY.repair : { base: 1, perFault: 1, speedMax: 1, comboMax: 2, good: 35 };
  const JOB = L && L.job ? L.job('repair') : { rank: 1, heat: 0, name: '' };
  const HEAT = JOB.heat;                    // 0..7: machines arrive as if you had already fixed this many
  const done = () => S.fixed + HEAT;        // how far up the difficulty ramp the next job sits
  const WIRE = [P.red3, P.blue3, P.green3, P.gold3, P.plum3, P.teal3];
  const WIRE_HI = [P.red5, P.blue4, P.green4, P.gold4, P.plum4, P.teal4];
  const CABS = [
    { name: 'STAR MOP', body: P.blue2, trim: P.gold3 }, { name: 'PIN PANIC', body: P.red2, trim: P.cream },
    { name: 'LANE RACER', body: P.teal2, trim: P.pink3 }, { name: 'GUTTER GHOST', body: P.plum2, trim: P.green3 },
    { name: 'NEON KNIGHT', body: P.gray2, trim: P.teal3 }, { name: 'PIZZA DASH', body: P.wood4, trim: P.red3 },
    { name: 'DISCO DERBY', body: P.pink1, trim: P.gold3 }, { name: 'TURBO TOAD', body: P.green2, trim: P.gold4 },
  ];
  const TITLE = { wires: 'REWIRE THE HARNESS', fuses: 'SWAP THE BLOWN FUSES', tune: 'TUNE THE SIGNAL', board: 'PATCH THE CIRCUIT', buttons: 'TEST THE BUTTONS' };
  const KINDS = ['wires', 'fuses', 'tune', 'board', 'buttons'];

  const S = { cab: null, earned: 0, fixed: 0, combo: 0, clock: SHIFT_MS, over: false, spark: null, shake: 0,
    mac: { text: '', mood: 'smile', t: 0 }, drag: null, sel: null, px: 0, py: 0, last: -1 };
  const G = {};
  let bg = null, refs = null;
  function macSay(text, mood) { S.mac = { text, mood: mood || 'smile', t: 2600 }; }

  // ---------- tasks ----------
  function makeTask(type) {
    if (type === 'wires') {
      const n = clamp(3 + Math.floor(done() / 2), 3, 6), cols = shuffle([0, 1, 2, 3, 4, 5]).slice(0, n);
      let right = shuffle(cols.slice());
      if (right.every((c, i) => c === cols[i])) right.reverse();
      return { type, n, left: cols, right, done: {} };
    }
    if (type === 'fuses') {
      const n = done() >= 3 ? 8 : 6, blown = shuffle(Array.from({ length: n }, (_, i) => i)).slice(0, n === 8 ? 3 : 2);
      return { type, n, blown, fixed: [], t0: st.t };
    }
    if (type === 'board') return makeBoard();
    if (type === 'buttons') {
      const len = done() >= 10 ? 6 : done() >= 6 ? 5 : done() >= 3 ? 4 : 3, seq = [];
      while (seq.length < len) { const k = Math.floor(Math.random() * 4); if (seq.length < 2 || k !== seq[seq.length - 1] || k !== seq[seq.length - 2]) seq.push(k); }
      return { type, seq, phase: 'show', t0: st.t + 450, shown: -1, pos: 0, press: -1, pressT: -9999, lock: 0 };
    }
    const tf = 1 + Math.floor(Math.random() * 5), ta = 1 + Math.floor(Math.random() * 5);
    let f, a; do { f = 1 + Math.floor(Math.random() * 5); a = 1 + Math.floor(Math.random() * 5); } while (Math.abs(f - tf) + Math.abs(a - ta) < 2);
    return { type: 'tune', f, a, tf, ta, lock: 0 };
  }
  // ---- the circuit board: a grid of copper traces, each tile turns a quarter at a tap ----
  // a tile is four bits: which edges its trace reaches (1 up, 2 right, 4 down, 8 left)
  const BT = 24, quarter = (m) => ((m << 1) | (m >> 3)) & 15;
  function makeBoard() {
    const cols = S.fixed >= 3 ? 5 : 4, rows = 3, grid = new Array(cols * rows).fill(0), at = (c, r) => r * cols + c;
    // lay one good route from the power rail (left) to the chip (right)...
    let r = Math.floor(Math.random() * rows); const rs = r, onPath = [];
    for (let c = 0; c < cols; c++) {
      grid[at(c, r)] |= 8; onPath.push(at(c, r));
      const to = Math.random() < 0.7 ? Math.floor(Math.random() * rows) : r, d = Math.sign(to - r);
      while (r !== to) { grid[at(c, r)] |= d > 0 ? 4 : 1; r += d; grid[at(c, r)] |= d > 0 ? 1 : 4; onPath.push(at(c, r)); }
      grid[at(c, r)] |= 2;
    }
    // ...fill the rest of the board with loose bits of trace...
    for (let i = 0; i < grid.length; i++) if (!grid[i]) { let m = pick([5, 3, 3, 7]); for (let k = Math.floor(Math.random() * 4); k > 0; k--) m = quarter(m); grid[i] = m; }
    // ...and knock every tile on the route out of line
    const t = { type: 'board', cols, rows, rs, re: r, grid, sol: grid.slice(), path: onPath, lit: [], ok: false, lock: 0, tap: -1, tapT: -9999 };
    do { for (const i of onPath) { t.grid[i] = t.sol[i]; for (let k = 1 + Math.floor(Math.random() * 3); k > 0; k--) t.grid[i] = quarter(t.grid[i]); } boardFlow(t); } while (t.ok);
    return t;
  }
  function boardFlow(t) {
    const lit = new Array(t.cols * t.rows).fill(false), at = (c, r) => r * t.cols + c;
    t.lit = lit; t.ok = false;
    if (!(t.grid[at(0, t.rs)] & 8)) return;
    const todo = [[0, t.rs]]; lit[at(0, t.rs)] = true;
    while (todo.length) {
      const [c, r] = todo.pop(), m = t.grid[at(c, r)];
      for (const [bit, dc, dr, back] of [[1, 0, -1, 4], [2, 1, 0, 8], [4, 0, 1, 1], [8, -1, 0, 2]]) {
        const c2 = c + dc, r2 = r + dr;
        if (!(m & bit) || c2 < 0 || r2 < 0 || c2 >= t.cols || r2 >= t.rows) continue;
        const j = at(c2, r2);
        if (!lit[j] && (t.grid[j] & back)) { lit[j] = true; todo.push([c2, r2]); }
      }
    }
    const end = at(t.cols - 1, t.re);
    t.ok = lit[end] && !!(t.grid[end] & 2);
  }
  const boardGeo = (t) => ({ x0: Math.round(G.in.x + (G.in.w - t.cols * BT) / 2), y0: G.in.y + 7 });
  function rotate(t, c, r) {
    if (t.lock || c < 0 || r < 0 || c >= t.cols || r >= t.rows) return;
    const i = r * t.cols + c;
    t.grid[i] = quarter(t.grid[i]); t.tap = i; t.tapT = st.t; sfx('tick');
    boardFlow(t);
    if (t.ok) { t.lock = 1; sfx('ding'); }
  }

  // ---- the button test: the cabinet plays a pattern on its four buttons; play it back ----
  const STEP = 430, BTN = [P.red3, P.gold3, P.green3, P.blue3], BTN_HI = [P.red5, P.gold4, P.green4, P.blue4];
  const btnPos = (k) => ({ x: Math.round(G.in.x + G.in.w / 2 + (k - 1.5) * 38), y: G.in.y + 52 });
  function press(t, k) {
    if (t.lock || t.phase !== 'input') return;
    t.press = k; t.pressT = st.t;
    if (k === t.seq[t.pos]) {
      sfx('note', k); t.pos++;
      if (t.pos >= t.seq.length) { t.lock = 1; sfx('ding'); }
    } else {
      const b = btnPos(k); spark(b.x, b.y);
      t.pos = 0; t.phase = 'show'; t.t0 = st.t + 750; t.shown = -1;      // wrong: the machine plays it again
    }
  }

  function newCab() {
    let k; do { k = Math.floor(Math.random() * CABS.length); } while (k === S.last);
    S.last = k;
    let count = done() < 2 ? 1 : done() < 6 ? 2 : 3;
    if (EV && EV.id === 'tourney') count = S.fixed < 4 ? 2 : 3;          // tournament machines: never an easy one
    let types = shuffle(KINDS.slice()).slice(0, count);
    // never the same single job twice running: every shift should show off the bench
    if (count === 1 && types[0] === S.lastKind) types = [pick(KINDS.filter((k) => k !== S.lastKind))];
    S.lastKind = types[0];
    if (EV && EV.id === 'blackout' && !types.includes('fuses')) types[0] = 'fuses';   // the storm got every fuse box
    S.cab = { spec: CABS[k], types, tasks: null, ti: 0, clean: true, phase: 'in', t: 0, work: 0, flash: 0 };
    S.drag = S.sel = null;
  }
  const task = () => (S.cab && S.cab.phase === 'work' ? S.cab.tasks[S.cab.ti] : null);

  function spark(x, y) {
    S.spark = { x, y, t: 0 }; S.shake = 220; S.clock -= 2000; S.combo = 0;
    if (S.cab) S.cab.clean = false;
    M.float(x, y - 10, '-2 SEC', P.red4, 3); sfx('zap');
    if (Math.random() < 0.5) macSay(pick(['Easy! That one is live.', 'Sparks are bad. Remember that.', 'Wrong one, kid.']), 'wow');
  }
  function taskDone() {
    const c = S.cab; sfx('good');
    c.ti++; S.drag = S.sel = null;
    if (c.ti >= c.tasks.length) {
      const secs = c.work / 1000, n = c.tasks.length;
      if (c.clean) S.combo++;
      const pay = PAYS.base + PAYS.perFault * n + clamp(Math.round((n * 7 - secs) / 5), 0, PAYS.speedMax) + Math.min(PAYS.comboMax, Math.floor(S.combo / 2));
      S.earned += pay; S.fixed++;
      c.phase = 'fixed'; c.t = 0; c.flash = 200;
      M.float(G.cx + 36, G.cab.y - 4, '+$' + pay, P.gold3, 5); sfx('coin'); sfx('ding');
      if (S.fixed === 1 || S.fixed % 3 === 0) macSay(pick(['Good as new!', 'Hear that hum? Beautiful.', 'That is how it is done.']), 'happy');
    }
  }

  // ---------- layout + room ----------
  function layout() {
    const W = st.W, VH = st.VH;
    G.mac = W >= 372;
    const gw = 76 + 12 + 176;
    G.x0 = Math.round(G.mac ? Math.max(84, (W - gw) / 2 + 12) : (W - gw) / 2);
    G.floor = VH - 16;
    G.cab = { x: G.x0, y: G.floor - 114, w: 76, h: 114 };
    G.cx = G.x0;
    G.p = { x: G.x0 + 88, y: VH - 136, w: 176, h: 126 };
    G.in = { x: G.p.x + 6, y: G.p.y + 22, w: 164, h: 98 };
    paintRoom();
  }
  function paintRoom() {
    const W = st.W, VH = st.VH;
    bg = document.createElement('canvas'); bg.width = W; bg.height = VH;
    const c = bg.getContext('2d'), rnd = PX.rng(31);
    // back wall + pegboard
    PX.vbands(c, 0, 0, W, G.floor, ['#1a1530', '#211a3a', '#281d47', '#2f2456']);
    const py = Math.max(24, G.p.y - 54), ph = Math.min(44, G.p.y - py - 6);
    if (ph > 20) {
      R(c, 10, py - 1, W - 20, ph + 2, '#120d1f'); R(c, 11, py, W - 22, ph, '#6b4a2e'); R(c, 11, py, W - 22, 1, '#8a6238');
      for (let y = py + 4; y < py + ph - 2; y += 6) for (let x = 15; x < W - 14; x += 6) R(c, x, y, 1, 1, '#4a321f');
      // tools on hooks
      let x = 24;
      const tools = [
        (x, y) => { R(c, x + 2, y + 6, 3, 20, P.gray4); R(c, x, y, 7, 7, P.gray4); R(c, x + 2, y, 3, 4, '#6b4a2e'); R(c, x + 2, y + 6, 1, 20, P.gray5); },
        (x, y) => { R(c, x + 3, y + 10, 3, 18, P.wood5); R(c, x, y + 2, 9, 8, P.gray3); R(c, x, y + 2, 9, 2, P.gray5); },
        (x, y) => { R(c, x + 2, y, 2, 16, P.gray4); R(c, x + 1, y + 16, 4, 12, P.red3); R(c, x + 1, y + 16, 1, 12, P.red4); },
        (x, y) => { R(c, x + 1, y, 2, 12, P.gray4); R(c, x + 5, y, 2, 12, P.gray4); R(c, x, y + 12, 3, 14, P.teal2); R(c, x + 5, y + 12, 3, 14, P.teal2); R(c, x + 2, y + 9, 4, 4, P.gray3); },
        (x, y) => { R(c, x, y + 4, 12, 3, P.gold3); R(c, x, y + 4, 12, 1, P.gold4); R(c, x + 10, y, 3, 12, P.gray3); for (let k = 1; k < 10; k += 2) R(c, x + k, y + 5, 1, 2, P.ink); },
        (x, y) => { PX.disc(c, x + 6, y + 10, 7, P.gray2); PX.disc(c, x + 6, y + 10, 5, P.red3); PX.disc(c, x + 6, y + 10, 2, P.gray5); },
      ];
      let k = 0;
      while (x < W - 40) {
        if (Math.abs(x - W / 2) > 62) { tools[k % tools.length](x, py + 6); k++; }
        x += 22 + Math.floor(rnd() * 8);
      }
    }
    const sw = PX.textW("MAC'S FIX-IT", 5, 1);
    const sy = Math.max(26, py + Math.floor(ph / 2) - 7);
    R(c, W / 2 - sw / 2 - 8, sy - 6, sw + 16, 20, '#1c1432'); PX.frame(c, W / 2 - sw / 2 - 8, sy - 6, sw + 16, 20, '#120d1f');
    PX.neon(c, "MAC'S FIX-IT", Math.round(W / 2 - sw / 2), sy, P.teal3, P.teal2, 5, 1, true);
    G.sign = { x: W / 2, y: sy + 4 };
    // floor
    R(c, 0, G.floor, W, VH - G.floor, '#1a1528'); R(c, 0, G.floor, W, 1, '#120d1f');
    for (let x = 0; x < W; x += 16) R(c, x + (0), G.floor + 1, 8, 7, '#272636');
    for (let x = 8; x < W; x += 16) R(c, x, G.floor + 8, 8, 8, '#272636');
    // service panel: steel plate with a header and a circuit board inside
    const p = G.p, q = G.in;
    R(c, p.x - 1, p.y - 1, p.w + 2, p.h + 2, '#120d1f');
    R(c, p.x, p.y, p.w, p.h, P.gray3); R(c, p.x, p.y, p.w, 1, P.gray5); R(c, p.x, p.y + p.h - 2, p.w, 2, P.gray2);
    for (const [x, y] of [[3, 3], [p.w - 5, 3], [3, p.h - 6], [p.w - 5, p.h - 6]]) { R(c, p.x + x, p.y + y, 2, 2, P.gray1); R(c, p.x + x, p.y + y, 1, 1, P.gray5); }
    R(c, p.x + 8, p.y + 4, p.w - 16, 14, '#120d1f'); R(c, p.x + 9, p.y + 5, p.w - 18, 12, '#1c1432');
    R(c, q.x - 1, q.y - 1, q.w + 2, q.h + 2, '#120d1f');
    R(c, q.x, q.y, q.w, q.h, '#143f30');
    for (let i = 0; i < 26; i++) {
      const x = q.x + 4 + Math.floor(rnd() * (q.w - 30)), y = q.y + 4 + Math.floor(rnd() * (q.h - 8)), len = 8 + Math.floor(rnd() * 22);
      R(c, x, y, len, 1, '#1c5a42'); if (rnd() < 0.6) R(c, x + len, y, 1, 3 + Math.floor(rnd() * 8), '#1c5a42');
      if (rnd() < 0.4) R(c, x - 1, y - 1, 2, 2, '#2c9150');
    }
  }

  // ---------- drawing pieces ----------
  function drawCab(c, x, y, cab, t) {
    const sp = cab.spec, lit = cab.phase === 'fixed' || cab.phase === 'out';
    const body = sp.body, dk = PX.dark(body, 0.3), lt = PX.lite(body, 0.25);
    // silhouette
    R(c, x + 3, y - 1, 70, 2, '#120d1f'); R(c, x + 1, y + 1, 74, 113, '#120d1f');
    R(c, x + 4, y, 68, 113, body); R(c, x + 2, y + 2, 2, 111, dk); R(c, x + 72, y + 2, 2, 111, dk);
    R(c, x + 4, y, 68, 1, lt);
    // marquee
    R(c, x + 6, y + 2, 64, 13, '#120d1f'); R(c, x + 7, y + 3, 62, 11, lit ? sp.trim : PX.dark(sp.trim, 0.62));
    PX.textC(c, sp.name, x + 38, y + 6, lit ? '#120d1f' : PX.dark(sp.trim, 0.3), 3);
    // screen
    R(c, x + 8, y + 18, 60, 44, '#120d1f'); R(c, x + 10, y + 20, 56, 40, '#0b0814');
    const sx = x + 12, sy = y + 22, sw = 52, sh = 36;
    if (lit) {
      R(c, sx, sy, sw, sh, '#152a5c');
      for (let k = 0; k < 6; k++) R(c, sx, sy + 28 + (k > 2 ? 2 : 0) + (k % 3) * 2, sw, 2, [P.red3, P.gold3, P.green3, P.teal3, P.blue3, P.plum3][k]);
      const bx = sx + 4 + Math.abs(((t / 22) % 84) - 42), by = sy + 4 + Math.abs(((t / 31) % 36) - 18);
      R(c, Math.round(bx), Math.round(by), 3, 3, P.white);
      if (Math.floor(t / 300) % 2) PX.textC(c, 'READY', sx + sw / 2, sy + 10, P.gold3, 3);
    } else {
      let seed = (Math.floor(t / 80) * 9301 + 49297) % 233280;
      for (let j = 0; j < sh; j += 2) for (let i = 0; i < sw; i += 2) {
        seed = (seed * 9301 + 49297) % 233280;
        const v = seed / 233280;
        R(c, sx + i, sy + j, 2, 2, v < 0.5 ? '#1a1528' : v < 0.8 ? '#45435a' : '#a7a5bb');
      }
      if (Math.floor(t / 500) % 2) { R(c, sx + 12, sy + 13, 28, 10, '#120d1f'); PX.textC(c, 'ERROR', sx + sw / 2, sy + 16, P.red4, 3); }
    }
    if (cab.flash > 0) { c.globalAlpha = clamp(cab.flash / 200, 0, 1); R(c, sx, sy, sw, sh, P.white); c.globalAlpha = 1; }
    // control deck
    R(c, x + 2, y + 64, 72, 12, '#120d1f'); R(c, x + 3, y + 65, 70, 10, PX.lite(body, 0.12)); R(c, x + 3, y + 65, 70, 1, lt);
    R(c, x + 16, y + 62, 2, 6, P.gray4); PX.disc(c, x + 17, y + 61, 2, P.red3);
    for (let k = 0; k < 3; k++) { R(c, x + 40 + k * 9, y + 68, 5, 4, '#120d1f'); R(c, x + 41 + k * 9, y + 68, 3, 3, [P.gold3, P.teal3, P.pink3][k]); }
    // lower body: stripes + coin door
    R(c, x + 4, y + 80, 68, 3, sp.trim); R(c, x + 4, y + 86, 68, 1, sp.trim);
    R(c, x + 24, y + 91, 28, 18, '#120d1f'); R(c, x + 25, y + 92, 26, 16, P.gray2); R(c, x + 25, y + 92, 26, 1, P.gray4);
    R(c, x + 30, y + 96, 5, 7, '#120d1f'); R(c, x + 41, y + 96, 5, 7, '#120d1f');
    R(c, x + 31, y + 97, 3, 2, lit ? P.red3 : P.red1); R(c, x + 42, y + 97, 3, 2, lit ? P.red3 : P.red1);
    R(c, x + 6, y + 112, 10, 3, '#120d1f'); R(c, x + 60, y + 112, 10, 3, '#120d1f');
    if (lit) { PX.glow(c, x + 38, y + 40, 40, '#4c97f2', 0.22); PX.glow(c, x + 38, y + 8, 30, sp.trim, 0.18); }
  }

  const SYM = [[[1, 1]], [[0, 1], [1, 1], [2, 1]], [[1, 0], [1, 1], [1, 2]], [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]], [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], [[0, 0], [1, 0], [2, 0], [0, 2], [1, 2], [2, 2], [0, 1], [2, 1]]];
  function plug(c, x, y, col, done, sel, flip) {
    R(c, x - 7, y - 5, 14, 10, '#120d1f');
    R(c, x - 6, y - 4, 12, 8, done ? PX.dark(WIRE[col], 0.25) : WIRE[col]); R(c, x - 6, y - 4, 12, 1, WIRE_HI[col]);
    for (const [i, j] of SYM[col]) R(c, x - 1 + i * 1 - (flip ? 0 : 0), y - 1 + j, 1, 1, '#120d1f');
    R(c, x + (flip ? -10 : 7), y - 2, 3, 4, P.gray4);
    if (sel) PX.frame(c, x - 9, y - 7, 18, 14, P.white);
  }
  function wire(c, x1, y1, x2, y2, col) {
    const sag = 6 + Math.abs(y2 - y1) * 0.15;
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k <= 60; k++) {
      const u = k / 60, x = x1 + (x2 - x1) * u, y = y1 + (y2 - y1) * u + Math.sin(u * Math.PI) * sag;
      if (pass === 0) R(c, Math.round(x) - 1, Math.round(y) - 1, 3, 4, '#120d1f');
      else { R(c, Math.round(x), Math.round(y), 2, 2, WIRE[col]); R(c, Math.round(x), Math.round(y), 1, 1, WIRE_HI[col]); }
    }
  }
  const wy = (t, i) => Math.round(G.in.y + 10 + i * (G.in.h - 20) / (t.n - 1));
  const wxL = () => G.in.x + 16, wxR = () => G.in.x + G.in.w - 16;
  function terminalAt(t, x, y) {
    for (const side of ['L', 'R']) {
      const tx = side === 'L' ? wxL() : wxR();
      if (Math.abs(x - tx) > 18) continue;
      for (let i = 0; i < t.n; i++) if (Math.abs(y - wy(t, i)) <= Math.min(9, (G.in.h - 20) / (t.n - 1) / 2 + 1)) {
        const col = side === 'L' ? t.left[i] : t.right[i];
        return { side, i, col };
      }
    }
    return null;
  }
  const fusePos = (t, k) => { const cols = t.n / 2, col = k % cols, row = Math.floor(k / cols); return { x: Math.round(G.in.x + (col + 0.5) * G.in.w / cols), y: G.in.y + 24 + row * 44 }; };
  const PERIOD = 1900;
  function fuseLit(t, k) {
    const cols = t.n / 2, col = k % cols, ph = ((st.t - t.t0) % PERIOD) / PERIOD;
    const at = (col + 0.5) / cols * 0.62;
    return ph >= at && ph < at + 0.15;
  }
  const TUNE = () => ({ sx: G.in.x + 8, sy: G.in.y + 4, sw: G.in.w - 16, sh: 52, by: G.in.y + 68 });
  function tuneBtns() {
    const q = TUNE(), out = [];
    for (let k = 0; k < 2; k++) {
      const x = G.in.x + 4 + k * 82;
      out.push({ k, d: -1, x: x, y: q.by, w: 16, h: 16 }, { k, d: 1, x: x + 58, y: q.by, w: 16, h: 16 });
    }
    return out;
  }

  function drawTask(c, t) {
    const q = G.in, now = st.t;
    if (t.type === 'wires') {
      for (let i = 0; i < t.n; i++) if (t.done[t.left[i]]) wire(c, wxL() + 8, wy(t, i), wxR() - 8, wy(t, t.right.indexOf(t.left[i])), t.left[i]);
      const act = S.drag || S.sel;
      if (S.drag) { const fx = S.drag.side === 'L' ? wxL() + 8 : wxR() - 8; wire(c, fx, wy(t, S.drag.i), clamp(S.px, q.x + 2, q.x + q.w - 3), clamp(S.py, q.y + 2, q.y + q.h - 4), S.drag.col); }
      for (let i = 0; i < t.n; i++) {
        plug(c, wxL(), wy(t, i), t.left[i], t.done[t.left[i]], act && act.side === 'L' && act.i === i, false);
        plug(c, wxR(), wy(t, i), t.right[i], t.done[t.right[i]], act && act.side === 'R' && act.i === i, true);
      }
    } else if (t.type === 'fuses') {
      const ph = ((now - t.t0) % PERIOD) / PERIOD;
      if (ph < 0.72) { const x = Math.round(q.x + (ph / 0.62) * q.w); if (x < q.x + q.w) { R(c, x, q.y + 1, 1, q.h - 2, P.teal3); R(c, x - 1, q.y + 1, 1, q.h - 2, '#1c5a42'); } }
      for (let k = 0; k < t.n; k++) {
        const f = fusePos(t, k), bad = t.blown.includes(k), fixed = t.fixed.includes(k), lit = fixed || (!bad && fuseLit(t, k));
        R(c, f.x - 8, f.y - 16, 16, 32, '#120d1f'); R(c, f.x - 7, f.y - 15, 14, 30, '#0f2f24');
        R(c, f.x - 5, f.y - 13, 10, 5, fixed ? P.green3 : P.gray4); R(c, f.x - 5, f.y - 13, 10, 1, fixed ? P.green4 : P.gray5);
        R(c, f.x - 5, f.y + 8, 10, 5, fixed ? P.green3 : P.gray4); R(c, f.x - 5, f.y + 12, 10, 1, P.gray2);
        R(c, f.x - 4, f.y - 8, 8, 16, lit ? '#fff2a6' : '#3a4f5a'); R(c, f.x - 4, f.y - 8, 1, 16, lit ? P.white : '#56707c');
        R(c, f.x, f.y - 8, 1, 16, lit ? P.gold2 : '#1c2a30');
        if (bad && !fixed) R(c, f.x - 1, f.y - 1, 3, 2, '#3a4f5a');
        if (lit) PX.glow(c, f.x, f.y, 13, fixed ? '#6dd169' : '#ffd13d', 0.4);
      }
      PX.textC(c, 'WATCH THE PULSE - DEAD FUSES STAY DARK', q.x + q.w / 2, q.y + q.h - 8, '#6dd169', 3);
    } else if (t.type === 'board') {
      const g = boardGeo(t), mid = BT / 2, done = t.ok;
      // power rail on the left, the chip it has to reach on the right
      const sy = g.y0 + t.rs * BT + mid, ey = g.y0 + t.re * BT + mid, ex = g.x0 + t.cols * BT;
      const live = !!(t.grid[t.rs * t.cols] & 8);
      R(c, g.x0 - 18, sy - 9, 14, 18, '#120d1f'); R(c, g.x0 - 17, sy - 8, 12, 16, P.gold2); R(c, g.x0 - 17, sy - 8, 12, 2, P.gold4);
      for (const [i, j] of [[2, 0], [1, 1], [0, 2], [1, 2], [2, 2], [1, 3], [0, 4]]) R(c, g.x0 - 13 + i * 2, sy - 5 + j * 2, 2, 2, '#120d1f');
      R(c, g.x0 - 4, sy - 2, 4, 4, live ? P.gold4 : '#2c9150');
      R(c, ex + 4, ey - 11, 16, 22, '#120d1f'); R(c, ex + 5, ey - 10, 14, 20, done ? P.green3 : '#2b2940'); R(c, ex + 5, ey - 10, 14, 1, done ? P.green4 : '#45435a');
      for (let k = 0; k < 4; k++) { R(c, ex + 2, ey - 8 + k * 5, 3, 2, P.gray4); R(c, ex + 19, ey - 8 + k * 5, 3, 2, P.gray4); }
      R(c, ex + 9, ey - 3, 6, 6, done ? P.white : (Math.floor(now / 400) % 2 ? P.red4 : P.red2));
      R(c, ex, ey - 2, 4, 4, done ? P.green4 : '#2c9150');
      if (done) PX.glow(c, ex + 12, ey, 22, '#6dd169', 0.5);
      for (let r = 0; r < t.rows; r++) for (let q2 = 0; q2 < t.cols; q2++) {
        const i = r * t.cols + q2, m = t.grid[i], x = g.x0 + q2 * BT, y = g.y0 + r * BT, on = t.lit[i];
        const flash = t.tap === i && now - t.tapT < 140;
        R(c, x, y, BT - 1, BT - 1, '#120d1f'); R(c, x + 1, y + 1, BT - 3, BT - 3, flash ? '#1c5a42' : '#0f2f24');
        R(c, x + 1, y + 1, BT - 3, 1, '#184a38');
        const col = done ? P.green4 : on ? P.gold3 : '#3b7f5c', hi = done ? P.white : on ? P.gold4 : '#56a57c';
        if (m & 1) { R(c, x + mid - 3, y + 1, 5, mid - 1, col); R(c, x + mid - 3, y + 1, 1, mid - 1, hi); }
        if (m & 4) { R(c, x + mid - 3, y + mid, 5, mid - 2, col); R(c, x + mid - 3, y + mid, 1, mid - 2, hi); }
        if (m & 8) { R(c, x + 1, y + mid - 3, mid - 1, 5, col); R(c, x + 1, y + mid - 3, mid - 1, 1, hi); }
        if (m & 2) { R(c, x + mid, y + mid - 3, mid - 2, 5, col); R(c, x + mid, y + mid - 3, mid - 2, 1, hi); }
        R(c, x + mid - 4, y + mid - 4, 7, 7, col); R(c, x + mid - 2, y + mid - 2, 3, 3, '#120d1f'); R(c, x + mid - 4, y + mid - 4, 7, 1, hi);
      }
      if (done && Math.floor(now / 110) % 2) { R(c, q.x + q.w / 2 - 34, q.y + 38, 68, 11, '#120d1f'); PX.textC(c, 'POWER RESTORED', q.x + q.w / 2, q.y + 41, P.green4, 3); }
      PX.textC(c, 'TURN THE TILES - GET POWER TO THE CHIP', q.x + q.w / 2, q.y + q.h - 8, '#6dd169', 3);
    } else if (t.type === 'buttons') {
      const showing = t.phase === 'show', i = showing ? Math.floor((now - t.t0) / STEP) : -1;
      const litShow = showing && i >= 0 && i < t.seq.length && (now - t.t0) % STEP < STEP * 0.68 ? t.seq[i] : -1;
      // status strip: whose turn, and how far along
      R(c, q.x + 6, q.y + 5, q.w - 12, 15, '#120d1f'); R(c, q.x + 7, q.y + 6, q.w - 14, 13, '#0b1f1a');
      const label = t.lock ? 'ALL GOOD' : showing ? 'WATCH' : 'YOUR TURN';
      PX.text(c, label, q.x + 12, q.y + 10, t.lock ? P.green4 : showing ? (Math.floor(now / 260) % 2 ? P.gold3 : P.gold2) : P.green4, 3);
      for (let k = 0; k < t.seq.length; k++) {
        const px = q.x + q.w - 14 - (t.seq.length - 1 - k) * 9;
        R(c, px, q.y + 9, 7, 7, '#120d1f'); R(c, px + 1, q.y + 10, 5, 5, k < t.pos ? P.green3 : showing && k === i ? P.gold3 : '#1c5a42');
      }
      for (let k = 0; k < 4; k++) {
        const b = btnPos(k), on = litShow === k || (t.press === k && now - t.pressT < 190), dn = on ? 2 : 0;
        PX.disc(c, b.x, b.y + 4, 17, '#120d1f'); PX.disc(c, b.x, b.y + 3, 16, P.gray2); PX.disc(c, b.x, b.y + 2, 16, P.gray4);
        PX.disc(c, b.x, b.y + 1 + dn, 13, '#120d1f');
        PX.disc(c, b.x, b.y + dn, 12, on ? BTN_HI[k] : PX.dark(BTN[k], 0.42));
        PX.disc(c, b.x - 3, b.y - 3 + dn, 4, on ? PX.lite(BTN_HI[k], 0.45) : PX.dark(BTN[k], 0.2));
        if (on) PX.glow(c, b.x, b.y, 24, BTN[k], 0.3);
      }
      PX.textC(c, 'WATCH THE LIGHTS, THEN PLAY THEM BACK', q.x + q.w / 2, q.y + q.h - 8, '#6dd169', 3);
    } else {
      const u = TUNE();
      R(c, u.sx - 1, u.sy - 1, u.sw + 2, u.sh + 2, '#120d1f'); R(c, u.sx, u.sy, u.sw, u.sh, '#0b1f1a');
      for (let x = u.sx + 12; x < u.sx + u.sw; x += 12) R(c, x, u.sy, 1, u.sh, '#123a2e');
      for (let y = u.sy + 13; y < u.sy + u.sh; y += 13) R(c, u.sx, y, u.sw, 1, '#123a2e');
      const mid = u.sy + u.sh / 2, phs = now / 260;
      for (let x = 0; x < u.sw; x++) {
        const a1 = Math.sin((x / u.sw) * t.tf * Math.PI * 2 + phs) * t.ta * 4.4;
        if (x % 3 !== 2) R(c, u.sx + x, Math.round(mid + a1), 1, 2, '#2c9150');
      }
      for (let x = 0; x < u.sw; x++) {
        const a2 = Math.sin((x / u.sw) * t.f * Math.PI * 2 + phs) * t.a * 4.4;
        R(c, u.sx + x, Math.round(mid + a2), 1, 2, t.lock ? P.green4 : P.gold3);
      }
      if (t.lock && Math.floor(now / 110) % 2) { R(c, u.sx + u.sw / 2 - 30, mid - 6, 60, 11, '#120d1f'); PX.textC(c, 'SIGNAL LOCKED', u.sx + u.sw / 2, mid - 3, P.green4, 3); }
      const names = ['WAVES', 'HEIGHT'], vals = [t.f, t.a];
      for (const b of tuneBtns()) M.btn(c, b.x, b.y, b.w, b.h - 3, b.d < 0 ? '<' : '>', { col: P.teal3, lo: P.teal2, hi: P.teal4 });
      for (let k = 0; k < 2; k++) {
        const x = G.in.x + 4 + k * 82;
        PX.textC(c, names[k], x + 37, u.by - 8, P.green4, 3);
        for (let v = 1; v <= 5; v++) { R(c, x + 19 + (v - 1) * 7.6, u.by + 3, 6, 8, '#120d1f'); R(c, x + 20 + (v - 1) * 7.6, u.by + 4, 4, 6, v <= vals[k] ? P.gold3 : '#1c5a42'); }
      }
      PX.textC(c, 'MATCH THE YELLOW WAVE TO THE GREEN ONE', q.x + q.w / 2, q.y + q.h - 8, '#6dd169', 3);
    }
  }

  // ---------- update / draw ----------
  function update(dt) {
    if (S.over) return;
    S.clock -= dt;
    if (S.clock <= 0) { end(); return; }
    const c = S.cab;
    if (c) {
      c.t += dt; if (c.flash > 0) c.flash -= dt;
      if (c.phase === 'in' && c.t >= 380) { c.phase = 'work'; c.t = 0; c.tasks = c.types.map(makeTask); }
      else if (c.phase === 'work') {
        c.work += dt;
        const t = c.tasks[c.ti];
        if (t && t.lock) { t.lock += dt; if (t.lock > (t.type === 'tune' ? 520 : 460)) taskDone(); }
        else if (t && t.type === 'buttons' && t.phase === 'show') {
          const i = Math.floor((st.t - t.t0) / STEP);
          if (i >= t.seq.length) { t.phase = 'input'; t.pos = 0; }
          else if (i >= 0 && i !== t.shown) { t.shown = i; sfx('note', t.seq[i]); }
        }
      }
      else if (c.phase === 'fixed' && c.t >= 850) { c.phase = 'out'; c.t = 0; }
      else if (c.phase === 'out' && c.t >= 320) newCab();
    }
    if (S.spark) { S.spark.t += dt; if (S.spark.t > 260) S.spark = null; }
    if (S.shake > 0) S.shake -= dt;
    if (S.mac.t > 0) S.mac.t -= dt;
    if (refs) {
      refs.money.textContent = '$' + S.earned; refs.fixed.textContent = S.fixed; refs.combo.textContent = 'x' + S.combo;
      refs.clock.textContent = M.clock(S.clock); refs.clock.parentNode.classList.toggle('low', S.clock < 15000);
    }
  }

  function draw(c) {
    const W = st.W, VH = st.VH, t = st.t;
    if (!bg) return;
    const sh = S.shake > 0 ? Math.round(Math.sin(t / 18) * 2) : 0;
    c.save(); c.translate(sh, 0);
    c.drawImage(bg, 0, 0);
    PX.glow(c, G.sign.x, G.sign.y, 40, '#119c96', 0.2 + 0.03 * Math.sin(t / 260));
    const cab = S.cab;
    if (cab) {
      const slide = cab.phase === 'in' ? (1 - cab.t / 380) : cab.phase === 'out' ? cab.t / 320 : 0;
      const x = Math.round(G.cab.x - slide * (G.cab.x + 90));
      R(c, x + 6, G.floor + 1, 64, 3, 'rgba(8,5,18,.5)');
      drawCab(c, x, G.cab.y, cab, t);
      // header: what is wrong + one pip per fault
      const p = G.p, tk = task();
      const head = cab.phase === 'fixed' || cab.phase === 'out' ? 'FIXED!' : tk ? TITLE[tk.type] : 'NEXT MACHINE';
      PX.text(c, head, p.x + 13, p.y + 8, cab.phase === 'fixed' ? P.green4 : P.gold3, 5);
      for (let k = 0; k < cab.types.length; k++) { const bx = p.x + p.w - 18 - (cab.types.length - 1 - k) * 8; R(c, bx, p.y + 8, 6, 6, '#120d1f'); R(c, bx + 1, p.y + 9, 4, 4, k < cab.ti ? P.green3 : k === cab.ti && tk ? P.gold3 : P.gray2); }
      if (tk) drawTask(c, tk);
      else if (cab.phase !== 'in') { PX.textC(c, cab.spec.name, G.in.x + G.in.w / 2, G.in.y + 36, P.green4, 5); PX.textC(c, 'BACK ON THE FLOOR', G.in.x + G.in.w / 2, G.in.y + 50, '#6dd169', 3); }
    }
    if (S.spark) {
      const k = S.spark, r = 4 + Math.floor(k.t / 30);
      for (let a = 0; a < 8; a++) { const ang = a * Math.PI / 4 + k.t / 60; R(c, Math.round(k.x + Math.cos(ang) * r), Math.round(k.y + Math.sin(ang) * r), 2, 2, a % 2 ? P.gold4 : P.white); }
      PX.glow(c, k.x, k.y, 18, '#fff2a6', 0.5);
    }
    if (G.mac) {
      c.drawImage(Chars.portrait('mac', S.mac.t > 0 ? S.mac.mood : 'neutral', true), 6, VH - 47);
      if (S.mac.t > 0) {
        const lines = M.wrap(S.mac.text.toUpperCase(), 66, 3), h = lines.length * 7 + 5, y = VH - 52 - h;
        M.bubble(c, 4, y, 74, h, 26);
        lines.forEach((ln, k) => PX.text(c, ln, 8, y + 3 + k * 7, '#1c1432', 3));
      }
    }
    c.restore();
  }

  // ---------- input ----------
  function attempt(a, b) {
    const t = task(); if (!t) return;
    if (a.col === b.col) { t.done[a.col] = true; sfx('tick'); if (t.left.every((col) => t.done[col])) taskDone(); }
    else spark((wxL() + wxR()) / 2, (wy(t, a.i) + wy(t, b.i)) / 2);
  }
  function down(x, y) {
    S.px = x; S.py = y;
    const t = task(); if (!st.running || S.over || !t) return;
    if (t.type === 'wires') {
      const h = terminalAt(t, x, y);
      if (!h || t.done[h.col]) { S.sel = null; return; }
      if (S.sel && S.sel.side !== h.side) { const a = S.sel; S.sel = S.drag = null; attempt(a, h); return; }
      S.sel = h; S.drag = h; sfx('blip');
    } else if (t.type === 'fuses') {
      for (let k = 0; k < t.n; k++) {
        const f = fusePos(t, k);
        if (Math.abs(x - f.x) <= 11 && Math.abs(y - f.y) <= 19) {
          if (t.fixed.includes(k)) return;
          if (t.blown.includes(k)) { t.fixed.push(k); sfx('select'); if (t.fixed.length === t.blown.length) taskDone(); }
          else spark(f.x, f.y);
          return;
        }
      }
    } else if (t.type === 'board') {
      const g = boardGeo(t);
      rotate(t, Math.floor((x - g.x0) / BT), Math.floor((y - g.y0) / BT));
    } else if (t.type === 'buttons') {
      for (let k = 0; k < 4; k++) { const b = btnPos(k); if (Math.hypot(x - b.x, y - b.y) <= 18) { press(t, k); return; } }
    } else if (!t.lock) {
      for (const b of tuneBtns()) if (M.hit(b, x, y, 3)) { turn(t, b.k, b.d); return; }
    }
  }
  function turn(t, k, d) {
    if (t.lock) return;
    if (k === 0) t.f = clamp(t.f + d, 1, 5); else t.a = clamp(t.a + d, 1, 5);
    sfx('tick');
    if (t.f === t.tf && t.a === t.ta) { t.lock = 1; sfx('ding'); }
  }
  function move(x, y) { S.px = x; S.py = y; }
  function up(x, y) {
    const t = task(), d = S.drag; S.drag = null;
    if (!t || t.type !== 'wires' || !d) return;
    const h = terminalAt(t, x, y);
    if (h && h.side !== d.side && !t.done[h.col]) { S.sel = null; attempt(d, h); }
  }
  function key(k) {
    const t = task(); if (!t) return false;
    if (t.type === 'buttons' && k >= '1' && k <= '4') { press(t, +k - 1); return; }
    if (t.type !== 'tune') return false;
    if (k === 'arrowleft') turn(t, 0, -1); else if (k === 'arrowright') turn(t, 0, 1);
    else if (k === 'arrowdown') turn(t, 1, -1); else if (k === 'arrowup') turn(t, 1, 1);
    else return false;
  }

  // ---------- end of shift ----------
  function end() {
    if (S.over) return;
    S.over = true;
    const mult = L ? L.repairMult() : 1;
    let pay = Math.round(S.earned * mult);
    const rows = [['Fixed ' + S.fixed + ' machines', 'Repair pay $' + S.earned]];
    if (mult > 1) rows.push(['Rank and busy-arcade bonus', '+$' + (pay - S.earned)]);
    if (EV && EV.pay > 1) { const extra = Math.round(pay * (EV.pay - 1)); rows.push([EV.name, '+$' + extra]); pay += extra; }
    const great = S.fixed >= 7, ok = S.fixed >= 4;
    const record = (paid) => { L.bump('cabs', S.fixed); L.maxStat('bestCabs', S.fixed); L.maxStat('bestRepair', paid); };
    M.finish({ kind: 'repair', from: 'mac', who: 'mac', whoName: 'Mac', title: 'Shift over', pay, good: PAYS.good, rows, record,
      mood: great ? 'happy' : ok ? 'smile' : 'neutral',
      quote: great ? 'You sure you have never done this before?' : ok ? 'Solid work. The floor is humming again.' : 'Stubborn machines tonight. It happens.' });
  }

  function boot() {
    refs = M.hud([{ id: 'money', icon: 'coin', text: '$0' }, { id: 'fixed', icon: 'wrench' }, { id: 'combo', icon: 'flame', text: 'x0' }, { id: 'clock', icon: 'clock', text: M.clock(SHIFT_MS), cls: 'clock' }],
      () => UI.confirm('Clock out early?', 'You keep what you have earned so far. The shift still counts.', 'Clock out', 'Keep working', end));
    M.start({ canvas: document.getElementById('stage'), layout, update, draw, down, move, up, key, bars: ['#1a1530', '#1a1528'] });
    M.brief({ title: EV ? EV.name : 'Repair bench', icon: 'wrench', who: 'mac', from: 'mac',
      notes: (JOB.name ? [['star', 'Rank ' + JOB.rank + ': ' + JOB.name, (JOB.bonus ? 'Shift pay +' + JOB.bonus + '%. ' : '') + (HEAT ? 'Machines come in with more wrong with them.' : 'Fix cabinets to rank up: tougher machines, better pay.')]] : []).concat(EV ? [[EV.icon, EV.name, EV.desc + ' Pay x' + EV.pay + '.']] : []),
      quote: EV && EV.id === 'blackout' ? 'Lightning hit the pole out back. Every fuse box in here is cooked.'
        : EV && EV.id === 'tourney' ? 'Regional high-score qualifier this weekend. These have to be PERFECT, and we are short on time.'
        : 'Five kinds of broken in this arcade. Every machine is a different headache.',
      steps: [['bolt', '<b>Wires:</b> drag each plug to its colour.'], ['bang', '<b>Fuses:</b> tap the ones the pulse leaves dark.'],
        ['gear', '<b>Signal:</b> step the dials until the waves match.'], ['chip', '<b>Circuit:</b> turn tiles until power reaches the chip.'],
        ['pad', '<b>Buttons:</b> watch the lights, then play them back.'], ['coin', 'Clean, fast repairs build a streak. Sparks cost 2 seconds.']],
      onStart: () => { newCab(); macSay('First one is rolling in.', 'smile'); } });
    window.__ar = { S, G, task, down, up, move, end, wy, wxL, wxR, fusePos, turn, EV, SHIFT_MS, KINDS, makeTask, boardGeo, BT, rotate, btnPos, press, STEP };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
