// world.js — paints Strike Valley Lanes: one long side-scrolling room, drawn in
// code. build() returns the lit background, depth-sorted props, the glow layer
// and the per-frame animation hooks. Needs px.js. Plain global `World`.
const World = (() => {
  'use strict';
  const { P, R, dither, vbands, frame, disc, glow, text, textC, textW, neon, dark, lite, mix, rng } = PX;
  const H = 240, W = 1216, FLOOR = 196, WALK = 217;

  // ---- lanes geometry (one-point perspective toward the pin decks) ----
  const LX0 = 282, PITCH = 46, GUT = 5, LANE_W = 36, NL = 8;
  const LCX = LX0 + NL * PITCH / 2, L_TOP = 118, L_FOUL = 176;
  const lsc = (y) => 0.78 + 0.22 * (Math.max(L_TOP, Math.min(FLOOR, y)) - L_TOP) / (FLOOR - L_TOP);
  const lpx = (x, y) => Math.round(LCX + (x - LCX) * lsc(y));
  const laneCx = (i) => LX0 + i * PITCH + PITCH / 2;

  // where things are (world x) — the game reads these for stations & NPC spots
  const SPOTS = {
    door: 34, gus: 150, board: 246, lanes: 464, jukebox: 668, rosa: 770, mac: 958, claw: 1019, sal: 1128,
    bounds: [18, W - 20],
  };

  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  function carpet(c, x0, y0, w, h, seed) {
    c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip();
    vbands(c, x0, y0, w, h, ['#211841', '#261c4b', '#2b2054']);
    const r = rng(seed), base = '#261c4b';
    const cols = ['#3ddfcd', '#ff7ab6', '#ffd13d', '#a257d6', '#4c97f2', '#f26a59'];
    const n = Math.floor(w * h / 46);
    for (let i = 0; i < n; i++) {
      const x = x0 + Math.floor(r() * w), y = y0 + Math.floor(r() * h);
      c.fillStyle = mix(cols[Math.floor(r() * cols.length)], base, 0.5);
      const k = Math.floor(r() * 5);
      if (k === 0) for (let j = 0; j < 5; j++) c.fillRect(x + j, y + (j & 1), 1, 1);
      else if (k === 1) { c.fillRect(x, y, 3, 1); c.fillRect(x + 1, y - 1, 1, 1); }
      else if (k === 2) { c.fillRect(x, y, 1, 1); c.fillRect(x + 1, y + 1, 1, 1); c.fillRect(x + 2, y, 1, 1); c.fillRect(x + 3, y + 1, 1, 1); }
      else if (k === 3) c.fillRect(x, y, 2, 1);
      else { c.fillRect(x, y, 2, 2); }
    }
    c.restore();
  }
  function brick(c, x0, y0, w, h, cols, mortar) {
    R(c, x0, y0, w, h, mortar);
    const r = rng(x0 * 31 + y0);
    for (let j = 0; j * 5 < h; j++) for (let i = -1; i * 10 < w; i++) {
      const bx = x0 + i * 10 + (j & 1 ? 5 : 0), by = y0 + j * 5;
      const xa = Math.max(x0, bx), xb = Math.min(x0 + w, bx + 9);
      if (xb <= xa) continue;
      const hh = Math.min(4, y0 + h - by);
      R(c, xa, by, xb - xa, hh, cols[Math.floor(r() * cols.length)]);
    }
  }
  function ball(c, x, y, r, col) {
    disc(c, x, y, r, col);
    c.fillStyle = dark(col, 0.35);
    for (let j = -r; j <= r; j++) { const hw = Math.floor(Math.sqrt(r * r - j * j + r * 0.8)); if (j > 0) c.fillRect(x + hw - 1, y + j, 2, 1); }
    c.fillRect(x - 1, y + r, 3, 1);
    c.fillStyle = lite(col, 0.55); c.fillRect(x - Math.ceil(r / 2), y - Math.ceil(r / 2), Math.max(1, Math.floor(r / 2)), 1);
    c.fillRect(x - Math.ceil(r / 2) - (r > 3 ? 1 : 0), y - Math.ceil(r / 2) + 1, 1, r > 3 ? 2 : 1);
    if (r >= 4) { c.fillStyle = dark(col, 0.6); c.fillRect(x + 1, y - 2, 1, 1); c.fillRect(x + 3, y - 1, 1, 1); c.fillRect(x + 1, y, 1, 1); }
  }
  function pendant(c, e, x, yTop, len, col) {
    R(c, x, yTop, 1, len, '#120d1f');
    R(c, x - 5, yTop + len, 11, 2, dark(col, 0.2)); R(c, x - 4, yTop + len - 2, 9, 2, col); R(c, x - 2, yTop + len - 4, 5, 2, dark(col, 0.15));
    R(e, x - 3, yTop + len + 2, 7, 2, '#fff2a6'); R(e, x - 2, yTop + len + 4, 5, 1, '#ffd13d');
  }

  // =====================================================================
  function build(opt = {}) {
    const up = opt.upgrades || {};
    const slot = opt.slot == null ? 2 : opt.slot;          // 0 afternoon · 1 evening · 2 night
    const bg = mk(W, H), emis = mk(W, H), lm = mk(W, H), glowMap = mk(W, H);
    const c = bg.getContext('2d'), e = emis.getContext('2d'), gl = glowMap.getContext('2d');
    const props = [], lights = [], cones = [], anims = [], glowsDyn = [];
    const L = (x, y, r, col, a = 0.8) => lights.push({ x, y, r, col, a });
    const G = (x, y, r, col, a = 0.35) => glow(gl, x, y, r, col, a, 5);
    const prop = (x, y, w, h, sortY, paint, emisPaint) => {
      const cv = mk(w, h); paint(cv.getContext('2d'));
      const p = { cv, x, y, w, h, sortY, em: null };
      if (emisPaint) { p.em = mk(w, h); emisPaint(p.em.getContext('2d')); }
      props.push(p); return p;
    };

    // ---------- shell: ceiling, wall, floor ----------
    R(c, 0, 0, W, 36, '#171029');
    for (let x = 0; x < W; x += 24) R(c, x, 0, 1, 34, '#1f1638');
    R(c, 0, 12, W, 1, '#1f1638'); R(c, 0, 24, W, 1, '#1f1638');
    R(c, 0, 34, W, 2, '#0e0a18');
    carpet(c, 0, FLOOR, W, H - FLOOR, 7);

    // ================= A · ENTRANCE + FRONT DESK (x 0..268) =================
    {
      const x0 = 0, x1 = 268;
      vbands(c, x0, 36, x1, 86, ['#c9a77c', '#c4a074', '#bd986c']);                 // warm plaster
      for (let x = x0 + 8; x < x1; x += 16) for (let y = 44; y < 118; y += 12) R(c, x + ((y / 12) & 1 ? 8 : 0), y, 2, 2, '#b08a60');   // wallpaper dots
      R(c, x0, 110, x1, 3, '#119c96'); R(c, x0, 113, x1, 3, '#ffd13d'); R(c, x0, 116, x1, 3, '#d1383e');     // retro stripe
      R(c, x0, 119, x1, 2, '#552a22');
      for (let x = x0; x < x1; x += 9) { R(c, x, 121, 8, 75, (x / 9) & 1 ? '#8a4a2a' : '#834427'); R(c, x + 8, 121, 1, 75, '#552a22'); R(c, x, 121, 1, 75, '#9a5631'); }
      R(c, x0, 192, x1, 4, '#34191a'); R(c, x0, 192, x1, 1, '#552a22');

      // front doors: glass onto the street
      const dx = 12, dy = 92, dw = 46, dh = 104;
      R(c, dx - 3, dy - 3, dw + 6, dh + 3, '#34191a'); R(c, dx - 2, dy - 2, dw + 4, 1, '#834427');
      const sky = [['#f6a04d', '#f27a55', '#c9507a', '#7a3f8f'], ['#c9507a', '#8a4496', '#4a3a8a', '#2a2566'], ['#1a2052', '#161a45', '#121338', '#0e0d2a']][slot];
      vbands(e, dx, dy, dw, dh - 30, sky.slice().reverse());
      R(e, dx, dy + dh - 30, dw, 30, slot === 2 ? '#141230' : slot === 1 ? '#2a2452' : '#5a3f68');             // street
      R(e, dx, dy + dh - 30, dw, 2, slot === 2 ? '#262350' : '#6f5580');
      const rr = rng(5);
      for (const [bx, bw, bh] of [[0, 12, 34], [11, 9, 22], [19, 14, 44], [32, 14, 28]]) {                     // skyline
        R(e, dx + bx, dy + dh - 30 - bh, bw, bh, slot === 0 ? '#5d3564' : '#1c1838');
        for (let wy = 3; wy < bh - 3; wy += 5) for (let wx = 2; wx < bw - 2; wx += 4) if (rr() < (slot === 0 ? 0.15 : 0.5)) R(e, dx + bx + wx, dy + dh - 30 - bh + wy, 2, 2, '#ffd98a');
      }
      if (slot === 2) for (let i = 0; i < 9; i++) R(e, dx + Math.floor(rr() * dw), dy + Math.floor(rr() * 30), 1, 1, '#d7d5e4');
      R(e, dx + 36, dy + 40, 1, 34, '#0e0a18'); R(e, dx + 33, dy + 38, 7, 2, '#0e0a18');                        // street lamp
      if (slot > 0) { R(e, dx + 34, dy + 40, 5, 2, '#fff2a6'); G(dx + 36, dy + 42, 14, '#ffd13d', 0.5); }
      R(e, dx + 22, dy, 2, dh, '#34191a');                                                                       // mullions
      R(e, dx, dy + 30, dw, 1, '#34191a');
      R(e, dx + 19, dy + 52, 2, 14, '#d7d5e4'); R(e, dx + 25, dy + 52, 2, 14, '#d7d5e4');                        // push bars
      e.fillStyle = 'rgba(255,255,255,0.10)'; for (let k = 0; k < 14; k++) { e.fillRect(dx + 4 + k, dy + 20 - k, 1, 1); e.fillRect(dx + 30 + k, dy + 26 - k, 1, 1); }
      R(c, dx - 3, FLOOR, dw + 6, 1, '#1c1432');
      R(c, dx - 1, FLOOR + 3, dw + 2, 8, '#6b1f2e'); frame(c, dx - 1, FLOOR + 3, dw + 2, 8, '#8f2f3f');           // welcome mat
      textC(c, 'WELCOME', dx + dw / 2, FLOOR + 5, '#d98a8a', 3);
      R(e, dx + 12, dy - 14, 22, 9, '#0e2a1c'); textC(e, 'EXIT', dx + 23, dy - 12, '#6dd169', 3);                 // exit sign
      G(dx + 23, dy - 10, 10, '#6dd169', 0.35);
      if (slot === 0) cones.push({ pts: [[dx, dy + 20], [dx + dw, dy + 20], [dx + dw + 110, H], [dx + 10, H]], col: '#ffb366', a: 0.55 });
      else if (slot === 1) cones.push({ pts: [[dx, dy + 30], [dx + dw, dy + 30], [dx + dw + 70, H], [dx + 6, H]], col: '#b06aa8', a: 0.3 });
      L(dx + dw / 2, dy + 50, 60, slot === 0 ? '#ffc48a' : slot === 1 ? '#a070b8' : '#4a5ab0', slot === 0 ? 0.8 : 0.45);

      // shoe cubbies behind the desk
      const sx = 84, sy = 74, cols = 11, rows = 4;
      R(c, sx - 3, sy - 3, cols * 12 + 5, rows * 10 + 5, '#34191a');
      R(c, sx - 2, sy - 2, cols * 12 + 3, 1, '#9a5631');
      const rs = rng(21);
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const cx = sx + i * 12, cy = sy + j * 10;
        R(c, cx, cy, 11, 9, '#241312'); R(c, cx, cy, 11, 2, '#170b0c');
        if (rs() < 0.78) {
          const a = ['#d1383e', '#2a55bd', '#119c96', '#d6951a'][Math.floor(rs() * 4)];
          R(c, cx + 1, cy + 5, 4, 3, '#e4d3b1'); R(c, cx + 3, cy + 5, 2, 2, a); R(c, cx + 1, cy + 8, 4, 1, '#9c7f63');
          R(c, cx + 6, cy + 5, 4, 3, '#e4d3b1'); R(c, cx + 8, cy + 5, 2, 2, a); R(c, cx + 6, cy + 8, 4, 1, '#9c7f63');
        }
      }
      R(c, sx + 22, sy - 19, 88, 13, '#571426'); frame(c, sx + 22, sy - 19, 88, 13, '#f1bb67');
      textC(c, 'SHOE RENTAL', sx + 66, sy - 16, '#f7edd6', 5);
      pendant(c, e, 118, 36, 22, '#d1383e'); pendant(c, e, 186, 36, 22, '#d1383e');
      for (const lx of [118, 186]) { L(lx, 96, 78, '#ffd9a0', 0.95); G(lx, 64, 9, '#ffd13d', 0.5); cones.push({ pts: [[lx - 5, 62], [lx + 5, 62], [lx + 44, 200], [lx - 44, 200]], col: '#ffe2a8', a: 0.32 }); }

      // the desk (prop: hides Gus's legs)
      prop(76, 168, 152, 42, 209, (p) => {
        R(p, 0, 16, 152, 26, '#834427');
        for (let x = 0; x < 152; x += 8) { R(p, x, 18, 1, 22, '#6b3620'); R(p, x + 1, 18, 1, 22, '#9a5631'); }
        R(p, 0, 16, 152, 3, '#f1bb67'); R(p, 0, 16, 152, 1, '#fbe19c'); R(p, 0, 19, 152, 1, '#552a22');
        R(p, 0, 38, 152, 4, '#34191a'); R(p, 0, 38, 152, 1, '#552a22');
        R(p, 30, 24, 92, 10, '#571426'); frame(p, 30, 24, 92, 10, '#d99244'); textC(p, 'STRIKE VALLEY', 76, 26, '#f1bb67', 5);
        // register, bell, score sheets
        R(p, 10, 4, 18, 12, '#45435a'); R(p, 11, 5, 16, 4, '#8fe3b0'); R(p, 12, 10, 14, 5, '#272636');
        for (let i = 0; i < 4; i++) R(p, 13 + i * 3, 11, 2, 1, '#a7a5bb'); R(p, 8, 14, 22, 2, '#272636');
        R(p, 124, 12, 7, 4, '#ffd13d'); R(p, 126, 10, 3, 2, '#fff2a6'); R(p, 127, 9, 1, 1, '#84520f');
        R(p, 134, 9, 12, 7, '#f7edd6'); R(p, 135, 11, 10, 1, '#a7a5bb'); R(p, 135, 13, 8, 1, '#a7a5bb'); R(p, 136, 7, 1, 4, '#d1383e');
      }, (p) => { R(p, 11, 5, 16, 4, '#8fe3b0'); text(p, '0.00', 13, 5, '#184f37', 3); });

      // league board + trophy shelf
      const bx = 228, by = 124;
      R(c, bx - 2, by - 58, 38, 4, '#552a22'); R(c, bx - 2, by - 58, 38, 1, '#9a5631');
      if (opt.champion) { R(e, bx + 12, by - 70, 8, 6, '#ffd13d'); R(e, bx + 10, by - 70, 12, 2, '#fff2a6'); R(e, bx + 15, by - 64, 2, 4, '#d6951a'); R(e, bx + 12, by - 60, 8, 2, '#84520f'); G(bx + 16, by - 66, 10, '#ffd13d', 0.4); }
      else { R(c, bx + 13, by - 60, 6, 2, '#6b3620'); }
      // the shelf fills up as Gus's quest goes on
      const sh = opt.shelf || {};
      if (sh.pin) { R(e, bx + 2, by - 67, 2, 2, '#ffffff'); R(e, bx + 2, by - 65, 2, 1, '#d1383e'); R(e, bx + 1, by - 64, 4, 6, '#ffffff'); R(e, bx + 4, by - 64, 1, 6, '#d7d5e4'); }
      if (sh.claw) { R(e, bx + 7, by - 63, 3, 2, '#ffd13d'); R(e, bx + 6, by - 61, 1, 3, '#d6951a'); R(e, bx + 10, by - 61, 1, 3, '#d6951a'); R(e, bx + 8, by - 65, 1, 2, '#fff2a6'); }
      if (sh.plaque) { R(e, bx + 24, by - 68, 10, 10, '#d99244'); R(e, bx + 25, by - 67, 8, 8, '#f7edd6'); R(e, bx + 26, by - 65, 6, 1, '#737189'); R(e, bx + 26, by - 63, 6, 1, '#737189'); R(e, bx + 26, by - 61, 4, 1, '#d1383e'); }
      if (sh.towel) { R(e, bx + 30, by - 54, 5, 8, '#d1383e'); R(e, bx + 30, by - 54, 5, 1, '#f26a59'); R(e, bx + 30, by - 49, 5, 1, '#f7edd6'); R(e, bx + 30, by - 46, 5, 1, '#96203a'); }
      // framed on the wall behind the front desk: Vale's check, and at the very end, the deed
      if (opt.check) { const x = 64, y = 46; R(e, x, y, 22, 13, '#84520f'); R(e, x + 1, y + 1, 20, 11, '#dff5e6'); R(e, x + 3, y + 3, 10, 1, '#2c9150'); R(e, x + 3, y + 6, 14, 1, '#737189'); R(e, x + 12, y + 9, 7, 1, '#1c1432'); }
      if (opt.deed) { const x = 199, y = 41; R(e, x, y, 22, 22, '#ffd13d'); R(e, x + 1, y + 1, 20, 20, '#84520f'); R(e, x + 2, y + 2, 18, 18, '#f7edd6'); for (let k = 0; k < 4; k++) R(e, x + 4, y + 5 + k * 3, 14 - (k % 2) * 4, 1, '#737189'); disc(e, x + 15, y + 16, 2, '#d1383e'); G(x + 11, y + 11, 16, '#ffd13d', 0.3); }
      R(c, bx - 2, by - 48, 38, 50, '#552a22'); R(c, bx, by - 46, 34, 46, '#1c3b34'); frame(c, bx - 2, by - 48, 38, 50, '#9a5631');
      textC(c, 'LEAGUE', bx + 17, by - 43, '#f7edd6', 3);
      for (let i = 0; i < 7; i++) { R(c, bx + 3, by - 35 + i * 5, 3, 3, i === 0 ? '#ffd13d' : '#8fb5a8'); R(c, bx + 8, by - 34 + i * 5, 14 - (i % 3) * 2, 1, '#cfe5dc'); R(c, bx + 26, by - 34 + i * 5, 5, 1, '#cfe5dc'); }
      L(bx + 17, by - 20, 34, '#ffe9c0', 0.55);
    }

    // ================= B · THE LANES (x 268..660) =================
    {
      const xa = 268, xb = 660;
      R(c, xa, 36, xb - xa, FLOOR - 36, '#1b1335');
      // back wall + masking units
      const mL = lpx(LX0, L_TOP), mR = lpx(LX0 + NL * PITCH, L_TOP);
      R(c, mL, 36, mR - mL, 76, '#221842');
      for (let x = mL; x < mR; x += 6) R(c, x, 36, 1, 34, '#281d4d');
      const pw = (mR - mL) / 4;
      for (let k = 0; k < 4; k++) {
        const x = Math.round(mL + k * pw), w = Math.round(pw);
        vbands(c, x, 72, w, 32, ['#3d1a52', '#6b2f8f', '#b3327a', '#e8564f', '#f49a44']);
        const sx = x + Math.floor(w / 2);
        disc(c, sx, 104, 15, '#ffd13d'); disc(c, sx, 104, 11, '#fff2a6');
        for (let s = 0; s < 4; s++) R(c, sx - 16, 94 + s * 3, 33, 1, ['#f49a44', '#e8564f', '#b3327a', '#b3327a'][s]);
        R(c, x, 72, 1, 40, '#1b1335'); R(c, x + w - 1, 72, 1, 40, '#1b1335');
        R(c, x, 104, w, 8, '#120d1f'); R(c, x, 104, w, 1, '#3a2c66');
        text(c, String(k * 2 + 1), x + Math.floor(w / 4) - 1, 106, '#ffd13d', 3); text(c, String(k * 2 + 2), x + Math.floor(3 * w / 4) - 1, 106, '#ffd13d', 3);
      }
      R(c, mL, 70, mR - mL, 2, '#0e0a18');
      // side walls of the hall (receding)
      for (let y = 36; y < FLOOR; y++) {
        const xl = lpx(LX0, y), xr = lpx(LX0 + NL * PITCH, y);
        const t = (y - 36) / (FLOOR - 36);
        R(c, xa, y, xl - xa, 1, (y > 128 && y < 133) ? '#119c96' : (y > 134 && y < 137) ? '#e23a8c' : mix('#2a1f4d', '#1b1335', 1 - t));
        R(c, xr, y, xb - xr, 1, (y > 128 && y < 133) ? '#119c96' : (y > 134 && y < 137) ? '#e23a8c' : mix('#2a1f4d', '#1b1335', 1 - t));
      }
      // pit, deck, lanes, gutters, approach
      for (let y = 112; y < FLOOR; y++) {
        const xl = lpx(LX0, y), xr = lpx(LX0 + NL * PITCH, y);
        if (y < L_TOP) { R(c, xl, y, xr - xl, 1, '#0b0714'); continue; }
        const far = (FLOOR - y) / (FLOOR - L_TOP);
        if (y >= L_FOUL) {                                             // approach: one continuous floor
          const n = Math.round((xr - xl) / 5);
          for (let b = 0; b < n; b++) {
            const x0 = Math.round(xl + (xr - xl) * b / n), x1 = Math.round(xl + (xr - xl) * (b + 1) / n);
            R(c, x0, y, x1 - x0, 1, mix(b % 3 === 0 ? '#e9b060' : b % 3 === 1 ? '#f1bb67' : '#eab464', '#7a3f8f', far * 0.25));
          }
          continue;
        }
        R(c, xl, y, xr - xl, 1, '#191428');                            // gutters + dividers
        for (let i = 0; i < NL; i++) {
          const a = lpx(LX0 + i * PITCH + GUT, y), b2 = lpx(LX0 + i * PITCH + GUT + LANE_W, y);
          const deck = y < 124;
          for (let b = 0; b < 9; b++) {
            const x0 = Math.round(a + (b2 - a) * b / 9), x1 = Math.round(a + (b2 - a) * (b + 1) / 9);
            const base = deck ? (b & 1 ? '#f7e3b0' : '#fbe9bd') : (b % 3 === 0 ? '#e6a654' : b % 3 === 1 ? '#f1bb67' : '#eeb45f');
            R(c, x0, y, x1 - x0, 1, mix(base, '#6b3a8f', deck ? 0 : far * 0.3));
          }
          if (i % 2 === 1 && i < NL - 1) { const dv = lpx(LX0 + (i + 1) * PITCH, y); R(c, dv - 1, y, 2, 1, '#3a2c66'); }
        }
      }
      for (let i = 0; i < NL; i++) {
        const a = lpx(LX0 + i * PITCH + GUT, L_FOUL), b2 = lpx(LX0 + i * PITCH + GUT + LANE_W, L_FOUL);
        R(c, a, L_FOUL, b2 - a, 1, '#552a22');
        const mx = lpx(laneCx(i), 152);
        for (const [ox, oy] of [[0, 0], [-5, 2], [5, 2], [-10, 4], [10, 4]]) { R(c, mx + ox, 150 + oy, 1, 2, '#9c5a2a'); }
        for (const ox of [-8, -3, 3, 8]) R(c, lpx(laneCx(i), 168) + ox, 168, 1, 1, '#9c5a2a');
        // waxed lanes get a long reflection of the deck lights
        const px = lpx(laneCx(i), 121);
        c.globalAlpha = up.wax ? 0.5 : 0.22;
        for (let y = 124; y < (up.wax ? 172 : 150); y++) { const w = Math.max(1, Math.round(5 * (1 - (y - 124) / 60))); R(c, lpx(laneCx(i), y) - w, y, w * 2, 1, '#fff6d6'); }
        c.globalAlpha = 1;
        L(px, 116, 22, '#eaf2ff', 1.0); G(px, 116, 12, '#cfe0ff', 0.28);
      }
      // pins on every deck; lanes with a bowler get a ball rolling down and a reset
      const bowlers = opt.bowlers || [], BALLC = ['#4c97f2', '#d1383e', '#6dd169', '#a257d6'];
      anims.push((ctx, t) => {
        for (let i = 0; i < NL; i++) {
          const act = bowlers.indexOf(i) >= 0;
          const per = 5200 + i * 700, ph = act ? ((t + i * 1900) % per) / per : 1;
          const rolling = act && ph < 0.22, down = act && ph >= 0.22 && ph < 0.6;
          const cx = laneCx(i);
          if (!down) {
            ctx.fillStyle = '#ffffff';
            for (const [ox, oy] of [[-6, 0], [-2, 0], [2, 0], [6, 0], [-4, 1], [0, 1], [4, 1], [-2, 2], [2, 2], [0, 3]]) ctx.fillRect(lpx(cx + ox * 1.4, 119), 117 + oy, 1, 2);
          } else {
            ctx.fillStyle = '#d7d5e4'; ctx.fillRect(lpx(cx - 6, 119), 120, 2, 1); ctx.fillRect(lpx(cx + 4, 119), 119, 2, 1);
            if (ph < 0.3) { ctx.fillStyle = '#ffffff'; ctx.fillRect(lpx(cx - 2, 119), 114, 1, 2); ctx.fillRect(lpx(cx + 5, 119), 113, 2, 1); ctx.fillRect(lpx(cx - 7, 119), 115, 2, 1); }
          }
          if (rolling) { const k = ph / 0.22, y = Math.round(176 - k * 54); disc(ctx, lpx(cx + (i % 2 ? 4 : -4) * (1 - k), y), y, k < 0.45 ? 2 : 1, BALLC[i % 4]); }
        }
      });
      R(c, lpx(LX0, FLOOR), FLOOR - 1, lpx(LX0 + NL * PITCH, FLOOR) - lpx(LX0, FLOOR), 1, '#fbe19c');
      R(c, xa, FLOOR, xb - xa, 3, '#84520f'); R(c, xa, FLOOR, xb - xa, 1, '#ffd13d');                 // brass step
      // pillars framing the hall
      for (const px of [xa - 4, xb - 6]) {
        R(c, px, 36, 10, FLOOR - 36, '#552a22'); R(c, px, 36, 2, FLOOR - 36, '#834427'); R(c, px + 8, 36, 2, FLOOR - 36, '#34191a');
        R(c, px - 1, 36, 12, 4, '#834427'); R(c, px - 1, FLOOR - 6, 12, 6, '#34191a');
      }
      // overhead score monitors
      for (let k = 0; k < 4; k++) {
        const mx = Math.round(xa + 50 + k * 97);
        R(c, mx + 14, 36, 2, 6, '#0e0a18');
        R(c, mx, 42, 30, 15, '#0e0a18'); R(c, mx + 1, 43, 28, 13, '#272636');
        R(e, mx + 2, 44, 26, 11, '#10224f');
        for (let r = 0; r < 2; r++) { R(e, mx + 3, 46 + r * 5, 6, 3, r ? '#ff7ab6' : '#3ddfcd'); for (let f = 0; f < 5; f++) R(e, mx + 11 + f * 3, 46 + r * 5, 2, 3, '#a9dcff'); }
        G(mx + 15, 50, 16, '#4c97f2', 0.3);
      }
      // the big neon sign
      const on = !!up.sign;
      const sx = LCX - textW('STRIKE VALLEY', 5, 2) / 2;
      neon(on ? e : c, 'STRIKE VALLEY', sx, 60, on ? '#ffd0ea' : '#ff7ab6', '#ff3d94', 5, 2, on);
      if (on) { G(LCX, 67, 70, '#ff3d94', 0.35); L(LCX, 70, 120, '#ff8cc0', 0.5); }
      // house lights over the approach
      for (let k = 0; k < 4; k++) { const lx = lpx(laneCx(k * 2) + PITCH / 2, 186); L(lx, 170, 60, '#ffe3b5', 0.55); }
      L(LCX, 150, 190, '#7f86e8', 0.35);
      if (up.disco) { R(c, LCX, 36, 1, 10, '#0e0a18'); disc(e, LCX, 51, 5, '#d7d5e4'); R(e, LCX - 2, 49, 2, 2, '#ffffff'); R(e, LCX + 1, 52, 2, 1, '#a9dcff'); G(LCX, 51, 12, '#ffffff', 0.4); }

      // ball returns + benches (props sit between the approach and the concourse)
      for (let k = 0; k < 4; k++) {
        const bx = lpx(LX0 + (k * 2 + 1) * PITCH, 190);
        prop(bx - 9, 176, 18, 22, 197, (p) => {
          R(p, 3, 6, 12, 14, '#6b1f2e'); R(p, 3, 6, 12, 2, '#96203a'); R(p, 4, 2, 10, 5, '#96203a'); R(p, 5, 1, 8, 2, '#d1383e'); R(p, 6, 4, 6, 3, '#120d1f');
          R(p, 1, 14, 16, 3, '#a7a5bb'); R(p, 1, 14, 16, 1, '#d7d5e4'); R(p, 2, 17, 2, 5, '#45435a'); R(p, 14, 17, 2, 5, '#45435a');
          ball(p, 4, 11, 3, ['#2a55bd', '#2c9150', '#d6951a', '#a257d6'][k]); ball(p, 10, 11, 3, ['#d1383e', '#e23a8c', '#119c96', '#f26a59'][k]);
        });
      }
      for (const bx of [300, 404, 508, 600]) {
        prop(bx, 184, 34, 20, 203, (p) => {
          for (let s = 0; s < 3; s++) {
            const col = s === 1 ? '#119c96' : '#f29a4a';
            R(p, 1 + s * 11, 2, 10, 11, col); R(p, 2 + s * 11, 1, 8, 1, col); R(p, 1 + s * 11, 2, 10, 2, lite(col, 0.35)); R(p, 9 + s * 11, 4, 2, 9, dark(col, 0.3));
            R(p, 2 + s * 11, 13, 8, 2, dark(col, 0.45));
          }
          R(p, 0, 15, 34, 2, '#a7a5bb'); R(p, 3, 17, 2, 3, '#45435a'); R(p, 29, 17, 2, 3, '#45435a');
        });
      }
    }

    // ================= C · LANESIDE PIZZA (x 660..856) =================
    {
      const x0 = 660, x1 = 856, w = x1 - x0;
      brick(c, x0, 36, w, 104, ['#a8442f', '#b34f33', '#9c3b2b', '#bd5a3a'], '#5e2a22');
      for (let y = 140; y < FLOOR; y += 8) for (let x = x0; x < x1; x += 8) R(c, x, y, 8, 8, ((x - x0) / 8 + (y - 140) / 8) & 1 ? '#f1e6cf' : '#e2d4b6');
      for (let x = x0; x < x1; x += 8) R(c, x, 140, 8, 8, ((x - x0) / 8) & 1 ? '#c2333a' : '#f1e6cf');
      R(c, x0, 139, w, 1, '#5e2a22'); R(c, x0, 192, w, 4, '#3a2420');
      // wood-fired oven
      const ox = x0 + 10, oy = 100;
      R(c, ox + 16, 36, 16, 66, '#6b3a30'); R(c, ox + 16, 36, 3, 66, '#8a4c3c'); R(c, ox + 29, 36, 3, 66, '#4a2620');
      brick(c, ox, oy + 18, 48, 78, ['#c96a45', '#b85a3c', '#d27a52'], '#6b3327');
      for (let k = 0; k < 18; k++) { const ww = Math.round(48 * Math.sqrt(1 - Math.pow(1 - (k + 0.5) / 18, 2))); brick(c, ox + 24 - Math.floor(ww / 2), oy + k, ww, 1, ['#c96a45', '#b85a3c', '#d27a52'], '#6b3327'); }
      R(c, ox - 2, oy + 60, 52, 4, '#e2d4b6'); R(c, ox - 2, oy + 60, 52, 1, '#fbf3e0'); R(c, ox - 2, oy + 64, 52, 1, '#9c7f63');
      for (let k = 0; k < 22; k++) { const ww = Math.round(34 * Math.sqrt(1 - Math.pow(1 - (k + 0.5) / 22, 2))); R(c, ox + 24 - Math.floor(ww / 2), oy + 34 + k, ww, 1, k < 2 ? '#4a2620' : '#170b0c'); }
      R(c, ox + 6, oy + 56, 36, 4, '#170b0c');
      anims.push((ctx, t) => {                                          // the fire
        const f = Math.floor(t / 130) % 4;
        const fx = ox + 24, fy = oy + 59;
        R(ctx, fx - 12, fy - 3, 24, 3, '#f26a59');
        for (let i = -5; i <= 5; i++) {
          const hh = 4 + ((i * 7 + f * 3) % 5 + 5) % 5 + (Math.abs(i) < 3 ? 4 : 0);
          R(ctx, fx + i * 2, fy - hh, 2, hh, i % 2 ? '#f49a44' : '#ffd13d');
          R(ctx, fx + i * 2, fy - Math.floor(hh / 2), 2, Math.floor(hh / 2), '#fff2a6');
        }
        R(ctx, fx - 8, fy - 4, 6, 2, '#7a3520'); R(ctx, fx + 2, fy - 3, 7, 2, '#5e2a1c');    // logs
      });
      glowsDyn.push((ctx, t) => glow(ctx, ox + 24, oy + 52, 20 + Math.sin(t / 170) * 2.5, '#ff8a3d', 0.5));
      L(ox + 24, oy + 60, 70, '#ffb070', 0.95);
      // shelf, jars, menu, garlic
      R(c, x0 + 68, 84, 62, 3, '#552a22'); R(c, x0 + 68, 84, 62, 1, '#9a5631');
      for (const [jx, col] of [[72, '#d1383e'], [80, '#2c9150'], [88, '#f1e6cf'], [98, '#d6951a'], [108, '#d1383e'], [116, '#6dd169'], [123, '#f1e6cf']]) { R(c, x0 + jx, 75, 6, 9, col); R(c, x0 + jx, 75, 6, 2, lite(col, 0.4)); R(c, x0 + jx + 1, 73, 4, 2, '#a7a5bb'); R(c, x0 + jx + 4, 77, 1, 6, dark(col, 0.25)); }
      R(c, x0 + 138, 60, 50, 42, '#34191a'); R(c, x0 + 140, 62, 46, 38, '#1e1a22'); frame(c, x0 + 138, 60, 50, 42, '#9a5631');
      textC(c, 'MENU', x0 + 163, 65, '#fff2a6', 5);
      for (let i = 0; i < 4; i++) { R(c, x0 + 144, 77 + i * 6, 20 - (i & 1) * 4, 1, '#e4d3b1'); R(c, x0 + 173, 77 + i * 6, 9, 1, '#f49a44'); R(c, x0 + 144, 79 + i * 6, 12, 1, '#7a7480'); }
      for (const gx of [x0 + 74, x0 + 84, x0 + 120]) { R(c, gx, 87, 1, 6, '#9c7f63'); disc(c, gx, 96, 3, '#f1e6cf'); R(c, gx - 1, 98, 3, 1, '#c8ae86'); }
      R(c, x0 + 96, 87, 1, 5, '#9c7f63'); R(c, x0 + 93, 92, 7, 16, '#96203a'); R(c, x0 + 93, 92, 2, 16, '#d1383e'); R(c, x0 + 94, 96, 1, 1, '#f1e6cf'); R(c, x0 + 97, 101, 1, 1, '#f1e6cf');
      // neon PIZZA + slice
      const nx = x0 + 78;
      neon(e, 'PIZZA', nx, 46, '#ffe0a8', '#ff7a2f', 5, 2);
      e.fillStyle = '#ffd13d'; for (let k = 0; k < 12; k++) e.fillRect(nx + 70 + Math.floor(k / 2), 45 + k, 12 - k, 1);
      R(e, nx + 70, 44, 13, 2, '#f49a44'); R(e, nx + 73, 48, 2, 2, '#d1383e'); R(e, nx + 77, 50, 2, 2, '#d1383e'); R(e, nx + 74, 53, 2, 2, '#d1383e');
      G(nx + 40, 52, 46, '#ff7a2f', 0.4); L(nx + 40, 60, 90, '#ffb27a', 0.6);
      // striped awning over the counter
      for (let x = x0 + 60; x < x1 - 2; x += 8) { const col = ((x - x0) / 8) & 1 ? '#c2333a' : '#f1e6cf'; R(c, x, 112, 8, 10, col); R(c, x, 112, 8, 2, lite(col, 0.3)); R(c, x + 1, 122, 6, 2, col); R(c, x + 2, 124, 4, 1, col); }
      R(c, x0 + 60, 110, x1 - x0 - 62, 2, '#3a2420');
      pendant(c, e, x0 + 100, 126, 10, '#f1e6cf'); pendant(c, e, x0 + 150, 126, 10, '#f1e6cf');
      for (const lx of [x0 + 100, x0 + 150]) { L(lx, 168, 56, '#ffe2b0', 0.9); G(lx, 141, 8, '#ffd13d', 0.45); }
      // counter (prop)
      prop(x0 + 60, 168, 134, 42, 209, (p) => {
        R(p, 0, 16, 134, 26, '#f1e6cf');
        for (let y = 20; y < 38; y += 6) for (let x = 0; x < 134; x += 6) R(p, x, y, 6, 6, ((x / 6) + (y - 20) / 6) & 1 ? '#c2333a' : '#f1e6cf');
        R(p, 0, 16, 134, 3, '#d7d5e4'); R(p, 0, 16, 134, 1, '#ffffff'); R(p, 0, 19, 134, 1, '#737189');
        R(p, 0, 38, 134, 4, '#3a2420');
        // glass display with pies
        R(p, 82, 2, 46, 14, '#bfe9f2'); R(p, 82, 2, 46, 1, '#ffffff'); frame(p, 82, 2, 46, 14, '#a7a5bb');
        for (const px of [94, 116]) { R(p, px - 9, 11, 18, 3, '#d99244'); R(p, px - 8, 10, 16, 2, '#f6c453'); R(p, px - 5, 10, 2, 1, '#c2333a'); R(p, px + 1, 11, 2, 1, '#c2333a'); R(p, px + 5, 10, 2, 1, '#2c9150'); }
        p.fillStyle = 'rgba(255,255,255,0.35)'; for (let k = 0; k < 8; k++) p.fillRect(86 + k, 12 - k, 1, 1);
        // boxes, shakers
        for (let k = 0; k < 3; k++) { R(p, 8, 12 - k * 4, 22, 4, '#e4d3b1'); R(p, 8, 12 - k * 4, 22, 1, '#f7edd6'); R(p, 8, 15 - k * 4, 22, 1, '#9c7f63'); }
        R(p, 16, 5, 6, 3, '#c2333a');
        R(p, 40, 9, 4, 7, '#d7d5e4'); R(p, 40, 9, 4, 2, '#c2333a'); R(p, 47, 9, 4, 7, '#d7d5e4'); R(p, 47, 9, 4, 2, '#2c9150');
        R(p, 60, 12, 12, 4, '#45435a'); R(p, 61, 9, 10, 3, '#f7edd6');
      });
      for (const sx of [x0 + 72, x0 + 100, x0 + 128]) prop(sx, 198, 14, 18, 214, (p) => { R(p, 1, 0, 12, 4, '#c2333a'); R(p, 1, 0, 12, 1, '#f26a59'); R(p, 2, 4, 10, 1, '#571426'); R(p, 6, 5, 2, 10, '#a7a5bb'); R(p, 6, 5, 1, 10, '#d7d5e4'); R(p, 3, 15, 8, 2, '#737189'); R(p, 3, 11, 8, 1, '#a7a5bb'); });
      anims.push((ctx, t) => {                                          // steam off the pies
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        for (let k = 0; k < 3; k++) { const ph = (t / 900 + k * 0.33) % 1; ctx.fillRect(x0 + 152 + k * 12 + Math.round(Math.sin(ph * 6 + k) * 1.5), 168 - Math.round(ph * 10), 1, 2); }
      });
    }

    // ================= D · ARCADE (x 856..1040) =================
    {
      const x0 = 856, x1 = 1040, w = x1 - x0;
      R(c, x0, 36, w, FLOOR - 36, '#19163d');
      const rs = rng(77);
      for (let i = 0; i < 46; i++) { const sx = x0 + 4 + Math.floor(rs() * (w - 8)), sy = 40 + Math.floor(rs() * 96); R(c, sx, sy, 1, 1, rs() < 0.5 ? '#4c97f2' : '#a257d6'); if (rs() < 0.2) { R(c, sx - 1, sy, 3, 1, '#8576bd'); R(c, sx, sy - 1, 1, 3, '#8576bd'); } }
      for (let k = 0; k < 3; k++) { R(c, x0, 96 + k * 5, w, 2, ['#e23a8c', '#a257d6', '#4c97f2'][k]); }
      R(c, x0, 192, w, 4, '#0e0a18'); R(c, x0, 36, 3, FLOOR - 36, '#0e0a18');
      const sgx = x0 + Math.round(w / 2 - textW('ARCADE', 5, 2) / 2);
      anims.push((ctx, t) => {
        const fl = (Math.floor(t / 90) % 53 === 7) ? 0.4 : 1;
        ctx.globalAlpha = fl; neon(ctx, 'ARCADE', sgx, 52, '#d6fbff', '#25c9f0', 5, 2); ctx.globalAlpha = 1;
        const k = Math.floor(t / 160) % 14;                              // chasing bulbs
        for (let i = 0; i < 14; i++) R(ctx, sgx - 4 + i * 6, 72, 2, 2, (i + k) % 3 === 0 ? '#ffd13d' : '#84520f');
      });
      G(x0 + w / 2, 60, 44, '#25c9f0', 0.4); L(x0 + w / 2, 70, 100, '#6fd8ff', 0.55);
      const CAB = [
        { x: x0 + 12, col: '#c2333a', acc: '#ffd13d', game: 'invaders', name: 'BLAST' },
        { x: x0 + 46, col: '#119c96', acc: '#fff2a6', game: 'racer', name: 'TURBO' },
        { x: x0 + 80, col: '#6b2f8f', acc: '#ff7ab6', game: up.cabinets ? 'pong' : 'dead', name: 'PONG' },
        { x: x0 + 114, col: '#d6951a', acc: '#d1383e', game: 'snake', name: 'SNAKE' },
      ];
      for (const cb of CAB) {
        const x = cb.x, y = 118, sh = dark(cb.col, 0.4), li = lite(cb.col, 0.25);
        R(c, x, y, 28, 84, cb.col); R(c, x, y, 2, 84, li); R(c, x + 25, y, 3, 84, sh);
        R(c, x - 1, y - 2, 30, 3, sh);
        R(c, x + 2, y + 2, 24, 9, '#120d1f');                                     // marquee
        R(c, x + 3, y + 14, 22, 22, '#120d1f'); R(c, x + 4, y + 15, 20, 20, '#0b0714');   // screen bezel
        R(c, x - 1, y + 38, 30, 7, sh); R(c, x - 1, y + 38, 30, 2, '#272636');     // control panel
        R(c, x + 6, y + 36, 1, 3, '#d7d5e4'); R(c, x + 5, y + 34, 3, 3, '#d1383e'); R(c, x + 15, y + 39, 2, 2, '#ffd13d'); R(c, x + 19, y + 39, 2, 2, '#3ddfcd');
        R(c, x + 4, y + 50, 20, 22, sh); R(c, x + 6, y + 52, 16, 2, cb.acc); R(c, x + 6, y + 56, 16, 1, cb.acc); R(c, x + 10, y + 62, 8, 6, '#120d1f'); R(c, x + 12, y + 64, 4, 2, '#737189');
        R(c, x, y + 80, 28, 4, '#120d1f');
        if (cb.game === 'dead') {
          R(c, x + 8, y + 18, 12, 12, '#f7edd6'); text(c, 'OUT', x + 9, y + 20, '#d1383e', 3); text(c, 'OF', x + 10, y + 26, '#d1383e', 3);
          R(c, x + 12, y + 16, 4, 3, '#a7a5bb');
        } else {
          R(e, x + 2, y + 2, 24, 9, dark(cb.acc, 0.55)); textC(e, cb.name, x + 14, y + 4, cb.acc, 3);
          G(x + 14, y + 26, 16, cb.acc, 0.28); L(x + 14, y + 30, 40, lite(cb.acc, 0.3), 0.5);
        }
      }
      anims.push((ctx, t) => {
        for (const cb of CAB) {
          if (cb.game === 'dead') continue;
          const x = cb.x + 4, y = 133, f = Math.floor(t / 180);
          if (cb.game === 'invaders') {
            R(ctx, x, y, 20, 20, '#0d1030');
            const ox = [0, 1, 2, 1][f % 4];
            for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) R(ctx, x + 2 + i * 4 + ox, y + 2 + r * 4, 2, 2, ['#6dd169', '#3ddfcd', '#ff7ab6'][r]);
            R(ctx, x + 6 + (f % 8), y + 16, 4, 2, '#ffd13d'); R(ctx, x + 8 + (f % 8), y + 14 - (f % 3) * 3, 1, 2, '#ffffff');
          } else if (cb.game === 'racer') {
            R(ctx, x, y, 20, 8, '#4c97f2'); R(ctx, x, y + 8, 20, 12, '#2c9150');
            for (let r = 0; r < 12; r++) { const hw = 2 + Math.floor(r * 0.7); R(ctx, x + 10 - hw, y + 8 + r, hw * 2, 1, '#45435a'); if ((r + f) % 4 < 2) R(ctx, x + 10, y + 8 + r, 1, 1, '#f7edd6'); }
            R(ctx, x + 8 + [0, 1, 0, -1][f % 4], y + 15, 5, 3, '#d1383e'); disc(ctx, x + 15, y + 3, 2, '#ffd13d');
          } else if (cb.game === 'pong') {
            R(ctx, x, y, 20, 20, '#120d1f');
            const tt = (t / 60) % 36, bx = tt < 18 ? tt : 36 - tt, by = Math.abs(((t / 85) % 32) - 16);
            R(ctx, x + 1, y + Math.max(1, Math.min(13, by - 2)), 1, 6, '#f7edd6'); R(ctx, x + 18, y + Math.max(1, Math.min(13, 15 - by)), 1, 6, '#f7edd6');
            R(ctx, x + 1 + Math.round(bx), y + 1 + Math.round(by), 2, 2, '#ff7ab6');
            for (let k = 0; k < 20; k += 3) R(ctx, x + 10, y + k, 1, 1, '#45435a');
          } else {
            R(ctx, x, y, 20, 20, '#0e2a1c');
            for (let k = 0; k < 7; k++) { const q = (f - k + 400) % 28; const px = q < 7 ? q * 2 : q < 14 ? 14 : q < 21 ? 14 - (q - 14) * 2 : 0, py = q < 7 ? 2 : q < 14 ? 2 + (q - 7) * 2 : q < 21 ? 16 : 16 - (q - 21) * 2; R(ctx, x + 2 + px, y + py, 2, 2, k ? '#6dd169' : '#c9f59c'); }
            R(ctx, x + 10, y + 9, 2, 2, '#d1383e');
          }
        }
      });
      // claw machine
      const cx = x0 + 150;
      R(c, cx, 124, 30, 78, '#d6951a'); R(c, cx, 124, 2, 78, '#ffd13d'); R(c, cx + 27, 124, 3, 78, '#84520f');
      R(c, cx - 1, 122, 32, 4, '#84520f'); R(c, cx + 2, 168, 26, 30, '#c2333a'); R(c, cx + 4, 172, 22, 2, '#ffd13d'); R(c, cx + 9, 180, 12, 10, '#120d1f'); R(c, cx, 198, 30, 4, '#120d1f');
      R(e, cx + 3, 128, 24, 38, '#243a78'); R(e, cx + 3, 128, 24, 4, '#3a59b0');
      for (const [px, py, col] of [[6, 158, '#ff7ab6'], [12, 160, '#6dd169'], [18, 157, '#ffd13d'], [22, 161, '#3ddfcd'], [9, 162, '#a257d6'], [16, 162, '#f26a59']]) { disc(e, cx + px, py, 3, col); R(e, cx + px - 1, py - 1, 1, 1, '#120d1f'); R(e, cx + px + 1, py - 1, 1, 1, '#120d1f'); }
      // until Mac's quest gets it running: a hand-written note on the glass, and the claw hangs still
      if (!opt.claw) { R(e, cx + 7, 139, 16, 10, '#f7edd6'); R(e, cx + 7, 139, 16, 1, '#d1383e'); R(e, cx + 9, 142, 12, 1, '#737189'); R(e, cx + 9, 144, 10, 1, '#737189'); R(e, cx + 9, 146, 7, 1, '#737189'); }
      anims.push((ctx, t) => {
        const live = !!opt.claw;
        const px = cx + 8 + (live ? Math.round((Math.sin(t / 1400) * 0.5 + 0.5) * 12) : 2), drop = live ? Math.max(0, Math.sin(t / 700)) * 10 : 0;
        R(ctx, px, 132, 1, 6 + drop, '#d7d5e4'); R(ctx, px - 2, 138 + drop, 5, 1, '#d7d5e4'); R(ctx, px - 2, 139 + drop, 1, 2, '#d7d5e4'); R(ctx, px + 2, 139 + drop, 1, 2, '#d7d5e4');
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; for (let k = 0; k < 10; k++) ctx.fillRect(cx + 5 + k, 150 - k, 1, 1);
      });
      textC(e, 'CLAW', cx + 15, 116, '#ffd13d', 3);
      G(cx + 15, 146, 18, '#7fa8ff', 0.3); L(cx + 15, 150, 44, '#9fc0ff', 0.6);
      L(x0 + 70, 200, 120, '#b06aff', 0.4);
      prop(x0 + 116, 204, 16, 10, 215, (p) => { R(p, 0, 3, 16, 7, '#c2333a'); R(p, 0, 3, 16, 2, '#f26a59'); R(p, 5, 0, 6, 3, '#737189'); R(p, 6, 1, 4, 2, '#c2333a'); R(p, 7, 6, 2, 2, '#ffd13d'); });
    }

    // ================= E · PRO SHOP (x 1040..1216) =================
    {
      const x0 = 1040, x1 = W, w = x1 - x0;
      R(c, x0, 36, w, FLOOR - 36, '#cfd9d6');
      for (let y = 40; y < 150; y += 6) { R(c, x0, y, w, 1, '#aebcb8'); R(c, x0, y + 1, w, 1, '#e6eeeb'); }
      R(c, x0, 150, w, 46, '#2a6f73'); for (let x = x0; x < x1; x += 12) R(c, x, 150, 1, 46, '#1f575b'); R(c, x0, 150, w, 2, '#3f9a98');
      R(c, x0, 192, w, 4, '#0e2f33'); R(c, x0, 36, 4, FLOOR - 36, '#552a22'); R(c, x0, 36, 1, FLOOR - 36, '#834427');
      R(c, x1 - 8, 36, 8, H - 36, '#171029');
      const psw = textW('PRO SHOP', 5, 2), psx = x0 + Math.round(w / 2 - psw / 2);
      R(c, psx - 8, 40, psw + 16, 26, '#0e2f33'); frame(c, psx - 8, 40, psw + 16, 26, '#1f575b'); R(c, psx - 7, 41, psw + 14, 1, '#3f9a98');
      R(e, psx - 6, 42, psw + 12, 22, '#0b2226');
      neon(e, 'PRO SHOP', psx, 46, '#e0fffa', '#19c7b8', 5, 2);
      G(x0 + w / 2, 53, 56, '#19c7b8', 0.4); L(x0 + w / 2, 62, 110, '#8ef2e6', 0.6);
      const BC = ['#2a55bd', '#d1383e', '#6b2f8f', '#d6951a', '#119c96', '#e23a8c', '#2c9150', '#f26a59', '#272636', '#4c97f2', '#a257d6', '#ffd13d'];
      let bi = 0;
      for (let s = 0; s < 3; s++) {
        const sy = 96 + s * 24;
        R(c, x0 + 14, sy, 150, 3, '#834427'); R(c, x0 + 14, sy, 150, 1, '#d99244'); R(c, x0 + 14, sy + 3, 150, 1, '#552a22');
        for (let i = 0; i < 8; i++) {
          const bx = x0 + 24 + i * 18;
          if (s === 0 && i > 5) { R(c, bx - 6, sy - 13, 13, 13, ['#d1383e', '#2a55bd'][i - 6]); R(c, bx - 6, sy - 13, 13, 3, lite(['#d1383e', '#2a55bd'][i - 6], 0.3)); R(c, bx - 3, sy - 16, 7, 3, '#272636'); R(c, bx - 4, sy - 8, 9, 1, '#f7edd6'); continue; }
          ball(c, bx, sy - 7, 6, BC[bi++ % BC.length]);
          R(c, bx - 3, sy + 4, 7, 4, '#f7edd6'); R(c, bx - 2, sy + 6, 4, 1, '#737189');
        }
      }
      pendant(c, e, x0 + 60, 36, 18, '#119c96'); pendant(c, e, x0 + 122, 36, 18, '#119c96');
      for (const lx of [x0 + 60, x0 + 122]) { L(lx, 110, 84, '#f3fffb', 0.95); G(lx, 60, 8, '#fff2a6', 0.45); }
      prop(x0 + 28, 168, 124, 42, 209, (p) => {
        R(p, 0, 16, 124, 26, '#1f575b'); R(p, 0, 16, 124, 3, '#e6eeeb'); R(p, 0, 16, 124, 1, '#ffffff'); R(p, 0, 19, 124, 1, '#737189');
        R(p, 4, 22, 116, 14, '#0e2f33'); R(p, 0, 38, 124, 4, '#0e2f33');
        R(p, 6, 2, 16, 14, '#45435a'); R(p, 7, 3, 14, 5, '#8fe3b0'); R(p, 8, 10, 12, 5, '#272636');
        R(p, 96, 8, 20, 8, '#272636'); R(p, 98, 5, 16, 4, '#45435a'); R(p, 104, 1, 4, 5, '#a7a5bb');     // ball drill
        R(p, 34, 11, 14, 5, '#f7edd6'); R(p, 36, 12, 10, 1, '#d1383e'); R(p, 52, 10, 8, 6, '#d6951a'); R(p, 53, 8, 6, 2, '#272636');
      }, (p) => {
        R(p, 5, 23, 114, 12, '#123f44');
        for (let i = 0; i < 6; i++) ball(p, 16 + i * 18, 29, 4, BC[(i * 5 + 2) % BC.length]);
        p.fillStyle = 'rgba(255,255,255,0.25)'; for (let k = 0; k < 10; k++) { p.fillRect(40 + k, 33 - k, 1, 1); p.fillRect(90 + k, 33 - k, 1, 1); }
        R(p, 7, 3, 14, 5, '#8fe3b0');
      });
      L(x0 + 90, 196, 60, '#8ef2e6', 0.45);
    }

    // jukebox (bought later) sits by the pizza corner pillar
    if (up.jukebox) {
      prop(SPOTS.jukebox - 13, 168, 26, 42, 208, (p) => {
        R(p, 2, 8, 22, 34, '#6b2f8f'); for (let k = 0; k < 8; k++) { const ww = Math.round(22 * Math.sqrt(1 - Math.pow(1 - (k + 0.5) / 8, 2))); R(p, 13 - Math.floor(ww / 2), k, ww, 1, '#6b2f8f'); }
        R(p, 2, 8, 2, 34, '#a257d6'); R(p, 21, 8, 3, 34, '#3d1a52'); R(p, 6, 26, 14, 12, '#3d1a52'); for (let k = 0; k < 4; k++) R(p, 7, 28 + k * 3, 12, 1, '#d6951a'); R(p, 0, 40, 26, 2, '#120d1f');
      }, (p) => { R(p, 6, 6, 14, 16, '#ffd13d'); R(p, 7, 7, 12, 14, '#ff7ab6'); R(p, 9, 9, 8, 10, '#3ddfcd'); disc(p, 13, 14, 3, '#120d1f'); R(p, 13, 14, 1, 1, '#f7edd6'); });
      glowsDyn.push((ctx, t) => glow(ctx, SPOTS.jukebox, 184, 16, ['#ff7ab6', '#3ddfcd', '#ffd13d'][Math.floor(t / 600) % 3], 0.35));
      L(SPOTS.jukebox, 186, 40, '#ff9ad0', 0.6);
    }

    // ---------- light map: ambient + lights + cones ----------
    const l = lm.getContext('2d');
    R(l, 0, 0, W, H, ['#8f86b4', '#6f66a6', '#5a5196'][slot]);
    l.globalCompositeOperation = 'lighter';
    for (const cn of cones) {
      l.globalAlpha = cn.a; l.fillStyle = cn.col; l.beginPath();
      cn.pts.forEach((p, i) => (i ? l.lineTo(p[0], p[1]) : l.moveTo(p[0], p[1]))); l.closePath(); l.fill();
    }
    l.globalAlpha = 1;
    for (const li of lights) glow(l, li.x, li.y, li.r, li.col, li.a, 7);
    l.globalCompositeOperation = 'source-over';
    // floor never goes pitch black; far ceiling stays dim
    l.globalAlpha = 0.35; R(l, 0, 0, W, 30, '#3a3366'); l.globalAlpha = 1;

    const lit = (src) => {                       // multiply a canvas by the light map region it sits in
      const o = mk(src.cv ? src.w : W, src.cv ? src.h : H), x = o.getContext('2d');
      x.drawImage(src.cv || src, 0, 0);
      x.globalCompositeOperation = 'multiply';
      x.drawImage(lm, src.cv ? -src.x : 0, src.cv ? -src.y : 0);
      x.globalCompositeOperation = 'destination-in';
      x.drawImage(src.cv || src, 0, 0);
      x.globalCompositeOperation = 'source-over';
      return o;
    };
    const base = lit(bg);
    base.getContext('2d').drawImage(emis, 0, 0);
    for (const p of props) { p.lit = lit(p); if (p.em) p.lit.getContext('2d').drawImage(p.em, 0, 0); }
    props.sort((a, b) => a.sortY - b.sortY);
    // light colour along the walkway, for tinting characters
    const ld = l.getImageData(0, WALK - 22, W, 1).data, ld2 = l.getImageData(0, 186, W, 1).data;
    const tintAt = (x, upper) => {
      const i = Math.max(0, Math.min(W - 1, Math.round(x))) * 4, d = upper ? ld2 : ld;
      const f = (v) => Math.min(255, Math.round(v * 0.8 + 78));      // characters always read, even in the dark corners
      return 'rgb(' + f(d[i]) + ',' + f(d[i + 1]) + ',' + f(d[i + 2]) + ')';
    };

    return { base, props, glowMap, anims, glowsDyn, tintAt, up, slot };
  }

  // foreground silhouettes that slide past faster than the room (depth)
  function foreground() {
    const items = [];
    const mkp = (w, h, paint) => { const cv = mk(w, h); paint(cv.getContext('2d')); return cv; };
    const plant = mkp(40, 46, (p) => {
      R(p, 12, 30, 16, 16, '#1c1432'); R(p, 10, 28, 20, 4, '#231a3f');
      p.fillStyle = '#17122e';
      for (const [x, y, w, h] of [[18, 4, 3, 26], [8, 10, 4, 18], [28, 8, 4, 20], [2, 18, 5, 10], [33, 16, 5, 12], [13, 2, 4, 10], [23, 0, 4, 12]]) p.fillRect(x, y, w, h);
      p.fillStyle = '#231a3f'; for (const [x, y] of [[19, 6], [9, 12], [29, 10], [14, 4], [24, 2]]) p.fillRect(x, y, 1, 8);
    });
    const rail = mkp(70, 22, (p) => { R(p, 0, 4, 70, 3, '#1c1432'); R(p, 0, 4, 70, 1, '#2f2456'); for (const x of [4, 34, 64]) R(p, x, 6, 3, 16, '#1c1432'); });
    const table = mkp(64, 26, (p) => {
      R(p, 0, 12, 64, 4, '#1c1432'); R(p, 0, 12, 64, 1, '#2f2456'); R(p, 28, 16, 8, 10, '#17122e');
      R(p, 10, 2, 8, 10, '#231a3f'); R(p, 13, 0, 1, 3, '#2f2456'); R(p, 34, 8, 18, 4, '#231a3f'); R(p, 34, 8, 18, 1, '#2f2456');
    });
    items.push({ cv: plant, x: 210 }, { cv: rail, x: 420 }, { cv: table, x: 700 }, { cv: plant, x: 1010 }, { cv: rail, x: 1230 }, { cv: table, x: 1420 });
    return items;
  }

  return { W, H, FLOOR, WALK, SPOTS, build, foreground, lanes: { NL, laneCx, lpx, L_TOP, L_FOUL } };
})();
if (typeof window !== 'undefined') window.World = World;
