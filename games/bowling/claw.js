// claw.js — the claw machine in the arcade corner, once Mac's quest has it
// running. $5 a try: the claw sweeps on its own, you pick the moment to drop.
// Eight plush prizes to collect. A window on the UI kit. Plain global `Claw`.
const Claw = (() => {
  'use strict';
  const L = window.League;
  const R = PX.R;
  const COST = 5, W = 168, H = 112;
  const PAL = { k: '#1c1432', w: '#ffffff', c: '#f7edd6', p: '#ff7ab6', P: '#e23a8c', r: '#d1383e', y: '#ffd13d', o: '#f49a44',
    g: '#6dd169', G: '#2c9150', t: '#3ddfcd', T: '#119c96', a: '#d7d5e4', n: '#84520f' };
  const PLUSH = [
    { id: 'octo', name: 'Ollie', w: 4, art: ['............', '...kkkkkk...', '..kppppppk..', '.kppppppppk.', '.kpkwppkwpk.', '.kpkkppkkpk.', '.kppppppppk.', '.kppPPPPppk.', 'kpkpkppkpkpk', 'kpkpkppkpkpk', '.k.k.kk.k.k.', '............'] },
    { id: 'pin', name: 'Lucky Pin', w: 4, art: ['....kkkk....', '...kwwwwk...', '...kwwwwk...', '...kwwwwk...', '....krrk....', '...kwwwwk...', '..kwwwwwwk..', '..kwkwwkwk..', '..kwwwwwwk..', '..kwwaawwk..', '...kwwwwk...', '....kkkk....'] },
    { id: 'slice', name: 'Pep Pal', w: 4, art: ['............', '.kkkkkkkkkk.', '.knoooooonk.', '.kyyryyyyk..', '.kyyyyyryk..', '..kyryyyk...', '..kyyyyyk...', '...kyyrk....', '...kyyyk....', '....kyk.....', '....kyk.....', '.....k......'] },
    { id: 'cat', name: 'Alley Cat', w: 4, art: ['.kk......kk.', '.kok....kok.', '.kookkkkook.', '.kooooooook.', '.kowoooowok.', '.kooooooook.', '.koooppoook.', '..kooooook..', '..kooooook..', '.kookookook.', '.kkk.kk.kkk.', '............'] },
    { id: 'ghost', name: 'Gutter Ghost', w: 2, art: ['...kkkkkk...', '..kwwwwwwk..', '.kwwwwwwwwk.', '.kwkkwwkkwk.', '.kwkkwwkkwk.', '.kwwwwwwwwk.', '.kwwwkkwwwk.', '.kwwwwwwwwk.', '.kwwwwwwwwk.', '.kwwwwwwwwk.', '.kwkkwwkkwk.', '..k..kk..k..'] },
    { id: 'toad', name: 'Turbo Toad', w: 2, art: ['............', '.kkk....kkk.', 'kwkgkkkkgkwk', 'kkkggggggkkk', '.kggggggggk.', 'kggggggggggk', 'kgkkkkkkkkgk', 'kggggggggggk', '.kggGGGGggk.', '.kgkggggkgk.', 'kggk.kk.kggk', 'kkkk....kkkk'] },
    { id: 'star', name: 'Strike Star', w: 2, art: ['.....kk.....', '....kyyk....', '....kyyk....', 'kkkkkyykkkkk', 'kyyyyyyyyyyk', '.kyykyykyyk.', '..kyyyyyyk..', '..kyykkyyk..', '.kyyyyyyyyk.', '.kyyykkyyyk.', 'kyykk..kkyyk', 'kkk......kkk'] },
    { id: 'crown', name: 'The Crown', w: 1, art: ['............', '.k...kk...k.', 'kyk.kyyk.kyk', 'kyykkyykkyyk', 'kyyyyyyyyyyk', 'kyryytTyyryk', 'kyyyyyyyyyyk', 'kkkkkkkkkkkk', 'knnnnnnnnnnk', 'kkkkkkkkkkkk', '............', '............'] },
  ];
  const BY = {};
  for (const p of PLUSH) {
    const cv = document.createElement('canvas'); cv.width = 12; cv.height = 12;
    const c = cv.getContext('2d');
    p.art.forEach((row, y) => { for (let x = 0; x < 12; x++) if (row[x] && row[x] !== '.') R(c, x, y, 1, 1, PAL[row[x]]); });
    p.cv = cv; BY[p.id] = p;
  }
  // a prize as a DOM canvas for the journal (dark outline only when not yet won)
  function toy(id, hidden) {
    const cv = document.createElement('canvas'); cv.width = 12; cv.height = 12; cv.className = 'j-toy-cv';
    const g = cv.getContext('2d'); g.drawImage(BY[id].cv, 0, 0);
    if (hidden) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#3a2c66'; g.fillRect(0, 0, 12, 12); }
    return cv;
  }

  // weighted pick; leans toward prizes you still need so the set can be finished
  function pickPrize() {
    const mine = L.itemsOf('plush');
    const bag = [];
    for (const p of PLUSH) { const n = p.w * (mine.indexOf(p.id) < 0 ? 2 : 1); for (let i = 0; i < n; i++) bag.push(p.id); }
    return bag[Math.floor(Math.random() * bag.length)];
  }

  const HOME = 20, FLOOR = 84, RAIL = 12, X0 = 44, X1 = 156;
  let S = null;
  function fresh() {
    const prizes = [];
    for (let i = 0; i < 7; i++) prizes.push({ id: pickPrize(), x: 50 + i * 16 + Math.round(Math.random() * 4 - 2), y: FLOOR - 12 + (i % 2) * 2 });
    return { prizes, x: HOME, y: RAIL + 8, dir: 1, speed: 52, phase: 'idle', held: null, slip: false, t: 0, msg: 'Press DROP when the claw lines up.', won: null, flash: 0 };
  }

  function drop() {
    if (!S || S.phase !== 'sweep') return;
    S.phase = 'down'; if (window.GameAudio) GameAudio.play('whoosh');
  }
  function play() {
    if (!S || S.phase !== 'idle') return false;
    if (!L.spend(COST)) { if (window.GameAudio) GameAudio.play('error'); return false; }
    L.bump('clawTries');
    S.phase = 'sweep'; S.x = HOME; S.dir = 1; S.speed = 44 + Math.random() * 26; S.held = null; S.won = null;
    S.msg = 'Line it up...';
    if (window.GameAudio) GameAudio.play('coin');
    return true;
  }

  function update(dt) {
    const s = S; s.t += dt; if (s.flash > 0) s.flash -= dt;
    if (s.phase === 'sweep') {
      s.x += s.dir * s.speed * dt / 1000;
      if (s.x >= X1) { s.x = X1; s.dir = -1; } else if (s.x <= X0) { s.x = X0; s.dir = 1; }
    } else if (s.phase === 'down') {
      s.y += 70 * dt / 1000;
      if (s.y >= FLOOR - 16) {
        s.y = FLOOR - 16;
        let best = null, bd = 99;
        for (const p of s.prizes) { const d = Math.abs(p.x + 6 - s.x); if (d < bd) { bd = d; best = p; } }
        if (best && bd <= 5) { s.held = best; s.slip = bd > 2.5 && Math.random() < 0.55; s.slipAt = RAIL + 26 + Math.random() * 20; if (window.GameAudio) GameAudio.play('tick'); }
        s.phase = 'up';
      }
    } else if (s.phase === 'up') {
      s.y -= 58 * dt / 1000;
      if (s.held) {
        s.held.x = s.x - 6; s.held.y = s.y + 9;
        if (s.slip && s.y <= s.slipAt) { s.fall = s.held; s.held = null; s.msg = 'It slipped!'; if (window.GameAudio) GameAudio.play('bad'); }
      }
      if (s.y <= RAIL + 8) { s.y = RAIL + 8; s.phase = 'home'; }
    } else if (s.phase === 'home') {
      s.x -= 70 * dt / 1000;
      if (s.held) { s.held.x = s.x - 6; s.held.y = s.y + 9; }
      if (s.x <= HOME) {
        s.x = HOME;
        if (s.held) { s.fall = s.held; s.fall.chute = true; s.held = null; }
        s.phase = s.fall ? 'settle' : 'idle';
        if (!s.fall && !s.won) s.msg = 'So close. Try again?';
      }
    }
    // a prize in free fall: back onto the pile, or down the chute
    if (s.fall) {
      const f = s.fall; f.y += 120 * dt / 1000;
      if (f.chute && f.y >= FLOOR + 4) {
        const isNew = L.addItem('plush:' + f.id);
        L.bump('clawWins');
        if (!isNew) L.addMoney(2);
        s.won = { id: f.id, isNew }; s.flash = 900;
        s.msg = isNew ? 'You won ' + BY[f.id].name + '!' : BY[f.id].name + ' again. Mac buys the spare for $2.';
        if (window.GameAudio) GameAudio.play(isNew ? 'fanfare' : 'good');
        const i = s.prizes.indexOf(f);
        s.prizes[i] = { id: pickPrize(), x: 50 + i * 16 + Math.round(Math.random() * 4 - 2), y: FLOOR - 12 + (i % 2) * 2 };
        s.fall = null; s.phase = 'idle';
      } else if (!f.chute && f.y >= FLOOR - 12) { f.y = FLOOR - 12; s.fall = null; if (s.phase === 'settle') s.phase = 'idle'; }
    }
  }

  function draw(c) {
    const s = S, t = s.t;
    // cabinet interior
    R(c, 0, 0, W, H, '#1c1432');
    PX.vbands(c, 4, 4, W - 8, FLOOR + 4, ['#1a2a63', '#22367a', '#2a4590', '#22367a']);
    for (let x = 10; x < W - 8; x += 14) R(c, x, 6, 1, FLOOR, 'rgba(255,255,255,0.04)');
    // marquee lights
    for (let i = 0; i < 12; i++) R(c, 9 + i * 13, 5, 3, 2, (Math.floor(t / 260) + i) % 3 ? '#84520f' : '#ffd13d');
    // rail + chute
    R(c, 6, RAIL, W - 12, 2, '#737189'); R(c, 6, RAIL + 2, W - 12, 1, '#272636');
    R(c, 6, FLOOR - 18, 30, 26, '#120d1f'); R(c, 8, FLOOR - 16, 26, 24, '#272636');
    PX.textC(c, 'WIN', 21, FLOOR - 14, '#ffd13d', 3);
    R(c, 20, FLOOR - 7, 3, 4, '#ffd13d'); R(c, 18, FLOOR - 3, 7, 1, '#ffd13d'); R(c, 19, FLOOR - 2, 5, 1, '#ffd13d'); R(c, 20, FLOOR - 1, 3, 1, '#ffd13d'); R(c, 21, FLOOR, 1, 1, '#ffd13d');
    // the pile
    R(c, 36, FLOOR, W - 42, 8, '#3a2c66'); R(c, 36, FLOOR, W - 42, 1, '#56468f');
    for (let x = 38; x < W - 8; x += 9) PX.disc(c, x + 3, FLOOR + 1, 4, ['#8f1d63', '#0e5560', '#84520f', '#3d1a52'][(x >> 2) % 4]);
    for (const p of s.prizes) if (p !== s.held && p !== s.fall) c.drawImage(BY[p.id].cv, Math.round(p.x), Math.round(p.y));
    if (s.fall) c.drawImage(BY[s.fall.id].cv, Math.round(s.fall.x), Math.round(s.fall.y));
    // the claw
    const cx = Math.round(s.x), cy = Math.round(s.y);
    R(c, cx, RAIL + 2, 1, cy - RAIL - 2, '#a7a5bb');
    R(c, cx - 4, RAIL - 1, 9, 4, '#45435a'); R(c, cx - 3, RAIL - 1, 7, 1, '#737189');
    R(c, cx - 2, cy, 5, 3, '#d7d5e4'); R(c, cx - 2, cy, 5, 1, '#ffffff');
    const open = s.phase === 'sweep' || s.phase === 'down' || s.phase === 'idle' ? 2 : 0;
    for (const sgn of [-1, 1]) {
      const bx = cx + sgn * (3 + open);
      R(c, Math.min(cx + sgn, bx), cy + 2, Math.abs(bx - cx - sgn) + 1, 1, '#a7a5bb');     // arm
      R(c, bx, cy + 2, 1, 5, '#d7d5e4'); R(c, bx - sgn, cy + 7, 1, 2, '#a7a5bb');            // prong + hooked tip
    }
    if (s.held) c.drawImage(BY[s.held.id].cv, Math.round(s.held.x), Math.round(s.held.y));
    // glass shine + frame
    c.fillStyle = 'rgba(255,255,255,0.10)'; for (let k = 0; k < 26; k++) c.fillRect(118 + k, 40 - k, 2, 1);
    PX.frame(c, 3, 3, W - 6, FLOOR + 6, '#ffd13d'); PX.frame(c, 2, 2, W - 4, FLOOR + 8, '#84520f');
    // control deck
    R(c, 2, FLOOR + 10, W - 4, H - FLOOR - 12, '#c2333a'); R(c, 2, FLOOR + 10, W - 4, 2, '#f26a59');
    if (s.flash > 0 && s.won && Math.floor(s.flash / 110) % 2) PX.frame(c, 6, FLOOR - 18, 30, 26, '#ffd13d');
    const lines = Mini_wrap(s.msg.toUpperCase(), W - 16);
    lines.forEach((ln, i) => PX.textC(c, ln, W / 2, FLOOR + 14 + i * 7 - (lines.length > 1 ? 2 : -2), '#fff2a6', 3));
  }
  // word wrap for the tiny font (the hub page does not load mini.js)
  function Mini_wrap(str, maxW) {
    const out = []; let cur = '';
    for (const w of str.split(' ')) { const tt = cur ? cur + ' ' + w : w; if (PX.textW(tt, 3) > maxW && cur) { out.push(cur); cur = w; } else cur = tt; }
    if (cur) out.push(cur);
    return out;
  }

  function open(onClose) {
    S = fresh();
    let raf = 0, last = 0, btn, info;
    const paint = () => {
      const n = L.itemsOf('plush').length;
      info.innerHTML = Icons.html('coin', 0.84) + '<span class="px-num">$' + L.money + '</span><span class="px-dim">Prizes</span><span class="px-num">' + n + '/' + PLUSH.length + '</span>';
      Icons.hydrate(info);
      const idle = S.phase === 'idle';
      btn.querySelector('span').textContent = idle ? 'Play $' + COST : S.phase === 'sweep' ? 'DROP!' : '...';
      btn.disabled = idle ? L.money < COST : S.phase !== 'sweep';
      btn.classList.toggle('teal', S.phase === 'sweep');
    };
    const press = () => { if (S.phase === 'idle') play(); else drop(); paint(); };
    const onKey = (e) => { if (e.key === ' ' || e.key === 'Enter' || e.key === 'e') { press(); e.preventDefault(); e.stopPropagation(); } };
    const w = UI.win({ title: 'Claw machine', icon: 'claw', size: 'narrow',
      body: (el) => {
        const cv = UI.h('canvas', 'claw-cv'); cv.width = W; cv.height = H;
        const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
        el.appendChild(cv);
        const row = UI.h('div', 'claw-row');
        info = UI.h('div', 'px-chip'); row.appendChild(info);
        btn = UI.h('button', 'px-btn'); btn.appendChild(UI.h('span', null, 'Play'));
        btn.addEventListener('click', press);
        row.appendChild(btn); el.appendChild(row);
        cv.addEventListener('pointerdown', (e) => { if (S.phase === 'sweep') { drop(); paint(); } e.preventDefault(); });
        const loop = (ts) => {
          if (!cv.isConnected) return;
          const dt = Math.min(50, last ? ts - last : 16); last = ts;
          const ph = S.phase, won = S.won;
          update(dt); draw(c);
          if (ph !== S.phase || won !== S.won) paint();
          raf = requestAnimationFrame(loop);
        };
        paint(); raf = requestAnimationFrame(loop);
      },
      onClose: () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey, true); S = null; if (onClose) onClose(); } });
    window.addEventListener('keydown', onKey, true);
    return w;
  }

  return { open, toy, PLUSH, COST, get state() { return S; }, _drop: drop, _play: play };
})();
if (typeof window !== 'undefined') window.Claw = Claw;
