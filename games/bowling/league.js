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
    // `steady` scales how far a throw drifts off the drawn line: under 1 is a truer ball.
    { id: 'house',  name: 'House Ball',      weight: 12, hook: 1.00, steady: 1.00, price: 0,    color: 0x1b9be0, desc: 'The free rental. Middle-weight, dependable.' },
    { id: 'rookie', name: 'Rookie 8',        weight: 8,  hook: 0.90, steady: 0.95, price: 90,   color: 0x39d98a, desc: 'Light & easy to throw — but light on pin carry.' },
    { id: 'pro14',  name: 'Pro Line 14',     weight: 14, hook: 1.10, steady: 0.95, price: 350,  color: 0xff7d4d, desc: 'League standard: heavier hit, a touch more hook.' },
    { id: 'hammer', name: 'The Hammer 16',   weight: 16, hook: 0.95, steady: 0.92, price: 800,  color: 0xb84dff, desc: 'Max weight, max carry — but tough to curve.' },
    { id: 'hook',   name: 'Hook Monster 15', weight: 15, hook: 1.50, steady: 1.10, price: 1200, color: 0xffd23f, desc: 'Reactive shell: huge hook & heavy hit. Wild.' },
    { id: 'pearl',  name: 'Tour Pearl 15',   weight: 15, hook: 1.20, steady: 0.82, price: 2000, color: 0x9fe8ff, desc: 'What the touring pros throw. Strong hook that goes where you sent it.' },
    { id: 'widow',  name: 'Night Widow 16',  weight: 16, hook: 1.40, steady: 0.76, price: 3200, color: 0xd1383e, desc: 'Full weight, big hook, very little drift. Sal keeps it behind the counter.' },
    { id: 'crown',  name: 'The Crown 16',    weight: 16, hook: 1.30, steady: 0.66, price: 5000, color: 0xffb400, desc: 'Hand-poured, one of a kind. The truest ball Sal has ever drilled.' },
    { id: 'needle', name: "Sal's Needle", weight: 15, hook: 0.55, steady: 0.85, price: 0, color: 0xf25c8a, gift: true, desc: 'Her spare ball. Heavy, barely hooks, goes where you point it.' },
    { id: 'faithful', name: 'Old Faithful', weight: 16, hook: 1.25, steady: 0.9, price: 0, color: 0xd9f2ea, gift: true, desc: "Sal's ball from the 1991 final. Heavy, and it still finds the pocket." },
  ];
  function ballById(id) { return BALLS.find((b) => b.id === id) || BALLS[0]; }

  // Renovations Gus sells at the front desk. Each one changes the room.
  const UPGRADES = [
    { id: 'sign',     name: 'Fix the Neon Sign',   price: 200, icon: 'bolt',   desc: 'The big STRIKE VALLEY sign lights up again.', perk: 'More regulars come in off the street.' },
    { id: 'cabinets', name: 'Revive the Pong Cab', price: 300, icon: 'wrench', desc: 'Parts for the dead cabinet in the arcade.',   perk: 'Repair shifts pay 25% more.' },
    { id: 'wax',      name: 'Wax the Lanes',       price: 450, icon: 'star',   desc: 'A mirror shine on all eight lanes.',          perk: 'League wins pay $20 more.' },
    { id: 'jukebox',  name: 'Vintage Jukebox',     price: 600, icon: 'note',   desc: 'A restored jukebox by the pizza counter.',    perk: 'Pizza shifts pay 40% more.' },
    { id: 'disco',    name: 'Cosmic Bowling Kit',  price: 1000, icon: 'ball',   desc: 'Mirror ball and party lights over the lanes.', perk: 'League wins pay $30 more.' },
    // the big jobs: no new furniture, but the building earns more for good
    { id: 'prizes',   name: 'Arcade Prize Counter', price: 1200, icon: 'wrench', desc: 'Tickets, a glass case and a queue of kids at the machines.', perk: 'Repair shifts pay 30% more.' },
    { id: 'oven',     name: 'Wood-Fired Oven',      price: 1300, icon: 'note',   desc: "Rosa's nonna had one. Rosa has wanted one for thirty years.", perk: 'Pizza shifts pay 30% more.' },
    { id: 'setters',  name: 'Pinsetter Overhaul',   price: 1500, icon: 'star',   desc: 'New belts and motors behind all eight lanes.',              perk: 'League wins pay $40 more.' },
    { id: 'sponsor',  name: 'League Sponsorship',   price: 2500, icon: 'bolt',   desc: 'A banner over the lanes and a real prize fund.',            perk: 'Side bets pay 50% more and the title purse doubles.' },
  ];
  // The career: the same regulars bowl tougher nights. Win a title to move up a
  // league, finish in the bottom two to drop back. Scores, win pay and the title
  // purse all climb with the league.
  const DIVS = [
    { name: 'Rookie League',  night: 'Tuesday',   blurb: 'Where everybody starts.' },
    { name: 'Classic League', night: 'Wednesday', blurb: 'The regulars bring their own shoes.' },
    { name: 'Scratch League', night: 'Friday',    blurb: 'No handicaps. Averages in the 150s.' },
    { name: 'Money League',   night: 'Saturday',  blurb: 'Every captain here has a 200 on the wall.' },
    { name: 'Masters League', night: 'Sunday',    blurb: 'The best in the valley. Nobody leaves an open frame.' },
  ];
  const TOP = DIVS.length - 1;
  // ---- TUNING: every dollar figure and every rank threshold for the two side jobs ----
  // Change shift pay here and nowhere else. pizza.js and arcade.js read these.
  const PAY = {
    pizza: {
      cut: 0.15,                  // your share of the till
      perfect: 18, ok: 12,        // what a pie rings up, before toppings
      perTop: 2,                  // ...plus this per topping
      wrong: 3, ruined: 6,        // wrong pie; burnt or raw
      tipBase: 1, tipPatience: 1.5, tipComboMax: 2,   // perfect-pie tip: base + up to tipPatience for speed + combo
      tipOk: 1,                   // good-pie tip, at most
      rush: 1.5,                  // pies ring up this much more during a rush
      inspectorPass: 15, inspectorFine: 10, criticRave: 12,
      good: 35,                   // a shift at or over this gets the fanfare
    },
    repair: {
      base: 1, perFault: 1,       // a fixed cabinet pays base + perFault for each fault
      speedMax: 1,                // bonus for a quick fix
      comboMax: 2,                // bonus for a clean streak (1 per two clean cabinets)
      good: 35,
    },
    rankBonus: 0.08,              // each rank above the first adds this much to that job's shift pay
  };
  // Ranks come from work actually done on the clock: pizzas served, cabinets fixed.
  // A higher rank is a harder shift (see `heat` in pizza.js / arcade.js) that pays more.
  const RANKS = {
    pizza:  { unit: 'pizzas',   stat: 'pies', at: [0, 12, 30, 60, 100, 150, 220, 300],
      names: ['Dishwasher', 'Prep Cook', 'Line Cook', 'Oven Hand', 'Pizzaiolo', 'Sous Chef', 'Head Chef', "Nonna's Heir"] },
    repair: { unit: 'cabinets', stat: 'cabs', at: [0, 6, 15, 30, 50, 75, 110, 150],
      names: ['Coin Sweeper', 'Fuse Runner', 'Bench Hand', 'Technician', 'Board Doctor', 'Arcade Wizard', 'Shop Foreman', 'The Machine Whisperer'] },
  };
  function job(kind) {
    const R = RANKS[kind], xp = (load().stats[R.stat] || 0);
    let i = 0; while (i + 1 < R.at.length && xp >= R.at[i + 1]) i++;
    const next = i + 1 < R.at.length ? R.at[i + 1] : null;
    return { kind, rank: i + 1, max: R.at.length, name: R.names[i], nextName: next == null ? '' : R.names[i + 1], xp, from: R.at[i], next, unit: R.unit,
      heat: i, bonus: Math.round(i * PAY.rankBonus * 100) };
  }
  const rankMult = (kind) => 1 + job(kind).heat * PAY.rankBonus;
  const SHIFTS_PER_WEEK = 2;
  const FRIEND_AT = 3;           // shifts worked before Rosa / Mac share their trick
  const NOTE_TOTAL = 1500;       // what Gus owes the bank
  const TITLE_PURSE = 200;       // prize money for winning the league
  const BOSS_CUT = 300;          // what Vale knocks off the note the first time you beat his pro

  // Lane conditions change week to week: the same shot hooks more or less.
  const OIL = {
    house: { name: 'House shot', hook: 1, desc: 'The usual oil. Nothing tricky.' },
    dry:   { name: 'Dry boards', hook: 1.28, desc: 'The oil is worn off. The ball hooks more.' },
    slick: { name: 'Fresh oil',  hook: 0.74, desc: 'Just oiled. The ball hooks less.' },
  };

  // One thing is going on at the alley most weeks. It changes a shift or the match.
  const EVENTS = {
    birthday:  { kind: 'pizza',  who: 'rosa', icon: 'star',   name: 'Birthday party',      pay: 1.25, desc: 'One-topping orders, and they come fast.' },
    datenight: { kind: 'pizza',  who: 'rosa', icon: 'heart',  name: 'Date night',          pay: 1.5,  desc: 'Fancier pies for patient customers.' },
    inspector: { kind: 'pizza',  who: 'rosa', icon: 'bang',   name: 'Surprise inspection', pay: 1,    desc: 'The inspector orders one pie. Bake it perfectly for a bonus.' },
    critic:    { kind: 'pizza',  who: 'june', icon: 'paper',  name: 'Critic at the counter', pay: 1,  desc: 'June is reviewing the pizza. Her pie has to be perfect.' },
    blackout:  { kind: 'repair', who: 'mac',  icon: 'bolt',   name: 'Storm damage',        pay: 1.3,  desc: 'Blown fuses in every machine.' },
    tourney:   { kind: 'repair', who: 'mac',  icon: 'trophy', name: 'Tournament prep',     pay: 1.5,  desc: 'A shorter shift and tougher machines, for better pay.' },
    finals:    { kind: 'bowl',   who: 'gus',  icon: 'trophy', name: 'Finals night',        mult: 2,   desc: 'Last night of the season. The win bonus is doubled.' },
    crowd:     { kind: 'bowl',   who: 'gus',  icon: 'star',   name: 'Packed house',        bonus: 20, desc: 'Standing room only. Win bonus +$20.' },
    cosmic:    { kind: 'bowl',   who: 'gus',  icon: 'ball',   name: 'Cosmic night',        bonus: 25, desc: 'Lights down, mirror ball up. Win bonus +$25.' },
  };

  // Side bets: a rival's dare and a house goal ride on every league night.
  const BETS = {
    strike3:  { text: 'Strike in the first 3 frames', pay: 15, test: (d) => d.frames.slice(0, 3).some((r) => r[0] === 10) },
    spares3:  { text: 'Pick up 3 spares',             pay: 20, test: (d) => d.spares >= 3 },
    nogutter: { text: 'No gutter balls all night',    pay: 20, test: (d) => d.gutters === 0 },
    double:   { text: 'Two strikes in a row',         pay: 25, test: (d) => d.streak >= 2 },
    nine5:    { text: '9 or more pins in 5 frames',   pay: 20, test: (d) => d.nines >= 5 },
    margin:   { text: 'Win by 20 pins or more',       pay: 20, test: (d, n) => d.total - n.oppScore >= 20 },
    breakN:   { text: 'Break ', pay: 15, test: (d, n, g) => d.total >= g.n },
  };
  const RIVAL_BET = { 'Gutter Rats': 'strike3', 'Split Happens': 'spares3', 'Lane Wolves': 'nogutter', 'Alley Cats': 'double', 'Strike Force': 'nine5', 'Pin Pals': 'margin' };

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
      stats: {},                                     // lifetime counters (strikes, pies, ...)
      note: 0,                                       // paid toward the bank note
      quests: {},                                    // quest id -> steps completed
      qs: {},                                        // quest id -> what you have done since its current step was given
      items: [],                                     // collectibles: 'plush:octo', 'clip:first', 'trophy:pin'
      perks: {},                                     // earned unlocks: basil, special, claw, ...
      h2h: {},                                       // team -> [wins, losses] against you, all time
      boss: { wins: 0, open: false, last: '' },      // Vale's pro: challenge state
      challenge: null,                               // a locked-in challenge match
      div: 0,                                        // which league you bowl in (index into DIVS)
      moved: '',                                     // 'up' / 'down' after the last season, for the hub to announce
      drills: {},                                    // Sal's clinic: drill id -> [stars, best count]
    };
  }
  const KEEP = ['money', 'best', 'owned', 'equipped', 'upgrades', 'jobs', 'titles', 'wins', 'stats', 'note', 'quests', 'qs', 'items', 'perks', 'h2h', 'boss', 'drills'];
  function migrate(s) {                              // older saves gain the new fields
    if (!s.owned) { s.owned = ['house']; s.equipped = 'house'; }
    if (!s.season) s.season = 1;
    if (s.shifts == null) s.shifts = SHIFTS_PER_WEEK;
    if (!s.upgrades) s.upgrades = {};
    if (!s.jobs) s.jobs = { pizza: 0, repair: 0 };
    if (s.titles == null) s.titles = 0;
    if (s.wins == null) s.wins = (s.results || []).filter((r) => r.win).length;
    if (!s.stats) s.stats = {};
    if (s.note == null) s.note = 0;
    if (!s.quests) s.quests = {};
    if (!s.qs) s.qs = {};
    if (!s.items) s.items = [];
    if (!s.perks) s.perks = {};
    if (!s.h2h) s.h2h = {};
    if (!s.boss) s.boss = { wins: 0, open: false, last: '' };
    if (s.challenge === undefined) s.challenge = null;
    if (!s.drills) s.drills = {};
    if (s.div == null) { s.div = Math.min(TOP, s.titles || 0); s.moved = ''; }   // old saves: one league up per title won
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
    for (const k of KEEP) s[k] = old[k];
    s.season = (old.season || 1) + (old.done ? 1 : 0);
    s.div = old.div || 0;
    if (old.done) {                                  // champions go up, the bottom two go down
      const r = rank();
      if (r === 1 && s.div < TOP) { s.div++; s.moved = 'up'; }
      else if (r >= 6 && s.div > 0) { s.div--; s.moved = 'down'; }
    }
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
    // Sized for the Swing throw: a newcomer with the house ball bowls about 130 to 150,
    // a practised hand with a true ball about 165 to 180 (estimated from measured pinfall).
    const avg = lerp(112, 140, (week - 1) / Math.max(1, WEEKS - 1));   // tougher later
    const vet = (load().div || 0) * 8;                                 // ...and in every league up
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
  function simOpponentGame(week, fixed) {
    const target = fixed || oppTarget(week);
    const skill = fixed ? clamp((fixed - 110) / 90, 0.2, 1.9)
      : clamp((week - 1) / Math.max(1, WEEKS - 1) + (load().div || 0) * 0.13, 0, 1.6);
    let best = null, bestD = 1e9;
    for (let i = 0; i < (fixed ? 60 : 18); i++) {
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
      dress(s.activeNight);
      persist();
    } else if (!s.activeNight.oppCum) {
      // migrate an older locked night (fixed score, no frames)
      const sim = simOpponentGame(s.activeNight.week);
      s.activeNight.oppFrames = sim.frames; s.activeNight.oppCum = sim.cum; s.activeNight.oppScore = sim.cum[9];
      persist();
    }
    if (!s.activeNight.goals) { dress(s.activeNight); persist(); }
    return s.activeNight;
  }
  // lane condition and side bets for a locked night
  function oilFor(season, week) {
    if (season === 1 && week === 1) return 'house';
    const r = rngOf(season * 97 + week * 13 + 5)();
    return r < 0.4 ? 'house' : r < 0.7 ? 'dry' : 'slick';
  }
  function rngOf(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function dress(n) {
    const s = load();
    n.oil = oilFor(s.season, n.week);
    const house = clamp(Math.round((n.oppScore + 12) / 10) * 10, 110, 200);
    n.goals = [{ id: RIVAL_BET[n.opp] || 'strike3', from: 'rival' }, { id: 'breakN', from: 'gus', n: house }];
    return n;
  }
  function betInfo(g) { const b = BETS[g.id]; return { text: b.text + (g.n || ''), pay: betPayOf(b), from: g.from }; }
  // has a side bet already been won mid-game? (only the ones that cannot be lost again)
  function betWon(g, frames, total, n) {
    if (g.id === 'nogutter' || g.id === 'margin') return false;
    return !!BETS[g.id].test(analyze(frames, 0, total), n, g);
  }

  // what a game looked like, from its frames (arrays of pins per roll)
  function analyze(frames, gutters, total) {
    let strikes = 0, spares = 0, nines = 0;
    const seq = [];                                   // every ball thrown at a full rack: strike or not
    frames.forEach((r, i) => {
      if (!r || !r.length) return;
      const two = r[0] + (r[1] || 0);
      if (r[0] === 10 || two >= 9) nines++;
      if (i < 9) {
        if (r[0] === 10) { strikes++; seq.push(1); } else { seq.push(0); if (two === 10) spares++; }
        return;
      }
      if (r[0] === 10) {
        strikes++; seq.push(1);
        if (r[1] === 10) { strikes++; seq.push(1); if (r[2] != null) { if (r[2] === 10) { strikes++; seq.push(1); } else seq.push(0); } }
        else if (r[1] != null) { seq.push(0); if (r[2] != null && r[1] + r[2] === 10) spares++; }
      } else {
        seq.push(0);
        if (two === 10) { spares++; if (r[2] != null) { if (r[2] === 10) { strikes++; seq.push(1); } else seq.push(0); } }
      }
    });
    let streak = 0, run = 0;
    for (const v of seq) { run = v ? run + 1 : 0; streak = Math.max(streak, run); }
    return { frames, strikes, spares, nines, streak, gutters: gutters || 0, total: total || 0 };
  }
  function logGame(d, league) {
    const st = load().stats;
    st.games = (st.games || 0) + 1;
    st.strikes = (st.strikes || 0) + d.strikes; st.spares = (st.spares || 0) + d.spares; st.gutters = (st.gutters || 0) + d.gutters;
    st.high = Math.max(st.high || 0, d.total);
    st.maxStreak = Math.max(st.maxStreak || 0, d.streak);
    if (league) {                                     // quests only count games that mattered
      if (d.streak >= 3) { st.turkeys = (st.turkeys || 0) + 1; qNote('turkeys', 1); }
      st.maxStrikes = Math.max(st.maxStrikes || 0, d.strikes);
      qNote('maxStrikes', d.strikes, true); qNote('lgBest', d.total, true); qNote('lgGames', 1);
    }
  }
  // a practice game still goes in the record book
  function recordPractice(score, detail) { logGame(analyze((detail && detail.frames) || [], detail && detail.gutters, score), false); persist(); }

  function hasActiveNight() { return !!load().activeNight; }
  function activeNight() { return load().activeNight; }

  // call when a league-night game ends; records the result and advances the season
  function recordNight(playerScore, detail) {
    const s = load();
    const n = s.activeNight;
    if (!n) return null;
    const win = playerScore >= n.oppScore;          // ties go to the player
    const d = analyze((detail && detail.frames) || [], detail && detail.gutters, playerScore);
    logGame(d, true);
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
    const ev = EVENTS[eventFor(s.season, n.week)];
    let pay = win ? winPay() : 35 + s.div * 10;       // bowling is the main income
    let evPay = 0;
    if (win && ev && ev.kind === 'bowl') { evPay = ev.mult ? Math.round(pay * (ev.mult - 1)) : (ev.bonus || 0); }
    // side bets pay whether or not you win the night
    const bets = (detail ? (n.goals || []) : []).map((g) => {
      const b = BETS[g.id], won = !!b.test(d, n, g);
      return { text: b.text + (g.n || ''), pay: betPayOf(b), from: g.from, won };
    });
    const betPay = bets.reduce((a, b) => a + (b.won ? b.pay : 0), 0);
    const h = s.h2h[n.opp] || (s.h2h[n.opp] = [0, 0]);
    if (win) { s.wins++; h[1]++; qNote('wins', 1); } else h[0]++;
    s.best = Math.max(s.best || 0, playerScore);
    s.activeNight = null;
    s.week++;
    s.shifts = SHIFTS_PER_WEEK;          // a new week, two fresh shifts
    let purse = 0;
    if (s.week > WEEKS) { s.done = true; if (rank() === 1) { s.titles++; purse = titlePurse(); if (s.div === TOP && s.items.indexOf('trophy:masters') < 0) s.items.push('trophy:masters'); } }
    earn(pay + evPay + betPay + purse);
    persist();
    return { win, you: playerScore, oppScore: n.oppScore, opp: n.opp, done: s.done, rank: rank(), money: s.money,
      pay, evPay, evName: ev && ev.kind === 'bowl' ? ev.name : '', bets, betPay, purse, detail: d };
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
  const betPayOf = (b) => Math.round(b.pay * (hasUpgrade('sponsor') ? 1.5 : 1));
  const titlePurse = () => TITLE_PURSE * (1 + (load().div || 0)) * (hasUpgrade('sponsor') ? 2 : 1);
  function buzz() { return Object.keys(load().upgrades).length + (perk('fame') ? 1 : 0); }
  function winPay() { return 80 + (load().div || 0) * 25 + (hasUpgrade('wax') ? 20 : 0) + (hasUpgrade('disco') ? 30 : 0) + (hasUpgrade('setters') ? 40 : 0) + (perk('towel') ? 10 : 0); }
  function friend(kind) { return (load().jobs[kind] || 0) >= FRIEND_AT; }
  function pizzaMult() { return rankMult('pizza') + (hasUpgrade('jukebox') ? 0.4 : 0) + (hasUpgrade('oven') ? 0.3 : 0) + (friend('pizza') ? 0.3 : 0) + (perk('fame') ? 0.1 : 0); }
  function repairMult() { return rankMult('repair') + (hasUpgrade('cabinets') ? 0.25 : 0) + (hasUpgrade('prizes') ? 0.3 : 0) + (friend('repair') ? 0.3 : 0) + (perk('fame') ? 0.1 : 0); }
  // call when a side job ends; returns false when you were off the clock
  function useShift(kind) {
    const s = load();
    if (s.shifts <= 0) return false;
    s.shifts--; s.jobs[kind] = (s.jobs[kind] || 0) + 1; qNote('shift_' + kind, 1); persist();
    return true;
  }
  function skipShift() { const s = load(); if (s.shifts > 0) { s.shifts--; persist(); } }

  function earn(n) { const s = load(); s.money += n; if (n > 0) s.stats.earned = (s.stats.earned || 0) + n; }
  function addMoney(n) { earn(n); persist(); }
  function spend(n) { const s = load(); if (s.money < n) return false; s.money -= n; persist(); return true; }

  // ---- lifetime counters, unlocks, collectibles ----
  function bump(key, n) { const st = load().stats; st[key] = (st[key] || 0) + (n == null ? 1 : n); qNote(key, n == null ? 1 : n); persist(); }
  function maxStat(key, v) { const st = load().stats; if (v > (st[key] || 0)) st[key] = v; qNote(key, v, true); persist(); }
  function perk(id) { return !!load().perks[id]; }
  function setPerk(id) { load().perks[id] = true; persist(); }
  function hasItem(id) { return load().items.indexOf(id) >= 0; }
  function addItem(id) { const s = load(); if (s.items.indexOf(id) >= 0) return false; s.items.push(id); persist(); return true; }
  function itemsOf(kind) { return load().items.filter((i) => i.indexOf(kind + ':') === 0).map((i) => i.slice(kind.length + 1)); }
  function questStep(id) { const q = load().quests[id]; return q == null ? -1 : q; }
  // Every quest keeps a scratch pad that is wiped when a new step is handed out,
  // so a feat only counts if you did it AFTER you were asked, and one game can
  // never pay off two steps.
  function setQuest(id, step) { const s = load(); s.quests[id] = step; s.qs[id] = {}; persist(); }
  function qNote(key, v, max) {
    const s = load();
    for (const id in s.quests) {
      const pad = s.qs[id] || (s.qs[id] = {});
      pad[key] = max ? Math.max(pad[key] || 0, v) : (pad[key] || 0) + v;
    }
  }
  function qs(id, key) { const pad = load().qs[id]; return (pad && pad[key]) || 0; }
  function giveBall(id) { const s = load(); if (s.owned.indexOf(id) < 0) { s.owned.push(id); persist(); } }
  // toppings on Rosa's menu: the short list, plus the recipe cards you have earned back
  function toppings() { const t = ['pep', 'mush', 'olive', 'onion']; if (perk('basil')) t.push('basil'); if (perk('pine')) t.push('pine'); return t; }

  // ---- the bank note ----
  function payNote(n) {
    const s = load(), amt = Math.max(0, Math.min(n, s.money, NOTE_TOTAL - s.note));
    if (!amt) return 0;
    s.money -= amt; s.note += amt; persist();
    return amt;
  }

  // ---- this week's event ----
  function eventFor(season, week) {
    if (week > WEEKS) return null;
    if (season === 1) return [null, 'birthday', 'blackout', 'inspector', 'tourney', 'finals'][week - 1];
    if (week === 1) return null;
    if (week === WEEKS) return 'finals';
    const pool = ['datenight', 'blackout', 'critic', 'tourney', 'birthday', hasUpgrade('disco') ? 'cosmic' : 'crowd', 'inspector'];
    const r = rngOf(season * 131 + 7);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    return pool[week - 2];
  }
  function currentEvent() { const s = load(); if (s.done) return null; const id = eventFor(s.season, s.week); return id ? Object.assign({ id }, EVENTS[id]) : null; }

  // ---- the challenge match against Vale's hired pro ----
  const weekKey = () => { const s = load(); return s.season + '-' + s.week; };
  function bossTarget() { return Math.min(205, 160 + load().boss.wins * 9); }   // sized for the Swing throw, like the leagues
  function bossReady() { const s = load(); return s.boss.open && s.boss.last !== weekKey(); }
  function openBoss() { load().boss.open = true; persist(); }
  function beginChallenge() {
    const s = load();
    if (!s.challenge) {
      const sim = simOpponentGame(6, bossTarget());
      s.challenge = { boss: true, week: s.week, opp: 'Dutch Marlowe', oppScore: sim.cum[9], oppFrames: sim.frames, oppCum: sim.cum, oil: 'slick', goals: [] };
      persist();
    }
    return s.challenge;
  }
  function recordChallenge(playerScore, detail) {
    const s = load(), n = s.challenge;
    if (!n) return null;
    const d = analyze((detail && detail.frames) || [], detail && detail.gutters, playerScore);
    logGame(d, false);
    const win = playerScore >= n.oppScore, first = win && s.boss.wins === 0;
    let cut = 0, pay = 0;
    if (win) {
      s.boss.wins++;
      if (first) { cut = Math.min(BOSS_CUT, NOTE_TOTAL - s.note); s.note += cut; pay = BOSS_CUT - cut; }
      else pay = 150;
      if (pay) earn(pay);
    }
    s.boss.last = weekKey();
    s.challenge = null;
    persist();
    return { boss: true, win, you: playerScore, oppScore: n.oppScore, opp: n.opp, cut, pay, money: s.money, first, detail: d };
  }

  // ---- Sal's clinic: set pin layouts to practise on, three stars each ----
  // pins are the usual numbers (1 = head pin, 7 and 10 = back corners). Every
  // ball of a drill is thrown at a fresh copy of the layout. Kinds:
  //   spare  - clear every pin with one ball (no `pins` = a full rack, so a strike)
  //   pick   - knock down only the `hit` pins and leave the rest standing
  // `pool` instead of `pins`: Sal sets a different leave from the list for each ball.
  // `need` is how many good balls out of `tries` earn one, two and three stars.
  // Twists: `blind` hides the guide line, `clock` is seconds to throw, `oil`
  // changes the lane, `minCurve` / `minPower` force at least that much hook / power (0..1).
  const TIERS = [
    { name: 'Single pins',      stars: 0,  blurb: 'One pin, one ball. Learn where the ball really goes.' },
    { name: 'Pairs and buckets', stars: 12, blurb: 'One ball has to do several jobs.' },
    { name: 'Splits and picks', stars: 28, blurb: 'Slide one pin into another, or take one and leave its neighbour.' },
    { name: 'No guide line',    stars: 46, blurb: 'Sal switches the line off. You know the numbers by now. Probably.' },
    { name: 'Sal calls it',     stars: 66, blurb: 'A different leave every ball, a clock, and strikes on demand.' },
  ];
  const D = (id, tier, name, pins, tries, need, extra) => Object.assign({ id, tier, name, kind: 'spare', pins, tries, need }, extra || {});
  const SINGLES = [[1], [2], [3], [4], [5], [6], [7], [8], [9], [10]];
  const PAIRS = [[1, 2], [1, 3], [2, 4], [3, 6], [4, 7], [6, 10], [2, 8], [3, 9], [2, 5], [3, 5]];
  const SPLITS = [[2, 7], [3, 10], [4, 5], [5, 6], [5, 10], [1, 2, 10]];
  const DRILLS = [
    D('p1',  0, 'Head pin',   [1], 5, [3, 4, 5]),
    D('p5',  0, 'The 5 pin',  [5], 5, [3, 4, 5]),
    D('p3',  0, 'The 3 pin',  [3], 5, [3, 4, 5]),
    D('p2',  0, 'The 2 pin',  [2], 5, [3, 4, 5]),
    D('p6',  0, 'The 6 pin',  [6], 5, [3, 4, 5]),
    D('p4',  0, 'The 4 pin',  [4], 5, [3, 4, 5]),
    D('p10', 0, 'The 10 pin', [10], 5, [3, 4, 5]),
    D('p7',  0, 'The 7 pin',  [7], 5, [3, 4, 5]),

    D('d36',   1, 'The 3-6',      [3, 6], 5, [3, 4, 5]),
    D('d24',   1, 'The 2-4',      [2, 4], 5, [3, 4, 5]),
    D('d610',  1, 'The 6-10',     [6, 10], 5, [3, 4, 5]),
    D('d47',   1, 'The 4-7',      [4, 7], 5, [3, 4, 5]),
    D('d28',   1, 'The sleeper',  [2, 8], 5, [3, 4, 5], { tip: 'The 8 pin hides behind the 2. Hit the 2 full in the face.' }),
    D('c124',  1, 'Left ladder',  [1, 2, 4], 5, [3, 4, 5]),
    D('c3610', 1, 'The 3-6-10',   [3, 6, 10], 5, [3, 4, 5]),
    D('c2458', 1, 'The bucket',   [2, 4, 5, 8], 5, [2, 4, 5]),

    D('s27',   2, 'Baby split, left',  [2, 7], 5, [3, 4, 5]),
    D('s310',  2, 'Baby split, right', [3, 10], 5, [3, 4, 5]),
    D('s45',   2, 'The 4-5',           [4, 5], 5, [3, 4, 5], { tip: 'The ball just fits between them.' }),
    D('s1210', 2, 'Washout',           [1, 2, 10], 5, [2, 4, 5], { tip: 'Hit the head pin thin on the left so it flies to the 10.' }),
    D('s510',  2, 'The 5-10',          [5, 10], 5, [2, 3, 5], { tip: 'Clip the left side of the 5 and send it across.' }),
    D('s57',   2, 'The 5-7',           [5, 7], 5, [1, 3, 4], { tip: 'Clip the right side of the 5 and send it across.' }),
    D('k3',    2, 'Leave the 6',       [3, 6], 5, [1, 2, 4], { kind: 'pick', hit: [3], tip: 'Take the 3 pin. The 6 stays up.' }),
    D('k69',   2, 'Leave the 9',       [6, 9, 10], 5, [1, 2, 3], { kind: 'pick', hit: [6, 10], tip: 'Take the 6 and the 10. The 9 stays up. There is very little room.' }),

    D('b1',    3, 'Head pin, no line',  [1], 5, [2, 4, 5], { blind: true }),
    D('b6',    3, 'The 6, no line',     [6], 5, [2, 4, 5], { blind: true }),
    D('b4',    3, 'The 4, no line',     [4], 5, [2, 4, 5], { blind: true }),
    D('b10',   3, 'The 10, no line',    [10], 5, [2, 3, 5], { blind: true }),
    D('b7',    3, 'The 7, no line',     [7], 5, [2, 3, 5], { blind: true }),
    D('b28',   3, 'Sleeper, no line',   [2, 8], 5, [2, 3, 5], { blind: true }),
    D('b45',   3, 'The 4-5, no line',   [4, 5], 5, [1, 3, 5], { blind: true }),
    D('bhook', 3, 'Hook the 10, no line', [10], 5, [1, 3, 4], { blind: true, minCurve: 0.6, tip: 'Every ball hooks at least 60, whatever the needle says.' }),

    D('r1', 4, 'Any single pin',     null, 8, [5, 7, 8], { pool: SINGLES, clock: 12 }),
    D('r2', 4, 'Any pair',           null, 8, [5, 6, 8], { pool: PAIRS, clock: 12 }),
    D('r3', 4, 'Any split',          null, 6, [3, 4, 6], { pool: SPLITS, clock: 15 }),
    D('r4', 4, 'Singles, no line',   null, 8, [4, 6, 8], { pool: SINGLES, blind: true }),
    D('f1', 4, 'Strikes on demand',  null, 6, [1, 2, 4]),
    D('f2', 4, 'Strikes, full power', null, 6, [1, 2, 3], { minPower: 0.9, tip: 'Every ball goes at 90 power or more, so it drifts.' }),
    D('f3', 4, 'Strikes, forced hook', null, 6, [1, 2, 3], { minCurve: 0.6, oil: 'dry', tip: 'Dry boards, and every ball hooks at least 60.' }),
    D('r5', 4, 'The gauntlet',       null, 10, [5, 7, 9], { pool: SINGLES.concat(PAIRS, SPLITS, [null]), blind: true, clock: 10, tip: 'Anything Sal likes, no line, ten seconds a ball.' }),
  ];
  // what Sal hands over as your star count grows
  const DRILL_PRIZES = [
    { at: 20,  text: '$40 from the register',                         give: () => earn(40) },
    { at: 40,  text: "Sal's Needle, her own spare ball",              give: () => { const s = load(); if (s.owned.indexOf('needle') < 0) s.owned.push('needle'); } },
    { at: 60,  text: 'Steady hands: every throw drifts 15% less',     give: () => { load().perks.steady = true; } },
    { at: 90,  text: '$100 and a clinic diploma for the shelf',       give: () => { earn(100); const s = load(); if (s.items.indexOf('trophy:clinic') < 0) s.items.push('trophy:clinic'); } },
    { at: 120, text: '$200 and surgeon hands: 10% less drift again',  give: () => { earn(200); load().perks.surgeon = true; } },
  ];
  const drillById = (id) => DRILLS.find((d) => d.id === id) || null;
  function drillStars() { const m = load().drills; let n = 0; for (const k in m) if (drillById(k)) n += m[k][0]; return n; }
  const tierOpen = (t) => drillStars() >= TIERS[t].stars;
  function drillInfo(d) { const r = load().drills[d.id] || [0, 0]; return Object.assign({}, d, { stars: r[0], best: r[1], open: tierOpen(d.tier), payPerStar: d.tier + 2 }); }
  function drill(id) { const d = drillById(id); return d ? drillInfo(d) : null; }
  function drillTiers() {
    const total = drillStars();
    return TIERS.map((t, i) => { const list = DRILLS.filter((d) => d.tier === i).map(drillInfo); return Object.assign({}, t, { n: i, open: total >= t.stars, drills: list, got: list.reduce((a, d) => a + d.stars, 0), max: list.length * 3 }); });
  }
  // which leaves a pool drill throws up this run: no repeats until the pool runs out
  function drillRacks(id) {
    const d = drillById(id); if (!d || !d.pool) return null;
    let bag = [], out = [];
    while (out.length < d.tries) { if (!bag.length) bag = shuffle(d.pool.slice()); out.push(bag.pop()); }
    return out;
  }
  // the next drill in the list that is open, or null at the end
  function nextDrill(id) { const i = DRILLS.findIndex((d) => d.id === id), d = DRILLS[i + 1]; return d && tierOpen(d.tier) ? d.id : null; }
  // call when a drill ends. Stars only ever go up, and each new star pays once.
  function recordDrill(id, hits) {
    const s = load(), d = drillById(id);
    if (!d) return null;
    const before = drillStars(), openBefore = TIERS.map((t, i) => tierOpen(i));
    const stars = d.need.filter((n) => hits >= n).length;
    const r = s.drills[id] || (s.drills[id] = [0, 0]);
    const gained = Math.max(0, stars - r[0]), pay = gained * (d.tier + 2);
    r[0] = Math.max(r[0], stars); r[1] = Math.max(r[1], hits);
    s.stats.drills = (s.stats.drills || 0) + 1;
    if (pay) earn(pay);
    const total = drillStars();
    const prizes = DRILL_PRIZES.filter((p) => before < p.at && total >= p.at);
    prizes.forEach((p) => p.give());
    const opened = TIERS.filter((t, i) => !openBefore[i] && tierOpen(i)).map((t) => t.name);
    persist();
    return { stars, best: r[0], gained, pay, total, max: DRILLS.length * 3, prizes: prizes.map((p) => p.text), opened, next: nextDrill(id), money: s.money };
  }
  function drillPrizes() { const total = drillStars(); return DRILL_PRIZES.map((p) => ({ at: p.at, text: p.text, got: total >= p.at })); }
  // how much steadier the clinic has made your release (multiplies the drift)
  function steady() { return (perk('steady') ? 0.85 : 1) * (perk('surgeon') ? 0.9 : 1); }

  // ---- Pro Shop ----
  function ballCatalog() { return BALLS.filter((b) => !b.gift || isOwned(b.id)); }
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
    load, startSeason, resetAll, standings, rank, currentOpp, beginNight, hasActiveNight, activeNight, recordNight, addMoney, betWon,
    ballCatalog, owned, isOwned, equippedId, equippedBall, buyBall, equipBall, ballPrice, loyal,
    upgradeCatalog: () => UPGRADES.slice(), hasUpgrade, buyUpgrade, buzz, winPay, friend, pizzaMult, repairMult, useShift, skipShift,
    spend, bump, maxStat, perk, setPerk, hasItem, addItem, itemsOf, questStep, setQuest, qs, giveBall, toppings, recordPractice,
    PAY, job,
    drill, drillTiers, drillStars, drillPrizes, drillRacks, recordDrill, nextDrill, steady,
    payNote, eventFor, betInfo, bossTarget, bossReady, openBoss, beginChallenge, recordChallenge, OIL, EVENTS,
    get event() { return currentEvent(); },
    get stats() { return Object.assign({}, load().stats); },
    get notePaid() { return load().note; },
    get noteTotal() { return NOTE_TOTAL; },
    get noteLeft() { return NOTE_TOTAL - load().note; },
    get boss() { return Object.assign({}, load().boss); },
    get challenge() { return load().challenge; },
    get h2h() { return JSON.parse(JSON.stringify(load().h2h)); },
    get absWeek() { const s = load(); return (s.season - 1) * WEEKS + Math.min(s.week, WEEKS + 1); },
    get bossCut() { return BOSS_CUT; },
    get titlePurse() { return titlePurse(); },
    get upgrades() { return Object.assign({}, load().upgrades); },
    get shifts() { return load().done ? 0 : load().shifts; },
    get shiftsPerWeek() { return SHIFTS_PER_WEEK; },
    get slot() { const s = load(); return s.done ? 2 : Math.max(0, Math.min(2, SHIFTS_PER_WEEK - s.shifts)); },
    get season() { return load().season; },
    get div() { return load().div || 0; },
    get divName() { return DIVS[load().div || 0].name; },
    get divs() { return DIVS.map((d, i) => Object.assign({ n: i, here: i === (load().div || 0) }, d)); },
    // 'up' or 'down' once, right after a season that moved you
    takeMoved() { const s = load(), m = s.moved; if (m) { s.moved = ''; persist(); } return m || ''; },
    // where a finish of `r` sends you next season
    nextDiv(r) { const d = load().div || 0; return r === 1 && d < TOP ? d + 1 : r >= 6 && d > 0 ? d - 1 : d; },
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
