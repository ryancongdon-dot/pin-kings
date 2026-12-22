// chars.js — the cast of Strike Valley Lanes, drawn pixel by pixel in code.
// One generator builds every character: front idle + blink, a 6-frame side
// walk, a back view (for bowlers on the lanes) and an expressive dialogue
// portrait. Needs px.js. Plain global `Chars`.
const Chars = (() => {
  'use strict';
  const { Grid, dark, lite, mix, P } = PX;
  const FW = 32, FH = 48, GROUND = 46;          // frame size; feet rest on row 45
  const INK = '#1c1432';

  const SKIN = {
    fair:  ['#d99a7e', '#f4c8a6', '#ffe3c8'],
    tan:   ['#b9785a', '#e2a67c', '#f7c9a0'],
    brown: ['#84502f', '#b17448', '#d09768'],
    deep:  ['#56301f', '#7c4b30', '#9d6744'],
  };

  // ---------- the cast ----------
  const SPEC = {
    you:    { name: 'You', skin: 'tan', hair: ['short', '#5a3320'], top: ['bowling', '#1fa8a0', '#f7edd6'], pants: '#2c3566', shoes: ['#f7edd6', '#d1383e'], tint: '#1fa8a0' },
    gus:    { name: 'Gus', skin: 'fair', hair: ['balding', '#c9c5d6'], stache: true, brow: 'heavy', build: 'stocky', top: ['bowling', '#96203a', '#f1bb67'], pants: '#6b5a44', shoes: ['#3a2c26', '#1c1432'], tint: '#ffd13d' },
    rosa:   { name: 'Rosa', skin: 'tan', hair: ['bun', '#2e1a24'], earring: '#ffd13d', top: ['apron', '#ff7ab6', '#f7edd6'], pants: '#3a2c66', shoes: ['#f7edd6', '#e23a8c'], tint: '#ff7ab6' },
    mac:    { name: 'Mac', skin: 'brown', hair: ['short', '#1c1432'], hat: ['cap', '#d1383e'], stubble: true, top: ['overalls', '#a7a5bb', '#2a4a8a'], pants: '#2a4a8a', shoes: ['#45435a', '#1c1432'], tint: '#4c97f2' },
    sal:    { name: 'Sal', skin: 'fair', hair: ['bob', '#d7d5e4'], glasses: 'round', glassCol: '#3ddfcd', top: ['vest', '#f7edd6', '#119c96'], pants: '#45435a', shoes: ['#f7edd6', '#119c96'], tint: '#3ddfcd' },
    vince:  { name: 'Vince', skin: 'fair', hair: ['pompadour', '#16101f'], glasses: 'shades', top: ['bowling', '#1c1432', '#d1383e'], pants: '#272636', shoes: ['#d1383e', '#1c1432'], tint: '#f26a59' },
    doreen: { name: 'Doreen', skin: 'fair', hair: ['perm', '#a257d6'], glasses: 'cat', earring: '#3ddfcd', top: ['bowling', '#6b2f8f', '#ffc4e1'], pants: '#3d1a52', shoes: ['#f7edd6', '#a257d6'], tint: '#d4a3ff' },
    rex:    { name: 'Rex', skin: 'tan', hair: ['mullet', '#6b3a1e'], beard: true, brow: 'heavy', build: 'stocky', top: ['tank', '#e0701f', '#34191a'], pants: '#3a3350', shoes: ['#34191a', '#1c1432'], tint: '#f29a4a' },
    mimi:   { name: 'Mimi', skin: 'fair', hair: ['twintails', '#ffd13d'], hat: ['ears', '#1c1432'], top: ['bowling', '#ffd13d', '#1c1432'], pants: '#272636', shoes: ['#f7edd6', '#ffd13d'], tint: '#ffd13d' },
    kap:    { name: 'Sgt. Kap', skin: 'brown', hair: ['buzz', '#1c1432'], stache: true, brow: 'heavy', build: 'stocky', top: ['bowling', '#4f6b3a', '#c8ae86'], pants: '#3d4a2c', shoes: ['#34191a', '#1c1432'], tint: '#9fd16d' },
    benny:  { name: 'Benny', skin: 'deep', hair: ['curly', '#2e1a24'], glasses: 'round', build: 'stocky', top: ['bowling', '#2c9150', '#fff2a6'], pants: '#2c3566', shoes: ['#f7edd6', '#2c9150'], tint: '#6dd169' },
    // the story's outsiders
    vale:   { name: 'Mr. Vale', skin: 'fair', hair: ['short', '#c9b06a'], brow: 'heavy', top: ['suit', '#2b3350', '#d1383e'], pants: '#232a44', shoes: ['#16101f', '#16101f'], tint: '#8fa0d8' },
    june:   { name: 'June', skin: 'deep', hair: ['afro', '#2e1a24'], earring: '#ffd13d', top: ['vest', '#fff2a6', '#e0701f'], pants: '#3a3350', shoes: ['#f7edd6', '#e0701f'], tint: '#f49a44' },
    dutch:  { name: 'Dutch', skin: 'tan', hair: ['long', '#c9c5d6'], glasses: 'shades', stubble: true, top: ['bowling', '#1a1a26', '#c9c5d6'], pants: '#272636', shoes: ['#c9c5d6', '#1a1a26'], tint: '#b6a9e0' },
    inspector: { name: 'Inspector', skin: 'fair', hair: ['balding', '#5a3320'], glasses: 'round', glassCol: '#a7a5bb', stache: true, top: ['suit', '#6b5a44', '#2c9150'], pants: '#45382c', shoes: ['#34191a', '#1c1432'], tint: '#c8ae86' },
  };

  // ---------- drawing ----------
  // p = pose: { view:'front'|'side'|'back', bob, blink, phase (walk, radians|null) }
  function drawChar(spec, p) {
    const g = new Grid(FW, FH);
    const sk = SKIN[spec.skin] || SKIN.tan;
    const stocky = spec.build === 'stocky';
    const view = p.view || 'front';
    const side = view === 'side', back = view === 'back';
    const bob = p.bob || 0;
    const [topType, topCol, topAcc] = spec.top;
    const T = [dark(topCol, 0.34), topCol, lite(topCol, 0.28)];
    const A = [dark(topAcc, 0.3), topAcc, lite(topAcc, 0.25)];
    const pantsCol = topType === 'overalls' ? topAcc : spec.pants;
    const Pn = [dark(pantsCol, 0.36), pantsCol, lite(pantsCol, 0.2)];
    const [shoeCol, shoeAcc] = spec.shoes;
    const hairCol = spec.hair[1];
    const H = [dark(hairCol, 0.38), hairCol, lite(hairCol, 0.34)];
    const sleeveless = topType === 'tank';
    const longSleeve = topType === 'vest' || topType === 'overalls' || topType === 'suit';

    // --- geometry ---
    const hx = 9, hy = 10 + bob;                       // head 14x12
    const tw = side ? (stocky ? 10 : 8) : (stocky ? 12 : 10);
    const tx = side ? (stocky ? 11 : 12) : (stocky ? 10 : 11);
    const ty = 22 + bob, th = 11 - bob;                // torso squashes on the breath frame
    const hipY = 33;

    // --- hair that sits behind the body ---
    hairBack(g, spec.hair[0], hx, hy, H, view);

    // --- legs + shoes ---
    function shoe(ax, ay, far) {
      const c = far ? dark(shoeCol, 0.25) : shoeCol;
      if (side) {
        g.rrect(ax - 1, ay, 6, 4, [1, 2, 0, 0], c);
        g.rect(ax + 2, ay + 1, 3, 2, far ? dark(shoeAcc, 0.25) : shoeAcc);     // toe cap
        g.rect(ax - 1, ay + 3, 6, 1, far ? dark('#f7edd6', 0.35) : '#e4d3b1');  // sole
      } else {
        g.rrect(ax, ay, 5, 4, [2, 2, 0, 0], c);
        g.rect(ax + 1, ay + 2, 3, 1, shoeAcc);
        g.rect(ax, ay + 3, 5, 1, '#e4d3b1');
      }
    }
    if (side) {
      const ph = p.phase;
      const leg = (phase, far) => {
        const s = ph == null ? 0 : Math.sin(phase), c = ph == null ? 0 : Math.cos(phase);
        const dx = Math.round(4 * s), lift = Math.max(0, Math.round(2.4 * c));
        const col = far ? Pn[0] : Pn[1];
        const hipX = 14, footX = 14 + dx, footY = 41 - lift;
        g.limb(hipX, hipY, footX, footY, 4, col);
        if (!far) g.limb(hipX + 3, hipY, footX + 3, footY, 1, Pn[0]);
        shoe(footX, footY + 1, far);
      };
      const ph0 = ph == null ? 0 : ph;
      leg(ph0 + Math.PI, true);
      leg(ph0, false);
    } else {
      const lx = stocky ? 11 : 11, rx = stocky ? 17 : 17;
      g.rect(lx, hipY, 4, 9, Pn[1]); g.rect(rx, hipY, 4, 9, Pn[1]);
      g.rect(lx, hipY, rx + 4 - lx, 2, Pn[1]);                 // pelvis
      g.rect(lx + 3, hipY + 2, 1, 7, Pn[0]); g.rect(rx + 3, hipY, 1, 9, Pn[0]);   // inner/right shade
      g.rect(lx, hipY, 1, 9, Pn[2]);
      shoe(lx - 1, 42, false); shoe(rx, 42, false);
    }

    // --- far arm (side view) ---
    const armCol = sleeveless ? sk : T;
    function arm(x, y0, handDx, far) {
      const c = far ? 0 : 1;
      const top = far ? dark(armCol[1], 0.3) : armCol[1];
      const skinC = far ? sk[0] : sk[1];
      const len = 8;
      for (let i = 0; i <= len; i++) {
        const xx = Math.round(x + handDx * i / len);
        const isSleeve = sleeveless ? false : (longSleeve ? true : i < 4);
        g.rect(xx, y0 + i, 3, 1, isSleeve ? top : skinC);
        if (!far) g.set(xx + 2, y0 + i, isSleeve ? (sleeveless ? sk[0] : T[0]) : sk[0]);
      }
      g.rect(Math.round(x + handDx), y0 + len + 1, 3, 2, skinC);     // hand
      if (!far) g.set(Math.round(x + handDx) + 2, y0 + len + 2, sk[0]);
      return c;
    }
    const swing = side && p.phase != null ? Math.round(-3 * Math.sin(p.phase)) : 0;
    if (side) arm(tx + 3, ty + 1, -swing, true);

    // --- torso + outfit ---
    g.rrect(tx, ty, tw, th, [2, 2, 1, 1], T[1]);
    g.rect(tx + tw - (side ? 2 : 1), ty + 1, side ? 2 : 1, th - 1, T[0]);       // right-side shade
    if (!side) g.rect(tx, ty + 2, 1, th - 3, T[2]);
    outfit(g, spec, { tx, ty, tw, th, T, A, sk, view, hipY });

    // --- arms ---
    if (side) {
      arm(tx + 2, ty + 1, swing, false);
    } else {
      const ax = tx - 2, bx = tx + tw - 1;
      arm(ax, ty + 1, 0, false); arm(bx, ty + 1, 0, false);
      g.rect(ax, ty + 1, 1, 4, sleeveless ? sk[2] : T[2]);
    }

    // --- head ---
    g.rrect(hx, hy, 14, 12, 4, sk[1]);
    g.edge(hx, hy, 14, 12, sk[1], sk[0], 'r', side ? 1 : 1);
    g.rect(hx + 4, hy + 11, 6, 1, sk[0]);                        // chin underside
    if (!back) {
      g.set(hx + 2, hy + 3, sk[2]); g.set(hx + 3, hy + 2, sk[2]);   // forehead catch-light
      if (side) g.rect(hx + 14, hy + 7, 1, 2, sk[1]);            // nose bump
      const e1 = hx + (side ? 5 : 3), e2 = hx + (side ? 10 : 9), ey = hy + 5;
      if (!side) g.rect(hx - 1, hy + 5, 1, 3, sk[0]);            // ears
      if (!side) g.rect(hx + 14, hy + 5, 1, 3, sk[0]);
      if (side) g.rect(hx, hy + 5, 1, 3, sk[0]);
      const blush = mix(sk[1], '#f2695a', 0.42);
      g.rect(e1 - 1, ey + 3, 2, 1, blush); g.rect(e2 + 1, ey + 3, 2, 1, blush);
      if (spec.glasses === 'shades') {
        g.rect(e1 - 1, ey, 4, 3, INK); g.rect(e2 - 1, ey, 4, 3, INK); g.rect(e1 + 3, ey, e2 - e1 - 4, 1, INK);
        g.set(e1, ey, '#8576bd'); g.set(e2, ey, '#8576bd');
        g.rect(hx, ey, e1 - hx - 1, 1, INK);
      } else {
        if (p.blink) { g.rect(e1, ey + 1, 2, 1, INK); g.rect(e2, ey + 1, 2, 1, INK); }
        else {
          g.rect(e1, ey, 2, 3, INK); g.rect(e2, ey, 2, 3, INK);
          g.set(e1, ey, '#ffffff'); g.set(e2, ey, '#ffffff');
        }
        if (spec.brow === 'heavy') { g.rect(e1 - 1, ey - 2, 3, 1, H[0]); g.rect(e2, ey - 2, 3, 1, H[0]); }
        if (spec.glasses === 'round' || spec.glasses === 'cat') {
          const fc = spec.glassCol || (spec.glasses === 'cat' ? '#ff7ab6' : '#ffd13d');
          for (const ex of [e1, e2]) {
            g.rect(ex - 1, ey - 1, 4, 1, fc); g.rect(ex - 1, ey + 3, 4, 1, fc);
            g.set(ex - 1, ey + 1, sk[2]); g.set(ex + 2, ey + 1, sk[2]);     // lens glint beside the eye
          }
          g.rect(e1 + 2, ey - 1, e2 - e1 - 2, 1, fc);
          if (spec.glasses === 'cat') { g.set(e1 - 2, ey - 2, fc); g.set(e2 + 3, ey - 2, fc); }
        }
      }
      const mx = hx + (side ? 8 : 6);
      g.rect(mx, hy + 9, 2, 1, dark(sk[0], 0.35));              // mouth
      if (spec.stubble) for (let j = 8; j < 11; j++) for (let i = 2 + (j & 1); i < 12; i += 2) if (g.get(hx + i, hy + j) === sk[1]) g.set(hx + i, hy + j, sk[0]);
      if (spec.beard) {
        for (let j = 7; j < 12; j++) for (let i = 0; i < 14; i++) {
          const c = g.get(hx + i, hy + j);
          if ((c === sk[1] || c === sk[0] || c === blush) && (j > 8 || i < 3 || i > 10)) g.set(hx + i, hy + j, i > 10 ? H[0] : H[1]);
        }
        g.rect(mx, hy + 9, 2, 1, dark(sk[0], 0.45));
      }
      if (spec.stache) {
        g.rect(mx - 2, hy + 8, 6, 1, H[1]); g.rect(mx - 3, hy + 9, 2, 1, H[1]); g.rect(mx + 3, hy + 9, 2, 1, H[0]);
        g.rect(mx - 1, hy + 8, 2, 1, H[2]);
      }
      if (spec.earring) g.set(side ? hx : hx - 1, hy + 8, spec.earring);
    }

    // --- hair + headwear ---
    hairFront(g, spec.hair[0], hx, hy, H, sk, view);
    if (spec.hat) hat(g, spec.hat, hx, hy, view);
    return g;
  }

  function outfit(g, spec, o) {
    const { tx, ty, tw, th, T, A, sk, view, hipY } = o;
    const type = spec.top[0];
    const side = view === 'side', back = view === 'back';
    const cx = tx + Math.floor(tw / 2);
    if (back) {
      if (type === 'bowling') { g.rect(tx + 2, ty + 3, tw - 4, 1, A[1]); g.rect(tx + 2, ty + 5, tw - 4, 2, A[0]); }
      if (type === 'apron') { g.rect(tx + 1, ty + 4, tw - 2, 1, A[1]); g.rect(cx - 1, ty + 4, 2, 3, A[1]); }
      if (type === 'overalls') { g.rect(tx + 2, ty, 1, 4, A[1]); g.rect(tx + tw - 3, ty, 1, 4, A[1]); g.rect(tx + 1, ty + 4, tw - 2, th - 4, A[1]); }
      if (type === 'suit') { g.rect(cx, ty + 5, 1, th - 5, T[0]); g.rect(tx + 1, ty, tw - 2, 1, '#f7edd6'); }
      return;
    }
    if (type === 'bowling' || type === 'tee' || type === 'tank') {
      if (!side) {                                          // neck + collar
        g.rect(cx - 2, ty, 4, 1, sk[0]); g.rect(cx - 1, ty + 1, 2, 1, sk[0]);
      } else g.rect(tx + tw - 4, ty, 3, 1, sk[0]);
    }
    if (type === 'bowling') {
      if (!side) {
        g.rect(cx - 3, ty, 1, 2, A[1]); g.rect(cx + 2, ty, 1, 2, A[1]);          // collar tips
        g.rect(tx + tw - 4, ty + 2, 2, th - 2, A[1]);                              // contrast panel
        g.rect(tx + tw - 4, ty + 2, 1, th - 2, A[2]);
        g.rect(tx + 2, ty + 4, 2, 1, A[2]);                                        // name patch
      } else {
        g.rect(tx + tw - 4, ty + 1, 1, 2, A[1]);
        g.rect(tx + tw - 3, ty + 3, 2, th - 3, A[1]);
      }
      g.rect(tx, ty + th - 1, tw, 1, T[0]);
    } else if (type === 'tee') {
      g.rect(tx + 2, ty + 4, tw - 4, 2, A[1]);
    } else if (type === 'tank') {
      g.rect(tx, ty, 1, 3, sk[1]); g.rect(tx + tw - 1, ty, 1, 3, sk[0]);           // bare shoulders
      g.rect(tx + 1, ty + 5, tw - 2, 1, A[1]);
    } else if (type === 'apron') {
      if (!side) { g.rect(cx - 2, ty, 4, 1, sk[0]); }
      const ax = tx + (side ? 3 : 2), aw = tw - (side ? 3 : 4);
      g.rect(ax, ty + 3, aw, hipY + 4 - (ty + 3), A[1]);                           // bib runs over the lap
      g.rect(ax + aw - 1, ty + 3, 1, hipY + 4 - (ty + 3), A[0]);
      g.rect(ax, ty + 1, 1, 2, A[1]); if (!side) g.rect(ax + aw - 1, ty + 1, 1, 2, A[1]);   // straps
      g.rect(ax + 1, ty + 7, aw - 2, 1, A[0]);                                     // pocket seam
      g.rect(tx, ty + 6, tw, 1, mix(A[1], T[0], 0.5));                             // waist tie
      g.rect(ax, ty + 6, aw, 1, A[0]);
    } else if (type === 'overalls') {
      if (!side) g.rect(cx - 2, ty, 4, 1, sk[0]);
      const ax = tx + (side ? 2 : 2), aw = tw - (side ? 3 : 4);
      g.rect(ax, ty + 3, aw, th - 3, A[1]);
      g.rect(tx, ty + 7, tw, th - 7, A[1]);
      g.rect(ax, ty, 1, 3, A[1]); if (!side) g.rect(ax + aw - 1, ty, 1, 3, A[1]);
      g.set(ax, ty + 3, '#ffd13d'); if (!side) g.set(ax + aw - 1, ty + 3, '#ffd13d');   // brass buttons
      g.rect(ax + 1, ty + 5, aw - 2, 1, A[0]);
      g.rect(tx + tw - 1, ty + 7, 1, th - 7, A[0]);
    } else if (type === 'suit') {
      if (!side) {
        g.rect(cx - 2, ty, 4, 1, sk[0]);
        g.rect(cx - 2, ty + 1, 4, 2, '#f7edd6'); g.rect(cx - 1, ty + 3, 2, 2, '#f7edd6');      // shirt in the V
        g.rect(cx - 1, ty + 1, 2, 5, A[1]); g.set(cx - 1, ty + 1, A[2]); g.set(cx, ty + 5, A[0]);   // tie
        g.set(cx - 3, ty + 1, T[0]); g.set(cx - 2, ty + 3, T[0]); g.set(cx + 2, ty + 1, T[0]); g.set(cx + 1, ty + 3, T[0]);   // lapels
        g.set(cx, ty + 7, T[0]); g.set(cx, ty + 9, T[0]);                                       // buttons
        g.rect(tx + 1, ty + 4, 2, 1, A[2]);                                                     // pocket square
      } else {
        g.rect(tx + tw - 4, ty, 3, 1, sk[0]);
        g.rect(tx + tw - 3, ty + 1, 2, 3, '#f7edd6'); g.rect(tx + tw - 2, ty + 2, 1, 4, A[1]);
      }
      g.rect(tx, ty + th - 1, tw, 1, T[0]);
    } else if (type === 'vest') {
      if (!side) g.rect(cx - 1, ty, 2, 1, sk[0]);
      g.rect(tx, ty + 1, side ? 3 : 3, th - 1, A[1]); g.rect(tx + tw - 3, ty + 1, 3, th - 1, A[1]);
      g.rect(tx + tw - 1, ty + 1, 1, th - 1, A[0]);
      g.set(cx, ty + 4, A[0]); g.set(cx, ty + 7, A[0]);                            // shirt buttons
    }
  }

  // hair drawn before the body (long hair falling behind shoulders)
  function hairBack(g, style, hx, hy, H, view) {
    const side = view === 'side';
    if (style === 'mullet') g.rrect(hx - (side ? 2 : 1), hy + 4, side ? 8 : 16, 12, [0, 0, 2, 2], H[0]);
    if (style === 'long') g.rrect(hx - 1, hy + 4, side ? 9 : 16, 14, [0, 0, 2, 2], H[0]);
    if (style === 'perm') g.ellipse(hx + (side ? 5 : 7), hy + 6, side ? 9 : 10.5, 9, H[0]);
    if (style === 'afro') g.ellipse(hx + 7, hy + 3, 10.5, 9.5, H[0]);
    if (style === 'ponytail') { if (side) { g.rrect(hx - 5, hy + 3, 5, 4, 2, H[1]); g.rrect(hx - 6, hy + 6, 4, 8, 2, H[0]); } else g.rrect(hx + 13, hy + 6, 4, 9, 2, H[0]); }
    if (style === 'twintails') {
      if (side) g.rrect(hx - 5, hy + 3, 6, 13, 3, H[0]);
      else { g.rrect(hx - 5, hy + 3, 5, 13, 2, H[0]); g.rrect(hx + 14, hy + 3, 5, 13, 2, H[0]); }
    }
  }

  function hairFront(g, style, hx, hy, H, sk, view) {
    const side = view === 'side', back = view === 'back';
    const cap = (top, depth, r = 5) => g.rrect(hx - 1, hy + top, 16, depth, [r, r, 0, 0], H[1]);
    const shine = (x, y, n) => g.rect(hx + x, hy + y, n, 1, H[2]);
    const shadeR = (y0, n) => g.edge(hx - 4, hy + y0, 24, n, H[1], H[0], 'r', 2);
    if (back) {
      // from behind: the whole head is hair
      if (style === 'bald' || style === 'balding') { g.rect(hx, hy + 5, 14, 4, H[1]); return; }
      g.rrect(hx - 1, hy - 2, 16, 13, [5, 5, 3, 3], H[1]);
      g.edge(hx - 1, hy - 2, 16, 13, H[1], H[0], 'r', 2); g.edge(hx - 1, hy - 2, 16, 13, H[1], H[0], 'b', 2);
      shine(2, 0, 4);
      if (style === 'bun') g.ellipse(hx + 7, hy - 4, 3, 3, H[1]);
      if (style === 'pompadour') g.rrect(hx + 2, hy - 5, 11, 4, 2, H[1]);
      return;
    }
    const fr = side ? 2 : 0;                  // fringe shifts toward the facing side
    switch (style) {
      case 'short':
        cap(-2, 6); g.rect(hx + 3, hy - 3, 3, 1, H[1]); g.rect(hx + 8, hy - 3, 2, 1, H[1]);
        g.rect(hx + 5 + fr, hy + 3, 7 - fr, 1, sk[1]);                 // swept fringe
        g.rect(hx - 1, hy + 4, side ? 3 : 1, 3, H[1]); if (!side) g.rect(hx + 14, hy + 4, 1, 3, H[0]);
        shine(2, -1, 4); shadeR(-3, 7); break;
      case 'balding':
        g.rect(hx, hy + 3, side ? 3 : 1, 4, H[1]); g.rect(hx - 1, hy + 4, 1, 3, H[1]); g.set(hx, hy + 2, H[2]);
        if (!side) { g.rect(hx + 13, hy + 3, 1, 4, H[0]); g.rect(hx + 14, hy + 4, 1, 3, H[0]); }
        g.rect(hx + 4, hy + 1, 3, 1, sk[2]); g.set(hx + 3, hy + 2, sk[2]);   // shiny dome
        break;
      case 'bun':
        g.ellipse(hx + (side ? 4 : 7), hy - 4, 3.5, 3, H[1]); g.set(hx + (side ? 3 : 6), hy - 6, H[2]);
        cap(-2, 6); g.rect(hx + 4 + fr, hy + 3, 6, 1, sk[1]); g.rect(hx + 5 + fr, hy + 2, 4, 1, sk[1]);
        g.rect(hx - 1, hy + 4, side ? 3 : 1, 5, H[1]); if (!side) g.rect(hx + 14, hy + 4, 1, 5, H[0]);
        shine(2, -1, 3); shadeR(-2, 6); break;
      case 'bob':
        cap(-2, 7);
        g.rect(hx - 1, hy + 5, side ? 4 : 2, 7, H[1]); if (!side) g.rect(hx + 13, hy + 5, 2, 7, H[0]);
        g.rect(hx + (side ? 4 : 2), hy + 4, side ? 9 : 10, 1, H[1]);                   // blunt fringe
        shine(2, -1, 5); shadeR(-2, 7); break;
      case 'pompadour':
        g.rrect(hx - 1 + fr, hy - 6, 16, 9, [5, 6, 0, 0], H[1]);
        g.rect(hx - 1, hy + 1, 16 , 2, H[1]);
        g.rect(hx + 3 + fr, hy + 3, 9 - fr, 1, sk[1]);
        g.rect(hx - 1, hy + 3, side ? 3 : 1, 4, H[1]); if (!side) g.rect(hx + 14, hy + 3, 1, 4, H[0]);
        g.rect(hx + 3 + fr, hy - 5, 7, 1, H[2]); g.rect(hx + 2 + fr, hy - 3, 5, 1, H[2]); g.rect(hx + 9 + fr, hy - 2, 3, 1, H[2]);
        g.edge(hx - 2, hy - 7, 20, 11, H[1], H[0], 'r', 2); break;
      case 'perm':
        g.ellipse(hx + 7, hy, 9.5, 5.5, H[1]);
        for (const [bx, by] of [[-2, -3], [3, -5], [8, -5], [13, -3], [-3, 3], [16, 3]]) g.ellipse(hx + bx + 1, hy + by + 1, 2.5, 2.5, H[1]);
        g.rect(hx - 2, hy + 4, side ? 4 : 2, 6, H[1]); if (!side) g.rect(hx + 14, hy + 4, 2, 6, H[0]);
        g.rect(hx + 3 + fr, hy + 4, 8, 1, sk[1]); g.rect(hx + 4 + fr, hy + 3, 6, 1, sk[1]);
        g.set(hx + 2, hy - 3, H[2]); g.set(hx + 6, hy - 4, H[2]); g.set(hx + 10, hy - 3, H[2]); g.set(hx, hy, H[2]);
        g.edge(hx - 4, hy - 6, 24, 16, H[1], H[0], 'r', 2); break;
      case 'mullet':
        cap(-2, 6); g.rect(hx + 4 + fr, hy + 3, 7, 1, sk[1]);
        g.rect(hx - 1, hy + 4, side ? 4 : 2, 7, H[1]); if (!side) g.rect(hx + 13, hy + 4, 2, 7, H[0]);
        shine(2, -1, 4); shadeR(-2, 6); break;
      case 'twintails':
        cap(-2, 6); g.rect(hx + 3, hy + 3, 3, 2, H[1]); g.rect(hx + 8 + fr, hy + 3, 3, 1, sk[1]);
        g.rect(hx - 1, hy + 4, 1, 3, H[1]); if (!side) g.rect(hx + 14, hy + 4, 1, 3, H[0]);
        shine(2, -1, 5); shadeR(-2, 6);
        if (!side) { g.rect(hx - 4, hy + 4, 2, 9, H[2]); g.rect(hx + 16, hy + 4, 2, 9, H[1]); } break;
      case 'buzz':
        g.rrect(hx, hy - 1, 14, 4, [3, 3, 0, 0], H[1]);
        g.rect(hx + 3 + fr, hy + 2, 9 - fr, 1, sk[1]); g.rect(hx - 1 + 1, hy + 3, side ? 2 : 1, 2, H[1]);
        g.edge(hx, hy - 1, 14, 4, H[1], H[0], 'r', 2); break;
      case 'curly':
        cap(-2, 5, 4);
        for (const bx of [0, 4, 8, 12]) g.ellipse(hx + bx + 1, hy - 2, 2.5, 2.5, H[1]);
        g.rect(hx - 1, hy + 3, side ? 3 : 2, 3, H[1]); if (!side) g.rect(hx + 13, hy + 3, 2, 3, H[0]);
        g.rect(hx + 3 + fr, hy + 2, 8, 1, sk[1]);
        g.set(hx + 1, hy - 3, H[2]); g.set(hx + 5, hy - 4, H[2]); g.set(hx + 9, hy - 3, H[2]);
        g.edge(hx - 2, hy - 5, 20, 9, H[1], H[0], 'r', 2); break;
      case 'long':
        cap(-2, 6); g.rect(hx + 5 + fr, hy + 3, 6, 1, sk[1]);
        g.rect(hx - 1, hy + 4, side ? 4 : 2, 10, H[1]); if (!side) g.rect(hx + 13, hy + 4, 2, 10, H[0]);
        shine(2, -1, 5); shadeR(-2, 6); break;
      case 'ponytail':
        cap(-2, 6); g.rect(hx + 4 + fr, hy + 3, 8 - fr, 1, sk[1]); g.rect(hx + 6 + fr, hy + 2, 5 - fr, 1, sk[1]);
        g.rect(hx - 1, hy + 4, side ? 3 : 1, 3, H[1]); if (!side) g.rect(hx + 14, hy + 4, 1, 3, H[0]);
        shine(2, -1, 4); shadeR(-2, 6); break;
      case 'afro':
        g.ellipse(hx + 7, hy - 1, 10.5, 6, H[1]);
        g.rect(hx - 3, hy + 2, side ? 6 : 3, 6, H[1]); if (!side) g.rect(hx + 14, hy + 2, 3, 6, H[0]);
        g.rect(hx + 3 + fr, hy + 4, 8, 1, sk[1]); g.rect(hx + 4 + fr, hy + 3, 6, 1, sk[1]);
        g.set(hx + 1, hy - 3, H[2]); g.set(hx + 5, hy - 5, H[2]); g.set(hx + 9, hy - 4, H[2]);
        g.edge(hx - 4, hy - 8, 24, 16, H[1], H[0], 'r', 2); break;
      case 'mohawk':
        g.rrect(hx + 5, hy - 6, 4, 8, [2, 2, 0, 0], H[1]); g.rect(hx + 5, hy - 5, 1, 5, H[2]); g.rect(hx + 8, hy - 5, 1, 6, H[0]);
        break;
      default: break;                                                      // bald
    }
  }

  function hat(g, h, hx, hy, view) {
    const [type, col] = h;
    const C = [dark(col, 0.35), col, lite(col, 0.3)];
    const side = view === 'side', back = view === 'back';
    if (type === 'cap') {
      g.rrect(hx - 1, hy - 3, 16, 6, [5, 5, 0, 0], C[1]);
      g.edge(hx - 1, hy - 3, 16, 6, C[1], C[0], 'r', 2);
      g.rect(hx + 2, hy - 2, 4, 1, C[2]);
      if (back) g.rect(hx + 5, hy + 1, 4, 2, C[0]);
      else if (side) { g.rect(hx + 9, hy + 2, 9, 2, C[0]); g.rect(hx + 9, hy + 2, 9, 1, C[1]); }
      else { g.rect(hx + 1, hy + 2, 12, 2, C[0]); g.rect(hx + 1, hy + 2, 12, 1, C[1]); g.rect(hx + 6, hy - 1, 2, 2, '#f7edd6'); }
    } else if (type === 'ears') {                          // cat-ear headband
      g.rect(hx, hy - 1, 14, 1, C[1]);
      for (const ex of side ? [hx + 2, hx + 9] : [hx + 1, hx + 10]) {
        g.rect(ex, hy - 3, 3, 2, C[1]); g.rect(ex, hy - 4, 2, 1, C[1]); g.set(ex, hy - 5, C[1]);
        g.set(ex + 1, hy - 3, '#ff7ab6');
      }
    } else if (type === 'visor') {
      g.rect(hx - 1, hy + 1, 16, 2, C[1]);
      if (side) g.rect(hx + 10, hy + 3, 8, 1, C[0]); else g.rect(hx + 1, hy + 3, 12, 1, C[0]);
    } else if (type === 'beanie') {
      g.rrect(hx - 1, hy - 3, 16, 7, [5, 5, 0, 0], C[1]); g.rect(hx - 1, hy + 2, 16, 2, C[0]);
      g.edge(hx - 1, hy - 3, 16, 5, C[1], C[0], 'r', 2); g.rect(hx + 2, hy - 2, 4, 1, C[2]);
    }
  }

  // ---------- sprite sheets ----------
  // frames: 0,1 front idle · 2 front blink · 3..8 side walk · 9 side stand · 10 back
  const FRAMES = { idle: [0, 1], blink: 2, walk: [3, 4, 5, 6, 7, 8], stand: 9, back: 10, count: 11 };
  const cache = {};
  function build(idOrSpec) {
    const key = typeof idOrSpec === 'string' ? idOrSpec : (idOrSpec._key || (idOrSpec._key = 'c' + Math.random().toString(36).slice(2)));
    if (cache[key]) return cache[key];
    const spec = typeof idOrSpec === 'string' ? SPEC[idOrSpec] : idOrSpec;
    const poses = [
      { view: 'front' }, { view: 'front', bob: 1 }, { view: 'front', blink: true },
      ...[0, 1, 2, 3, 4, 5].map((i) => ({ view: 'side', phase: i / 6 * Math.PI * 2, bob: (i % 3 === 1) ? 1 : 0 })),
      { view: 'side', phase: null }, { view: 'back' },
    ];
    const mk = () => { const c = document.createElement('canvas'); c.width = FW * poses.length; c.height = FH; return c; };
    const sheet = mk(), flip = mk();
    const sx = sheet.getContext('2d'), fx = flip.getContext('2d');
    poses.forEach((p, i) => {
      const g = drawChar(spec, p).outline(0.72);
      sx.drawImage(g.toCanvas(), i * FW, 0);
      fx.drawImage(g.flipped().toCanvas(), i * FW, 0);
    });
    return (cache[key] = { sheet, flip, spec });
  }
  // draw with feet centred on (x, groundY)
  function draw(ctx, sprite, frame, x, groundY, flipX) {
    ctx.drawImage(flipX ? sprite.flip : sprite.sheet, frame * FW, 0, FW, FH, Math.round(x - FW / 2), Math.round(groundY - GROUND), FW, FH);
  }
  function shadow(ctx, x, groundY, w = 9) {
    ctx.fillStyle = 'rgba(18,13,31,0.38)';
    ctx.fillRect(Math.round(x - w), Math.round(groundY - 1), w * 2, 2);
    ctx.fillRect(Math.round(x - w + 2), Math.round(groundY - 2), w * 2 - 4, 1);
    ctx.fillRect(Math.round(x - w + 2), Math.round(groundY + 1), w * 2 - 4, 1);
  }

  // ---------- dialogue portraits ----------
  // The sprite's head is enlarged 2x with the Scale2x rule (keeps curves clean),
  // then the eyes, brows and mouth are redrawn at full detail for the mood.
  function scale2x(src) {
    const o = new Grid(src.w * 2, src.h * 2);
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const p = src.get(x, y), a = src.get(x, y - 1), b = src.get(x + 1, y), c = src.get(x - 1, y), d = src.get(x, y + 1);
      let e0 = p, e1 = p, e2 = p, e3 = p;
      if (c === a && c !== d && a !== b) e0 = a;
      if (a === b && a !== c && b !== d) e1 = b;
      if (d === c && d !== b && c !== a) e2 = c;
      if (b === d && b !== a && d !== c) e3 = d;
      o.set(x * 2, y * 2, e0); o.set(x * 2 + 1, y * 2, e1); o.set(x * 2, y * 2 + 1, e2); o.set(x * 2 + 1, y * 2 + 1, e3);
    }
    return o;
  }
  const PW = 48, PH = 48;
  const pcache = {};
  // id may be a cast id or a spec object (random regulars); bare = no backdrop card
  function portrait(id, mood = 'neutral', noCard = false) {
    const spec = typeof id === 'string' ? (SPEC[id] || SPEC.you) : id;
    const key = (typeof id === 'string' ? id : (id._key || (id._key = 'c' + Math.random().toString(36).slice(2)))) + ':' + mood + (noCard ? ':b' : '');
    if (pcache[key]) return pcache[key];
    const sk = SKIN[spec.skin] || SKIN.tan;
    const H = [dark(spec.hair[1], 0.38), spec.hair[1], lite(spec.hair[1], 0.34)];
    // base sprite with a blank face, cropped to head + shoulders
    const bare = drawChar(Object.assign({}, spec, { glasses: null, brow: null, _noface: true }), { view: 'front', blink: true });
    const crop = new Grid(24, 24);
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) crop.set(x, y, bare.get(x + 4, y + 3));
    const big = scale2x(crop);
    // sprite head origin (9,10) -> crop (5,7) -> portrait (10,14); head is 28x24 here
    const hx = 10, hy = 14;
    // wipe the tiny sprite face
    for (let y = hy + 9; y < hy + 22; y++) for (let x = hx + 3; x < hx + 25; x++) {
      const c = big.get(x, y);
      if (c === INK || c === mix(sk[1], '#f2695a', 0.42) || c === dark(sk[0], 0.35) || c === dark(sk[0], 0.45)) big.set(x, y, sk[1]);
    }
    const g = big;
    const ex1 = hx + 6, ex2 = hx + 18, ey = hy + 10;
    const blush = mix(sk[1], '#f2695a', 0.38);
    const eye = (x, open) => {
      if (open === 'happy') { g.rect(x, ey + 2, 4, 1, INK); g.set(x - 1, ey + 3, INK); g.set(x + 4, ey + 3, INK); g.rect(x, ey + 1, 4, 1, INK); g.rect(x + 1, ey + 2, 2, 1, sk[1]); return; }
      g.rect(x, ey, 4, 5, INK); g.rect(x + 1, ey - 1, 2, 1, INK); g.rect(x + 1, ey + 5, 2, 1, INK);
      g.rect(x, ey, 2, 2, '#ffffff'); g.set(x + 3, ey + 4, '#8576bd');
      if (open === 'half') { g.rect(x - 1, ey - 1, 6, 2, sk[0]); g.rect(x - 1, ey + 1, 6, 1, INK); }
      if (open === 'wide') { g.rect(x - 1, ey + 1, 1, 3, '#ffffff'); g.rect(x + 4, ey + 1, 1, 3, '#ffffff'); }
    };
    const brow = (x, kind, flipB) => {
      const c = spec.brow === 'heavy' ? H[0] : dark(H[1], 0.25), t = spec.brow === 'heavy' ? 2 : 1;
      const yy = ey - 4;
      const pts = kind === 'angry' ? [1, 0, 0, -1, -1] : kind === 'sad' ? [-1, -1, 0, 0, 1] : kind === 'up' ? [-1, -2, -2, -2, -1] : [0, -1, -1, -1, 0];
      for (let i = 0; i < 5; i++) { const k = flipB ? 4 - i : i; g.rect(x - 1 + i, yy + pts[k], 1, t, c); }
    };
    const M = { neutral: ['open', 'flat', 'line'], happy: ['happy', 'up', 'grin'], smug: ['half', 'flat', 'smirk'], angry: ['open', 'angry', 'frown'], sad: ['open', 'sad', 'frown'], wow: ['wide', 'up', 'o'], smile: ['open', 'flat', 'smile'] }[mood] || ['open', 'flat', 'line'];
    g.rect(ex1 - 2, ey + 7, 4, 2, blush); g.rect(ex2 + 2, ey + 7, 4, 2, blush);
    if (spec.glasses === 'shades') {
      g.rrect(ex1 - 2, ey - 1, 9, 7, 2, INK); g.rrect(ex2 - 3, ey - 1, 9, 7, 2, INK); g.rect(ex1 + 7, ey, ex2 - ex1 - 10, 2, INK);
      g.rect(hx, ey, ex1 - hx - 2, 1, INK); g.rect(ex2 + 6, ey, hx + 28 - ex2 - 6, 1, INK);
      g.rect(ex1, ey, 3, 1, '#8576bd'); g.set(ex1 - 1, ey + 1, '#8576bd'); g.rect(ex2 - 1, ey, 3, 1, '#8576bd'); g.set(ex2 - 2, ey + 1, '#8576bd');
      brow(ex1, M[1] === 'angry' ? 'angry' : 'flat', false); brow(ex2, M[1] === 'angry' ? 'angry' : 'flat', true);
    } else {
      eye(ex1, M[0]); eye(ex2, M[0]);
      brow(ex1, M[1], false); brow(ex2, M[1], true);
      if (spec.glasses) {
        const fc = spec.glassCol || (spec.glasses === 'cat' ? '#ff7ab6' : '#ffd13d');
        for (const x of [ex1, ex2]) {
          g.rect(x - 2, ey - 3, 8, 1, fc); g.rect(x - 2, ey + 7, 8, 1, fc); g.rect(x - 3, ey - 2, 1, 9, fc); g.rect(x + 6, ey - 2, 1, 9, fc);
          g.set(x + 5, ey - 2, '#ffffff'); g.set(x + 4, ey - 1, '#ffffff');
          if (spec.glasses === 'cat') { g.rect(x === ex1 ? x - 5 : x + 6, ey - 4, 3, 1, fc); g.rect(x === ex1 ? x - 6 : x + 8, ey - 5, 2, 1, fc); }
        }
        g.rect(ex1 + 7, ey, ex2 - ex1 - 10, 1, fc);
      }
    }
    g.rect(hx + 13, ey + 6, 2, 2, sk[0]);                                   // nose
    const mx = hx + 10, my = hy + 19, lip = spec.beard ? dark(H[0], 0.55) : dark(sk[0], 0.45);
    {
      if (M[2] === 'line') g.rect(mx + 1, my, 6, 1, lip);
      else if (M[2] === 'smile') { g.rect(mx + 1, my + 1, 6, 1, lip); g.set(mx, my, lip); g.set(mx + 7, my, lip); }
      else if (M[2] === 'grin') { g.rrect(mx, my - 1, 8, 4, [0, 0, 2, 2], '#571426'); g.rect(mx + 1, my - 1, 6, 1, '#ffffff'); g.rect(mx + 2, my + 1, 4, 1, '#f26a59'); }
      else if (M[2] === 'smirk') { g.rect(mx + 1, my, 5, 1, lip); g.set(mx + 6, my - 1, lip); g.set(mx + 7, my - 2, lip); }
      else if (M[2] === 'frown') { g.rect(mx + 1, my, 6, 1, lip); g.set(mx, my + 1, lip); g.set(mx + 7, my + 1, lip); }
      else if (M[2] === 'o') { g.rrect(mx + 2, my - 1, 4, 4, 1, '#571426'); }
    }
    if (spec.stache) {
      g.rrect(mx - 3, my - 3, 14, 3, 1, H[1]); g.rect(mx - 4, my - 1, 3, 2, H[1]); g.rect(mx + 9, my - 1, 3, 2, H[0]);
      g.rect(mx, my - 3, 4, 1, H[2]); g.rect(mx + 3, my - 2, 2, 1, sk[0]);
    }
    if (spec.stubble) for (let y = hy + 16; y < hy + 23; y++) for (let x = hx + 3 + (y & 1); x < hx + 25; x += 2) if (g.get(x, y) === sk[1]) g.set(x, y, mix(sk[1], sk[0], 0.7));
    g.outline(0.74);
    if (noCard) return (pcache[key] = g.toCanvas());
    // card: tinted backdrop + character
    const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH;
    const ctx = cv.getContext('2d');
    const tint = spec.tint || '#56468f';
    PX.vbands(ctx, 0, 0, PW, PH, [dark(tint, 0.62), dark(tint, 0.5), dark(tint, 0.38)]);
    ctx.fillStyle = dark(tint, 0.3);
    for (let y = 0; y < PH; y += 4) for (let x = (y % 8 ? 2 : 0); x < PW; x += 4) ctx.fillRect(x, y, 1, 1);
    ctx.drawImage(g.toCanvas(), 0, 2);
    return (pcache[key] = cv);
  }

  // ---------- random alley regulars ----------
  const HAIRS = ['short', 'bob', 'long', 'ponytail', 'curly', 'afro', 'buzz', 'bun', 'mohawk'];
  const HAIRC = ['#2e1a24', '#5a3320', '#8a4a2a', '#d99244', '#16101f', '#a7a5bb', '#b3672f', '#e23a8c', '#3ddfcd'];
  const TOPC = ['#d1383e', '#2a55bd', '#2c9150', '#d6951a', '#6b2f8f', '#119c96', '#e23a8c', '#45435a', '#f26a59', '#4c97f2'];
  const PANTC = ['#2c3566', '#272636', '#45435a', '#552a22', '#3a2c66', '#184f37'];
  function randomSpec(seed) {
    const r = PX.rng(seed * 7919 + 13);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const top = pick(TOPC);
    return {
      name: 'Regular', _key: 'rnd' + seed,
      skin: pick(['fair', 'tan', 'tan', 'brown', 'deep']),
      hair: [pick(HAIRS), pick(HAIRC)],
      build: r() < 0.3 ? 'stocky' : 'normal',
      top: [pick(['bowling', 'tee', 'tee', 'bowling', 'tank']), top, pick(['#f7edd6', '#1c1432', '#ffd13d', lite(top, 0.5)])],
      pants: pick(PANTC), shoes: [pick(['#f7edd6', '#e4d3b1', '#272636']), pick(['#d1383e', '#2a55bd', '#1c1432'])],
      glasses: r() < 0.15 ? 'round' : null,
      hat: r() < 0.14 ? [pick(['cap', 'beanie', 'visor']), pick(TOPC)] : null,
      beard: r() < 0.1, stache: r() < 0.08,
    };
  }

  return { SPEC, SKIN, FW, FH, GROUND, FRAMES, drawChar, build, draw, shadow, portrait, randomSpec, PW, PH };
})();
if (typeof window !== 'undefined') window.Chars = Chars;
