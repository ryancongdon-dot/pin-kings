// achievements.js — awards for things you have done at Strike Valley. Plain global `Ach`.
//
// Nothing else in the game has to call this. Every award is worked out from what
// is already in the save (league.js) and the story flags (story.js), so the list
// is checked when a page opens and every couple of seconds after that.
//
// In a browser the awards live in localStorage and show in the journal. Inside
// the iPhone app the same awards are also sent to Game Center through the
// native GameCenter plugin (pinkings-ios/ios/App/App/GameCenterPlugin.swift).
//
// The Game Center ID of an award is PREFIX + id. The same list is read by
// pinkings-ios/gamecenter/, which draws the badge pictures and sets the awards
// up in App Store Connect. Once an award is live on the App Store, do not change
// its id or its points: Apple does not allow it.
const Ach = (() => {
  'use strict';
  const KEY = 'pinkings_ach_v1';
  const PREFIX = 'com.rhinoforge.pinkings.';
  const SAVE_KEY = 'pinkings_save_v2', STORY_KEY = 'pinkings_story_v2';
  const QUEST_STEPS = { gus: 3, rosa: 3, mac: 4, sal: 3, june: 3 };
  const TEAMS = 6;

  // id, name, what to do, what you did, points (Game Center allows 1000 in all;
  // this list uses 900), icon from px/icons.js, goal and how far along you are.
  // `secret` awards stay hidden until earned. `needs` names a part of the game
  // (a League function) that has to exist before the award is shown.
  const A = (group, id, name, todo, did, pts, icon, goal, val, secret, needs) => ({ group, id, name, todo, did, pts, icon, goal, val, secret: !!secret, needs: needs || '' });
  const LIST = [
    A('Bowling', 'first_strike', 'First Strike', 'Finish a game with a strike on the sheet.', 'You bowled a strike.', 5, 'pin', 1, (c) => c.st.strikes),
    A('Bowling', 'turkey', 'Turkey', 'Bowl three strikes in a row.', 'You bowled three strikes in a row.', 10, 'flame', 3, (c) => c.st.maxStreak),
    A('Bowling', 'six_pack', 'Six Pack', 'Bowl six strikes in a row.', 'You bowled six strikes in a row.', 20, 'flame', 6, (c) => c.st.maxStreak),
    A('Bowling', 'break_150', 'One Fifty', 'Score 150 or better in a game.', 'You scored 150 or better.', 10, 'target', 150, (c) => c.st.high),
    A('Bowling', 'break_200', 'Two Hundred Club', 'Score 200 or better in a game.', 'You scored 200 or better.', 20, 'target', 200, (c) => c.st.high),
    A('Bowling', 'break_250', 'Lights Out', 'Score 250 or better in a game.', 'You scored 250 or better.', 30, 'bolt', 250, (c) => c.st.high),
    A('Bowling', 'perfect_game', 'Perfect Game', 'Bowl a 300.', 'Twelve strikes. Three hundred.', 80, 'star', 300, (c) => c.st.high),
    A('Bowling', 'strikes_100', 'Hundred Strikes', 'Bowl 100 strikes.', 'You have bowled 100 strikes.', 20, 'ball', 100, (c) => c.st.strikes),
    A('Bowling', 'strikes_500', 'Strike Factory', 'Bowl 500 strikes.', 'You have bowled 500 strikes.', 30, 'ball', 500, (c) => c.st.strikes),
    A('Bowling', 'spares_100', 'Spare Change', 'Pick up 100 spares.', 'You have picked up 100 spares.', 20, 'check', 100, (c) => c.st.spares),
    A('Bowling', 'games_50', 'Lane Regular', 'Bowl 50 games.', 'You have bowled 50 games.', 20, 'shoe', 50, (c) => c.st.games),

    A('League', 'first_win', 'Winning Night', 'Win a league night.', 'You won a league night.', 5, 'trophy', 1, (c) => c.s.wins),
    A('League', 'wins_25', 'League Veteran', 'Win 25 league nights.', 'You have won 25 league nights.', 30, 'cal', 25, (c) => c.s.wins),
    A('League', 'clean_sweep', 'Clean Sweep', 'Beat every team in the league at least once.', 'You have beaten every team in the league.', 20, 'check', TEAMS, (c) => c.beaten),
    A('League', 'champions', 'League Champions', 'Win the league title.', 'You won the Strike Valley League.', 30, 'trophy', 1, (c) => c.s.titles),
    A('League', 'dynasty', 'Dynasty', 'Win the league title three times.', 'Three league titles.', 40, 'trophy', 3, (c) => c.s.titles),
    A('League', 'beat_dutch', 'Closing the Closer', 'Beat Dutch Marlowe in a challenge match.', 'You beat Dutch Marlowe.', 30, 'bang', 1, (c) => c.boss),
    A('League', 'dutch_3', 'Dutch Treat', 'Beat Dutch Marlowe three times.', 'You have beaten Dutch Marlowe three times.', 30, 'flame', 3, (c) => c.boss),

    A('Story', 'new_hire', 'New Hire', 'Start work at Strike Valley Lanes.', 'You started work at Strike Valley Lanes.', 5, 'door', 1, (c) => c.ch),
    A('Story', 'note_paid', 'Paid in Full', 'Pay off the bank note.', 'The bank note is paid off.', 40, 'bill', 1, (c) => (c.noteLeft <= 0 ? 1 : 0)),
    A('Story', 'the_deed', 'Two Owners', 'Finish the story.', 'The deed is on the wall.', 40, 'star', 6, (c) => c.ch, true),
    A('Story', 'all_quests', 'Friend of the Alley', 'Finish the quests for Gus, Rosa, Mac, Sal and June.', 'You finished all five quests.', 30, 'heart', 5, (c) => c.quests),
    A('Story', 'front_page', 'Front Page News', 'Earn 7 newspaper clippings.', 'June has written 7 stories about you.', 20, 'paper', 7, (c) => c.count('clip')),

    A('The Alley', 'pies_100', 'Hundred Pies', 'Serve 100 pizzas.', 'You have served 100 pizzas.', 20, 'pizza', 100, (c) => c.st.pies),
    A('The Alley', 'perfect_25', 'Golden Crust', 'Serve 25 perfect pizzas.', 'You have served 25 perfect pizzas.', 20, 'star', 25, (c) => c.st.perfect),
    A('The Alley', 'critic', 'Rave Review', "Bake a perfect pie for June's review.", 'June gave the pizza a rave review.', 15, 'paper', 1, (c) => c.st.critic),
    A('The Alley', 'cabs_50', 'Bench Tech', 'Fix 50 arcade cabinets.', 'You have fixed 50 arcade cabinets.', 20, 'wrench', 50, (c) => c.st.cabs),
    A('The Alley', 'claw_all', 'Claw Master', 'Win all 8 prizes from the claw machine.', 'You won every prize in the claw machine.', 30, 'claw', 8, (c) => c.count('plush')),
    A('The Alley', 'renovator', 'Fixer-Upper', 'Buy 5 renovations for the alley.', 'You have bought 5 renovations.', 30, 'gear', 5, (c) => Object.keys(c.s.upgrades || {}).length),
    A('The Alley', 'collector', 'Ball Collector', 'Own 5 bowling balls.', 'You own 5 bowling balls.', 30, 'bag', 5, (c) => (c.s.owned || []).length),

    A('Career', 'clinic_30', 'Star Pupil', "Earn 30 stars in Sal's clinic.", "You earned 30 stars in Sal's clinic.", 20, 'target', 30, (c) => c.stars, false, 'drillStars'),
    A('Career', 'clinic_120', 'Top of the Class', "Earn all 120 stars in Sal's clinic.", "You earned every star in Sal's clinic.", 40, 'star', 120, (c) => c.stars, false, 'drillStars'),
    A('Career', 'promoted', 'Moving Up', 'Get promoted out of the Rookie League.', 'You were promoted out of the Rookie League.', 10, 'arrow', 1, (c) => c.s.div, false, 'nextDiv'),
    A('Career', 'masters', 'Masters League', 'Reach the Masters League.', 'You reached the Masters League.', 30, 'cal', 4, (c) => c.s.div, false, 'nextDiv'),
    A('Career', 'masters_title', 'King of the Valley', 'Win the Masters League title.', 'You won the Masters League title.', 50, 'trophy', 1, (c) => c.count('trophy:masters'), true, 'nextDiv'),
  ];
  const BY = {}; LIST.forEach((a) => { BY[a.id] = a; });

  // ---------- what the save says ----------
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch (e) { return null; } };
  function context() {
    const L = typeof window !== 'undefined' && window.League;
    const s = (L ? L.load() : read(SAVE_KEY)) || {};
    const story = read(STORY_KEY) || {};
    const items = s.items || [], h2h = s.h2h || {}, q = s.quests || {}, drills = s.drills || {};
    return {
      s, st: s.stats || {}, ch: story.ch || 0, noteLeft: L ? L.noteLeft : 1500 - (s.note || 0), boss: (s.boss && s.boss.wins) || 0,
      stars: L && L.drillStars ? L.drillStars() : Object.keys(drills).reduce((n, k) => n + ((drills[k] && drills[k][0]) || 0), 0),
      beaten: Object.keys(h2h).filter((t) => h2h[t] && h2h[t][1] > 0).length,
      quests: Object.keys(QUEST_STEPS).filter((id) => q[id] >= QUEST_STEPS[id]).length,
      count: (kind) => items.filter((i) => i === kind || i.indexOf(kind + ':') === 0).length,
    };
  }
  // every award with how far along it is: { a, val, pct, got }
  function progress() {
    const c = context(), st = store(), L = window.League || {};
    return LIST.filter((a) => !a.needs || st.got[a.id] || typeof L[a.needs] === 'function').map((a) => {
      const val = Math.max(0, Math.min(a.goal, Number(a.val(c)) || 0));
      const got = !!st.got[a.id];
      return { a, val: got ? a.goal : val, pct: got ? 100 : Math.floor((val / a.goal) * 100), got };
    });
  }

  // ---------- what has been earned (kept apart from the game save) ----------
  let mem = null;
  function store() {
    if (mem) return mem;
    const o = read(KEY);
    mem = o && o.got ? o : { got: {}, sent: {}, player: '', fresh: true };
    if (!mem.sent) mem.sent = {};
    return mem;
  }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* ignore */ } };

  // ---------- Game Center (only inside the iPhone app) ----------
  const cap = typeof window !== 'undefined' && window.Capacitor;
  // Game Center is Apple's. The Android app keeps the awards in the game only.
  const native = !!(cap && cap.isNativePlatform && cap.isNativePlatform() && cap.nativePromise && (!cap.getPlatform || cap.getPlatform() === 'ios'));
  const gc = { signedIn: false, busy: false };
  const call = (method, opts) => (native ? cap.nativePromise('GameCenter', method, opts || {}) : Promise.reject(new Error('no Game Center')));
  // Send whatever Game Center has not heard yet. Awards with a count send their
  // percentage as it grows, so the Game Center page shows a progress ring.
  function sync(list, quiet) {
    if (!native || gc.busy) return;
    gc.busy = true;
    call('status').then((r) => {
      gc.signedIn = !!(r && r.signedIn);
      if (!gc.signedIn) return null;
      const st = store();
      if (st.player !== r.player) { st.player = r.player; st.sent = {}; keep(); }   // a different Game Center account
      const due = list.filter((p) => p.pct > (st.sent[p.a.id] || 0) && (p.pct >= 100 || p.a.goal > 1));
      return due.reduce((chain, p) => chain.then(() => call('report', { id: PREFIX + p.a.id, percent: p.pct, quiet: !!quiet })
        .then(() => { st.sent[p.a.id] = p.pct; keep(); }, () => { /* try again next time */ })), Promise.resolve());
    }).catch(() => { /* not available: the awards still work in the game */ }).then(() => { gc.busy = false; });
  }
  function showGameCenter() {
    call('show').catch(() => { if (window.UI) UI.toast('Sign in to Game Center in the Settings app to see your awards there.', 3200); });
  }

  // ---------- the pop-up ----------
  const CSS = '.ach-pop{position:fixed;z-index:95;left:50%;top:calc(var(--u)*8 + var(--sat,0px));transform:translateX(-50%);display:flex;align-items:center;gap:calc(var(--u)*5);' +
    'padding:calc(var(--u)*4) calc(var(--u)*8);pointer-events:none;max-width:92vw;animation:px-pop .14s steps(3) both;box-shadow:inset 0 0 0 var(--u) var(--gold)}' +
    '.ach-pop small{display:block;color:var(--gold);font-weight:700;letter-spacing:.06em}.ach-pop b{color:var(--cream)}.ach-pop.hidden{display:none}' +
    '.ach-head{display:flex;align-items:center;gap:calc(var(--u)*5);margin:0 0 calc(var(--u)*5)}.ach-head .grow{flex:1}' +
    '.ach-row.locked{opacity:.62}.ach-row .pts{color:var(--gold);font-weight:700;white-space:nowrap}.ach-row .px-bar{margin-right:calc(var(--u)*3)}';
  let popEl = null, popT = null, styled = false;
  const queue = [];
  function style() {
    if (styled || typeof document === 'undefined') return;
    styled = true;
    const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
  }
  function pop(icon, small, big) { queue.push([icon, small, big]); if (!popT) nextPop(); }
  function nextPop() {
    popT = null;
    const p = queue.shift();
    if (!p || !window.UI || !window.Icons) { if (popEl) popEl.classList.add('hidden'); queue.length = 0; return; }
    style();
    if (!popEl) { popEl = UI.h('div', 'ach-pop px-panel hidden'); document.body.appendChild(popEl); }
    popEl.innerHTML = Icons.html(p[0], 1.5) + '<div><small>' + p[1] + '</small><b>' + p[2] + '</b></div>';
    Icons.hydrate(popEl);
    popEl.classList.add('hidden'); void popEl.offsetWidth; popEl.classList.remove('hidden');
    if (window.GameAudio) GameAudio.play('coin');
    popT = setTimeout(nextPop, 2800);
  }

  // ---------- check ----------
  function check() {
    const st = store(), first = !!st.fresh;
    const list = progress(), fresh = [];
    for (const p of list) {
      if (!p.got && p.val >= p.a.goal) { st.got[p.a.id] = Date.now(); p.got = true; p.pct = 100; fresh.push(p.a); }
    }
    if (fresh.length || first) { delete st.fresh; keep(); }
    // An old save can earn a pile at once the first time: say so in one line.
    // Inside the app, Game Center shows its own banner, so the game stays quiet.
    if (fresh.length && !(native && gc.signedIn)) {
      if (first && fresh.length > 1) pop('trophy', 'AWARDS', fresh.length + ' earned so far. See your journal.');
      else fresh.forEach((a) => pop(a.icon, 'AWARD EARNED', a.name));
    }
    sync(list, first);
    return fresh;
  }

  // ---------- the journal page ----------
  function page(el) {
    style();
    const h = UI.h, list = progress();
    const got = list.filter((p) => p.got), pts = got.reduce((n, p) => n + p.a.pts, 0), all = list.reduce((n, p) => n + p.a.pts, 0);
    const head = h('div', 'ach-head');
    head.appendChild(h('div', 'grow', '<b class="px-gold">' + got.length + ' / ' + list.length + '</b> awards earned <span class="px-dim">&nbsp;' + pts + ' of ' + all + ' points</span>'));
    if (native) {
      const b = h('button', 'px-btn small'); b.appendChild(Icons.el('trophy', 0.67)); b.appendChild(h('span', null, 'Game Center'));
      b.addEventListener('click', () => { if (window.GameAudio) GameAudio.play('tick'); showGameCenter(); });
      head.appendChild(b);
    }
    el.appendChild(head);
    let group = '', box = null;
    for (const p of list) {
      const a = p.a;
      if (a.group !== group) { group = a.group; el.appendChild(h('div', 'sect' + (box ? ' j-gap' : ''), group.toUpperCase())); box = h('div', 'px-list'); el.appendChild(box); }
      const veiled = a.secret && !p.got;
      const row = h('div', 'px-row ach-row' + (p.got ? ' on' : ' locked'));
      row.appendChild(Icons.el(p.got ? a.icon : 'lock', 1));
      row.appendChild(h('div', 'grow', '<div class="name">' + (veiled ? '? ? ?' : a.name) + '</div><div class="desc">' + (veiled ? 'A secret. Keep playing.' : p.got ? a.did : a.todo) + '</div>'));
      const right = h('div', 'pts');
      if (!p.got && a.goal > 1 && !veiled) right.innerHTML = '<span class="px-bar gold"><i style="width:' + p.pct + '%"></i></span><span class="px-num px-dim">' + p.val + '/' + a.goal + '</span>';
      else right.innerHTML = (p.got ? Icons.html('check', 0.67) + ' ' : '') + a.pts + ' pts';
      row.appendChild(right);
      box.appendChild(row);
    }
  }
  function open() { return UI.win({ title: 'Awards', icon: 'trophy', size: 'wide', body: (el) => page(el) }); }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const start = () => { check(); setInterval(check, 2000); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else setTimeout(start, 0);
  }
  return { LIST, PREFIX, check, progress, page, open, showGameCenter, get native() { return native; } };
})();
if (typeof window !== 'undefined') window.Ach = Ach;
if (typeof module !== 'undefined') module.exports = Ach;
