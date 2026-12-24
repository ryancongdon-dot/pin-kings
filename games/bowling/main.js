// main.js — Strike Valley Lanes, the place you live in between league nights.
// Title screen, walking the room, talking to people, the shop / renovation /
// league windows, and the hand-off to the bowling, pizza and repair screens.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const L = window.League, S = window.Story;
  const WW = World.W, WH = World.H, WALK = World.WALK, SPOTS = World.SPOTS;
  const FW = Chars.FW, FH = Chars.FH, FR = Chars.FRAMES;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sfx = (n) => { if (window.GameAudio) GameAudio.play(n); };
  const SLOT = ['Afternoon', 'Evening', 'League night'], SLOT_ICON = ['sun', 'dusk', 'moon'];

  const cv = $('stage'), ctx = cv.getContext('2d');
  const tmp = document.createElement('canvas'); tmp.width = FW; tmp.height = FH;
  const tctx = tmp.getContext('2d');
  let st = null, world = null, fg = [];
  let mode = 'boot', cam = 0, oy = 0, clock = 0, stepT = 0;
  const keys = {};
  const player = { x: 78, gy: WALK, dir: 1, moving: false, t: 0, still: 9, target: null, then: null, sprite: null };
  let actors = [], stations = [], near = null, rivalId = null;

  // ------------------------------------------------------------ world
  function buildWorld() {
    const r = PX.rng(L.week * 31 + L.season * 7 + L.slot * 3 + 1);
    const n = Math.min(5, 1 + L.slot + Math.floor(L.buzz() / 2));
    const order = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [r(), i]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
    const bowlers = order.slice(0, n);
    world = World.build({ upgrades: L.upgrades, slot: L.slot, champion: L.titles > 0, bowlers,
      shelf: { pin: L.hasItem('trophy:pin'), plaque: L.hasItem('trophy:plaque'), towel: L.hasItem('trophy:towel'), claw: L.hasItem('trophy:claw') },
      claw: L.perk('claw'), deed: S.ch >= 6, check: L.boss.wins > 0 });
    world.bowlers = bowlers;
    fg = World.foreground();

    actors = [];
    const add = (id, x, gy, o) => {
      const a = Object.assign({ id, x, gy, dir: 1, kind: 'stand', sprite: Chars.build(id), t: r() * 10, upper: gy < 206 }, o);
      actors.push(a); return a;
    };
    add('gus', SPOTS.gus, 201); add('rosa', SPOTS.rosa, 201); add('sal', SPOTS.sal, 201); add('mac', SPOTS.mac, 208);
    rivalId = L.done ? null : S.rivalOf(L.currentOpp());
    if (rivalId) add(rivalId, 612, 212, { rival: true });
    const vale = S.present('vale'), dutch = S.present('dutch'), june = S.present('june');
    if (vale) add('vale', 206, 212);
    if (dutch) add('dutch', vale ? 224 : 206, 213);
    if (june) add('june', 716, 212);
    bowlers.forEach((lane, k) => add(Chars.randomSpec(L.week * 13 + lane * 5 + L.season), World.lanes.lpx(World.lanes.laneCx(lane), 189) + (k % 2 ? 7 : -7), 190, { kind: 'back', upper: true }));
    const crowd = Math.min(8, 2 + L.buzz() + L.slot);
    const others = Object.keys(S.TEAM_RIVAL).map((t) => S.TEAM_RIVAL[t]).filter((id) => id !== rivalId);
    const rows = [211, 214, 220, 223];
    for (let i = 0; i < crowd; i++) {
      const who = i < 2 ? others[(L.week + i * 2) % others.length] : Chars.randomSpec(L.week * 101 + i * 17 + L.season * 3);
      add(who, 110 + r() * (WW - 220), rows[i % rows.length], { kind: 'wander', wait: r() * 5, tx: null, speed: 15 + r() * 11, dir: r() < 0.5 ? -1 : 1 });
    }

    const rv = rivalId ? Chars.SPEC[rivalId].name : '';
    stations = [
      { id: 'door', x: 66, r: 20, icon: 'door', label: 'Front door', hit: [8, 88, 54, 112], mk: [35, 84] },
      { id: 'gus', x: SPOTS.gus, r: 24, icon: 'chat', label: 'Talk to Gus', hit: [130, 150, 40, 52], mk: [150, 146] },
      { id: 'board', x: 245, r: 15, icon: 'trophy', label: 'League board', hit: [224, 62, 44, 66], mk: [245, 62] },
      { id: 'lanes', x: 470, r: 150, icon: 'pin', label: 'Bowl', hit: [292, 96, 356, 100], mk: () => [clamp(player.x, 340, 600), 158] },
      { id: 'rosa', x: SPOTS.rosa, r: 24, icon: 'chat', label: 'Talk to Rosa', hit: [750, 150, 40, 52], mk: [770, 146] },
      { id: 'mac', x: SPOTS.mac - 20, r: 18, icon: 'chat', label: 'Talk to Mac', hit: [942, 160, 32, 52], mk: [958, 156] },
      { id: 'claw', x: 1021, r: 13, icon: 'star', label: 'Claw machine', hit: [1006, 122, 30, 80], mk: [1021, 114] },
      { id: 'sal', x: SPOTS.sal, r: 24, icon: 'chat', label: 'Talk to Sal', hit: [1108, 150, 40, 52], mk: [1128, 146] },
    ];
    if (rivalId) stations.push({ id: 'rival', x: 590, r: 14, icon: 'chat', label: 'Talk to ' + rv, hit: [598, 164, 28, 50], mk: [612, 160] });
    if (vale || dutch) stations.push({ id: vale ? 'vale' : 'dutch', x: 186, r: 12, icon: 'chat', label: 'Talk to ' + (vale ? 'Vale' : 'Dutch'), hit: [194, 164, dutch && vale ? 44 : 26, 50], mk: [206, 160] });
    if (june) stations.push({ id: 'june', x: 696, r: 12, icon: 'chat', label: 'Talk to June', hit: [704, 164, 26, 50], mk: [716, 160] });
    if (L.hasUpgrade('jukebox')) stations.push({ id: 'jukebox', x: SPOTS.jukebox, r: 14, icon: 'note', label: 'Jukebox', hit: [655, 166, 26, 44], mk: [668, 162] });
  }

  // ------------------------------------------------------------ drawing
  function drawChar(spr, frame, x, gy, flip, upper) {
    tctx.globalCompositeOperation = 'source-over'; tctx.clearRect(0, 0, FW, FH);
    Chars.draw(tctx, spr, frame, FW / 2, Chars.GROUND, flip);
    tctx.globalCompositeOperation = 'multiply'; tctx.fillStyle = world.tintAt(x, upper); tctx.fillRect(0, 0, FW, FH);
    tctx.globalCompositeOperation = 'destination-in'; Chars.draw(tctx, spr, frame, FW / 2, Chars.GROUND, flip);
    tctx.globalCompositeOperation = 'source-over';
    Chars.shadow(ctx, Math.round(x), gy);
    ctx.drawImage(tmp, Math.round(x) - FW / 2, gy - Chars.GROUND);
  }
  const idleFrame = (t) => ((t % 3.9) < 0.13 ? FR.blink : FR.idle[Math.floor(t * 1.7) % 2]);

  function render() {
    const t = clock * 1000;
    ctx.fillStyle = '#0e0a18'; ctx.fillRect(0, 0, st.W, st.H);
    const ox = st.W > WW ? Math.floor((st.W - WW) / 2) : -Math.round(cam);
    ctx.save(); ctx.translate(ox, oy);
    ctx.drawImage(world.base, 0, 0);
    for (let y = -12; y > -oy - 12; y -= 12) ctx.drawImage(world.base, 0, 0, WW, 12, 0, y, WW, 12);   // taller screens: more ceiling
    for (const a of world.anims) a(ctx, t);

    const list = [];
    for (const p of world.props) list.push({ y: p.sortY, f: () => ctx.drawImage(p.lit, p.x, p.y) });
    for (const a of actors) {
      let frame, flip = a.dir < 0;
      if (a.kind === 'back') { frame = FR.back; flip = false; }
      else if (a.kind === 'wander' && a.tx != null) frame = FR.walk[Math.floor(a.t * 8) % FR.walk.length];
      else { frame = idleFrame(a.t); flip = false; }
      list.push({ y: a.gy, f: () => drawChar(a.sprite, frame, a.x, a.gy, flip, a.upper) });
    }
    if (mode === 'play') {
      let frame;
      if (player.moving) frame = FR.walk[Math.floor(player.t * 10) % FR.walk.length];
      else if (player.still < 0.55) frame = FR.stand;
      else frame = idleFrame(player.t);
      const flip = (player.moving || player.still < 0.55) && player.dir < 0;
      list.push({ y: player.gy + 0.5, f: () => drawChar(player.sprite, frame, player.x, player.gy, flip, false) });
    }
    list.sort((a, b) => a.y - b.y).forEach((o) => o.f());

    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(world.glowMap, 0, 0);
    for (const g of world.glowsDyn) g(ctx, t);
    if (world.up.disco) {                                    // party lights sweep the lanes
      const cols = ['#ff3d94', '#3ddfcd', '#ffd13d', '#a257d6'];
      for (let k = 0; k < 4; k++) PX.glow(ctx, 470 + Math.sin(t / 900 + k * 1.6) * 170, 150 + Math.cos(t / 700 + k * 2.1) * 24, 20, cols[k], 0.22, 3);
    }
    ctx.globalCompositeOperation = 'source-over';

    if (mode === 'play') drawMarkers(t);
    ctx.restore();

    // foreground silhouettes drift past faster than the room: cheap depth
    if (st.W <= WW) for (const f of fg) {
      const x = Math.round(f.x - cam * 1.42);
      if (x > -80 && x < st.W + 10) ctx.drawImage(f.cv, x, oy + WH - f.cv.height + 16);
    }
    if (oy + WH < st.H) { ctx.fillStyle = '#0e0a18'; ctx.fillRect(0, oy + WH, st.W, st.H - oy - WH); }
  }

  function mkOf(s) { return typeof s.mk === 'function' ? s.mk() : s.mk; }
  function alertOn(s) {
    if (S.questAlert(s.id)) return true;
    if (s.id === 'vale' || s.id === 'dutch') return L.bossReady();
    const ev = L.event;
    if (ev && L.shifts > 0 && ((ev.kind === 'pizza' && s.id === 'rosa') || (ev.kind === 'repair' && s.id === 'mac'))) return true;
    if (s.id === 'lanes') return !L.done && L.shifts === 0;
    if (s.id === 'gus') return L.done || L.upgradeCatalog().some((u) => !L.hasUpgrade(u.id) && L.money >= u.price);
    if (s.id === 'rival') return !sessionStorage.getItem(banterKey());
    return false;
  }
  function drawMarkers(t) {
    const bob = Math.floor(t / 320) % 2;
    for (const s of stations) {
      const m = mkOf(s);
      if (s === near) ctx.drawImage(Icons.canvas('arrow'), Math.round(m[0]) - 6, m[1] - 13 + bob);
      else if (alertOn(s)) ctx.drawImage(Icons.canvas(s.id === 'rival' ? 'chat' : 'bang'), Math.round(m[0]) - 6, m[1] - 15 - bob);
    }
  }

  // ------------------------------------------------------------ update
  function update(dt) {
    clock += dt;
    for (const a of actors) {
      a.t += dt;
      if (a.kind !== 'wander') continue;
      if (a.tx == null) {
        a.wait -= dt;
        if (a.wait <= 0) { a.tx = clamp(a.x + (Math.random() * 2 - 1) * 240, 70, WW - 70); a.dir = a.tx > a.x ? 1 : -1; }
      } else {
        a.x += a.dir * a.speed * dt;
        if ((a.dir > 0 && a.x >= a.tx) || (a.dir < 0 && a.x <= a.tx)) { a.x = a.tx; a.tx = null; a.wait = 2 + Math.random() * 6; }
      }
    }
    if (mode === 'title') { cam = (Math.sin(clock / 11) * 0.5 + 0.5) * Math.max(0, WW - st.W); return; }

    player.t += dt;
    let mv = 0;
    if (!UI.busy()) {
      if (keys.left) mv -= 1;
      if (keys.right) mv += 1;
      if (mv) { player.target = null; player.then = null; }
      else if (player.target != null) {
        const d = player.target - player.x;
        if (Math.abs(d) < 1.5) { player.x = player.target; player.target = null; const f = player.then; player.then = null; if (f) f(); }
        else mv = d > 0 ? 1 : -1;
      }
    }
    if (mv) {
      player.dir = mv; player.moving = true; player.still = 0;
      player.x = clamp(player.x + mv * 78 * dt, SPOTS.bounds[0] + 14, SPOTS.bounds[1] - 12);
      stepT -= dt; if (stepT <= 0) { sfx('step'); stepT = 0.3; }
    } else { player.moving = false; player.still += dt; }

    cam += (clamp(player.x - st.W / 2 + player.dir * 18, 0, Math.max(0, WW - st.W)) - cam) * Math.min(1, dt * 6);

    let best = null;
    for (const s of stations) if (Math.abs(player.x - s.x) <= s.r && (!best || s.r < best.r)) best = s;
    if (best !== near) { near = best; paintAct(); }
    placeAct();
  }

  // the one context button floats above whatever you're standing at
  function paintAct() {
    const b = $('act');
    if (!near || mode !== 'play') { b.classList.add('hidden'); return; }
    b.innerHTML = '';
    b.appendChild(Icons.el(near.icon, 0.84));
    b.appendChild(UI.h('span', null, near.label));
    b.appendChild(UI.h('span', 'key', 'E'));
    b.classList.remove('hidden');
  }
  function placeAct() {
    const b = $('act');
    if (!near || UI.busy() || mode !== 'play') { b.style.visibility = 'hidden'; return; }
    const m = mkOf(near), ox = st.W > WW ? Math.floor((st.W - WW) / 2) : -Math.round(cam);
    const hw = b.offsetWidth / 2 + 4;
    b.style.visibility = 'visible';
    b.style.left = clamp((m[0] + ox) * st.u, hw, window.innerWidth - hw) + 'px';
    b.style.top = Math.max(st.u * 34, (oy + m[1] - 17) * st.u) + 'px';
  }

  // ------------------------------------------------------------ HUD
  function hud() {
    const set = (id, html) => { const n = $(id); n.innerHTML = html; Icons.hydrate(n); };
    set('chip-week', Icons.html('cal') + (L.done ? '<span>Season ' + L.season + ' over</span>'
      : '<span>Week <span class="px-num">' + L.week + '</span> of ' + L.weeks + '</span>'));
    let pips = '';
    for (let i = 0; i < L.shiftsPerWeek; i++) pips += '<i class="' + (i < L.shifts ? 'on' : '') + '"></i>';
    set('chip-time', Icons.html(SLOT_ICON[L.slot]) + '<span>' + SLOT[L.slot] + '</span>' + (L.done ? '' : '<span class="pips" title="Free shifts left">' + pips + '</span>'));
    set('chip-rank', Icons.html('trophy') + '<span class="px-num">#' + L.rank() + '</span>');
    set('chip-money', Icons.html('coin') + '<span class="px-num">$' + L.money + '</span>');
    const g = $('goal');
    if (L.done) g.innerHTML = '<span>Season over. Talk to <b>Gus</b> to start the next one.</span>';
    else {
      const n = L.beginNight(), ev = L.event;
      g.innerHTML = '<span>' + (L.shifts > 0
        ? 'This week: <b>' + n.opp + '</b>, beat <b>' + n.oppScore + '</b>. ' + L.shifts + ' free shift' + (L.shifts > 1 ? 's' : '') + ' first.'
        : 'League night! Head to the lanes. <b>' + n.opp + '</b>, beat <b>' + n.oppScore + '</b>.') +
        (ev ? ' <span class="px-teal">' + ev.name + (ev.kind === 'pizza' ? " at Rosa's." : ev.kind === 'repair' ? " at Mac's." : '.') + '</span>' : '') + '</span>';
    }
    const jb = $('btn-journal'), dot = jb.querySelector('.j-dot');
    if (Journal.alert() && !dot) jb.appendChild(UI.h('i', 'j-dot')); else if (!Journal.alert() && dot) dot.remove();
  }

  // ------------------------------------------------------------ story beats
  // Chapters, reactions and announcements play when you walk in, and again
  // whenever something that could turn the page has just happened.
  const worldSig = () => [S.ch, L.boss.open, L.boss.wins, L.itemsOf('trophy').length, L.perk('claw'), L.titles].join();
  function toasts(list) { list.forEach((m, i) => setTimeout(() => { if (mode === 'play') UI.toast(m, 3600); }, i * 3800)); }
  function storyBeat(first) {
    const sig = worldSig();
    S.onHubLoad((r) => {
      if (worldSig() !== sig) { buildWorld(); near = null; paintAct(); }
      hud();
      const msgs = (r && r.toasts) || [];
      if (r && r.intro) msgs.unshift('Walk with A / D or tap the floor. Tap people to talk.');
      if (r && r.ending) ending(msgs); else { toasts(msgs); if (first && L.done) seasonOver(); }
    });
  }
  // a quest scene may hand out a reward that changes the room
  function withQuest(who, openMenu) {
    const sig = worldSig();
    S.talk(who, (msg) => {
      if (!msg) { openMenu(); return; }
      if (worldSig() !== sig) { buildWorld(); near = null; paintAct(); }
      hud(); sfx('good'); UI.toast(msg, 4600);
    });
  }

  // ------------------------------------------------------------ talking
  function menu(prompt, items) {
    const all = items.concat([{ label: 'Never mind', icon: 'x' }]);
    UI.choice(prompt, all, (i) => { if (i >= 0 && all[i].run) all[i].run(); });
  }
  const banterKey = () => 'pk_banter_' + L.season + '_' + L.week;
  function go(url, from) { sessionStorage.setItem('pk_from', from || ''); UI.go(url); }

  function refresh(msg, ms) { buildWorld(); hud(); near = null; paintAct(); if (msg) UI.toast(msg, ms); }

  const ACT = {
    door() {
      const items = [];
      if (!L.done && L.shifts > 0) items.push({ label: L.shifts > 1 ? 'Rest until evening' : 'Rest until league night', icon: SLOT_ICON[L.slot + 1], run: () => { L.skipShift(); sfx('whoosh'); refresh(SLOT[L.slot] + ' at Strike Valley.'); } });
      items.push({ label: 'Title screen', icon: 'door', run: showTitle });
      menu({ who: 'narrator', text: 'The street outside. Head out for a while?' }, items);
    },
    gus() {
      withQuest('gus', () => {
        const items = [];
        if (L.done) items.push({ label: 'Start season ' + (L.season + 1), icon: 'trophy', cls: '', run: newSeason });
        if (S.ch >= 2 && L.noteLeft > 0) items.push({ label: 'Pay the bank note', icon: 'bill', cls: L.done ? 'ghost' : '', note: '$' + L.noteLeft + ' left', run: openLedger });
        items.push({ label: 'Fix up the alley', icon: 'bolt', cls: 'ghost', run: openRenovations });
        items.push({ label: 'Chat', icon: 'chat', run: () => UI.say(S.chat('gus')) });
        menu({ who: 'gus', text: L.done ? "Season's in the books. Ready to go again?" : 'What do you need, kid?', mood: 'smile' }, items);
      });
    },
    rosa() {
      withQuest('rosa', () => {
        const ev = L.event, on = ev && ev.kind === 'pizza';
        menu({ who: 'rosa', text: on ? ev.name + ' tonight. ' + ev.desc : 'Hey hey! Hungry, or looking for work?', mood: on ? 'wow' : 'happy' }, [
          { label: 'Work a pizza shift', icon: 'pizza', cls: '', disabled: L.shifts <= 0, note: L.shifts <= 0 ? (L.done ? 'season over' : 'no shifts left') : (on ? ev.name : L.job('pizza').name), run: () => go('pizza.html', 'rosa') },
          { label: 'Chat', icon: 'chat', run: () => UI.say(S.chat('rosa')) },
        ]);
      });
    },
    mac() {
      withQuest('mac', () => {
        const ev = L.event, on = ev && ev.kind === 'repair';
        menu({ who: 'mac', text: on ? ev.name + '. ' + ev.desc : "Yo. Got a pile of busted machines if you're bored.", mood: on ? 'wow' : 'smile' }, [
          { label: 'Work a repair shift', icon: 'wrench', cls: '', disabled: L.shifts <= 0, note: L.shifts <= 0 ? (L.done ? 'season over' : 'no shifts left') : (on ? ev.name : L.job('repair').name), run: () => go('arcade.html', 'mac') },
          { label: 'Chat', icon: 'chat', run: () => UI.say(S.chat('mac')) },
        ]);
      });
    },
    sal() {
      withQuest('sal', () => {
        const items = [{ label: 'Browse the wall', icon: 'bag', cls: '', run: openShop },
          { label: "Sal's clinic", icon: 'target', cls: '', note: L.drillStars() + '/' + 120 + ' stars', run: clinic }];
        if (L.questStep('mac') === 1 && !L.perk('belt')) items.push({ label: 'Old drive belt', icon: 'gear', cls: '', disabled: L.money < 40, note: '$40', run: () => {
          if (!L.spend(40)) { sfx('error'); return; }
          L.setPerk('belt'); sfx('buy'); hud();
          UI.say([{ who: 'sal', text: 'That belt? It is off a 1984 ball drill. Forty dollars.', mood: 'neutral' }, { who: 'sal', text: 'And tell Mac we are still not even.', mood: 'smug' }], () => UI.toast('Got the drive belt. Take it to Mac.', 3200));
        } });
        items.push({ label: 'Chat', icon: 'chat', run: () => UI.say(S.chat('sal')) });
        menu({ who: 'sal', text: 'Looking, or buying?', mood: 'smug' }, items);
      });
    },
    june() {
      withQuest('june', () => menu({ who: 'june', text: 'Got a story for me?', mood: 'smile' }, [
        { label: 'Read the clippings', icon: 'paper', cls: '', run: () => Journal.open('stuff') },
        { label: 'Chat', icon: 'chat', run: () => UI.say(S.chat('june')) },
      ]));
    },
    vale() { bossMenu('vale'); },
    dutch() { bossMenu('dutch'); },
    board: openLeague,
    lanes() {
      const items = [];
      let text = 'Season over. The lanes are open for practice.';
      if (!L.done) {
        const n = L.beginNight();
        text = 'Week ' + n.week + ': Pin Kings vs ' + n.opp + '. Beat ' + n.oppScore + ' to win the night. Lanes: ' + (L.OIL[n.oil] || L.OIL.house).name + '.';
        items.push({ label: 'Bowl league night', icon: 'trophy', cls: '', run: startLeague });
      }
      items.push({ label: 'Practice game', icon: 'pin', run: () => go('lanes.html?mode=practice', 'lanes') });
      menu({ who: 'narrator', text }, items);
    },
    rival() {
      sessionStorage.setItem(banterKey(), '1');
      S.rivalBanter(L.currentOpp());
    },
    claw() {
      if (L.perk('claw')) { Claw.open(() => hud()); return; }
      if (L.questStep('mac') >= 0) { UI.say([{ who: 'narrator', text: ['The claw machine. Mac says the drive belt snapped in 2011.', 'Out of order. A plush octopus presses its face to the glass.'][(ACT._claw = ((ACT._claw || 0) + 1)) % 2] }]); return; }
      const gags = ['The claw machine. It has not paid out since 2011.', 'A plush octopus stares back at you. It knows.', 'OUT OF ORDER, says a note. Underneath, in pen: "always was."', 'You feel around for a quarter. The claw twitches hopefully.'];
      ACT._claw = ((ACT._claw || 0) + 1) % gags.length;
      UI.say([{ who: 'narrator', text: gags[ACT._claw] }]);
    },
    jukebox() { if (!window.GameAudio) return; const name = GameAudio.nextTrack(); if (!GameAudio.music) GameAudio.setMusic(true); sfx('select'); UI.toast(Icons.html('note', 0.84) + ' Now playing: ' + name); },
  };
  function interact(s) { s = s || near; if (!s || UI.busy() || mode !== 'play' || performance.now() - UI.idleSince < 280) return; sfx('select'); player.dir = mkOf(s)[0] >= player.x ? 1 : -1; ACT[s.id](); }

  function startLeague() {
    const proceed = () => {
      if (!sessionStorage.getItem(banterKey())) { sessionStorage.setItem(banterKey(), '1'); S.rivalBanter(L.currentOpp(), () => go('lanes.html?mode=league', 'lanes')); }
      else go('lanes.html?mode=league', 'lanes');
    };
    if (L.shifts > 0) UI.confirm('League night', 'You still have <b>' + L.shifts + '</b> free shift' + (L.shifts > 1 ? 's' : '') + ' this week.<br>Bowling now ends the week.', 'Bowl now', 'Not yet', proceed);
    else proceed();
  }

  // Vale (or, once he is gone, Dutch on his own) offers the challenge match
  function bossMenu(who) {
    const items = [];
    if (L.boss.open) items.push({ label: 'Bowl against Dutch', icon: 'trophy', cls: '', disabled: !L.bossReady(), note: L.bossReady() ? 'around ' + L.bossTarget() : 'come back next week', run: startChallenge });
    items.push({ label: 'Chat', icon: 'chat', run: () => UI.say(S.chat(who)) });
    if (who === 'vale' && S.present('dutch')) items.push({ label: 'Talk to Dutch', icon: 'chat', run: () => UI.say(S.chat('dutch')) });
    menu(who === 'vale' ? { who: 'vale', text: L.boss.open ? 'Ready to lose to a professional?' : 'Yes? I am a busy man.', mood: 'smug' }
      : { who: 'dutch', text: 'Rematch? I have the time.', mood: 'smile' }, items);
  }
  function startChallenge() {
    const first = L.boss.wins === 0;
    UI.confirm('The Vale Invitational', 'One game against <b>Dutch Marlowe</b>. He bowls around <b>' + L.bossTarget() + '</b>.<br>The lanes are freshly oiled: the ball hooks less.<br>' +
      (first ? 'Win, and <b>$' + L.bossCut + '</b> comes off the bank note.' : 'Win, and Dutch pays you <b>$150</b>.') + '<br><span class="px-dim">One try a week. It does not use a shift.</span>',
      'Bowl', 'Not yet', () => { L.beginChallenge(); go('lanes.html?mode=challenge', 'vale'); });
  }

  // ------------------------------------------------------------ windows
  function openLedger() {
    const w = UI.win({ title: 'The bank note', icon: 'bill', size: 'narrow', headRight: moneyTag(), onClose: () => storyBeat(), body: (el) => {
      const paid = L.notePaid, tot = L.noteTotal, left = L.noteLeft;
      const box = UI.h('div', 'ledger',
        '<div class="big-line">$' + paid + ' / $' + tot + '</div>' +
        '<span class="px-bar gold"><i style="width:' + Math.round(paid / tot * 100) + '%"></i></span>' +
        '<div class="center px-dim">$' + left + ' still owed. Gus writes every payment in the ledger.</div>');
      const pay = UI.h('div', 'pay');
      const amounts = [25, 100, 250].filter((a) => a < left);
      const all = Math.min(L.money, left);
      const btn = (amt, label) => {
        const b = UI.h('button', 'px-btn small' + (label ? ' teal' : ''), label || 'Pay $' + amt);
        if (amt <= 0 || L.money < amt) b.disabled = true;
        b.addEventListener('click', () => {
          if (!L.payNote(amt)) { sfx('error'); return; }
          sfx('buy'); hud(); w.close(true);
          if (L.noteLeft > 0) openLedger(); else storyBeat();
        });
        pay.appendChild(b);
      };
      amounts.forEach((a) => btn(a));
      btn(all, all >= left ? 'Pay it off: $' + left : 'All I have: $' + all);
      box.appendChild(pay); el.appendChild(box);
    } });
  }

  // the note is paid: the story's ending, then the game carries on
  function ending(after) {
    sfx('fanfare');
    const row = (a, b) => '<div class="res"><span style="flex:1">' + a + '</span><span class="px-gold">' + b + '</span></div>';
    UI.win({ title: 'Strike Valley is saved', icon: 'star', size: 'narrow', closable: false, onClose: () => toasts(after || []), body:
      '<div class="big-line">PAID IN FULL</div>' +
      row('Seasons played', L.season) + row('League wins', L.wins) + row('League titles', L.titles) +
      row('Best game', Math.max(L.best || 0, L.stats.high || 0) || '-') + row('Money earned', '$' + (L.stats.earned || 0)) +
      '<p class="center px-dim">Thank you for playing Pin Kings.<br>The league goes on: defend your title, fill the shelf, finish your journal. And Dutch still wants a rematch.</p>',
      buttons: [{ label: 'Keep playing', onClick: () => toasts(after || []) }] });
  }

  const hexOf = (n) => '#' + ('000000' + n.toString(16)).slice(-6);
  function moneyTag() { const d = UI.h('div', 'px-chip', Icons.html('coin') + '<span class="px-num">$' + L.money + '</span>'); Icons.hydrate(d); return d; }

  function openShop() {
    const w = UI.win({ title: 'Pro Shop', icon: 'bag', size: 'wide', headRight: moneyTag(), body: (el, api) => {
      const list = UI.h('div', 'px-list');
      for (const b of L.ballCatalog()) {
        const own = L.isOwned(b.id), eq = L.equippedId() === b.id, price = L.ballPrice(b);
        const row = UI.h('div', 'px-row' + (eq ? ' on' : ''));
        const ic = Icons.el('ball', 2, hexOf(b.color)); ic.classList.add('shop-ball'); row.appendChild(ic);
        row.appendChild(UI.h('div', 'grow',
          '<div class="name">' + b.name + '</div><div class="desc">' + b.desc.replace(/—/g, '-') + '</div>' +
          '<div class="stat"><span class="lbl">' + b.weight + ' LB</span><span class="px-bar gold"><i style="width:' + Math.round((b.weight - 4) / 12 * 100) + '%"></i></span>' +
          '<span class="lbl r">HOOK</span><span class="px-bar pink"><i style="width:' + Math.round(b.hook / 1.5 * 100) + '%"></i></span>' +
          '<span class="lbl r">TRUE</span><span class="px-bar teal"><i style="width:' + Math.round(clamp((1.25 - (b.steady || 1)) / 0.6, 0.05, 1) * 100) + '%"></i></span></div>'));
        const btn = UI.h('button', 'px-btn small' + (own ? (eq ? ' ghost' : ' teal') : ''), eq ? 'In hand' : own ? 'Use' : '$' + price);
        if (eq || (!own && L.money < price)) btn.disabled = true;
        btn.addEventListener('click', () => {
          if (own) { L.equipBall(b.id); sfx('select'); }
          else if (L.buyBall(b.id).ok) { sfx('buy'); UI.toast('Bought the ' + b.name + '!'); }
          else { sfx('error'); return; }
          hud(); w.close(true); openShop();
          const ev = S.pendingEvents(); if (ev.length) UI.say([].concat(...ev));
        });
        row.appendChild(btn); list.appendChild(row);
      }
      el.appendChild(list);
      if (L.loyal()) el.appendChild(UI.h('div', 'px-teal center', '<br>Regular discount: 10% off everything.'));
    } });
  }

  // Sal's clinic: forty set layouts on the practice lane, three stars each
  function clinic() {
    if (L.perk('clinic')) { openClinic(); return; }
    L.setPerk('clinic');
    UI.say([
      { who: 'sal', text: 'League night teaches you nothing. You throw, you hope, you go home.', mood: 'smug' },
      { who: 'sal', text: 'I set the pins. You get a handful of balls at the same leave, over and over, until it is boring. Boring is what good looks like.' },
      { who: 'sal', text: 'It costs you nothing and it does not use a shift. Earn stars and I will open the harder racks. Earn enough and I have things for you.', mood: 'smile' },
    ], openClinic);
  }
  function openClinic() {
    const KIND = { spare: 'Clear it', pick: 'Pick it clean' };
    const chip = UI.h('div', 'px-chip', Icons.html('star') + '<span class="px-num">' + L.drillStars() + '/120</span>'); Icons.hydrate(chip);
    UI.win({ title: "Sal's clinic", icon: 'target', size: 'wide', headRight: chip, body: (el) => {
      const next = L.drillPrizes().find((p) => !p.got);
      el.appendChild(UI.h('div', 'px-teal center', next ? 'At ' + next.at + ' stars: ' + next.text + '.' : 'Every prize earned. Sal has nothing left to teach you.'));
      for (const t of L.drillTiers()) {
        el.appendChild(UI.h('div', 'clinic-tier' + (t.open ? '' : ' shut'), '<b>' + t.name + '</b><span>' + (t.open ? t.got + '/' + t.max : 'Opens at ' + t.stars + ' stars') + '</span>'));
        if (!t.open) continue;
        el.appendChild(UI.h('div', 'px-dim clinic-blurb', t.blurb));
        const list = UI.h('div', 'px-list');
        for (const d of t.drills) {
          const row = UI.h('div', 'px-row' + (d.stars === 3 ? ' on' : ''));
          row.appendChild(rackIcon(d));
          const mods = [d.pool ? 'Mixed leaves' : !d.pins ? 'Strike' : KIND[d.kind]]; if (d.blind) mods.push('no line'); if (d.clock) mods.push(d.clock + 's clock'); if (d.oil) mods.push(L.OIL[d.oil].name); if (d.minCurve) mods.push('forced hook'); if (d.minPower) mods.push('full power');
          row.appendChild(UI.h('div', 'grow', '<div class="name">' + d.name + '</div><div class="desc">' + mods.join(', ') + '. Stars at ' + d.need.join(', ') + ' of ' + d.tries + '.</div>'));
          row.appendChild(UI.h('div', 'clinic-stars', [0, 1, 2].map((i) => '<span class="' + (i < d.stars ? 'on' : 'off') + '">' + Icons.html('star') + '</span>').join('')));
          const btn = UI.h('button', 'px-btn small' + (d.stars === 3 ? ' ghost' : ''), d.stars ? 'Again' : 'Bowl');
          btn.addEventListener('click', () => { sfx('select'); go('lanes.html?mode=drill&id=' + d.id, 'sal'); });
          row.appendChild(btn); list.appendChild(row);
        }
        el.appendChild(list);
      }
      Icons.hydrate(el);
    } });
  }
  // a little pin deck: lit dots for the pins a drill sets up
  function rackIcon(d) {
    const cv = document.createElement('canvas'); cv.width = 15; cv.height = 13; cv.className = 'clinic-rack';
    const c = cv.getContext('2d'), SP = [[7, 10], [5, 7], [9, 7], [3, 4], [7, 4], [11, 4], [1, 1], [5, 1], [9, 1], [13, 1]];
    SP.forEach(([x, y], i) => {
      const up = !d.pins || d.pins.indexOf(i + 1) >= 0, hit = d.kind !== 'pick' || d.hit.indexOf(i + 1) >= 0;
      c.fillStyle = !up ? '#3a2c66' : hit ? '#fff4d6' : '#ff6fae'; c.fillRect(x, y, 2, 2);
    });
    return cv;
  }

  function openRenovations() {
    const w = UI.win({ title: 'Fix up the alley', icon: 'bolt', size: 'wide', headRight: moneyTag(), body: (el) => {
      const list = UI.h('div', 'px-list');
      for (const u of L.upgradeCatalog()) {
        const own = L.hasUpgrade(u.id);
        const row = UI.h('div', 'px-row' + (own ? ' on' : ''));
        row.appendChild(Icons.el(own ? 'check' : u.icon, 1.5));
        row.appendChild(UI.h('div', 'grow', '<div class="name">' + u.name + '</div><div class="desc">' + u.desc + '</div><div class="perk">' + u.perk + '</div>'));
        const btn = UI.h('button', 'px-btn small' + (own ? ' ghost' : ''), own ? 'Done' : '$' + u.price);
        if (own || L.money < u.price) btn.disabled = true;
        btn.addEventListener('click', () => {
          if (!L.buyUpgrade(u.id).ok) { sfx('error'); return; }
          sfx('buy'); w.close(true); refresh();
          const s = stations.find((x) => x.id === (u.id === 'cabinets' ? 'mac' : u.id === 'jukebox' ? 'rosa' : 'lanes'));
          if (s && u.id !== 'sign' && u.id !== 'wax' && u.id !== 'disco') player.target = null;
          S.upgradeScene(u.id, () => UI.toast(Icons.html('check', 0.84) + ' ' + u.name + ' - ' + u.perk, 3200));
        });
        row.appendChild(btn); list.appendChild(row);
      }
      el.appendChild(list);
      el.appendChild(UI.h('div', 'px-dim center', '<br>Every renovation brings more people through the door.'));
    } });
  }

  function openLeague() {
    const rows = L.standings().map((t, i) => '<tr class="' + (t.name === L.player ? 'me' : '') + '"><td>' + (i + 1) + '</td><td>' + t.name + '</td><td class="n">' + t.w + '-' + t.l + '</td><td class="n">' + t.pf + '</td></tr>').join('');
    const res = L.results, sched = L.schedule;
    let weeks = '';
    for (let i = 0; i < sched.length; i++) {
      const r = res.find((x) => x.week === i + 1);
      const next = !L.done && i + 1 === L.week;
      weeks += '<div class="res' + (next ? ' next' : '') + '"><span class="wk">WK' + (i + 1) + '</span><span class="grow" style="flex:1">' + sched[i] + '</span>' +
        (r ? '<span class="' + (r.win ? 'w' : 'l') + '">' + (r.win ? 'W' : 'L') + ' ' + r.you + '-' + r.oppScore + '</span>' : next ? '<span class="px-gold">beat ' + L.beginNight().oppScore + '</span>' : '<span class="px-dim">-</span>') + '</div>';
    }
    if (!L.done) {
      const n = L.beginNight(), line = (a, b) => '<div class="res"><span class="grow" style="flex:1">' + a + '</span><span class="px-teal">' + b + '</span></div>';
      weeks += line('Lanes this week', (L.OIL[n.oil] || L.OIL.house).name);
      n.goals.forEach((g) => { const b = L.betInfo(g); weeks += line(b.text, '+$' + b.pay); });
    }
    const btns = L.done ? [{ label: 'Start season ' + (L.season + 1), icon: 'trophy', onClick: newSeason }] : [];
    const ladder = L.divs.map((d) => '<div class="res' + (d.here ? ' here' : '') + '"><span class="grow" style="flex:1">' + d.name + (d.here ? '' : ' <span class="px-dim">' + d.night + 's</span>') + '</span><span class="' + (d.here ? 'px-gold' : 'px-dim') + '">' + (d.here ? 'YOU ARE HERE' : d.n < L.div ? 'cleared' : 'win a title') + '</span></div>').reverse().join('');
    UI.win({ title: L.divName, icon: 'trophy', size: 'wide', buttons: btns, body:
      '<div class="two"><div><div class="sect">STANDINGS - SEASON ' + L.season + '</div><table class="px-table"><tr><th>#</th><th>TEAM</th><th class="n">W-L</th><th class="n">PINS</th></tr>' + rows + '</table></div>' +
      '<div><div class="sect">YOUR SEASON</div>' + weeks +
      '<div class="res"><span class="grow" style="flex:1">Best game</span><span class="px-gold">' + (L.best || '-') + '</span></div>' +
      '<div class="res"><span class="grow" style="flex:1">Titles</span><span class="px-gold">' + L.titles + '</span></div>' +
      '<div class="sect j-gap">THE LADDER</div>' + ladder + '<p class="px-dim">Win the title to move up. Finish in the bottom two and you drop back. A win here pays $' + L.winPay() + '.</p></div></div>' });
  }

  function seasonOver() {
    const champ = L.rank() === 1, me = L.standings().find((t) => t.name === L.player);
    const nd = L.nextDiv(L.rank()), nn = L.divs[nd].name;
    const fate = nd > L.div ? 'You are moving up to the ' + nn + '. Tougher bowlers, bigger money.' : nd < L.div ? 'Bottom two. You drop back to the ' + nn + ' next season.' : champ ? 'You stay on top of the ' + nn + '. Defend it.' : 'You stay in the ' + nn + '. Win the title to move up.';
    sfx(champ ? 'fanfare' : 'lose');
    UI.win({ title: 'Season ' + L.season + ' complete', icon: 'trophy', size: 'narrow', closable: true, body:
      '<div class="big-line">' + (champ ? 'LEAGUE<br>CHAMPIONS!' : 'FINISHED #' + L.rank()) + '</div>' +
      '<div class="res"><span style="flex:1">Record</span><span class="px-gold">' + me.w + '-' + me.l + '</span></div>' +
      '<div class="res"><span style="flex:1">Best game</span><span class="px-gold">' + (L.best || '-') + '</span></div>' +
      '<div class="res"><span style="flex:1">Cash</span><span class="px-gold">$' + L.money + '</span></div>' +
      '<p class="center px-dim">' + (champ ? 'The cup is on the shelf, and the $' + L.titlePurse + ' league purse is yours.' : 'Your cash, balls and renovations carry over.') + '<br>' + fate + '</p>',
      buttons: [{ label: 'Start season ' + (L.season + 1), icon: 'trophy', onClick: newSeason }, { label: 'Stay a while', cls: 'ghost' }] });
  }
  function newSeason() {
    L.startSeason(); S.newSeason(); sfx('good');
    const mv = L.takeMoved();
    refresh(mv === 'up' ? 'Promoted! Welcome to the ' + L.divName + '. A win here pays $' + L.winPay() + '.' : mv === 'down' ? 'Back in the ' + L.divName + '. Win it and go straight back up.' : 'Season ' + L.season + ' of the ' + L.divName + ', week 1. Here we go.');
    storyBeat();
  }

  function openMenu() {
    if (UI.busy()) return;
    const A = window.GameAudio;
    UI.win({ title: 'Menu', icon: 'gear', size: 'narrow', body: (el, api) => {
      const tog = (label, on, fn) => {
        const r = UI.h('div', 'opt-row', '<span>' + label + '</span>');
        const b = UI.h('button', 'px-btn small ' + (on ? 'teal' : 'ghost'), on ? 'On' : 'Off');
        b.addEventListener('click', () => { fn(!on); sfx('tick'); api.refresh(); });
        r.appendChild(b); el.appendChild(r);
      };
      if (A) { tog('Sound effects', A.sfx, (v) => A.setSfx(v)); tog('Music', A.music, (v) => A.setMusic(v)); }
      // how you bowl: flick the ball with your thumb (the default), or set sliders and press Throw
      // how you bowl: flick (the default), swing (pull back, push when the needle is right), or sliders and a Throw button
      const TM = ['flick', 'swing', 'sliders'], TN = { flick: 'Flick', swing: 'Swing', sliders: 'Sliders' };
      let tm = 'flick'; try { tm = localStorage.getItem('pk_throw') || 'flick'; } catch (e) { /* private mode */ }
      if (TM.indexOf(tm) < 0) tm = 'flick';
      const tr = UI.h('div', 'opt-row', '<span>Bowling throw</span>');
      const tb = UI.h('button', 'px-btn small teal', TN[tm]);
      tb.addEventListener('click', () => { try { localStorage.setItem('pk_throw', TM[(TM.indexOf(tm) + 1) % TM.length]); } catch (e) { /* private mode */ } sfx('tick'); api.refresh(); });
      tr.appendChild(tb); el.appendChild(tr);
      const link = (label, icon, fn, cls) => { const b = UI.h('button', 'px-btn ' + (cls || 'ghost')); b.style.width = '100%'; b.style.margin = 'calc(var(--u) * 2) 0'; b.appendChild(Icons.el(icon, 0.84)); b.appendChild(UI.h('span', null, label)); b.addEventListener('click', () => { sfx('select'); api.close(true); fn(); }); el.appendChild(b); };
      if (mode === 'play') link('Journal', 'book', () => Journal.open());
      link('How to play', 'chat', openHelp);
      link('Credits', 'star', openCredits);
      if (mode === 'play') link('Title screen', 'door', showTitle);
      link('Erase save', 'x', () => UI.confirm('Erase save?', 'This wipes your season, cash, balls and renovations.<br><b>It cannot be undone.</b>', 'Erase', 'Keep', () => { L.resetAll(); S.reset(); sessionStorage.clear(); location.reload(); }), 'red');
    } });
  }
  function openHelp() {
    UI.win({ title: 'How to play', icon: 'chat', body: '<div class="help">' +
      '<p><b>Walk</b> with <span class="k">A</span> <span class="k">D</span> or the arrow keys, or tap where you want to go. Press <span class="k">E</span> or tap a person to talk.</p>' +
      '<p><b>Each week</b> you get two free shifts. Spend them at Rosa\'s pizza counter or Mac\'s repair bench for cash, then bowl <b>league night</b> at the lanes.</p>' +
      '<p><b>Bowling:</b> drag the ball sideways to line up, pull it back, then flick forward. A faster flick is a harder throw, the ball goes the way you flick, and curling your thumb hooks it. A smooth flick runs true and a shaky one drifts. Aim for the <b>pocket</b>, just beside the head pin; hitting it dead centre leaves pins standing. If you would rather set sliders and press Throw, change <b>Bowling throw</b> in the menu. <b>Swing</b> is there too: pull back and hold while a needle swings, and push when it is where you want the hook. Beat the other team\'s score to win the night. Side bets pay extra, win or lose.</p>' +
      '<p><b>Quests</b> count what you do <b>after</b> you are asked. One game or shift pays off one step.</p>' +
      '<p><b>Lanes change</b> from week to week. Dry boards hook more, fresh oil hooks less. A practice game shows you how they play.</p>' +
      '<p><b>Cash</b> buys better balls from Sal and renovations from Gus, and pays down the bank note. Every renovation changes the alley and comes with a perk.</p>' +
      '<p><b>People</b> with a <b>!</b> over their head have something for you. Your <b>journal</b> (<span class="k">J</span> or the book button) tracks the story, quests and everything you have collected.</p>' +
      '<p><b>Finish first</b> after six weeks to win the league. Then do it again against tougher teams.</p></div>' });
  }
  function openCredits() {
    UI.win({ title: 'Credits', icon: 'star', size: 'narrow', body: '<div class="credits">' +
      '<h4>PIN KINGS</h4>Design, code, art, sound and music made for this game. Every sprite, portrait and room is drawn in code at start-up; no image files.' +
      '<h4>FONTS</h4>Pixelify Sans by Stefie Justprince<br>Press Start 2P by CodeMan38<br><span class="px-dim">SIL Open Font License 1.1</span>' +
      '<h4>ENGINES</h4>three.js (MIT)<br>cannon.js (MIT)</div>' });
  }

  // ------------------------------------------------------------ title
  function drawLogo() {
    const c = $('logo'); c.width = 232; c.height = 62;
    const g = c.getContext('2d'), str = 'PIN KINGS', sc = 4;
    const w = PX.textW(str, 5, sc), x = Math.round((232 - w) / 2), y = 12;
    for (let k = 3; k <= 6; k++) PX.text(g, str, x, y + k, '#571426', 5, sc);
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) if (dx || dy) PX.text(g, str, x + dx, y + dy, '#170f2b', 5, sc);
    const t = document.createElement('canvas'); t.width = 232; t.height = 62;
    const tg = t.getContext('2d');
    PX.text(tg, str, x, y, '#ffffff', 5, sc);
    tg.globalCompositeOperation = 'source-atop';
    ['#fffbe0', '#fff2a6', '#ffd13d', '#ffd13d', '#f9b53c', '#f49a44', '#e8763a'].forEach((col, i) => { tg.fillStyle = col; tg.fillRect(0, y + i * 4, 232, 4); });
    g.drawImage(t, 0, 0);
    // crown over the K
    const kx = x + PX.textW('PIN ', 5, sc) + sc + 4;
    g.fillStyle = '#170f2b'; g.fillRect(kx - 1, 1, 16, 10);
    g.fillStyle = '#ffd13d'; g.fillRect(kx, 6, 14, 4);
    for (const px of [0, 6, 12]) { g.fillRect(kx + px, 3, 2, 3); }
    g.fillStyle = '#fff2a6'; g.fillRect(kx, 6, 14, 1);
    g.fillStyle = '#d1383e'; g.fillRect(kx + 6, 7, 2, 2); g.fillStyle = '#3ddfcd'; g.fillRect(kx + 2, 7, 1, 2); g.fillRect(kx + 11, 7, 1, 2);
    const sub = 'STRIKE VALLEY LANES', sw = PX.textW(sub, 5, 1);
    PX.textC(g, sub, 116, 51, '#170f2b', 5, 1); PX.textC(g, sub, 116, 50, '#ff7ab6', 5, 1);
    g.fillStyle = '#ff7ab6'; g.fillRect(116 - sw / 2 - 30, 53, 24, 1); g.fillRect(116 + sw / 2 + 6, 53, 24, 1);
  }
  function showTitle() {
    mode = 'title'; near = null; paintAct();
    $('hud').classList.add('hidden'); $('pad').classList.add('hidden'); $('turn-hint').classList.add('hidden');
    $('title').classList.remove('hidden');
    $('btn-continue').classList.toggle('hidden', !S.introSeen);
    $('btn-new').classList.toggle('ghost', S.introSeen);
    $('title-foot').textContent = S.introSeen ? 'Season ' + L.season + (L.done ? ' complete' : ', week ' + L.week) + '   $' + L.money : 'Your progress saves on this device';
  }
  function startPlay() {
    sessionStorage.setItem('pk_play', '1');
    if (window.GameAudio) { GameAudio.resume(); GameAudio.startMusic(); }
    $('title').classList.add('hidden');
    enterPlay();
  }
  function enterPlay() {
    mode = 'play';
    $('hud').classList.remove('hidden'); $('pad').classList.remove('hidden'); $('turn-hint').classList.remove('hidden');
    setTimeout(() => $('turn-hint').classList.add('hidden'), 9000);
    const from = sessionStorage.getItem('pk_from'); sessionStorage.removeItem('pk_from');
    player.x = ({ lanes: 470, rosa: 744, mac: 934, vale: 186, sal: SPOTS.sal - 20 })[from] || 104;
    player.dir = 1; player.target = null; player.still = 9;
    cam = clamp(player.x - st.W / 2, 0, Math.max(0, WW - st.W));
    buildWorld(); hud();
    storyBeat(true);
    // back from a drill: straight to the list again, unless the story has something to say first
    const reopen = sessionStorage.getItem('pk_open'); sessionStorage.removeItem('pk_open');
    if (reopen === 'clinic') setTimeout(() => { if (!UI.busy() && !UI.windows) openClinic(); }, 350);
  }

  // ------------------------------------------------------------ input
  function bind() {
    const KM = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
    window.addEventListener('keydown', (e) => {
      if (KM[e.key]) { keys[KM[e.key]] = true; e.preventDefault(); return; }
      if (mode !== 'play' || UI.busy()) return;
      if (e.key === 'e' || e.key === 'E' || e.key === 'Enter' || e.key === ' ') { interact(); e.preventDefault(); }
      else if (e.key === 'j' || e.key === 'J') { sfx('tick'); Journal.open(); }
      else if (e.key === 'Escape' || e.key === 'm') openMenu();
    });
    window.addEventListener('keyup', (e) => { if (KM[e.key]) keys[KM[e.key]] = false; });
    window.addEventListener('blur', () => { keys.left = keys.right = false; });

    cv.addEventListener('pointerdown', (e) => {
      if (mode !== 'play' || UI.busy()) return;
      if (window.GameAudio) GameAudio.resume();
      const ox = st.W > WW ? Math.floor((st.W - WW) / 2) : -Math.round(cam);
      const wx = e.clientX / st.u - ox, wy = e.clientY / st.u - oy;
      let hit = null;
      for (const s of stations) { const h = s.hit; if (wx >= h[0] && wx <= h[0] + h[2] && wy >= h[1] && wy <= h[1] + h[3] && (!hit || s.r < hit.r)) hit = s; }
      if (hit) {
        const tx = hit.id === 'lanes' ? clamp(wx, hit.x - hit.r + 12, hit.x + hit.r - 12) : hit.x;
        if (Math.abs(tx - player.x) < 3 && near === hit) { interact(hit); return; }
        player.target = tx; player.then = () => { near = hit; paintAct(); interact(hit); };
      } else { player.target = clamp(wx, SPOTS.bounds[0] + 14, SPOTS.bounds[1] - 12); player.then = null; }
    });
    const hold = (id, k) => {
      const b = $(id);
      const on = (e) => { keys[k] = true; b.classList.add('down'); e.preventDefault(); };
      const off = () => { keys[k] = false; b.classList.remove('down'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    hold('pad-l', 'left'); hold('pad-r', 'right');
    $('act').addEventListener('click', () => interact());
    $('btn-menu').appendChild(Icons.el('gear', 1));
    $('btn-menu').addEventListener('click', () => { sfx('tick'); openMenu(); });
    $('btn-journal').appendChild(Icons.el('book', 1));
    $('btn-journal').addEventListener('click', () => { if (UI.busy()) return; sfx('tick'); Journal.open(); });
    $('btn-continue').addEventListener('click', () => { sfx('select'); startPlay(); });
    $('btn-new').addEventListener('click', () => {
      const fresh = () => { L.resetAll(); S.reset(); sessionStorage.removeItem('pk_from'); sfx('select'); startPlay(); };
      if (S.introSeen) UI.confirm('New game?', 'This erases your current save and starts over at week 1.', 'Start over', 'Cancel', fresh);
      else fresh();
    });
    $('btn-title-opt').addEventListener('click', () => { sfx('tick'); openMenu(); });
  }

  // ------------------------------------------------------------ boot
  function boot() {
    S.init();
    player.sprite = Chars.build('you');
    st = PX.stage(cv, (s) => {
      st = s;
      const extra = s.H - WH;
      oy = extra <= 0 ? extra : extra < 70 ? extra : Math.floor(extra * 0.42);
      ctx.imageSmoothingEnabled = false;
    }, 220, (dw, dh) => (dh > dw ? 200 : 300));
    buildWorld();
    drawLogo(); bind();
    UI.fadeIn();
    if (sessionStorage.getItem('pk_play') === '1' && S.introSeen) enterPlay(); else showTitle();

    let last = performance.now();
    const loop = (ts) => {
      const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
      update(dt); render();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    window.__pk = { player, get near() { return near; }, interact, get mode() { return mode; } };   // for automated checks
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
