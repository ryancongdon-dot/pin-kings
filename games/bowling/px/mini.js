// mini.js — shared frame for the side-job minigames: a pixel canvas with input
// in art pixels, HUD chips, floating text, canvas buttons and the end-of-shift card.
const Mini = (() => {
  'use strict';
  const P = PX.P;
  const L = window.League;
  const sfx = (n, a) => { if (window.GameAudio) GameAudio.play(n, a); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // W x VH is the play field in art pixels; oy centres it on tall (portrait) screens
  const st = { W: 320, H: 220, VH: 220, oy: 0, s: 1, u: 1, t: 0, running: false };
  let cv, ctx, game, last = 0;
  const floats = [];

  function float(x, y, text, col, size) { floats.push({ x, y, text: String(text), col: col || P.gold3, size: size || 5, t: 0 }); }

  function pos(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / st.u, y: (e.clientY - r.top) / st.u - st.oy };
  }

  function start(g) {
    game = g; cv = g.canvas; ctx = cv.getContext('2d');
    PX.stage(cv, (s) => {
      st.W = s.W; st.H = s.H; st.s = s.s; st.u = s.u;
      st.VH = Math.min(s.H, 250); st.oy = Math.floor((s.H - st.VH) / 2);
      ctx.imageSmoothingEnabled = false;
      if (g.layout) g.layout(st);
    }, 220, 300);
    cv.addEventListener('pointerdown', (e) => {
      if (window.UI && UI.busy()) return;
      const p = pos(e); if (g.down) g.down(p.x, p.y, e);
      e.preventDefault();
    });
    cv.addEventListener('pointermove', (e) => { if (g.move) { const p = pos(e); g.move(p.x, p.y, e); } });
    const up = (e) => { if (g.up) { const p = pos(e); g.up(p.x, p.y, e); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    window.addEventListener('keydown', (e) => {
      if (window.UI && UI.busy()) return;
      if (g.key && g.key(e.key.toLowerCase(), e) !== false && !e.metaKey && !e.ctrlKey) e.preventDefault();
    });
    // music on the first touch (browser autoplay rules)
    const tunes = () => { if (window.GameAudio) { GameAudio.resume(); GameAudio.startMusic(); } };
    window.addEventListener('pointerdown', tunes, { once: true });
    window.addEventListener('keydown', tunes, { once: true });
    document.body.appendChild(UI.h('div', 'px-chip turn-hint', 'Turn your phone sideways for a bigger view'));
    requestAnimationFrame(loop);
    if (window.UI) UI.fadeIn();
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = clamp(last ? now - last : 16, 0, 50); last = now;
    st.t += dt;
    if (st.running && game.update && !(window.UI && UI.busy())) game.update(dt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // on tall screens the room continues above and below the play field
    const bars = game.bars || [P.ink, P.ink];
    PX.R(ctx, 0, 0, st.W, st.oy + 1, bars[0]); PX.R(ctx, 0, st.oy + st.VH - 1, st.W, st.H - st.oy - st.VH + 1, bars[1]);
    ctx.translate(0, st.oy);
    game.draw(ctx, st);
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; f.t += dt;
      if (f.t > 1100) { floats.splice(i, 1); continue; }
      const y = Math.round(f.y - Math.min(14, f.t / 40)), x = Math.round(f.x);
      if (f.t > 850 && Math.floor(f.t / 60) % 2) continue;
      label(ctx, f.text, x, y, f.col, f.size);
    }
  }

  // outlined text, centred on x
  function label(c, str, x, y, col, size = 5, out = P.ink) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 2], [-1, 1], [1, 1]]) PX.textC(c, str, x + dx, y + dy, out, size);
    PX.textC(c, str, x, y, col, size);
  }

  // chunky canvas button; returns its rect for hit tests
  function btn(c, x, y, w, h, text, o = {}) {
    const off = o.disabled, face = off ? P.gray2 : (o.col || P.gold3), lo = off ? P.gray1 : (o.lo || P.gold2), hi = off ? P.gray3 : (o.hi || P.gold4);
    const d = o.down ? 1 : 0;
    PX.R(c, x - 1, y, w + 2, h + 2, P.ink); PX.R(c, x, y - 1, w, h + 4, P.ink);
    PX.R(c, x, y + d, w, h, face); PX.R(c, x, y + d, w, 1, hi); PX.R(c, x, y + h - 2 + d, w, 2, lo);
    PX.textC(c, text, x + w / 2 + 0.5, y + Math.floor((h - (o.size === 3 ? 5 : 7)) / 2) + d, off ? P.gray4 : (o.fg || P.ink), o.size || 5);
    return { x: x - 1, y: y - 1, w: w + 2, h: h + 4 };
  }
  const hit = (r, x, y, pad = 0) => r && x >= r.x - pad && x < r.x + r.w + pad && y >= r.y - pad && y < r.y + r.h + pad;

  // speech bubble with a tail pointing down at tx
  function bubble(c, x, y, w, h, tx, fill = P.cream, edge = P.ink) {
    PX.R(c, x + 1, y - 1, w - 2, h + 2, edge); PX.R(c, x - 1, y + 1, w + 2, h - 2, edge); PX.R(c, x, y, w, h, edge);
    PX.R(c, x + 1, y, w - 2, h, fill); PX.R(c, x, y + 1, w, h - 2, fill);
    if (tx != null) { PX.R(c, tx - 2, y + h, 5, 2, edge); PX.R(c, tx - 1, y + h + 2, 3, 1, edge); PX.R(c, tx - 1, y + h - 1, 3, 2, fill); PX.R(c, tx, y + h + 1, 1, 1, fill); }
  }

  // wrap text for the tiny font
  function wrap(str, maxW, size = 3) {
    const out = []; let line = '';
    for (const w of String(str).split(' ')) {
      const t = line ? line + ' ' + w : w;
      if (PX.textW(t, size) > maxW && line) { out.push(line); line = w; } else line = t;
    }
    if (line) out.push(line);
    return out;
  }

  // ---------- HUD chips (DOM, so they match the rest of the game) ----------
  function hud(chips, onQuit) {
    const bar = UI.h('div', 'mini-hud');
    const refs = {};
    for (const ch of chips) {
      const el = UI.h('div', 'px-chip' + (ch.cls ? ' ' + ch.cls : ''));
      el.appendChild(Icons.el(ch.icon, 0.84));
      refs[ch.id] = el.appendChild(UI.h('b', null, ch.text || '0'));
      bar.appendChild(el);
    }
    document.body.appendChild(bar);
    if (onQuit) {
      const q = UI.h('button', 'px-btn icon ghost mini-quit'); q.appendChild(Icons.el('door', 1)); q.setAttribute('aria-label', 'Clock out');
      q.addEventListener('click', () => { sfx('tick'); onQuit(); });
      document.body.appendChild(q);
    }
    return refs;
  }
  const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  // ---------- pre-shift briefing ----------
  function brief(o) {
    const rows = o.steps.map((s) => `<div class="px-row">${Icons.html(s[0], 1)}<div class="grow">${s[1]}</div></div>`).join('');
    UI.win({ title: o.title, icon: o.icon, size: 'narrow', closable: false,
      body: (el) => {
        const top = UI.h('div', 'mini-brief');
        const face = UI.h('canvas', 'mini-face'); face.width = 48; face.height = 48;
        face.getContext('2d').drawImage(Chars.portrait(o.who, 'smile'), 0, 0);
        top.appendChild(face); top.appendChild(UI.h('div', 'mini-quote', o.quote));
        el.appendChild(top);
        // tonight is special: say so before the how-to
        const ev = (o.notes || []).map((n) => `<div class="px-row on mini-event">${Icons.html(n[0], 1)}<div class="grow"><div class="name">${n[1]}</div><div class="desc">${n[2]}</div></div></div>`).join('');
        const list = UI.h('div', 'px-list'); list.innerHTML = ev + rows; el.appendChild(list);
      },
      buttons: [{ label: 'Start shift', cls: 'big', onClick: () => { st.running = true; if (o.onStart) o.onStart(); } },
        { label: 'Not now', cls: 'ghost', onClick: () => leave(o.from) }] });
  }

  function leave(from) { sessionStorage.setItem('pk_from', from || ''); UI.go('index.html'); }

  // ---------- end of shift: pay out, spend the shift, show the card ----------
  // o: { kind:'pizza'|'repair', from, who, title, pay, rows:[[label, value]], quote, mood }
  function finish(o) {
    st.running = false;
    const before = L && L.job ? L.job(o.kind) : null;
    const onClock = L ? L.useShift(o.kind) : false;
    const pay = onClock ? o.pay : 0;
    if (L && pay) L.addMoney(pay);
    if (L && onClock && o.record) o.record(pay);       // record book and quests only count real shifts
    const n = L ? (L.jobs[o.kind] || 0) : 0, need = L ? L.friendAt : 3;
    const job = before ? L.job(o.kind) : null, up = !!job && job.rank > before.rank;
    sfx(up || pay >= o.good ? 'fanfare' : 'good');
    UI.win({ title: o.title, icon: 'coin', size: 'narrow', closable: false,
      body: (el) => {
        const top = UI.h('div', 'mini-brief');
        const face = UI.h('canvas', 'mini-face'); face.width = 48; face.height = 48;
        face.getContext('2d').drawImage(Chars.portrait(o.who, o.mood || 'smile'), 0, 0);
        top.appendChild(face); top.appendChild(UI.h('div', 'mini-quote', o.quote));
        top.appendChild(UI.h('div', 'mini-pay', '$' + pay));
        el.appendChild(top);
        const list = UI.h('div', 'px-list mini-list');
        list.innerHTML = (up ? `<div class="px-row on mini-row"><span>PROMOTED: ${job.name}. Shift pay +${job.bonus}%, and the work gets harder.</span><b>RANK ${job.rank}</b></div>` : '') + o.rows.map((r) => `<div class="px-row mini-row"><span>${r[0]}</span><b>${r[1]}</b></div>`).join('') +
          (onClock ? '' : '<div class="px-row mini-row"><span>Off the clock - no shifts left this week</span><b>$0</b></div>') +
          (L ? `<div class="px-row mini-row"><span>Your cash</span><b>$${L.money}</b></div>` : '') +
          (n < need ? `<div class="px-row mini-row"><span>Shifts with ${o.whoName}</span><b>${n} / ${need}</b></div>` : '') +
          (job ? `<div class="px-row mini-row"><span>${job.name}` + (job.next == null ? ', top rank' : `, ${job.next - job.xp} ${job.unit} to ${job.nextName}`) + `</span><b>${job.next == null ? job.xp : job.xp + ' / ' + job.next}</b></div>` : '');
        el.appendChild(list);
      },
      buttons: [{ label: 'Back to the alley', onClick: () => leave(o.from) }] });
  }

  return { st, start, float, label, btn, hit, bubble, wrap, hud, clock, brief, finish, leave, sfx, clamp };
})();
window.Mini = Mini;
