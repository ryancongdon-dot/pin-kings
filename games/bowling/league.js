// league.js — the season model, shared by the alley hub (index.html) and the
// bowling game (lanes.html). Plain global `League` (also on window).
//
// A season = play each of 6 rival teams once. Each league night you bowl a full
// game; beat your opponent's score to win the night. The other teams' results
// are simulated so the standings board feels alive. Top of the table at season
// end = league champions. Winning earns money for the pro shop and renovations.
//
// Between league nights you get two free shifts a week (pizza counter, repair
// bay). Money goes into better balls and into fixing up the alley — every
// renovation shows up in the room and comes with a perk. Money, balls and
// renovations carry over from season to season; the rivals get tougher.
const League = (() => {
  'use strict';
  const KEY = 'pinkings_save_v2';
  const PLAYER = 'Pin Kings';
  const OPPONENTS = ['Gutter Rats', 'Split Happens', 'Lane Wolves', 'Alley Cats', 'Strike Force', 'Pin Pals'];
  const WEEKS = OPPONENTS.length;

  // Pro Shop catalog. weight(lb) drives pin carry (mass); hook scales the curve.
  const BALLS = [
    { id: 'house',  name: 'House Ball',      weight: 12, hook: 1.00, price: 0,   color: 0x1b9be0, desc: 'The free rental. Middle-weight, dependable.' },
    { id: 'rookie', name: 'Rookie 8',        weight: 8,  hook: 0.90, price: 70,  color: 0x39d98a, desc: 'Light & easy to throw — but light on pin carry.' },
    { id: 'pro14',  name: 'Pro Line 14',     weight: 14, hook: 1.10, price: 190, color: 0xff7d4d, desc: 'League standard: heavier hit, a touch more hook.' },
    { id: 'hammer', name: 'The Hammer 16',   weight: 16, hook: 0.95, price: 360, color: 0xb84dff, desc: 'Max weight, max carry — but tough to curve.' },
    { id: 'hook',   name: 'Hook Monster 15', weight: 15, hook: 1.50, price: 470, color: 0xffd23f, desc: 'Reactive shell: huge hook & heavy hit. Wild.' },
  ];
  function ballById(id) { return BALLS.find((b) => b.id === id) || BALLS[0]; }

  // Renovations Gus sells at the front desk. Each one changes the room.
  const UPGRADES = [
    { id: 'sign',     name: 'Fix the Neon Sign',   price: 120, icon: 'bolt',   desc: 'The big STRIKE VALLEY sign lights up again.', perk: 'More regulars come in off the street.' },
    { id: 'cabinets', name: 'Revive the Pong Cab', price: 150, icon: 'wrench', desc: 'Parts for the dead cabinet in the arcade.',   perk: 'Repair shifts pay 25% more.' },
    { id: 'wax',      name: 'Wax the Lanes',       price: 200, icon: 'star',   desc: 'A mirror shine on all eight lanes.',          perk: 'League wins pay $20 more.' },
    { id: 'jukebox',  name: 'Vintage Jukebox',     price: 260, icon: 'note',   desc: 'A restored jukebox by the pizza counter.',    perk: 'Pizza shifts pay 40% more.' },
    { id: 'disco',    name: 'Cosmic Bowling Kit',  price: 400, icon: 'ball',   desc: 'Mirror ball and party lights over the lanes.', perk: 'League wins pay $30 more.' },
  ];
  const SHIFTS_PER_WEEK = 2;
  const FRIEND_AT = 3;           // shifts worked before Rosa / Mac share their trick

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ri = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function fresh() {
    return {
      player: PLAYER,
      week: 1,
      money: 0,
      best: 0,
      schedule: shuffle(OPPONENTS.slice()),
      results: [],                                   // {week, you, opp, oppScore, win}
      standings: [PLAYER, ...OPPONENTS].map((name) => ({ name, w: 0, l: 0, pf: 0 })),
      activeNight: null,                             // {week, opp, oppScore}
      done: false,
      owned: ['house'],                              // Pro Shop: ball ids owned
      equipped: 'house',                             // ...and the one in hand
      season: 1,
      shifts: SHIFTS_PER_WEEK,                       // free shifts left this week
      upgrades: {},                                  // renovation id -> true
      jobs: { pizza: 0, repair: 0 },                 // shifts worked, all time
      titles: 0,
      wins: 0,
    };
  }
  function migrate(s) {                              // older saves gain the new fields
    if (!s.owned) { s.owned = ['house']; s.equipped = 'house'; }
    if (!s.season) s.season = 1;
    if (s.shifts == null) s.shifts = SHIFTS_PER_WEEK;
    if (!s.upgrades) s.upgrades = {};
    if (!s.jobs) s.jobs = { pizza: 0, repair: 0 };
    if (s.titles == null) s.titles = 0;
    if (s.wins == null) s.wins = (s.results || []).filter((r) => r.win).length;
    return s;
  }

  let save = null;
  function load() {
    if (save) return save;
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.schedule) save = s; } catch (e) { /* ignore */ }
    if (!save) save = fresh();
    migrate(save);
    return save;
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } }
  // a new season keeps everything you've built; only the table resets
  function startSeason() {
    const old = load(), s = fresh();
    for (const k of ['money', 'best', 'owned', 'equipped', 'upgrades', 'jobs', 'titles', 'wins']) s[k] = old[k];
    s.season = (old.season || 1) + (old.done ? 1 : 0);
    save = s; persist(); return save;
  }
  function resetAll() { save = fresh(); persist(); return save; }

  function find(name) { return load().standings.find((t) => t.name === name); }
  function standings() {
    return load().standings.slice().sort((a, b) => b.w - a.w || b.pf - a.pf || a.name.localeCompare(b.name));
  }
  function rank() { return standings().findIndex((t) => t.name === load().player) + 1; }

  function currentOpp() { const s = load(); return s.done ? null : s.schedule[s.week - 1]; }
  function oppTarget(week) {
    const avg = lerp(125, 165, (week - 1) / Math.max(1, WEEKS - 1));   // tougher later
    const vet = Math.min(4, (load().season || 1) - 1) * 12;            // ...and every season
    return clamp(Math.round(avg + vet + ri(-22, 22)), 90, 255);
  }

  // ---- simulate a full opponent game (10 frames of real rolls) ----
  function scoreGame(frames) {
    const flat = [];
    frames.forEach((rolls, idx) => rolls.forEach((r) => flat.push({ r, idx })));
    let running = 0;
    const cum = [];
    for (let i = 0; i < 10; i++) {
      const start = flat.findIndex((x) => x.idx === i);
      const r0 = start >= 0 ? flat[start].r : 0;
      if (i < 9) {
        if (r0 === 10) running += 10 + (flat[start + 1] ? flat[start + 1].r : 0) + (flat[start + 2] ? flat[start + 2].r : 0);
        else {
          const r1 = flat[start + 1] ? flat[start + 1].r : 0;
          if (r0 + r1 === 10) running += 10 + (flat[start + 2] ? flat[start + 2].r : 0);
          else running += r0 + r1;
        }
      } else running += frames[9].reduce((a, b) => a + b, 0);
      cum.push(running);
    }
    return cum;
  }
  function simFrames(skill) {
    const strikeP = 0.10 + skill * 0.30;
    const spareP = 0.28 + skill * 0.25;
    const frames = [];
    const firstRoll = () => (Math.random() < strikeP ? 10 : ri(3, 9));
    const secondRoll = (first) => (Math.random() < spareP ? 10 - first : ri(0, Math.max(0, 9 - first)));
    for (let f = 0; f < 9; f++) {
      const a = firstRoll();
      frames.push(a === 10 ? [10] : [a, secondRoll(a)]);
    }
    const tenth = [];
    let a = firstRoll(); tenth.push(a);
    if (a === 10) { const b = firstRoll(); tenth.push(b); tenth.push(b === 10 ? firstRoll() : secondRoll(b)); }
    else { const b = secondRoll(a); tenth.push(b); if (a + b === 10) tenth.push(firstRoll()); }
    frames.push(tenth);
    return frames;
  }
  // pick the simulated game closest to the week's target, so difficulty ramps
  function simOpponentGame(week) {
    const target = oppTarget(week);
    const skill = clamp((week - 1) / Math.max(1, WEEKS - 1) + Math.min(4, (load().season || 1) - 1) * 0.12, 0, 1.6);
    let best = null, bestD = 1e9;
    for (let i = 0; i < 18; i++) {
      const frames = simFrames(skill);
      const cum = scoreGame(frames);
      const d = Math.abs(cum[9] - target);
      if (d < bestD) { bestD = d; best = { frames, cum }; }
    }
    return best;
  }

  // call before launching a league night; locks this week's opponent and
  // pre-simulates their full game so it can be revealed frame-by-frame.
  function beginNight() {
    const s = load();
    if (s.done) return null;
    if (!s.activeNight) {
      const sim = simOpponentGame(s.week);
      s.activeNight = { week: s.week, opp: currentOpp(), oppScore: sim.cum[9], oppFrames: sim.frames, oppCum: sim.cum };
      persist();
    } else if (!s.activeNight.oppCum) {
      // migrate an older locked night (fixed score, no frames)
      const sim = simOpponentGame(s.activeNight.week);
      s.activeNight.oppFrames = sim.frames; s.activeNight.oppCum = sim.cum; s.activeNight.oppScore = sim.cum[9];
      persist();
    }
    return s.activeNight;
  }
  function hasActiveNight() { return !!load().activeNight; }
  function activeNight() { return load().activeNight; }

  // call when a league-night game ends; records the result and advances the season
  function recordNight(playerScore) {
    const s = load();
    const n = s.activeNight;
    if (!n) return null;
    const win = playerScore >= n.oppScore;          // ties go to the player
    const ps = find(s.player), os = find(n.opp);
    ps.pf += playerScore; if (win) ps.w++; else ps.l++;
    os.pf += n.oppScore; if (win) os.l++; else os.w++;
    // simulate the rest of the league this week
    for (const t of s.standings) {
      if (t.name === s.player || t.name === n.opp) continue;
      if (Math.random() < 0.5) t.w++; else t.l++;
      t.pf += ri(120, 185);
    }
    s.results.push({ week: n.week, you: playerScore, opp: n.opp, oppScore: n.oppScore, win });
    const pay = win ? winPay() : 35;     // bowling is the main income
    s.money += pay;
    if (win) s.wins++;
    s.best = Math.max(s.best || 0, playerScore);
    s.activeNight = null;
    s.week++;
    s.shifts = SHIFTS_PER_WEEK;          // a new week, two fresh shifts
    if (s.week > WEEKS) { s.done = true; if (rank() === 1) s.titles++; }
    persist();
    return { win, you: playerScore, oppScore: n.oppScore, opp: n.opp, done: s.done, rank: rank(), money: s.money, pay };
  }

  // ---- the week: shifts, renovations, perks ----
  function hasUpgrade(id) { return !!load().upgrades[id]; }
  function buyUpgrade(id) {
    const s = load(), u = UPGRADES.find((x) => x.id === id);
    if (!u || s.upgrades[id]) return { ok: false, reason: 'owned' };
    if (s.money < u.price) return { ok: false, reason: 'money' };
    s.money -= u.price; s.upgrades[id] = true; persist();
    return { ok: true };
  }
  function buzz() { return Object.keys(load().upgrades).length; }
  function winPay() { return 80 + (hasUpgrade('wax') ? 20 : 0) + (hasUpgrade('disco') ? 30 : 0); }
  function friend(kind) { return (load().jobs[kind] || 0) >= FRIEND_AT; }
  function pizzaMult() { return 1 + (hasUpgrade('jukebox') ? 0.4 : 0) + (friend('pizza') ? 0.3 : 0); }
  function repairMult() { return 1 + (hasUpgrade('cabinets') ? 0.25 : 0) + (friend('repair') ? 0.3 : 0); }
  // call when a side job ends; returns false when you were off the clock
  function useShift(kind) {
    const s = load();
    if (s.shifts <= 0) return false;
    s.shifts--; s.jobs[kind] = (s.jobs[kind] || 0) + 1; persist();
    return true;
  }
  function skipShift() { const s = load(); if (s.shifts > 0) { s.shifts--; persist(); } }

  function addMoney(n) { load().money += n; persist(); }

  // ---- Pro Shop ----
  function ballCatalog() { return BALLS.slice(); }
  // Sal knocks 10% off once you've bought two balls from her
  function loyal() { return load().owned.length >= 3; }
  function ballPrice(b) { return loyal() ? Math.round(b.price * 0.9 / 5) * 5 : b.price; }
  function owned() { return load().owned.slice(); }
  function isOwned(id) { return load().owned.indexOf(id) >= 0; }
  function equippedId() { return load().equipped; }
  function equippedBall() { return ballById(load().equipped); }
  function buyBall(id) {
    const s = load(); const b = ballById(id);
    if (isOwned(id)) return { ok: false, reason: 'owned' };
    if (s.money < ballPrice(b)) return { ok: false, reason: 'money' };
    s.money -= ballPrice(b); s.owned.push(id); s.equipped = id; persist();
    return { ok: true };
  }
  function equipBall(id) { const s = load(); if (isOwned(id)) { s.equipped = id; persist(); return true; } return false; }

  return {
    load, startSeason, resetAll, standings, rank, currentOpp, beginNight, hasActiveNight, activeNight, recordNight, addMoney,
    ballCatalog, owned, isOwned, equippedId, equippedBall, buyBall, equipBall, ballPrice, loyal,
    upgradeCatalog: () => UPGRADES.slice(), hasUpgrade, buyUpgrade, buzz, winPay, friend, pizzaMult, repairMult, useShift, skipShift,
    get upgrades() { return Object.assign({}, load().upgrades); },
    get shifts() { return load().done ? 0 : load().shifts; },
    get shiftsPerWeek() { return SHIFTS_PER_WEEK; },
    get slot() { const s = load(); return s.done ? 2 : Math.max(0, Math.min(2, SHIFTS_PER_WEEK - s.shifts)); },
    get season() { return load().season; },
    get titles() { return load().titles; },
    get wins() { return load().wins; },
    get jobs() { return Object.assign({}, load().jobs); },
    get results() { return load().results.slice(); },
    get schedule() { return load().schedule.slice(); },
    get friendAt() { return FRIEND_AT; },
    get money() { return load().money; },
    get week() { return load().week; },
    get weeks() { return WEEKS; },
    get done() { return load().done; },
    get player() { return load().player; },
    get best() { return load().best; },
    get lastResult() { const r = load().results; return r.length ? r[r.length - 1] : null; },
  };
})();
if (typeof window !== 'undefined') window.League = League;
