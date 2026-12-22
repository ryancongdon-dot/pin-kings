// px.js — the pixel-art toolkit behind Strike Valley Lanes.
// Every character, icon, sign and room in the game is drawn in code with these
// helpers: no image files and no emoji. Plain global `PX`.
const PX = (() => {
  'use strict';

  // ---------- palette (one shared ramp set keeps every screen cohesive) ----------
  const P = {
    ink: '#120d1f', ink2: '#1c1432', night: '#281d47', dusk: '#3a2c66', haze: '#56468f', mist: '#8576bd', fog: '#b6a9e0',
    cream: '#f7edd6', bone: '#e4d3b1', sand: '#c8ae86', clay: '#9c7f63',
    wood1: '#34191a', wood2: '#552a22', wood3: '#834427', wood4: '#b3672f', wood5: '#d99244', wood6: '#f1bb67', wood7: '#fbe19c',
    red1: '#571426', red2: '#962033', red3: '#d1383e', red4: '#f26a59', red5: '#ffad94',
    pink1: '#8f1d63', pink2: '#e23a8c', pink3: '#ff7ab6', pink4: '#ffc4e1',
    teal1: '#0e5560', teal2: '#119c96', teal3: '#3ddfcd', teal4: '#b8fbee',
    blue1: '#1a2a63', blue2: '#2a55bd', blue3: '#4c97f2', blue4: '#a9dcff',
    gold1: '#84520f', gold2: '#d6951a', gold3: '#ffd13d', gold4: '#fff2a6',
    green1: '#184f37', green2: '#2c9150', green3: '#6dd169', green4: '#c9f59c',
    plum1: '#3d1a52', plum2: '#6b2f8f', plum3: '#a257d6', plum4: '#d4a3ff',
    gray1: '#272636', gray2: '#45435a', gray3: '#737189', gray4: '#a7a5bb', gray5: '#d7d5e4',
    white: '#ffffff',
  };

  // ---------- colour maths ----------
  const _rgb = {};
  function rgb(h) {
    let c = _rgb[h];
    if (!c) {
      const n = parseInt(h.slice(1), 16);
      c = _rgb[h] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    return c;
  }
  const h2 = (v) => (v < 16 ? '0' : '') + v.toString(16);
  function hex(r, g, b) { return '#' + h2(r) + h2(g) + h2(b); }
  function mix(a, b, t) {
    const A = rgb(a), B = rgb(b);
    return hex(Math.round(A[0] + (B[0] - A[0]) * t), Math.round(A[1] + (B[1] - A[1]) * t), Math.round(A[2] + (B[2] - A[2]) * t));
  }
  // darker = toward a cool ink (never pure black); lighter = toward warm cream
  const dark = (c, t) => mix(c, '#170f2b', t);
  const lite = (c, t) => mix(c, '#fff4d6', t);
  // 3-tone ramp for a material colour: [shade, base, light]
  const ramp = (c, s = 0.32, l = 0.3) => [dark(c, s), c, lite(c, l)];

  function rng(seed) {                       // mulberry32: deterministic textures
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // quarter-circle insets for pixel-perfect rounded corners
  const CORNER = { 0: [], 1: [1], 2: [2, 1], 3: [3, 1, 1], 4: [4, 2, 1, 1], 5: [5, 3, 2, 1, 1], 6: [6, 4, 3, 2, 1, 1], 7: [7, 5, 3, 2, 2, 1, 1] };

  // ---------- Grid: a tiny sprite buffer of hex colours (null = clear) ----------
  class Grid {
    constructor(w, h) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); }
    get(x, y) { return (x < 0 || y < 0 || x >= this.w || y >= this.h) ? null : this.d[y * this.w + x]; }
    set(x, y, c) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; return this; }
    rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
    // rounded rect; r may be a number or [tl, tr, br, bl]
    rrect(x, y, w, h, r, c) {
      const rr = Array.isArray(r) ? r : [r, r, r, r];
      for (let j = 0; j < h; j++) {
        let a = 0, b = 0;
        const tl = CORNER[rr[0]] || [], tr = CORNER[rr[1]] || [], br = CORNER[rr[2]] || [], bl = CORNER[rr[3]] || [];
        if (j < tl.length) a = tl[j];
        if (j < tr.length) b = tr[j];
        const k = h - 1 - j;
        if (k < bl.length) a = Math.max(a, bl[k]);
        if (k < br.length) b = Math.max(b, br[k]);
        for (let i = a; i < w - b; i++) this.set(x + i, y + j, c);
      }
      return this;
    }
    ellipse(cx, cy, rx, ry, c) {             // centre may be .5 for even sizes
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
          if (dx * dx + dy * dy <= 1) this.set(x, y, c);
        }
      return this;
    }
    line(x0, y0, x1, y1, c, th = 1) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= n; i++) {
        const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
        this.rect(x, y, th, 1, c);
      }
      return this;
    }
    // limb: a thick bar from (x0,y0) to (x1,y1), th px wide (horizontal thickness)
    limb(x0, y0, x1, y1, th, c) {
      const n = Math.max(1, Math.abs(y1 - y0));
      for (let i = 0; i <= n; i++) {
        const y = y0 + Math.sign(y1 - y0 || 1) * i;
        const x = Math.round(x0 + (x1 - x0) * i / n);
        this.rect(x, y, th, 1, c);
      }
      return this;
    }
    // recolour `from` pixels that sit within n px of the shape's edge on side dir
    // ('r','l','t','b') inside region [x,y,w,h]: cheap, directional volume shading
    edge(x, y, w, h, from, to, dir, n = 1) {
      const dx = dir === 'r' ? 1 : dir === 'l' ? -1 : 0, dy = dir === 'b' ? 1 : dir === 't' ? -1 : 0;
      const hits = [];
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
        if (this.get(i, j) !== from) continue;
        for (let k = 1; k <= n; k++) {
          const q = this.get(i + dx * k, j + dy * k);
          const inside = (i + dx * k >= x && i + dx * k < x + w && j + dy * k >= y && j + dy * k < y + h);
          if (!inside || q === null) { hits.push([i, j]); break; }
        }
      }
      for (const [i, j] of hits) this.set(i, j, to);
      return this;
    }
    swap(from, to) { for (let i = 0; i < this.d.length; i++) if (this.d[i] === from) this.d[i] = to; return this; }
    blit(g, dx, dy, flip) {
      for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) {
        const c = g.d[j * g.w + (flip ? g.w - 1 - i : i)];
        if (c) this.set(dx + i, dy + j, c);
      }
      return this;
    }
    flipped() { const o = new Grid(this.w, this.h); o.blit(this, 0, 0, true); return o; }
    // 1px outline around the silhouette, tinted from the pixel it hugs
    outline(amount = 0.7, fixed = null) {
      const add = [];
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        const n = this.get(x, y + 1) || this.get(x + 1, y) || this.get(x - 1, y) || this.get(x, y - 1);
        if (n) add.push([x, y, fixed || dark(n, amount)]);
      }
      for (const [x, y, c] of add) this.set(x, y, c);
      return this;
    }
    toCanvas(scale = 1) {
      const cv = document.createElement('canvas');
      cv.width = this.w; cv.height = this.h;
      const ctx = cv.getContext('2d');
      const img = ctx.createImageData(this.w, this.h);
      for (let i = 0; i < this.d.length; i++) {
        const c = this.d[i];
        if (!c) continue;
        const v = rgb(c);
        img.data[i * 4] = v[0]; img.data[i * 4 + 1] = v[1]; img.data[i * 4 + 2] = v[2]; img.data[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      if (scale === 1) return cv;
      const big = document.createElement('canvas');
      big.width = this.w * scale; big.height = this.h * scale;
      const b = big.getContext('2d');
      b.imageSmoothingEnabled = false;
      b.drawImage(cv, 0, 0, big.width, big.height);
      return big;
    }
  }

  // ---------- canvas helpers (for painting rooms straight onto a 2D context) ----------
  function R(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  // dithered blend of two colours; level 0..1 = how much of cB shows
  function dither(ctx, x, y, w, h, cA, cB, level) {
    R(ctx, x, y, w, h, cA);
    if (level <= 0) return;
    ctx.fillStyle = cB;
    const th = level * 16;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (BAYER[((y + j) & 3) * 4 + ((x + i) & 3)] < th) ctx.fillRect(x + i, y + j, 1, 1);
    }
  }
  // vertical gradient as crisp bands with a dithered seam between each
  function vbands(ctx, x, y, w, h, cols) {
    const n = cols.length, bh = h / n;
    for (let k = 0; k < n; k++) {
      const y0 = Math.round(y + k * bh), y1 = Math.round(y + (k + 1) * bh);
      R(ctx, x, y0, w, y1 - y0, cols[k]);
      if (k > 0) dither(ctx, x, y0 - 1, w, 2, cols[k - 1], cols[k], 0.5);
    }
  }
  function frame(ctx, x, y, w, h, c, t = 1) { R(ctx, x, y, w, t, c); R(ctx, x, y + h - t, w, t, c); R(ctx, x, y, t, h, c); R(ctx, x + w - t, y, t, h, c); }
  function disc(ctx, cx, cy, r, c) {
    ctx.fillStyle = c;
    for (let y = -r; y <= r; y++) {
      const hw = Math.floor(Math.sqrt(r * r - y * y + r * 0.8));
      ctx.fillRect(Math.round(cx - hw), Math.round(cy + y), hw * 2 + 1, 1);
    }
  }
  // soft light blob in stepped rings (pixel-art glow, drawn additively)
  function glow(ctx, cx, cy, r, c, a = 0.5, steps = 5) {
    const old = ctx.globalCompositeOperation, oa = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < steps; k++) {
      ctx.globalAlpha = a / steps;
      disc(ctx, cx, cy, Math.max(1, Math.round(r * (1 - k / steps))), c);
    }
    ctx.globalCompositeOperation = old; ctx.globalAlpha = oa;
  }

  // ---------- bitmap fonts for in-world signs ----------
  const F5 = {   // 5x7
    A: '01110/10001/10001/11111/10001/10001/10001', B: '11110/10001/10001/11110/10001/10001/11110',
    C: '01110/10001/10000/10000/10000/10001/01110', D: '11110/10001/10001/10001/10001/10001/11110',
    E: '11111/10000/10000/11110/10000/10000/11111', F: '11111/10000/10000/11110/10000/10000/10000',
    G: '01110/10001/10000/10111/10001/10001/01111', H: '10001/10001/10001/11111/10001/10001/10001',
    I: '111/010/010/010/010/010/111', J: '00111/00010/00010/00010/00010/10010/01100',
    K: '10001/10010/10100/11000/10100/10010/10001', L: '10000/10000/10000/10000/10000/10000/11111',
    M: '10001/11011/10101/10101/10001/10001/10001', N: '10001/11001/10101/10011/10001/10001/10001',
    O: '01110/10001/10001/10001/10001/10001/01110', P: '11110/10001/10001/11110/10000/10000/10000',
    Q: '01110/10001/10001/10001/10101/10010/01101', R: '11110/10001/10001/11110/10100/10010/10001',
    S: '01111/10000/10000/01110/00001/00001/11110', T: '11111/00100/00100/00100/00100/00100/00100',
    U: '10001/10001/10001/10001/10001/10001/01110', V: '10001/10001/10001/10001/10001/01010/00100',
    W: '10001/10001/10001/10101/10101/11011/10001', X: '10001/10001/01010/00100/01010/10001/10001',
    Y: '10001/10001/01010/00100/00100/00100/00100', Z: '11111/00001/00010/00100/01000/10000/11111',
    0: '01110/10001/10011/10101/11001/10001/01110', 1: '010/110/010/010/010/010/111',
    2: '01110/10001/00001/00010/00100/01000/11111', 3: '11110/00001/00001/01110/00001/00001/11110',
    4: '00010/00110/01010/10010/11111/00010/00010', 5: '11111/10000/11110/00001/00001/10001/01110',
    6: '00110/01000/10000/11110/10001/10001/01110', 7: '11111/00001/00010/00100/01000/01000/01000',
    8: '01110/10001/10001/01110/10001/10001/01110', 9: '01110/10001/10001/01111/00001/00010/01100',
    ' ': '000/000/000/000/000/000/000', '.': '0/0/0/0/0/0/1', ',': '00/00/00/00/00/01/10', '!': '1/1/1/1/1/0/1',
    '?': '01110/10001/00001/00010/00100/00000/00100', '-': '000/000/000/111/000/000/000', ':': '0/0/1/0/0/1/0',
    "'": '1/1/0/0/0/0/0', '/': '00001/00001/00010/00100/01000/10000/10000', '+': '000/000/010/111/010/000/000',
    '$': '00100/01111/10100/01110/00101/11110/00100', '&': '01100/10010/10100/01000/10101/10010/01101',
    '#': '01010/01010/11111/01010/11111/01010/01010', '%': '11001/11010/00010/00100/01000/01011/10011',
    '*': '00100/10101/01110/11111/01110/10101/00100', '>': '1000/0100/0010/0001/0010/0100/1000', '<': '0001/0010/0100/1000/0100/0010/0001',
  };
  const F3 = {   // 3x5
    A: '010/101/111/101/101', B: '110/101/110/101/110', C: '011/100/100/100/011', D: '110/101/101/101/110',
    E: '111/100/110/100/111', F: '111/100/110/100/100', G: '011/100/101/101/011', H: '101/101/111/101/101',
    I: '111/010/010/010/111', J: '001/001/001/101/010', K: '101/101/110/101/101', L: '100/100/100/100/111',
    M: '101/111/111/101/101', N: '111/101/101/101/101', O: '111/101/101/101/111', P: '110/101/110/100/100',
    Q: '010/101/101/111/011', R: '110/101/110/101/101', S: '011/100/010/001/110', T: '111/010/010/010/010',
    U: '101/101/101/101/111', V: '101/101/101/101/010', W: '101/101/111/111/101', X: '101/101/010/101/101',
    Y: '101/101/010/010/010', Z: '111/001/010/100/111',
    0: '111/101/101/101/111', 1: '010/110/010/010/111', 2: '110/001/010/100/111', 3: '110/001/010/001/110',
    4: '101/101/111/001/001', 5: '111/100/110/001/110', 6: '011/100/111/101/111', 7: '111/001/010/010/010',
    8: '111/101/111/101/111', 9: '111/101/111/001/110',
    ' ': '00/00/00/00/00', '.': '0/0/0/0/1', '!': '1/1/1/0/1', '-': '00/00/11/00/00', ':': '0/1/0/1/0', "'": '1/1/0/0/0',
    '$': '011/110/010/011/110', '/': '001/001/010/100/100', '+': '000/010/111/010/000', '?': '110/001/010/000/010', ',': '0/0/0/1/1',
    '>': '10/01/01/01/10', '<': '01/10/10/10/01', '#': '101/111/101/111/101', '%': '101/001/010/100/101', '*': '000/101/010/101/000',
  };
  const FONTS = { 5: F5, 3: F3 };
  function textW(str, size = 5, scale = 1, gap = 1) {
    const F = FONTS[size]; let w = 0;
    for (const ch of String(str).toUpperCase()) { const g = F[ch] || F[' ']; w += (g.indexOf('/') + gap) * scale; }
    return Math.max(0, w - gap * scale);
  }
  function text(ctx, str, x, y, c, size = 5, scale = 1, gap = 1) {
    const F = FONTS[size];
    ctx.fillStyle = c;
    let cx = Math.round(x);
    for (const ch of String(str).toUpperCase()) {
      const g = F[ch] || F[' '];
      const rows = g.split('/');
      for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
        if (rows[j][i] === '1') ctx.fillRect(cx + i * scale, Math.round(y) + j * scale, scale, scale);
      }
      cx += (rows[0].length + gap) * scale;
    }
    return cx - x;
  }
  function textC(ctx, str, cx, y, c, size = 5, scale = 1, gap = 1) {
    return text(ctx, str, Math.round(cx - textW(str, size, scale, gap) / 2), y, c, size, scale, gap);
  }
  // neon lettering: coloured halo, bright tube, hot white core
  function neon(ctx, str, x, y, tube, halo, size = 5, scale = 1, on = true, gap = 1) {
    if (!on) { text(ctx, str, x, y, dark(tube, 0.72), size, scale, gap); return; }
    const oa = ctx.globalAlpha;
    ctx.globalAlpha = 0.22 * oa;
    for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]]) text(ctx, str, x + ox, y + oy, halo, size, scale, gap);
    ctx.globalAlpha = 0.5 * oa;
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) text(ctx, str, x + ox, y + oy, halo, size, scale, gap);
    ctx.globalAlpha = oa;
    text(ctx, str, x, y, tube, size, scale, gap);
  }

  // ---------- stage: integer-scaled low-res canvas that fills the window ----------
  // Picks a whole-number device-pixel scale so art pixels stay perfectly square,
  // and exposes --u (CSS px per art pixel) so DOM UI snaps to the same grid.
  function stage(canvas, onResize, targetH = 216, minW = 300) {
    const st = { W: 0, H: 0, s: 1, u: 1 };
    function fit() {
      const dpr = window.devicePixelRatio || 1;
      const dw = Math.round(window.innerWidth * dpr), dh = Math.round(window.innerHeight * dpr);
      const mw = typeof minW === 'function' ? minW(dw, dh) : minW;
      let s = Math.max(1, Math.round(dh / targetH));
      while (s > 1 && dw / s < mw) s--;
      st.s = s; st.u = s / dpr;
      st.W = Math.ceil(dw / s); st.H = Math.ceil(dh / s);
      if (canvas) {
        canvas.width = st.W; canvas.height = st.H;
        canvas.style.width = (st.W * st.u) + 'px'; canvas.style.height = (st.H * st.u) + 'px';
      }
      const root = document.documentElement.style;
      root.setProperty('--u', st.u + 'px');
      // Pixel fonts only stay sharp when one font pixel covers a whole number of
      // device pixels. Pixelify Sans sits on a 10-unit grid, Press Start 2P on 8.
      const k1 = s, k0 = Math.max(1, Math.round(s * 0.7));
      root.setProperty('--f', (10 * k1 / dpr) + 'px');     // body, large  (1 font px = 1 art px)
      root.setProperty('--fs', (10 * k0 / dpr) + 'px');    // body, small
      root.setProperty('--p', (8 * k0 / dpr) + 'px');      // display, small
      root.setProperty('--pl', (8 * k1 / dpr) + 'px');     // display, large
      if (onResize) onResize(st);
    }
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', () => setTimeout(fit, 150));
    fit();
    return st;
  }
  // UI-only pages (no game canvas) still need --u so panels match the art scale
  function uiScale(targetH = 216, minW = 300) { return stage(null, null, targetH, minW); }

  return { P, rgb, hex, mix, dark, lite, ramp, rng, Grid, R, dither, vbands, frame, disc, glow, text, textC, textW, neon, stage, uiScale, BAYER };
})();
if (typeof window !== 'undefined') window.PX = PX;
