// pizza.js — Rosa's dinner rush. Regulars line the counter with an order in a
// bubble. Take a ticket, top the pie, slide it into one of two oven decks and
// pull it while it is golden. Two decks means you can juggle: build the next
// pie while the last one bakes. You keep a cut of the sales plus every tip.
(() => {
  'use strict';
  const P = PX.P, R = PX.R, M = Mini, st = Mini.st, L = window.League;
  const clamp = Mini.clamp, sfx = Mini.sfx, mix = PX.mix;
  const FINE = window.matchMedia && window.matchMedia('(pointer: fine)').matches;

  // ---------- toppings (10x10 pixel icons) ----------
  const TOPS = [
    { id: 'pep', key: 'q', dot: '#d1383e', pal: { r: '#7a1c25', R: '#d1383e', d: '#a52a34', h: '#f26a59' }, art: [
      '..........', '...rrrr...', '..rRhhRr..', '.rRhRRRRr.', '.rRRRdRRr.', '.rRdRRRRr.', '.rRRRRdRr.', '..rRRRRr..', '...rrrr...', '..........'] },
    { id: 'mush', key: 'w', dot: '#a57c58', pal: { c: '#5b3a2c', C: '#c9a27a', h: '#e8cfa5', s: '#8a6a52', S: '#f7edd6' }, art: [
      '..........', '...cccc...', '..cChhCc..', '.cChCCCCc.', '.cCCCCCCc.', '.cccssccc.', '...sSSs...', '...sSSs...', '...ssss...', '..........'] },
    { id: 'olive', key: 'e', dot: '#1c1432', pal: { o: '#0d0a17', O: '#3b3557', h: '#6a6390', p: '#5a1420', Q: '#d1383e' }, art: [
      '..........', '...oooo...', '..oOhhOo..', '.oOOppOOo.', '.oOpQQpOo.', '.oOpQQpOo.', '.oOOppOOo.', '..oOOOOo..', '...oooo...', '..........'] },
    { id: 'basil', key: 'a', dot: '#2c9150', pal: { g: '#184f37', G: '#3fae5a', h: '#8be07a' }, art: [
      '..........', '......gg..', '....ggGg..', '...gGGhg..', '..gGhGGg..', '..gGGgGg..', '.gGgGGg...', '.gGGgg....', '.ggg......', '..........'] },
    { id: 'pine', key: 's', dot: '#ffb11f', pal: { y: '#9a6410', Y: '#ffd13d', h: '#fff2a6' }, art: [
      '..........', '....yy....', '...yYYy...', '..yYhYYy..', '..yYYyYy..', '.yYhYYYYy.', '.yYYYyYYy.', '.yyyyyyyy.', '..........', '..........'] },
    { id: 'onion', key: 'd', dot: '#a257d6', pal: { p: '#7a2f9c', W: '#f1d6ff' }, art: [
      '..........', '...pppp...', '..pWWWWp..', '.pWppppWp.', '.pWp..pWp.', '.pWp..pWp.', '.pWppppWp.', '..pWWWWp..', '...pppp...', '..........'] },
  ];
  const TOP = {};
  for (const t of TOPS) {
    const cv = document.createElement('canvas'); cv.width = 10; cv.height = 10;
    const c = cv.getContext('2d');
    t.art.forEach((row, y) => { for (let x = 0; x < 10; x++) if (row[x] !== '.') R(c, x, y, 1, 1, t.pal[row[x]]); });
    t.icon = cv; TOP[t.id] = t;
  }

  // a topping as it sits on the big pie
  function piece(c, id, x, y) {
    if (id === 'pep') { R(c, x - 1, y - 2, 3, 5, '#7a1c25'); R(c, x - 2, y - 1, 5, 3, '#7a1c25'); R(c, x - 1, y - 1, 3, 3, '#d1383e'); R(c, x - 1, y - 1, 1, 1, '#f26a59'); }
    else if (id === 'mush') { R(c, x - 2, y - 1, 5, 2, '#c9a27a'); R(c, x - 1, y - 2, 3, 1, '#c9a27a'); R(c, x - 2, y, 5, 1, '#8a6a52'); R(c, x - 1, y + 1, 2, 2, '#f7edd6'); }
    else if (id === 'olive') { R(c, x - 1, y - 1, 3, 3, '#1c1432'); R(c, x, y, 1, 1, '#d1383e'); }
    else if (id === 'basil') { R(c, x - 2, y, 4, 2, '#2c9150'); R(c, x - 1, y - 1, 3, 1, '#2c9150'); R(c, x - 1, y, 2, 1, '#6dd169'); }
    else if (id === 'pine') { R(c, x - 1, y - 1, 3, 3, '#ffb11f'); R(c, x - 1, y + 1, 3, 1, '#9a6410'); R(c, x - 1, y - 1, 1, 1, '#fff2a6'); }
    else if (id === 'onion') { PX.frame(c, x - 2, y - 2, 4, 4, '#a257d6'); }
  }
  const ringPts = (r, n, off) => Array.from({ length: n }, (_, i) => { const a = off + i * Math.PI * 2 / n; return [Math.round(r * Math.cos(a)), Math.round(r * Math.sin(a))]; });
  const SLOTS_BIG = [[0, 0]].concat(ringPts(8, 5, 0.3), ringPts(15, 9, 0.9));
  const SLOTS_MID = [[0, 0]].concat(ringPts(6, 6, 0.4));
  const SLOTS_MINI = [[-2, -1], [2, 1], [-1, 2], [2, -2]];

  function pieCols(d) {
    if (d == null || d < 60) { const k = (d || 0) / 60; return { crust: mix('#f1dfb4', '#e3a24a', k), cheese: mix('#fff3c4', '#ffd869', k), sauce: '#d1483a', edge: '#9a6a3a' }; }
    if (d <= 84) return { crust: '#d98f3a', cheese: '#ffcf52', sauce: '#c63a2e', edge: '#8a4f1c' };
    const k = (d - 84) / 16;
    return { crust: mix('#b96d2a', '#3a2418', k), cheese: mix('#e0a03a', '#4a3020', k), sauce: mix('#9a2c22', '#2a1512', k), edge: '#1c1210' };
  }
  function drawPie(c, cx, cy, r, tops, d) {
    const k = pieCols(d);
    PX.disc(c, cx, cy, r + 1, k.edge);
    PX.disc(c, cx, cy, r, k.crust);
    if (r >= 12) { c.fillStyle = PX.lite(k.crust, 0.25); c.fillRect(cx - Math.round(r * 0.5), cy - r + 1, Math.round(r * 0.7), 1); }
    PX.disc(c, cx, cy, r - Math.max(2, Math.round(r * 0.15)), k.sauce);
    PX.disc(c, cx, cy, r - Math.max(3, Math.round(r * 0.22)), k.cheese);
    if (r >= 20) {
      for (const [x, y] of [[-9, -6], [7, -11], [12, 5], [-5, 12], [-14, 3], [3, 4]]) R(c, cx + x, cy + y, 2, 1, k.sauce);
      for (const [x, y] of [[-4, -13], [10, -3], [-11, 9], [5, 12], [-2, -3]]) R(c, cx + x, cy + y, 2, 1, PX.lite(k.cheese, 0.4));
      if (d != null && d >= 60) for (const [x, y] of [[-7, 2], [8, 9], [2, -9], [-12, -8]]) R(c, cx + x, cy + y, 2, 2, mix(k.cheese, '#a55a1c', 0.5));
    }
    if (!tops || !tops.length) return;
    if (r >= 20) SLOTS_BIG.forEach((p, i) => piece(c, tops[i % tops.length], cx + p[0], cy + p[1]));
    else if (r >= 10) SLOTS_MID.forEach((p, i) => R(c, cx + p[0] - 1, cy + p[1] - 1, 2, 2, TOP[tops[i % tops.length]].dot));
    else SLOTS_MINI.forEach((p, i) => R(c, cx + p[0], cy + p[1], 1, 1, TOP[tops[i % tops.length]].dot));
  }

  // ---------- what tonight looks like ----------
  // Toppings come back as Rosa's recipe box fills up; the Daily Special pays
  // double; and some weeks bring a party, a date night, or a very important pie.
  const OPEN = L ? L.toppings() : TOPS.map((t) => t.id);
  const EV = (L && L.event && L.event.kind === 'pizza') ? L.event : null;
  const VIP = EV && (EV.id === 'inspector' || EV.id === 'critic') ? { who: EV.id === 'critic' ? 'june' : 'inspector', id: EV.id } : null;
  const shuffled = (a) => a.slice().sort(() => Math.random() - 0.5);
  const same = (a, b) => a.slice().sort().join() === b.slice().sort().join();
  const SPECIAL = (L && L.perk('special')) ? shuffled(OPEN).slice(0, 2) : null;
  const NAME = { pep: 'pepperoni', mush: 'mushroom', olive: 'olive', basil: 'basil', pine: 'pineapple', onion: 'onion' };

  // ---------- state ----------
  // every dollar figure lives in League.PAY; your rank with Rosa sets how hard the rush is
  const PAYS = (L && L.PAY) ? L.PAY.pizza : { cut: 0.15, perfect: 18, ok: 12, perTop: 2, wrong: 3, ruined: 6, tipBase: 1, tipPatience: 1.5, tipComboMax: 2, tipOk: 1, rush: 1.5, inspectorPass: 15, inspectorFine: 10, criticRave: 12, good: 35 };
  const JOB = L && L.job ? L.job('pizza') : { rank: 1, heat: 0, name: '' };
  const HEAT = JOB.heat;                    // 0..7: faster seats, bigger orders, less patience
  // from Line Cook up, the late league lets out mid-shift: a burst of customers who pay more
  const RUSHES = HEAT >= 5 ? [[62000, 50000], [30000, 18000]] : HEAT >= 2 ? [[50000, 36000]] : [];
  const SEATS = 5, SHIFT_MS = 90000, CUT = PAYS.cut;
  const CAST = ['vince', 'doreen', 'rex', 'mimi', 'kap', 'benny', 'gus', 'mac', 'sal'];
  const S = {
    seats: new Array(SEATS).fill(null), ticket: -1, on: [], oven: [null, null],
    rush: false, rushPies: 0, sales: 0, tips: 0, served: 0, perfect: 0, combo: 0, lost: 0, specials: 0, vip: VIP ? 'due' : '',
    clock: SHIFT_MS, spawn: 500, rosa: { text: '', mood: 'smile', t: 0 }, over: false, seed: (Math.random() * 1e6) | 0,
  };
  const G = {};
  let bg = null, refs = null;

  function rosaSay(text, mood) { S.rosa = { text, mood: mood || 'smile', t: 2600 }; }
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ---------- layout + the static room ----------
  function layout() {
    const W = st.W, VH = st.VH;
    G.cy = VH - 98;
    G.sp = Math.min(68, Math.floor((W - 12) / SEATS));
    G.sx = (i) => Math.round(W / 2 + (i - (SEATS - 1) / 2) * G.sp);
    G.pt = G.cy + 16;
    const pad = Math.max(0, Math.floor((VH - G.pt - 82) / 2));
    G.pad = pad;
    G.rosa = W >= 372;
    G.x0 = Math.round(G.rosa ? Math.max(84, (W - 258) / 2 + 12) : (W - 258) / 2);
    G.bins = TOPS.map((t, i) => ({ x: G.x0 + (i % 3) * 28, y: G.pt + 13 + pad + Math.floor(i / 3) * 28, w: 26, h: 26 }));
    G.board = { cx: G.x0 + 124, cy: G.pt + 13 + pad + 25 };
    G.bake = { x: G.board.cx - 25, y: G.board.cy + 30, w: 50, h: 11 };
    G.oven = { x: G.x0 + 162, y: G.pt + 5 + pad, w: 96, h: 60 };
    G.slots = [0, 1].map((i) => ({ x: G.oven.x + 3 + i * 46, y: G.oven.y + 7, w: 44, h: 52 }));
    paintRoom();
  }

  function paintRoom() {
    const W = st.W, VH = st.VH;
    bg = document.createElement('canvas'); bg.width = W; bg.height = VH;
    const c = bg.getContext('2d'), rnd = PX.rng(77);
    // brick wall
    R(c, 0, 0, W, G.cy, '#3a1a22');
    for (let y = 0, row = 0; y < G.cy; y += 7, row++) {
      for (let x = (row % 2 ? -8 : 0); x < W; x += 16) {
        const v = rnd();
        R(c, x, y, 15, 6, v < 0.2 ? '#7a3630' : v < 0.5 ? '#5e2828' : '#6a2f2c');
        if (v > 0.8) R(c, x, y, 15, 1, '#86403a');
      }
    }
    PX.dither(c, 0, 0, W, 22, '#170f2b', '#3a1a22', 0.35);
    for (let y = 22; y < 44; y += 2) { c.fillStyle = 'rgba(23,15,43,' + (0.5 - (y - 22) / 44).toFixed(2) + ')'; c.fillRect(0, y, W, 2); }
    // the sign
    const sy = Math.round((G.cy - 84) / 2 + 22) - 9, sw = PX.textW("ROSA'S", 5, 2);
    R(c, W / 2 - sw / 2 - 8, sy - 6, sw + 16, 27, '#1c1432'); PX.frame(c, W / 2 - sw / 2 - 8, sy - 6, sw + 16, 27, '#120d1f');
    PX.neon(c, "ROSA'S", Math.round(W / 2 - sw / 2), sy, P.pink3, P.pink2, 5, 2, true);
    PX.textC(c, 'WOOD FIRED PIZZA', W / 2, sy + 15, P.teal3, 3);
    G.sign = { x: W / 2, y: sy + 6 };
    // framed pictures either side
    const fr = (x, y, w, h, fn) => { R(c, x - 1, y - 1, w + 2, h + 2, '#120d1f'); R(c, x, y, w, h, P.wood5); R(c, x + 2, y + 2, w - 4, h - 4, P.cream); fn(x + 2, y + 2, w - 4, h - 4); };
    if (W >= 330) {
      fr(W / 2 - sw / 2 - 52, sy - 2, 30, 22, (x, y, w, h) => { R(c, x, y, w, h, '#a9dcff'); R(c, x, y + h - 6, w, 6, '#6dd169'); PX.disc(c, x + w - 6, y + 5, 3, '#ffd13d'); R(c, x + 4, y + 6, 8, 8, '#d1383e'); R(c, x + 6, y + 10, 3, 4, '#552a22'); });
      fr(W / 2 + sw / 2 + 22, sy - 2, 30, 22, (x, y, w, h) => { R(c, x, y, w, h, '#1c1432'); PX.textC(c, 'PIE', x + w / 2, y + 2, P.gold3, 3); PX.textC(c, '$12', x + w / 2, y + 10, P.cream, 3); });
    }
    // today's special, chalked up by the till
    if (SPECIAL) {
      const bx = W >= 330 ? Math.round(W / 2 + sw / 2 + 60) : W - 36, byy = W >= 330 ? sy - 4 : 24;
      if (bx + 34 <= W) {
        R(c, bx - 1, byy - 1, 36, 28, '#120d1f'); R(c, bx, byy, 34, 26, P.wood5); R(c, bx + 2, byy + 2, 30, 22, '#1f3b34');
        PX.textC(c, 'SPECIAL', bx + 17, byy + 4, P.gold3, 3);
        c.drawImage(TOP[SPECIAL[0]].icon, bx + 5, byy + 11); c.drawImage(TOP[SPECIAL[1]].icon, bx + 19, byy + 11);
        G.specialBoard = true;
      }
    }
    // booth backs + checker rail behind the counter
    const by = G.cy - 24;
    for (let x = 0; x < W; x += 4) R(c, x, by - 4, 4, 4, ((x / 4) | 0) % 2 ? P.cream : P.red3);
    R(c, 0, by - 5, W, 1, '#120d1f'); R(c, 0, by, W, 1, '#120d1f');
    R(c, 0, by + 1, W, 24, P.teal1); R(c, 0, by + 1, W, 2, P.teal2);
    for (let x = 10; x < W; x += 22) { R(c, x, by + 8, 2, 2, '#0a3d46'); R(c, x + 11, by + 16, 2, 2, '#0a3d46'); }
    // counter
    R(c, 0, G.cy, W, 6, P.wood6); R(c, 0, G.cy, W, 1, P.wood7); R(c, 0, G.cy + 5, W, 1, P.wood3);
    R(c, 0, G.cy + 6, W, 9, P.wood4); R(c, 0, G.cy + 6, W, 1, P.wood3);
    for (let x = 14; x < W; x += 26) R(c, x, G.cy + 7, 1, 8, P.wood3);
    R(c, 0, G.cy + 15, W, 1, '#120d1f');
    // the kitchen side
    R(c, 0, G.pt, W, VH - G.pt, '#262038'); R(c, 0, G.pt, W, 2, '#45435a'); R(c, 0, G.pt + 2, W, 1, '#1a1528');
    for (let x = 8; x < W; x += 16) R(c, x, G.pt + 3, 1, VH - G.pt - 3, '#211b32');
    for (let y = G.pt + 18; y < VH; y += 16) R(c, 0, y, W, 1, '#211b32');
    // topping trays
    PX.textC(c, 'TOPPINGS', G.x0 + 41, G.pt + 5 + G.pad, P.mist, 3);
    // the peel board
    PX.disc(c, G.board.cx, G.board.cy, 29, '#120d1f'); PX.disc(c, G.board.cx, G.board.cy, 28, P.wood5);
    PX.disc(c, G.board.cx, G.board.cy, 25, P.wood6);
    for (const [x, y] of [[-12, -8], [9, -14], [15, 6], [-6, 13], [-17, 4], [2, -2], [8, 15]]) R(c, G.board.cx + x, G.board.cy + y, 1, 1, P.cream);
    // the oven
    const o = G.oven;
    R(c, o.x - 1, o.y - 1, o.w + 2, o.h + 2, '#120d1f');
    for (let y = 0, row = 0; y < o.h; y += 6, row++) for (let x = (row % 2 ? -6 : 0); x < o.w; x += 12) {
      const xx = Math.max(0, x), ww = Math.min(o.w, x + 11) - xx;
      R(c, o.x + xx, o.y + y, ww, Math.min(5, o.h - y), rnd() < 0.3 ? '#a8523c' : '#964534');
    }
    R(c, o.x, o.y, o.w, 3, '#5a5870'); R(c, o.x, o.y, o.w, 1, '#8a88a0');
    G.slots.forEach((s, i) => {
      const mx = s.x + 22;
      // arched mouth
      PX.disc(c, mx, s.y + 16, 19, '#120d1f'); R(c, mx - 19, s.y + 16, 39, 20, '#120d1f');
      PX.disc(c, mx, s.y + 16, 17, '#1a0d10'); R(c, mx - 17, s.y + 16, 35, 19, '#1a0d10');
      R(c, mx - 17, s.y + 33, 35, 2, '#3a2a2a');
      // doneness gauge
      const bx = s.x + 2, byy = s.y + 40;
      R(c, bx - 1, byy - 1, 42, 7, '#120d1f');
      R(c, bx, byy, 40, 5, '#e8dcc0'); R(c, bx + 18, byy, 6, 5, P.gold3); R(c, bx + 24, byy, 9, 5, P.green3); R(c, bx + 33, byy, 4, 5, P.gold3); R(c, bx + 37, byy, 3, 5, P.red3);
      if (FINE) PX.textC(c, i ? 'X' : 'Z', mx, s.y + 48, P.mist, 3);
    });
  }

  // ---------- customers ----------
  const inRush = () => RUSHES.some((r) => S.clock <= r[0] && S.clock > r[1]);
  function spawn() {
    const empty = []; S.seats.forEach((s, i) => { if (!s) empty.push(i); });
    if (!empty.length) return;
    const i = pick(empty);
    const seated = S.seats.filter(Boolean).map((c) => c.who);
    const free = CAST.filter((id) => !seated.includes(id));
    const who = (Math.random() < 0.45 && free.length) ? pick(free) : Chars.randomSpec(S.seed++);
    let n = clamp(1 + Math.floor((S.served + HEAT * 2) / 3) - (Math.random() < 0.25 ? 1 : 0), 1, 3);
    if (EV && EV.id === 'birthday') n = 1;                       // kids: one topping, and hurry
    if (EV && EV.id === 'datenight') n = Math.random() < 0.5 ? 2 : 3;
    let order = shuffled(OPEN).slice(0, n);
    if (SPECIAL && !(EV && EV.id === 'birthday') && Math.random() < 0.3) order = SPECIAL.slice();
    let max = Math.max(13000 - HEAT * 500, 23000 - HEAT * 1000 - S.served * 350) + order.length * 1500;
    if (EV && EV.id === 'datenight') max = Math.round(max * 1.4);
    S.seats[i] = { who, order, pat: max, max, state: 'in', t: 0, off: 48, mood: 'smile', claim: null, plate: null, special: !!SPECIAL && same(order, SPECIAL) };
    sfx('blip');
  }
  // the inspector (or the critic) takes a seat part-way through the shift
  function spawnVip() {
    const empty = []; S.seats.forEach((s, i) => { if (!s) empty.push(i); });
    if (!empty.length) return;
    const i = empty.includes(2) ? 2 : pick(empty);
    const order = shuffled(OPEN).slice(0, 2), max = 30000;
    S.seats[i] = { who: VIP.who, order, pat: max, max, state: 'in', t: 0, off: 48, mood: 'neutral', claim: null, plate: null, vip: true, special: false };
    S.vip = 'in';
    sfx('select');
    rosaSay(VIP.id === 'critic' ? 'That is June. Do NOT look at her. Perfect pie.' : 'Inspector is seated. His pie has to be PERFECT.', 'wow');
  }

  function select(i) {
    const c = S.seats[i];
    if (!c || c.state !== 'wait' || c.claim === 'oven') return;
    if (S.ticket === i) return;
    if (S.ticket >= 0 && S.seats[S.ticket]) S.seats[S.ticket].claim = null;
    S.ticket = i; S.on = []; c.claim = 'prep';
    sfx('select');
  }
  function toggle(id) {
    if (!OPEN.includes(id)) { sfx('error'); const b = G.bins[TOPS.findIndex((t) => t.id === id)]; M.float(b.x + 13, b.y - 4, 'RECIPE MISSING', P.red4, 3); rosaSay("That card is still missing from Nonna's box.", 'sad'); return; }
    if (S.ticket < 0) { sfx('error'); M.float(G.board.cx, G.board.cy - 34, 'TAKE AN ORDER FIRST', P.red4, 3); return; }
    const k = S.on.indexOf(id);
    if (k >= 0) S.on.splice(k, 1); else S.on.push(id);
    sfx('tick');
  }
  function bake() {
    if (S.ticket < 0) { sfx('error'); return; }
    const slot = S.oven.findIndex((o) => !o);
    if (slot < 0) { sfx('error'); M.float(G.oven.x + 48, G.oven.y - 2, 'OVEN IS FULL', P.red4, 3); return; }
    const c = S.seats[S.ticket];
    S.oven[slot] = { seat: S.ticket, c, tops: S.on.slice(), d: 0, smoke: 0 };
    c.claim = 'oven'; S.ticket = -1; S.on = [];
    sfx('whoosh');
  }
  const quality = (d) => (d >= 60 && d <= 84 ? 'perfect' : d >= 45 && d <= 92 ? 'ok' : d < 45 ? 'raw' : 'burnt');

  function pull(i) {
    const o = S.oven[i]; if (!o) return;
    S.oven[i] = null;
    const sl = G.slots[i], c = o.c;
    if (S.seats[o.seat] !== c || c.state !== 'wait') {
      M.float(sl.x + 22, sl.y - 4, 'NO ONE WAITING', P.red4, 3); sfx('bad'); S.combo = 0;
      rosaSay('That one goes in the staff fridge.', 'sad'); return;
    }
    const q = quality(o.d), n = c.order.length, frac = clamp(c.pat / c.max, 0, 1);
    const match = same(c.order, o.tops);
    let pay = 0, tip = 0, word, col = P.gold3;
    if (!match) { pay = PAYS.wrong; word = 'WRONG PIE'; col = P.red4; c.mood = 'angry'; S.combo = 0; sfx('bad'); rosaSay('Read the ticket twice, top it once.', 'angry'); }
    else if (q === 'perfect') {
      S.combo++; S.perfect++; pay = PAYS.perfect + PAYS.perTop * n; tip = PAYS.tipBase + Math.round(PAYS.tipPatience * frac) + Math.min(PAYS.tipComboMax, Math.floor((S.combo - 1) / 2));
      word = S.combo > 1 ? 'PERFECT X' + S.combo : 'PERFECT'; col = P.green3; c.mood = 'happy'; sfx('ding');
      if (S.combo === 1 || S.combo % 3 === 0) rosaSay(pick(['Bellissima!', 'Now THAT is a pie.', 'Golden. Just like Nonna made.']), 'happy');
    }
    else if (q === 'ok') { pay = PAYS.ok + PAYS.perTop * n; tip = Math.round(PAYS.tipOk * frac); word = 'GOOD'; c.mood = 'smile'; S.combo = 0; sfx('good'); }
    else { pay = PAYS.ruined; word = q === 'burnt' ? 'BURNT' : 'RAW'; col = P.red4; c.mood = 'sad'; S.combo = 0; sfx('bad');
      rosaSay(q === 'burnt' ? 'That is charcoal, kid. Watch the gauge.' : 'Still dough in the middle. Give it time.', 'sad'); }
    if (match) S.served++;
    // the Daily Special rings up double when it is at least good
    if (inRush() && match && (q === 'perfect' || q === 'ok')) { pay = Math.round(pay * PAYS.rush); S.rushPies++; }
    if (c.special && match && (q === 'perfect' || q === 'ok')) { pay *= 2; S.specials++; word = 'SPECIAL! ' + word; col = P.gold4; }
    if (c.vip) {
      const pass = match && q === 'perfect';
      S.vip = pass ? 'pass' : 'fail';
      word = pass ? (VIP.id === 'critic' ? 'RAVE REVIEW' : 'PASSED!') : (VIP.id === 'critic' ? 'HMM.' : 'WRITTEN UP'); col = pass ? P.green3 : P.red4;
      rosaSay(pass ? (VIP.id === 'critic' ? 'She took a PHOTO of it. Kid!' : 'Clean sheet! He even smiled. Almost.') : (VIP.id === 'critic' ? 'She wrote something down. Not a good something.' : 'He is writing. Why is he writing so much?'), pass ? 'happy' : 'sad');
      if (pass) sfx('fanfare');
    }
    S.sales += pay; S.tips += tip;
    c.state = 'served'; c.t = 0; c.plate = { tops: o.tops, d: o.d };
    const x = G.sx(o.seat);
    M.float(x, G.cy - 58, word, col, 3);
    M.float(x, G.cy - 48, '+$' + pay + (tip ? ' +' + tip : ''), P.gold3, 5);
    if (pay > 6) sfx('coin');
  }

  function storm(i) {
    const c = S.seats[i]; if (!c) return;
    c.state = 'angry'; c.t = 0; c.mood = 'angry'; S.lost++; S.combo = 0;
    if (S.ticket === i) { S.ticket = -1; S.on = []; }
    M.float(G.sx(i), G.cy - 54, 'TOO SLOW', P.red4, 3); sfx('bad');
    if (c.vip) { S.vip = 'fail'; rosaSay(VIP.id === 'critic' ? 'June left hungry. That is the review.' : 'He left without his pie. That is a write-up.', 'angry'); return; }
    rosaSay(pick(['We just lost a customer!', 'Faster, kid. They have league in an hour.']), 'angry');
  }

  // ---------- update ----------
  function update(dt) {
    if (S.over) return;
    S.clock -= dt;
    if (S.clock <= 0) { end(); return; }
    S.spawn -= dt;
    const rush = inRush();
    if (rush !== S.rush) { S.rush = rush; if (rush) { rosaSay('Late league just let out. HERE THEY COME!', 'wow'); M.float(st.W / 2, G.cy - 70, 'RUSH! PIES PAY MORE', P.gold4, 5); sfx('select'); S.spawn = Math.min(S.spawn, 300); } }
    if (S.spawn <= 0) { spawn(); S.spawn = Math.max(2300 - HEAT * 110, 4600 - HEAT * 260 - (SHIFT_MS - S.clock) / 25) * (rush ? 0.55 : 1) * (EV && EV.id === 'birthday' ? 0.62 : EV && EV.id === 'datenight' ? 1.2 : 1); }
    if (S.vip === 'due' && S.clock < SHIFT_MS - 16000 && S.clock > 26000) spawnVip();
    for (let i = 0; i < SEATS; i++) {
      const c = S.seats[i]; if (!c) continue;
      c.t += dt;
      if (c.state === 'in') { c.off = Math.max(0, 48 - c.t / 260 * 48); if (c.t >= 260) { c.state = 'wait'; c.off = 0; } }
      else if (c.state === 'wait') {
        c.pat -= dt * (c.claim ? 0.45 : 1);
        const f = c.pat / c.max;
        c.mood = f > 0.6 ? 'smile' : f > 0.3 ? 'neutral' : 'angry';
        if (c.pat <= 0) storm(i);
      }
      else if (c.state === 'served' && c.t > 1400) { c.state = 'out'; c.t = 0; }
      else if (c.state === 'angry' && c.t > 900) { c.state = 'out'; c.t = 0; }
      else if (c.state === 'out') { c.off = Math.min(48, c.t / 260 * 48); if (c.t >= 260) S.seats[i] = null; }
    }
    const rate = (13 + Math.min(S.served, 10) * 0.35) / 1000;
    for (const o of S.oven) if (o) {
      const was = o.d; o.d = Math.min(100, o.d + rate * dt);
      if (was < 60 && o.d >= 60) sfx('sizzle');
      if (o.d > 92) o.smoke += dt;
    }
    if (S.rosa.t > 0) S.rosa.t -= dt;
    if (refs) {
      refs.money.textContent = '$' + S.sales; refs.served.textContent = S.served;
      refs.combo.textContent = 'x' + S.combo; refs.clock.textContent = M.clock(S.clock);
      refs.clock.parentNode.classList.toggle('low', S.clock < 15000);
    }
  }

  // ---------- draw ----------
  function draw(c) {
    const W = st.W, VH = st.VH, t = st.t;
    if (!bg) return;
    c.drawImage(bg, 0, 0);
    // neon flicker halo
    PX.glow(c, G.sign.x, G.sign.y, 46, '#e23a8c', 0.16 + 0.03 * Math.sin(t / 300));

    // customers, tucked behind the counter
    c.save(); c.beginPath(); c.rect(0, 0, W, G.cy); c.clip();
    for (let i = 0; i < SEATS; i++) {
      const s = S.seats[i]; if (!s) continue;
      const x = G.sx(i), bob = (s.state === 'wait' && s.mood !== 'angry') ? Math.round(Math.sin(t / 420 + i * 1.7) * 0.8) : (s.state === 'served' ? -Math.abs(Math.round(Math.sin(s.t / 90) * 2)) : 0);
      const shake = s.mood === 'angry' && s.state !== 'out' ? Math.round(Math.sin(t / 45)) : 0;
      c.drawImage(Chars.portrait(s.who, s.mood, true), x - 24 + shake, G.cy - 46 + Math.round(s.off) + bob);
    }
    c.restore();
    // redraw the counter lip over their shoulders, then plates
    c.drawImage(bg, 0, G.cy, W, 16, 0, G.cy, W, 16);
    for (let i = 0; i < SEATS; i++) {
      const s = S.seats[i]; if (!s || !s.plate || s.state === 'out') continue;
      const x = G.sx(i);
      PX.disc(c, x, G.cy + 1, 9, '#120d1f'); PX.disc(c, x, G.cy + 1, 8, P.cream);
      drawPie(c, x, G.cy + 1, 6, s.plate.tops, s.plate.d);
    }

    // order bubbles
    for (let i = 0; i < SEATS; i++) {
      const s = S.seats[i]; if (!s || s.state !== 'wait') continue;
      const x = G.sx(i), n = s.order.length, w = Math.max(28, n * 11 + 7), active = S.ticket === i;
      const y = G.cy - 64 + (active ? Math.round(Math.sin(t / 130)) : 0);
      const fill = active ? P.gold4 : s.claim === 'oven' ? '#ffd9b0' : P.cream;
      M.bubble(c, x - (w >> 1), y, w, 20, x, fill, active ? P.gold1 : '#120d1f');
      if (active) PX.frame(c, x - (w >> 1) - 2, y - 2, w + 4, 24, P.gold3);
      if (s.vip) { PX.frame(c, x - (w >> 1) - 1, y - 1, w + 2, 22, Math.floor(t / 260) % 2 ? P.red3 : P.red4); PX.textC(c, VIP.id === 'critic' ? 'CRITIC' : 'INSPECTOR', x, y - 8, P.red4, 3); }
      else if (s.special) { PX.textC(c, 'SPECIAL X2', x, y - 8, P.gold3, 3); }
      const ix = x - Math.floor((n * 11 - 1) / 2);
      s.order.forEach((id, k) => c.drawImage(TOP[id].icon, ix + k * 11, y + 2));
      const f = clamp(s.pat / s.max, 0, 1);
      R(c, x - (w >> 1) + 3, y + 14, w - 6, 3, '#3a2c66');
      R(c, x - (w >> 1) + 3, y + 14, Math.round((w - 6) * f), 3, f > 0.5 ? P.green3 : f > 0.25 ? P.gold3 : P.red3);
      if (FINE) PX.textC(c, String(i + 1), x - (w >> 1) - 4, y + 7, P.fog, 3);
    }

    // topping trays
    TOPS.forEach((tp, i) => {
      const b = G.bins[i], on = S.on.includes(tp.id);
      R(c, b.x - 1, b.y - 1, b.w + 2, b.h + 2, '#120d1f');
      R(c, b.x, b.y, b.w, b.h, on ? P.gold3 : '#5a5870'); R(c, b.x, b.y, b.w, 1, on ? P.gold4 : '#8a88a0');
      R(c, b.x + 2, b.y + 2, b.w - 4, b.h - 4, on ? '#4a3a1c' : '#1f1a30');
      if (!OPEN.includes(tp.id)) {                               // recipe card not found yet
        c.globalAlpha = 0.22; c.drawImage(tp.icon, b.x + 3, b.y + 3, 20, 20); c.globalAlpha = 1;
        R(c, b.x + 9, b.y + 12, 8, 7, '#8a88a0'); R(c, b.x + 9, b.y + 12, 8, 1, '#d7d5e4'); PX.frame(c, b.x + 10, b.y + 8, 6, 5, '#8a88a0'); R(c, b.x + 12, b.y + 14, 2, 3, '#1f1a30');
        return;
      }
      c.drawImage(tp.icon, b.x + 3, b.y + 3, 20, 20);
      if (FINE) PX.text(c, tp.key.toUpperCase(), b.x + 3, b.y + 3, on ? P.gold4 : P.mist, 3);
    });

    // the pie being built
    const hint = S.ticket < 0 ? 'TAP A CUSTOMER' : !S.on.length ? 'ADD TOPPINGS' : S.oven.every(Boolean) ? 'OVEN IS FULL' : 'BAKE IT';
    PX.textC(c, hint, G.board.cx, G.pt + 5 + G.pad, S.ticket < 0 ? P.gold3 : P.fog, 3);
    if (S.ticket >= 0) drawPie(c, G.board.cx, G.board.cy, 23, S.on, null);
    M.btn(c, G.bake.x, G.bake.y, G.bake.w, G.bake.h, 'BAKE', { disabled: S.ticket < 0 || S.oven.every(Boolean) });

    // oven decks
    G.slots.forEach((sl, i) => {
      const o = S.oven[i], mx = sl.x + 22, fy = sl.y + 32;
      // embers and flame at the back
      for (let k = 0; k < 7; k++) {
        const fx = mx - 14 + k * 4 + (k % 2), h = 3 + Math.round((Math.sin(t / 90 + k * 1.9 + i) + 1) * (o ? 3.2 : 1.6));
        R(c, fx, fy - h, 3, h, P.red3); R(c, fx + 1, fy - h + 1, 2, Math.max(1, h - 2), P.gold2); if (h > 5) R(c, fx + 1, fy - 2, 1, 2, P.gold4);
      }
      PX.glow(c, mx, sl.y + 26, o ? 24 : 17, '#ff8a2a', o ? 0.3 : 0.16);
      if (o) {
        drawPie(c, mx, sl.y + 22, 12, o.tops, o.d);
        if (o.d > 92) for (let k = 0; k < 3; k++) { const a = ((o.smoke / 14 + k * 9) % 26); PX.disc(c, mx - 6 + k * 6 + Math.round(Math.sin(a / 4)), sl.y + 10 - a, 2, k % 2 ? '#737189' : '#45435a'); }
        const q = quality(o.d);
        const nx = sl.x + 2 + Math.round(o.d * 0.39);
        R(c, nx - 1, sl.y + 38, 3, 9, '#120d1f'); R(c, nx, sl.y + 39, 1, 7, P.white);
        if (q === 'perfect' && Math.floor(t / 160) % 2) PX.frame(c, sl.x + 1, sl.y + 39, 42, 7, P.green4);
      }
    });

    // Rosa keeps an eye on you
    if (G.rosa) {
      c.drawImage(Chars.portrait('rosa', S.rosa.t > 0 ? S.rosa.mood : 'neutral', true), 6, VH - 47);
      if (S.rosa.t > 0) {
        const lines = M.wrap(S.rosa.text.toUpperCase(), 66, 3), h = lines.length * 7 + 5;
        const y = VH - 52 - h;
        M.bubble(c, 4, y, 74, h, 26);
        lines.forEach((ln, k) => PX.text(c, ln, 8, y + 3 + k * 7, '#1c1432', 3));
      }
    }
    // warm light on the counter
    for (let i = 0; i < SEATS; i++) PX.glow(c, G.sx(i), G.cy - 14, 30, '#ffb347', 0.07);
  }

  // ---------- input ----------
  function down(x, y) {
    if (!st.running || S.over) return;
    for (let i = 0; i < 2; i++) if (M.hit(G.slots[i], x, y, 1)) { pull(i); return; }
    if (M.hit(G.bake, x, y, 4) || (S.ticket >= 0 && Math.hypot(x - G.board.cx, y - G.board.cy) < 22 && S.on.length)) { bake(); return; }
    for (let i = 0; i < TOPS.length; i++) if (M.hit(G.bins[i], x, y, 1)) { toggle(TOPS[i].id); return; }
    if (y < G.cy + 6 && y > G.cy - 72) {
      let best = -1, bd = G.sp / 2 + 2;
      for (let i = 0; i < SEATS; i++) { const d = Math.abs(x - G.sx(i)); if (d < bd) { bd = d; best = i; } }
      if (best >= 0) select(best);
    }
  }
  function key(k) {
    if (!st.running || S.over) return false;
    if (k >= '1' && k <= '5') select(+k - 1);
    else if (k === ' ' || k === 'enter') bake();
    else if (k === 'z') pull(0);
    else if (k === 'x') pull(1);
    else { const t = TOPS.find((tp) => tp.key === k); if (t) toggle(t.id); else return false; }
  }

  // ---------- end of shift ----------
  function end() {
    if (S.over) return;
    S.over = true;
    const mult = L ? L.pizzaMult() : 1;
    const base = Math.round(S.sales * CUT), cut = Math.round(S.sales * CUT * mult);
    const rows = [['Served ' + S.served + ' pizzas, ' + S.perfect + ' perfect', 'Sales $' + S.sales], ['Your cut (' + Math.round(CUT * 100) + '%)', '$' + base]];
    if (S.specials) rows[0][0] += ', ' + S.specials + ' special' + (S.specials > 1 ? 's' : '');
    if (S.rushPies) rows[0][0] += ', ' + S.rushPies + ' in the rush';
    if (mult > 1) rows.push(['Rank and busy-night bonus', '+$' + (cut - base)]);
    const tips = (L && L.perk('tips')) ? Math.round(S.tips * 1.5) : S.tips;
    rows.push([tips > S.tips ? "Tips (Nonna's tip jar)" : 'Tips', '$' + tips]);
    // tonight's event
    let extra = 0;
    if (EV && EV.pay > 1) { extra = Math.round((cut + tips) * (EV.pay - 1)); rows.push([EV.name, '+$' + extra]); }
    if (VIP && VIP.id === 'inspector') {
      if (S.vip === 'pass') { extra += PAYS.inspectorPass; rows.push(['Clean inspection', '+$' + PAYS.inspectorPass]); }
      else if (S.vip === 'fail') { extra -= Math.min(PAYS.inspectorFine, cut + tips); rows.push(['Inspection fine', '-$' + Math.min(PAYS.inspectorFine, cut + tips)]); }
      else rows.push(['Inspection', 'he never got his pie']);
    }
    if (VIP && VIP.id === 'critic') {
      if (S.vip === 'pass') { extra += PAYS.criticRave; rows.push(['Rave review', '+$' + PAYS.criticRave]); }
      else rows.push(["June's review", S.vip === 'fail' ? 'lukewarm' : 'not tonight']);
    }
    const great = S.sales >= 200, ok = S.sales >= 100;
    const record = (pay) => { L.bump('pies', S.served); L.bump('perfect', S.perfect); L.maxStat('bestPizza', pay); if (VIP && VIP.id === 'critic' && S.vip === 'pass') L.bump('critic', 1); };
    M.finish({ kind: 'pizza', from: 'rosa', who: 'rosa', whoName: 'Rosa', title: 'Shift over', pay: Math.max(0, cut + tips + extra), good: PAYS.good, rows, record,
      mood: great ? 'happy' : ok ? 'smile' : 'neutral',
      quote: great ? 'You can work my counter any night, kid.' : ok ? 'Not bad. The register is happy.' : 'Slow night. It happens. Wash up.' });
  }

  function boot() {
    refs = M.hud([{ id: 'money', icon: 'coin', text: '$0' }, { id: 'served', icon: 'pizza' }, { id: 'combo', icon: 'flame', text: 'x0' }, { id: 'clock', icon: 'clock', text: M.clock(SHIFT_MS), cls: 'clock' }],
      () => UI.confirm('Clock out early?', 'You keep what you have earned so far. The shift still counts.', 'Clock out', 'Keep working', end));
    M.start({ canvas: document.getElementById('stage'), layout, update, draw, down, key, bars: ['#170f2b', '#262038'] });
    const notes = [];
    if (JOB.name) notes.push(['star', 'Rank ' + JOB.rank + ': ' + JOB.name, (JOB.bonus ? 'Shift pay +' + JOB.bonus + '%. ' : '') + (HEAT ? 'Hungrier, pickier customers' + (RUSHES.length ? ', and ' + (RUSHES.length > 1 ? 'two rushes' : 'a rush') + ' when the late league lets out.' : '.') : 'Serve pizzas to rank up: harder rushes, better pay.')]);
    if (EV) notes.push([EV.icon, EV.name, EV.desc + (EV.pay > 1 ? ' Pay x' + EV.pay + '.' : '')]);
    if (SPECIAL) notes.push(['star', 'Daily Special: ' + NAME[SPECIAL[0]] + ' and ' + NAME[SPECIAL[1]], 'That pie rings up double.']);
    M.brief({ title: EV ? EV.name : 'Dinner rush', icon: 'pizza', who: 'rosa', from: 'rosa', notes,
      quote: EV && EV.id === 'birthday' ? 'Twelve kids, one cake, zero patience. Keep the pies moving.'
        : EV && EV.id === 'datenight' ? 'Candles are lit. Tonight we cook slow and we cook right.'
        : VIP ? 'Cook like normal. And when our guest sits down, cook like your life depends on it.'
        : 'Ninety seconds of rush. Orders are in the bubbles. Do not burn my pies.',
      steps: [['chat', '<b>Tap a customer</b> to take their order.'], ['pizza', '<b>Add the toppings</b> in their bubble, then <b>Bake</b>.'],
        ['flame', 'Two oven decks. <b>Tap a deck</b> to pull the pie while the needle is in the <b>green</b>.'], ['coin', 'You keep a cut of the sales and all of the tips.']],
      onStart: () => rosaSay('Orders up top. Build it, bake it, serve it.', 'smile') });
    window.__pz = { S, G, down, key, end, OPEN, EV, VIP, SPECIAL, spawnVip, quality };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
