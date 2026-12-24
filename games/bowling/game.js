// game.js — Pin Kings: state machine, the throw, scoring & UI.
// Drives the 3D `Scene`. Loaded after scene3d.js.
//
// THE SHOT (the heart of the game) has three ways to throw, chosen on the card
// before a game or in the alley's menu:
//   FLICK (the default): drag the ball sideways to line up, pull it back, then
//   flick forward. The speed of the flick is the power, its direction is where
//   the ball heads, a thumb that curls as it flicks hooks the ball, and a shaky
//   flick drifts further than a smooth one. See FLICK below.
//   SWING: the same pull back and push, but the push only sets the power. While the
//   ball is held back a needle swings across a gauge; where it is when the thumb starts
//   forward is the hook (centre is straight). The ball leaves straight down the line it
//   was lined up on. A truer ball swings the needle more slowly. See NEEDLE below.
//   SLIDERS: dial in AIM, POWER, CURVE and SPIN, read the line drawn on the lane,
//   then hit THROW.
(() => {
  'use strict';

  // ---------- tuning ----------
  const FRAMES = 10;
  const AIM_STEP = 0.04;        // keyboard aim nudge per press
  const L = (typeof window !== 'undefined' && window.League) ? window.League : null;

  // lanes.html?mode=practice is a no-stakes game even while a league night is locked in
  // lanes.html?mode=challenge is the one-off match against Vale's hired pro
  const MODE = new URLSearchParams(window.location.search).get('mode');
  const PRACTICE = MODE === 'practice';
  const CHALLENGE = MODE === 'challenge' && !!(L && L.challenge);
  // lanes.html?mode=drill&id=p7 is one of Sal's clinic drills: a set layout, a few balls, up to three stars
  const DRILL = (() => {
    if (MODE !== 'drill' || !L) return null;
    const d = L.drill(new URLSearchParams(window.location.search).get('id'));
    return d && d.open ? d : null;
  })();
  const DR = { i: 0, hits: 0, marks: [], racks: null, left: 0, timer: null };     // this run of the drill
  const night = () => ((PRACTICE || MODE === 'drill' || !L) ? null : CHALLENGE ? L.challenge : MODE === 'challenge' ? null : L.activeNight());
  const RIVAL = () => { const n = night(); return (n && window.Story) ? Story.rivalOf(n.opp) : null; };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- the flick throw: feel dials (tune these on a real phone) ----------
  const FLICK = {
    slop: 20,                   // px the thumb moves up or down before a sideways drag becomes a throw
    pullPx: 0.25,               // pulling back this share of the screen's height draws the ball back one metre
    minLen: 40,                 // px: anything shorter is a tap, not a throw
    // POWER is how fast you flick times how long the stroke is, so a short jab is a soft
    // ball however quick it was, and a full throw takes a real pull back.
    speedMin: 0.5, speedMax: 4.5,   // px per ms of the flick's fastest 60 ms -> speed share 0..1
    lenFull: 0.36, lenFloor: 0.3,   // a stroke this share of the screen's height is a full one; the shortest still gets `floor`
    reach: 0.9,                 // metres off line at the pins per unit tan(flick angle): 10 degrees is about 16 cm
    hookDead: 0.22, hookFull: 1.5,  // radians the stroke turns: under `dead` is straight, `full` is all the hook there is
    hookEase: 1.5,              // above 1, a slight curl is a slight hook and the big hooks need a real one
    shakeFree: 0.008, shakeFull: 0.038,   // sideways wobble of the stroke, as a share of its length
    shakeDrift: 2.0,            // a fully shaky flick drifts this much further (x1 + this)
    late: { power: 0.45, loose: 2 },      // the ball a drill's shot clock throws for you
    // the swing throw's needle
    needleSecs: 1.5,            // seconds for one full swing (there and back) with a house ball; a truer ball takes longer
    needleDead: 0.07,           // this close to the centre is a straight ball
  };
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* private mode */ } return null; };
  // `flick` is true for both thumb throws (they share the pad and the pull-back stroke); `swing` only for the needle one
  let flick = store('pk_throw') !== 'sliders', swing = store('pk_throw') === 'swing';
  const MODES = ['flick', 'swing', 'sliders'], MODE_NAME = { flick: 'Flick', swing: 'Swing', sliders: 'Sliders' };
  const throwMode = () => (swing ? 'swing' : flick ? 'flick' : 'sliders');
  let steadyK = 1;              // the equipped ball's (and Sal's perks') drift scale: under 1 is truer
  const $ = (id) => document.getElementById(id);
  const sfx = (n, a) => { if (window.GameAudio) GameAudio.play(n, a); };
  const leave = () => {
    if (DRILL) { sessionStorage.setItem('pk_from', 'sal'); sessionStorage.setItem('pk_open', 'clinic'); }
    if (window.UI) UI.go('index.html'); else window.location.href = 'index.html';
  };

  // ---------- game state ----------
  const G = {
    phase: 'title',     // title | setup | rolling | gameover
    frame: 0,           // 0..9
    ball: 1,            // ball number within frame (1 or 2; 3 only in 10th)
    aim: 0,             // lateral start, -1..1 (lane fraction)
    power: 0.7,         // 0..1
    curve: 0,           // -1..1  (negative = hook left, positive = hook right)
    spin: 0.4,          // 0..1
    standing: null,     // 10 booleans, true = pin still up (null = fresh rack)
    frames: [],         // scoring: each = { rolls: [..], score: null }
    gutters: 0,         // gutter balls this game (a side bet and the record book care)
    betsWon: {},        // side bets already called out mid-game
  };
  const detail = () => ({ frames: G.frames.map((f) => f.rolls.slice()), gutters: G.gutters });

  // ---------- DOM refs ----------
  let el = {};
  function cacheEl() {
    el = {
      sheet: $('scoresheet'),
      total: $('total'),
      frameLabel: $('frame-label'),
      ballLabel: $('ball-label'),
      leagueLine: $('league-line'),
      phaseHint: $('phase-hint'),
      setup: $('setup'),
      sAim: $('s-aim'), sPower: $('s-power'), sCurve: $('s-curve'), sSpin: $('s-spin'),
      vAim: $('v-aim'), vPower: $('v-power'), vCurve: $('v-curve'), vSpin: $('v-spin'),
      btnThrow: $('btn-throw'),
      toast: $('toast'),
      title: $('overlay-title'),
      results: $('overlay-results'),
      resultTitle: $('result-title'),
      resultBody: $('result-body'),
      btnAgain: $('btn-again'),
      btnHub: $('btn-hub'),
      pad: $('flick-pad'), read: $('flick-read'), needle: $('needle'), needleMark: $('needle-mark'),
      coach: $('coach'), coachFace: $('coach-face'), coachText: $('coach-text'),
      oppTotal: $('opp-total'), oppName: $('opp-name'),
      faceYou: $('face-you'), faceOpp: $('face-opp'),
    };
  }

  // ---------- scoring ----------
  function freshFrames() {
    G.frames = [];
    for (let i = 0; i < FRAMES; i++) G.frames.push({ rolls: [], score: null });
  }
  function recordRoll(pinsDown) { G.frames[G.frame].rolls.push(pinsDown); }

  // Standard 10-pin cumulative scoring.
  function computeScores() {
    const f = G.frames;
    let running = 0;
    const flat = [];
    f.forEach((fr, idx) => fr.rolls.forEach((r) => flat.push({ r, idx })));

    for (let i = 0; i < FRAMES; i++) {
      const fr = f[i];
      if (fr.rolls.length === 0) { fr.score = null; continue; }
      const start = flat.findIndex((x) => x.idx === i);
      if (start < 0) { fr.score = null; continue; }
      const r0 = flat[start] ? flat[start].r : 0;

      if (i < 9) {
        if (r0 === 10) {
          const b1 = flat[start + 1] ? flat[start + 1].r : null;
          const b2 = flat[start + 2] ? flat[start + 2].r : null;
          if (b1 == null || b2 == null) { fr.score = null; }
          else running += 10 + b1 + b2, fr.score = running;
        } else {
          const r1 = flat[start + 1] ? flat[start + 1].r : null;
          if (r1 == null) { fr.score = null; }
          else if (r0 + r1 === 10) {
            const b1 = flat[start + 2] ? flat[start + 2].r : null;
            if (b1 == null) { fr.score = null; }
            else running += 10 + b1, fr.score = running;
          } else { running += r0 + r1; fr.score = running; }
        }
      } else {
        const need = (fr.rolls[0] === 10 || (fr.rolls[0] + (fr.rolls[1] || 0) === 10)) ? 3 : 2;
        if (fr.rolls.length >= need) { running += fr.rolls.reduce((a, b) => a + b, 0); fr.score = running; }
        else fr.score = null;
      }
    }
    return running;
  }
  function gameTotal() {
    let last = 0;
    for (const fr of G.frames) if (fr.score != null) last = fr.score;
    return last;
  }

  // ---------- scoresheet (pixel canvas: cream paper, ink grid) ----------
  const CW = 19, CH = 24, C10 = 27;
  function renderSheet() {
    const cv = el.sheet; if (!cv) return;
    if (DRILL) { renderDrillSheet(cv); return; }
    const W = CW * 9 + C10 + 1;
    if (cv.width !== W) { cv.width = W; cv.height = CH; cv.style.width = 'calc(var(--u) * ' + W + ')'; cv.style.height = 'calc(var(--u) * ' + CH + ')'; }
    const c = cv.getContext('2d');
    PX.R(c, 0, 0, W, CH, '#f7edd6');
    for (let i = 0; i < FRAMES; i++) {
      const fr = G.frames[i], x = i * CW, w = i === 9 ? C10 : CW;
      const cur = (i === G.frame && G.phase !== 'gameover');
      if (cur) PX.R(c, x + 1, 0, w - 1, CH, '#ffe9a3');
      PX.R(c, x, 0, 1, CH, '#9c7f63');
      PX.R(c, x + 1, 6, w - 1, 1, '#c8ae86');
      PX.textC(c, String(i + 1), x + w / 2 + 1, 1, '#9c7f63', 3);
      let marks = rollMarks(fr, i); const n = i === 9 ? 3 : 2, mw = 7;
      if (i < 9 && marks[0] === 'X') marks = ['', 'X'];
      const x0 = x + w - n * mw - 1;
      for (let j = 0; j < n; j++) {
        PX.R(c, x0 + j * mw, 7, 1, 9, '#c8ae86');
        const m = marks[j];
        if (m) PX.textC(c, m, x0 + j * mw + 4, 8, m === 'X' ? '#d1383e' : m === '/' ? '#2a55bd' : '#1c1432', 5);
      }
      PX.R(c, x0, 15, n * mw + 1, 1, '#c8ae86');
      if (fr.score != null) PX.textC(c, String(fr.score), x + w / 2 + 1, 17, '#1c1432', 3);
    }
    PX.R(c, W - 1, 0, 1, CH, '#9c7f63');
    if (el.total) el.total.textContent = gameTotal();
  }
  // a drill's sheet: one box per ball, filled when it did the job, with the star marks under it
  function renderDrillSheet(cv) {
    const n = DRILL.tries, bw = Math.floor((CW * 9 + C10) / n), W = bw * n + 1;
    if (cv.width !== W) { cv.width = W; cv.height = CH; cv.style.width = 'calc(var(--u) * ' + W + ')'; cv.style.height = 'calc(var(--u) * ' + CH + ')'; }
    const c = cv.getContext('2d');
    PX.R(c, 0, 0, W, CH, '#f7edd6');
    for (let i = 0; i < n; i++) {
      const x = i * bw, m = DR.marks[i];
      if (i === DR.i && G.phase !== 'gameover') PX.R(c, x + 1, 0, bw - 1, CH, '#ffe9a3');
      PX.R(c, x, 0, 1, CH, '#9c7f63');
      PX.textC(c, String(i + 1), x + bw / 2 + 1, 1, '#9c7f63', 3);
      PX.R(c, x + 1, 6, bw - 1, 1, '#c8ae86');
      const bx = x + Math.floor(bw / 2) - 4;
      if (m === true) { PX.R(c, bx, 9, 9, 9, '#1c1432'); PX.R(c, bx + 1, 10, 7, 7, '#2bb59a'); }
      else if (m === false) { PX.R(c, bx, 9, 9, 9, '#c8ae86'); PX.R(c, bx + 1, 10, 7, 7, '#f7edd6'); PX.R(c, bx + 3, 13, 3, 1, '#d1383e'); }
    }
    PX.R(c, W - 1, 0, 1, CH, '#9c7f63');
    if (el.total) el.total.textContent = DR.hits;
  }
  // the pins a drill sets up, as ten booleans (null = a full rack)
  const drillPins = () => (DR.racks ? DR.racks[Math.min(DR.i, DR.racks.length - 1)] : DRILL.pins);
  function drillRack() {
    const pins = drillPins();
    if (!pins) return null;
    const r = new Array(10).fill(false); pins.forEach((p) => { r[p - 1] = true; });
    return r;
  }
  const pinList = (a) => a.join('-');
  function drillGoal() {
    if (DRILL.pool) return 'A different leave every ball. Clear each one with one ball.';
    if (!DRILL.pins) return 'Strike with one ball.';
    if (DRILL.kind === 'pick') return 'Knock down only the ' + pinList(DRILL.hit) + '. Leave the ' + pinList(DRILL.pins.filter((p) => DRILL.hit.indexOf(p) < 0)) + ' standing.';
    return DRILL.pins.length === 1 ? 'Knock down the ' + DRILL.pins[0] + ' pin with one ball.' : 'Clear the ' + pinList(DRILL.pins) + ' with one ball.';
  }
  // a drill that makes you hook the ball keeps the curve slider away from the middle
  function fixCurve() {
    const m = DRILL && DRILL.minCurve;
    if (m && Math.abs(G.curve) < m) G.curve = (G.curve < 0 ? -m : m);
    if (DRILL && DRILL.minPower && G.power < DRILL.minPower) G.power = DRILL.minPower;
  }
  function drillSettled(res) {
    const fell = {}; res.down.forEach((i) => { fell[i + 1] = true; });
    const full = !drillPins(), rack = drillPins() || [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const ok = DRILL.kind === 'pick'
      ? rack.every((p) => !!fell[p] === (DRILL.hit.indexOf(p) >= 0))
      : rack.every((p) => fell[p]);
    DR.marks[DR.i] = ok; if (ok) DR.hits++;
    const downNow = rack.filter((p) => fell[p]).length;
    if (res.gutter && downNow === 0) { toast('Gutter ball'); youMood('sad', 1800); sfx('bad'); }
    else if (ok) { toast(full ? 'STRIKE!' : DRILL.kind === 'pick' ? 'CLEAN!' : 'GOT IT!', 1400, 'big'); youMood('happy', 2000); sfx('strike'); }
    else if (DRILL.kind === 'pick' && downNow) { toast('Too many'); youMood('sad', 1600); }
    else { toast(downNow ? downNow + (downNow === 1 ? ' pin' : ' pins') : 'Missed'); if (!downNow) youMood('sad', 1600); }
    renderSheet();
    setTimeout(() => {
      DR.i++;
      if (DR.i >= DRILL.tries) endGame(); else startTurn();
    }, 1200);
  }
  // a drill with a shot clock throws for you when it runs out
  function stopClock() { clearInterval(DR.timer); DR.timer = null; }
  function startClock() {
    stopClock();
    if (!DRILL.clock) return;
    DR.left = DRILL.clock; updateLabels();
    DR.timer = setInterval(() => {
      if (G.phase !== 'setup' || (window.UI && UI.windows)) return;      // the quit question stops the clock
      DR.left--; updateLabels();
      if (DR.left <= 3 && DR.left > 0) sfx('tick');
      if (DR.left <= 0) throwBall();
    }, 1000);
  }
  const starRow = (n) => '<div class="drill-stars">' + [0, 1, 2].map((i) => '<span class="' + (i < n ? 'on' : 'off') + '">' + Icons.html('star', 2) + '</span>').join('') + '</div>';
  function endDrill() {
    const r = L.recordDrill(DRILL.id, DR.hits);
    const row = (a, b) => `<div class="res-line"><span>${a}</span><b>${b}</b></div>`;
    const short = DRILL.need.find((n) => n > DR.hits);
    el.resultTitle.textContent = r.stars === 3 ? 'Three stars' : r.stars ? DRILL.name : 'No stars yet';
    el.resultBody.innerHTML = starRow(r.stars) +
      row(DRILL.name, DR.hits + ' of ' + DRILL.tries) +
      (r.pay ? row(r.gained === 1 ? 'New star' : r.gained + ' new stars', '+$' + r.pay) : '') +
      r.prizes.map((p) => `<div class="res-line bet won"><span>Sal: ${p}</span><b>NEW</b></div>`).join('') +
      r.opened.map((t) => `<div class="res-line bet won"><span>New drills: ${t}</span><b>OPEN</b></div>`).join('') +
      row('Clinic stars', r.total + ' / ' + r.max) +
      `<p class="res-note">${r.stars === 3 ? 'Sal nods. From her, that is a parade.' : short ? short + ' good ' + (short === 1 ? 'ball earns' : 'balls earn') + ' the next star.' : ''}</p>`;
    Icons.hydrate(el.resultBody);
    el.btnAgain.classList.remove('hidden'); el.btnAgain.textContent = 'Try again';
    el.btnHub.textContent = "Back to Sal's clinic";
    let nx = $('btn-next');
    if (r.next) {
      if (!nx) { nx = document.createElement('button'); nx.id = 'btn-next'; nx.className = 'px-btn teal'; nx.textContent = 'Next drill'; el.btnAgain.parentNode.insertBefore(nx, el.btnHub); }
      nx.onclick = () => { const u = 'lanes.html?mode=drill&id=' + r.next; if (window.UI) UI.go(u); else window.location.href = u; };
    } else if (nx) nx.remove();
    youMood(r.stars >= 2 ? 'happy' : r.stars ? 'smile' : 'sad');
    sfx(r.gained ? 'fanfare' : r.stars ? 'good' : 'lose');
  }

  function rollMarks(fr, frameIdx) {
    const out = [], max = frameIdx === 9 ? 3 : 2;
    for (let j = 0; j < max; j++) {
      const v = fr.rolls[j];
      if (v == null) { out.push(''); continue; }
      const prev = j > 0 ? fr.rolls[j - 1] : null;
      if (v === 10) out.push('X');
      else if (prev != null && prev !== 10 && prev + v === 10) out.push('/');
      else if (v === 0) out.push('-');
      else out.push(String(v));
    }
    return out;
  }

  // ---------- faces in the head-to-head panel ----------
  function face(cv, id, mood) {
    if (!cv || !window.Chars) return;
    const g = cv.getContext('2d'); g.clearRect(0, 0, 48, 48);
    g.drawImage(Chars.portrait(id, mood || 'neutral'), 0, 0);
  }
  let moodT = null;
  function youMood(mood, ms) {
    face(el.faceYou, 'you', mood);
    clearTimeout(moodT);
    if (ms) moodT = setTimeout(() => face(el.faceYou, 'you', 'neutral'), ms);
  }

  // ---------- toast ----------
  let toastTimer = null;
  function toast(msg, ms = 1400, cls) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.className = 'callout hidden' + (cls ? ' ' + cls : '');
    void el.toast.offsetWidth;
    el.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.add('hidden'), ms);
  }

  // ---------- the shot setup (sliders + live preview) ----------
  function aimToWorld(aim) { return aim * (Scene.LANE_HW - 0.12); }

  // push G values into the slider DOM (e.g. on a new turn / keyboard aim)
  function syncSliders() {
    el.sAim.value = Math.round(G.aim * 100);
    el.sPower.value = Math.round(G.power * 100);
    el.sCurve.value = Math.round(G.curve * 100);
    el.sSpin.value = Math.round(G.spin * 100);
    paintValues();
  }
  function paintValues() {
    const a = Math.round(G.aim * 100);
    el.vAim.textContent = a === 0 ? 'center' : (a < 0 ? 'L' + (-a) : 'R' + a);
    el.vPower.textContent = Math.round(G.power * 100);
    const c = Math.round(G.curve * 100);
    el.vCurve.textContent = c === 0 ? 'straight' : (c < 0 ? 'L' + (-c) : 'R' + c);
    el.vSpin.textContent = Math.round(G.spin * 100);
  }
  function updatePreview() {
    if (G.phase !== 'setup') return;
    // a flick has no settings to preview: the line only shows what dead straight looks like from here
    if (flick) { const x = aimToWorld(G.aim); Scene.previewShot({ aimX: x, curve: 0, spin: 0, endX: x, spread: false }); return; }
    Scene.previewShot({ aimX: aimToWorld(G.aim), power: G.power, curve: G.curve, spin: G.spin });
  }

  // ---------- phase flow ----------
  function startTurn() {
    flickReset();
    needleStop(0);
    if (TUT.on) {                                        // Sal's warm-up always throws at a full rack
      G.standing = new Array(10).fill(true);
      Scene.setRack(null);
    } else if (DRILL) {                                         // every ball of a drill gets the same fresh layout
      G.standing = drillRack() || new Array(10).fill(true);
      Scene.setRack(drillRack());
      if (!flick) fixCurve();
      startClock();
    } else if (G.ball === 1) {
      G.standing = [true, true, true, true, true, true, true, true, true, true];
      Scene.setRack(null);
    } else {
      Scene.setRack(G.standing.slice());
    }
    // keep last power/curve/spin (nice for fine-tuning); recentre the aim
    G.aim = 0;
    Scene.placeBall(aimToWorld(G.aim));
    setPhase('setup');
    updateLabels();
    syncSliders();
    updatePreview();
  }

  function setPhase(p) {
    G.phase = p;
    const inSetup = (p === 'setup');
    el.setup.classList.toggle('hidden', !inSetup || flick);
    el.pad.classList.toggle('hidden', !inSetup || !flick);
    el.needle.classList.toggle('hidden', !(swing && (inSetup || p === 'rolling')));
    needlePlace();
    el.btnThrow.disabled = !inSetup;
    el.phaseHint.classList.toggle('hidden', !inSetup || TUT.on || (DRILL ? DR.i > 0 : G.frame > 0 || G.ball > 1));
    if (inSetup) el.phaseHint.textContent = DRILL ? drillGoal() : swing ? 'Drag to line up. Pull back and hold, then push when the needle is where you want it.' : flick ? 'Drag the ball to line up. Pull back, then flick.' : 'Aim for the pocket, just beside the head pin. More power drifts wider.';
  }

  function updateLabels() {
    if (TUT.on) { el.frameLabel.textContent = 'Warm-up'; el.ballLabel.textContent = 'Ball ' + (TUT.step + 1) + ' of ' + TUT_LINES.length; el.leagueLine.textContent = 'Does not count'; return; }
    if (DRILL) {
      el.frameLabel.textContent = 'Ball ' + Math.min(DR.i + 1, DRILL.tries) + ' of ' + DRILL.tries;
      el.ballLabel.textContent = DRILL.clock && G.phase === 'setup' ? 'Throw in ' + Math.max(0, DR.left) : DRILL.name;
      const need = DRILL.need.find((n) => n > DR.hits);
      el.leagueLine.textContent = need ? need - DR.hits + ' more for a star' : 'Three stars';
      return;
    }
    el.frameLabel.textContent = 'Frame ' + Math.min(G.frame + 1, 10);
    el.ballLabel.textContent = 'Ball ' + G.ball;
    const n = night();
    if (!n) { el.leagueLine.textContent = 'Practice'; return; }
    // live head-to-head: opponent's game reveals frame-by-frame alongside yours
    el.leagueLine.textContent = 'Beat ' + n.oppScore;
    if (n.oppCum && G.frame > 0) {
      el.oppTotal.textContent = n.oppCum[Math.min(G.frame - 1, 9)];
    } else el.oppTotal.textContent = '0';
  }

  // narrate the opponent's frame after yours completes (their game was
  // pre-simulated when the night was locked in)
  function revealOppFrame(i) {
    const n = night();
    if (!n || !n.oppFrames || i < 0 || i > 9) return;
    const rolls = n.oppFrames[i];
    const first = rolls[0] || 0;
    let msg, mood = 'neutral';
    if (first === 10) { msg = `${n.opp}: strike`; mood = 'smug'; }
    else if (first + (rolls[1] || 0) === 10) { msg = `${n.opp}: spare`; mood = 'smile'; }
    else { msg = `${n.opp}: ${first + (rolls[1] || 0)} pins`; mood = first + (rolls[1] || 0) <= 6 ? 'angry' : 'neutral'; }
    const r = RIVAL();
    setTimeout(() => { toast(msg, 1300, 'opp'); if (r) face(el.faceOpp, r, mood); if (n.oppCum) el.oppTotal.textContent = n.oppCum[i]; }, 500);
  }

  // `shot` comes from a flick; the Throw button and the keyboard send the sliders
  function throwBall(shot) {
    if (G.phase !== 'setup') return;
    if (flick && !(shot && shot.power != null)) {       // only a drill's shot clock gets here: a weak, loose ball
      if (!(DRILL && DRILL.clock && DR.left <= 0)) return;
      shot = flickLimits({ power: FLICK.late.power, curve: 0, spin: 0.4, endX: aimToWorld(G.aim), loose: FLICK.late.loose });
    }
    if (!flick || !shot || shot.power == null) shot = { power: G.power, curve: G.curve, spin: G.spin };
    flickReset();
    if (DRILL) stopClock();
    setPhase('rolling');
    sfx('roll', 18.4 / (4.3 + 5.5 * shot.power));    // the rumble lasts until the ball reaches the pins
    Scene.roll(shot);
  }

  // ---------- the flick throw ----------
  // One touch does it all. Moving sideways slides the ball along the foul line.
  // Moving down pulls the ball back; from the lowest point, moving up is the throw,
  // and lifting the thumb lets go. A straight swipe up with no pull-back throws too.
  const FL = { id: null, mode: null, x0: 0, y0: 0, aim0: 0, lastX: 0, lastY: 0, pts: [], topY: 0 };
  function flickReset() {
    if (FL.id != null && el.pad) { try { el.pad.releasePointerCapture(FL.id); } catch (e) { /* already gone */ } }
    FL.id = null; FL.mode = null; FL.pts = [];
  }
  const sample = (e) => ({ x: e.clientX, y: e.clientY, t: e.timeStamp });
  const backOf = (y) => clamp((y - FL.y0) / (FLICK.pullPx * window.innerHeight), 0, 1.1);
  function padDown(e) {
    if (!flick || G.phase !== 'setup' || FL.id != null || (window.UI && UI.windows)) return;
    if (window.GameAudio) GameAudio.resume();
    FL.id = e.pointerId; FL.mode = 'slide';
    FL.x0 = FL.lastX = e.clientX; FL.y0 = FL.lastY = e.clientY; FL.aim0 = G.aim; FL.pts = [sample(e)];
    try { el.pad.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
    e.preventDefault();
  }
  function padMove(e) {
    if (e.pointerId !== FL.id || G.phase !== 'setup') return;
    // a phone reports several positions per frame; the stroke's shape needs all of them
    const list = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    (list.length ? list : [e]).forEach(padPoint);
    e.preventDefault();
  }
  function padPoint(e) {
    const p = sample(e), x = p.x, y = p.y;
    if (FL.mode === 'slide') {
      const sx = Math.abs(x - FL.lastX), sy = Math.abs(y - FL.lastY);
      if (sx > sy * 2) FL.y0 += (y - FL.y0) * 0.25;        // a sideways drag is never dead level: let the line follow it
      if (Math.abs(y - FL.y0) < 8) FL.pts = [p];           // where a throw would start from
      if (y - FL.y0 > FLICK.slop) { FL.mode = 'pull'; FL.pts = [p]; needleStart(p.t); }
      else if (FL.y0 - y > FLICK.slop) { FL.mode = 'flick'; FL.pts.push(p); FL.topY = y; }
      else {
        const half = (Scene.LANE_HW - 0.12) * Scene.pxPerMetre();
        G.aim = clamp(FL.aim0 + (x - FL.x0) / half / 0.7, -1, 1);   // 0.7: the camera follows the ball a little
        updatePreview();
      }
    } else if (FL.mode === 'pull') {
      if (y >= FL.pts[0].y) FL.pts = [p];                  // still going back: the throw starts from the lowest point
      else {
        // a thumb that paused at the bottom: the stroke's clock starts when it moves again
        if (FL.pts.length === 1 && p.t - FL.pts[0].t > 40) FL.pts[0].t = p.t - 16;
        FL.pts.push(p); if (FL.pts[0].y - y > 10) { FL.mode = 'flick'; FL.topY = y; }
      }
    } else if (FL.mode === 'flick') {
      FL.pts.push(p);
      if (y < FL.topY) FL.topY = y;
      else if (y - FL.topY > 26) { FL.mode = 'pull'; FL.pts = [p]; }     // changed their mind: wind up again
    }
    FL.lastX = x; FL.lastY = y;
    if (FL.mode !== 'slide') Scene.windUp(aimToWorld(G.aim), backOf(y));
  }
  function padUp(e) {
    if (e.pointerId !== FL.id) return;
    const mode = FL.mode, pts = FL.pts;
    flickReset();
    if (G.phase !== 'setup') return;
    let shot = (mode === 'flick' && e.type === 'pointerup') ? readFlick(pts) : null;
    if (shot && swing && NEEDLE.t0 == null) { shot = null; toast('Pull back first', 1000); Scene.windUp(aimToWorld(G.aim), 0); updatePreview(); return; }
    if (shot && swing) {                                   // the push is only the power: hook is the needle, direction is the line
      const v = needleAt(pts[1].t), h = Math.abs(v) < FLICK.needleDead ? 0 : v;
      shot.curve = h; shot.spin = 0.4 + 0.6 * Math.abs(h); shot.endX = aimToWorld(G.aim);
      needleStop(v);
    } else needleStop(0);
    if (shot) { throwFlick(shot); return; }
    if (mode !== 'slide') { Scene.windUp(aimToWorld(G.aim), 0); if (e.type === 'pointerup') toast(mode === 'pull' ? 'Now flick forward' : 'Flick faster', 1000); }
    updatePreview();
  }

  // ---------- the swing throw's needle ----------
  // It starts swinging from the centre when the ball is pulled back, and is read at the
  // moment the thumb starts forward. Times are event timestamps (the same clock as rAF).
  // It starts from a different spot each time, so there is no rhythm to learn by heart.
  const NEEDLE = { t0: null, ph: 0, raf: 0 };
  const needleAt = (t) => Math.sin(NEEDLE.ph + (t - NEEDLE.t0) / 1000 * 2 * Math.PI * clamp(steadyK, 0.5, 1.3) / FLICK.needleSecs);
  const needlePaint = (v) => { if (el.needleMark) el.needleMark.style.left = (50 + v * 50) + '%'; };
  function needleStart(t) {
    if (!swing) return;
    NEEDLE.t0 = t; NEEDLE.ph = Math.random() * 2 * Math.PI; cancelAnimationFrame(NEEDLE.raf);
    const tick = (now) => {
      if (NEEDLE.t0 == null || (FL.mode !== 'pull' && FL.mode !== 'flick')) return;
      if (FL.mode === 'pull') needlePaint(needleAt(now));          // it freezes the moment the thumb starts forward
      NEEDLE.raf = requestAnimationFrame(tick);
    };
    NEEDLE.raf = requestAnimationFrame(tick);
  }
  // Sal's warm-up panel sits where the gauge normally does, so the gauge drops just below it (and to the left of the lane on a sideways phone)
  function needlePlace() {
    if (!el.needle) return;
    const up = el.coach && !el.coach.classList.contains('hidden');
    el.needle.style.top = up ? Math.round(el.coach.getBoundingClientRect().bottom + 6) + 'px' : '';
    el.needle.classList.toggle('side', up && window.innerWidth > window.innerHeight);   // sideways phone: beside the lane, off the ball
  }
  function needleStop(v) { cancelAnimationFrame(NEEDLE.raf); NEEDLE.t0 = null; needlePaint(v); }

  // Turn the thumb's stroke into a throw. Returns null for a stroke too short or too slow to be one.
  function readFlick(pts) {
    if (!pts || pts.length < 2) return null;
    const a = pts[0], b = pts[pts.length - 1];
    const dx = b.x - a.x, dy = a.y - b.y, len = Math.hypot(dx, dy);
    if (dy < FLICK.minLen) return null;
    // POWER: the fastest 60 ms of the stroke
    let v = 0;
    for (let i = 0, j = 1; i < pts.length - 1; i++) {
      while (j < pts.length - 1 && pts[j].t - pts[i].t < 60) j++;
      const dt = pts[j].t - pts[i].t;
      if (dt >= 20) v = Math.max(v, Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y) / dt);
    }
    if (!v) v = len / Math.max(16, b.t - a.t);
    if (v < 0.18) return null;
    const speedF = clamp((v - FLICK.speedMin) / (FLICK.speedMax - FLICK.speedMin), 0, 1);
    const lenF = clamp((len - FLICK.minLen) / (FLICK.lenFull * window.innerHeight - FLICK.minLen), 0, 1);
    const power = clamp(speedF * (FLICK.lenFloor + (1 - FLICK.lenFloor) * lenF), 0, 1);
    // DIRECTION: the line from where the stroke began to where the thumb let go
    const ang = clamp(Math.atan2(dx, dy), -0.9, 0.9);
    // every point as (distance along that line, distance off it to the right)
    const ux = dx / len, uy = -dy / len;
    const sd = pts.map((p) => [(p.x - a.x) * ux + (p.y - a.y) * uy, (p.x - a.x) * -uy + (p.y - a.y) * ux]);
    // HOOK: how far the stroke turns between its first and second half
    let mid = sd[0];
    for (const q of sd) if (Math.abs(q[0] - len / 2) < Math.abs(mid[0] - len / 2)) mid = q;
    let turn = 0;
    if (pts.length >= 4 && mid[0] > len * 0.2 && mid[0] < len * 0.8) turn = Math.atan2(-mid[1], len - mid[0]) - Math.atan2(mid[1], mid[0]);
    // the ball breaks the way the thumb curled: a stroke that ends turning left hooks left
    const curve = Math.sign(turn) * Math.pow(clamp((Math.abs(turn) - FLICK.hookDead) / (FLICK.hookFull - FLICK.hookDead), 0, 1), FLICK.hookEase);
    // SHAKE: what is left of the stroke once a smooth bend is taken out of it
    let shake = 0;
    if (pts.length >= 6) {
      // least-squares fit of off = k * along * (len - along): the smooth arc through both ends
      let num = 0, den = 0;
      for (const q of sd) { const f = q[0] * (len - q[0]); num += f * q[1]; den += f * f; }
      const k = den ? num / den : 0;
      let sum = 0;
      for (const q of sd) { const r = q[1] - k * q[0] * (len - q[0]); sum += r * r; }
      shake = clamp((Math.sqrt(sum / sd.length) / len - FLICK.shakeFree) / (FLICK.shakeFull - FLICK.shakeFree), 0, 1);
    }
    // a hooked ball starts out the way the stroke began; the curl is the hook, not the aim
    const out = clamp(ang + Math.abs(curve) * Math.atan2(mid[1], Math.max(1, mid[0])), -0.9, 0.9);
    return { power, curve, spin: 0.4 + 0.6 * Math.abs(curve), ang, shake,
      endX: aimToWorld(G.aim) + FLICK.reach * Math.tan(out), loose: 1 + FLICK.shakeDrift * shake };
  }
  // a drill that forces the hook or the power still does, however you flicked
  function flickLimits(shot) {
    const mc = DRILL && DRILL.minCurve, mp = DRILL && DRILL.minPower;
    if (mc && Math.abs(shot.curve) < mc) { shot.curve = (shot.curve < 0 ? -mc : mc); shot.spin = 0.4 + 0.6 * mc; }
    if (mp && shot.power < mp) shot.power = mp;
    return shot;
  }
  let readT = null;
  function throwFlick(shot) {
    flickLimits(shot);
    TUT.last = shot;
    const c = Math.round(Math.abs(shot.curve) * 100);
    el.read.innerHTML = '<span>Power <b>' + Math.round(shot.power * 100) + '</b></span><span>' + (c ? 'Hook ' + (shot.curve > 0 ? 'right' : 'left') + ' <b>' + c + '</b>' : 'Straight') +
      '</span><span class="' + (shot.shake < 0.2 ? 'ok' : shot.shake < 0.6 ? 'mid' : 'bad') + '">' + (shot.shake < 0.2 ? 'Smooth' : shot.shake < 0.6 ? 'A bit shaky' : 'Shaky') + '</span>';
    el.read.classList.remove('hidden');
    clearTimeout(readT); readT = setTimeout(() => el.read.classList.add('hidden'), 2600);
    throwBall(shot);
  }
  function setThrowMode(m) {
    flick = m !== 'sliders'; swing = m === 'swing'; store('pk_throw', m);
    document.body.classList.toggle('flick', flick);
    if (G.phase === 'setup') { setPhase('setup'); syncSliders(); updatePreview(); }
  }

  // ---------- Sal's warm-up: three throws that do not count, the first time you flick ----------
  const TUT = { on: false, step: 0, last: null, wait: null };
  const TUT_FLICK = [
    'Drag the ball left or right to line up. Then pull it back and flick forward. A faster flick is a harder throw.',
    'Now hook one. Curl your thumb left or right as you flick, and the ball breaks that way near the pins.',
    'Last one. A smooth flick goes where you sent it. A shaky one drifts. Take your time.',
  ];
  const TUT_SWING = [
    'Drag the ball left or right to line up. Pull back and hold: the needle starts to swing. Push forward while it is in the middle for a straight ball.',
    'Now hook one. Pull back, wait until the needle is out to one side, then push. The ball breaks that way near the pins.',
    'Last one. A longer, faster push is a harder throw, and a harder throw drifts more. Take your time.',
  ];
  let TUT_LINES = TUT_FLICK;
  const tutKey = () => (swing ? 'pk_swing_tut' : 'pk_flick_tut');
  function coach(text, mood) {
    el.coach.classList.remove('hidden');
    face(el.coachFace, 'sal', mood || 'neutral');
    el.coachText.textContent = text;
    needlePlace();
  }
  function tutStart() { TUT_LINES = swing ? TUT_SWING : TUT_FLICK; TUT.on = true; TUT.step = 0; clearTimeout(TUT.wait); TUT.wait = null; coach(TUT_LINES[0], 'smile'); }
  function tutEnd() {
    TUT.on = false; store(tutKey(), '1'); clearTimeout(TUT.wait); TUT.wait = null;
    el.coach.classList.add('hidden');
    freshFrames(); G.frame = 0; G.ball = 1; G.gutters = 0;
    renderSheet(); startTurn();
    toast(DRILL ? 'Now the drill' : 'Now it counts', 1400);
  }
  function tutSettled(res) {
    const n = res.down.length, s = TUT.last || {};
    let say;
    if (swing) say = TUT.step === 0 ? (s.curve ? 'The needle was off centre, so it hooked. ' + n + ' down.' : 'Dead centre. ' + n + ' down.')
      : TUT.step === 1 ? (!s.curve ? 'That one ran straight. Let the needle swing further out before you push.' : 'There is the hook. ' + n + ' down.')
      : (s.power < 0.3 ? 'Soft. Pull back further and push faster for more power. ' : '') + 'That is all there is to it.';
    else if (TUT.step === 0) say = res.gutter && !n ? 'In the gutter. Flick straight up the lane.' : s.power < 0.3 ? n + ' down. Soft, though. Flick faster for more power.' : n + ' down. Good.';
    else if (TUT.step === 1) say = !s.curve ? 'That one ran straight. Curl your thumb more as you let go.' : 'There is the hook. ' + n + ' down.';
    else say = (s.shake >= 0.2 ? 'A little shaky, so it drifted. ' : n >= 8 ? 'Clean. ' : 'Smooth enough. ') + 'That is all there is to it.';
    coach(say, n >= 8 ? 'happy' : 'neutral');
    TUT.wait = setTimeout(tutNext, 4500);              // time to read her; Next moves on sooner
  }
  // on to the next warm-up throw (or the real game), whether or not this one was thrown
  function tutNext() {
    if (!TUT.on || (G.phase !== 'setup' && !TUT.wait)) return;     // not while a ball is rolling
    clearTimeout(TUT.wait); TUT.wait = null;
    TUT.step++;
    if (TUT.step >= TUT_LINES.length) { tutEnd(); return; }
    coach(TUT_LINES[TUT.step]); startTurn();
  }

  // called by Scene when the ball + pins settle
  function onSettled(res) {
    if (TUT.on) { tutSettled(res); return; }
    if (DRILL) { drillSettled(res); return; }
    let downNow = 0;
    const newStanding = G.standing.slice();
    for (const idx of res.down) {
      if (newStanding[idx]) { newStanding[idx] = false; downNow++; }
    }
    G.standing = newStanding;
    recordRoll(downNow);
    computeScores();
    renderSheet();

    const remaining = G.standing.filter(Boolean).length;
    if (res.gutter && downNow === 0) G.gutters++;
    checkBets();
    if (res.gutter && downNow === 0) { toast('Gutter ball'); youMood('sad', 2200); sfx('bad'); }
    else if (downNow === 10 && (G.ball === 1 || remaining === 0 && fresh10())) { toast('STRIKE!', 1600, 'big'); youMood('happy', 2600); sfx('strike'); }
    else if (G.ball >= 2 && remaining === 0) { toast('SPARE!', 1500, 'big'); youMood('smile', 2400); sfx('strike'); }
    else if (downNow === 0) { toast('No pins'); youMood('sad', 1800); }
    else { toast(downNow + (downNow === 1 ? ' pin' : ' pins')); if (downNow >= 8) youMood('smile', 1600); }

    setTimeout(advanceAfterRoll, 1200);
  }

  // its own callout, so the pin count and the other team's frame do not talk over it
  let betEl = null, betT = null;
  function betToast(msg) {
    if (!betEl) { betEl = document.createElement('div'); document.body.appendChild(betEl); }
    betEl.className = 'callout bet hidden'; betEl.textContent = msg;
    void betEl.offsetWidth; betEl.classList.remove('hidden');
    clearTimeout(betT); betT = setTimeout(() => betEl.classList.add('hidden'), 2400);
  }
  // call out a side bet the moment it is won
  function checkBets() {
    const n = night();
    if (!n || !n.goals) return;
    n.goals.forEach((g, i) => {
      if (G.betsWon[i] || !L.betWon(g, detail().frames, gameTotal(), n)) return;
      G.betsWon[i] = true;
      const b = L.betInfo(g);
      setTimeout(() => { betToast((b.from === 'gus' ? "Gus's goal" : 'Side bet') + ' won: +$' + b.pay); sfx('coin'); }, 700);
    });
  }

  // in the 10th, a ball thrown at a fresh rack that takes all ten is a strike too
  function fresh10() { const r = G.frames[G.frame].rolls; return G.frame === 9 && r.length >= 2 && (r[r.length - 2] === 10 || (r.length === 3 && r[0] + r[1] === 10)); }

  function advanceAfterRoll() {
    const fr = G.frames[G.frame];
    const remaining = G.standing.filter(Boolean).length;

    if (G.frame < 9) {
      const strike = (G.ball === 1 && remaining === 0);
      if (strike || G.ball === 2) { nextFrame(); }
      else { G.ball = 2; startTurn(); }
      return;
    }

    // 10th frame: up to 3 balls, bonus on strike/spare
    const r = fr.rolls;
    const firstTwo = (r[0] || 0) + (r[1] || 0);
    const earnedBonus = r[0] === 10 || firstTwo === 10;
    if (G.ball === 1) {
      if (r[0] === 10) G.standing = new Array(10).fill(true);
      G.ball = 2; startTurn(); return;
    }
    if (G.ball === 2) {
      if (earnedBonus) {
        if ((r[0] === 10 && r[1] === 10) || firstTwo === 10) G.standing = new Array(10).fill(true);
        G.ball = 3; startTurn(); return;
      }
      endGame(); return;
    }
    endGame();
  }

  function nextFrame() {
    revealOppFrame(G.frame);   // their frame N plays out after yours
    G.frame++;
    G.ball = 1;
    if (G.frame >= FRAMES) { endGame(); return; }
    startTurn();
  }

  function endGame() {
    G.phase = 'gameover';
    el.setup.classList.add('hidden'); el.phaseHint.classList.add('hidden');
    if (DRILL) { stopClock(); endDrill(); el.results.classList.remove('hidden'); renderSheet(); return; }
    const total = gameTotal();
    const row = (a, b) => `<div class="res-line"><span>${a}</span><b>${b}</b></div>`;

    // the challenge match: money off the bank note if you beat the pro
    if (night() && CHALLENGE) {
      const r = L.recordChallenge(total, detail());
      el.resultTitle.textContent = r.win ? 'You beat The Closer' : 'Dutch takes it';
      el.oppTotal.textContent = r.oppScore;
      el.resultBody.innerHTML =
        `<div class="big-score">${r.you}<span class="vs2">VS</span><span class="them">${r.oppScore}</span></div>` +
        (r.win ? (r.cut ? row('Off the bank note', '$' + r.cut) : '') + (r.pay ? row('Prize money', '+$' + r.pay) : '')
               : row('The note', 'unchanged')) +
        row('Cash', '$' + r.money) +
        `<p class="res-note">${r.win ? 'Vale is going to hate this.' : 'He will give you another shot next week.'}</p>`;
      el.btnAgain.classList.add('hidden');
      el.btnHub.textContent = 'Back to the alley';
      youMood(r.win ? 'happy' : 'sad'); face(el.faceOpp, 'dutch', r.win ? 'sad' : 'smug');
      sfx(r.win ? 'fanfare' : 'lose');
    }
    // a league night? record it against this week's opponent and advance the season
    else if (night()) {
      const rival = RIVAL();
      const r = L.recordNight(total, detail());
      el.resultTitle.textContent = r.win ? 'You win the night' : 'Tough night';
      el.oppTotal.textContent = r.oppScore;
      el.resultBody.innerHTML =
        `<div class="big-score">${r.you}<span class="vs2">VS</span><span class="them">${r.oppScore}</span></div>` +
        row(r.win ? 'Beat the ' + r.opp : 'Lost to the ' + r.opp, (r.win ? 'Win bonus' : 'Night pay') + ' $' + r.pay) +
        (r.evPay ? row(r.evName, '+$' + r.evPay) : '') +
        r.bets.map((b) => `<div class="res-line bet ${b.won ? 'won' : 'lost'}"><span>${b.text}</span><b>${b.won ? '+$' + b.pay : 'missed'}</b></div>`).join('') +
        (r.purse ? row('League champions purse', '+$' + r.purse) : '') +
        row('League standing', '#' + r.rank) + row('Cash', '$' + r.money) +
        `<p class="res-note">${r.done ? 'That was the last night of the season.' : 'A new week starts at the alley.'}</p>`;
      el.btnAgain.classList.add('hidden');
      el.btnHub.textContent = r.done ? 'See how it ended' : 'Back to the alley';
      youMood(r.win ? 'happy' : 'sad'); if (rival) face(el.faceOpp, rival, r.win ? 'angry' : 'smug');
      sfx(r.win ? 'fanfare' : 'lose');
    } else {
      if (L) L.recordPractice(total, detail());
      el.resultTitle.textContent = 'Practice game';
      el.resultBody.innerHTML = `<div class="big-score">${total}</div>` +
        row('Your best ever', Math.max(total, (L && L.best) || 0)) +
        `<p class="res-note">${total >= 200 ? 'That would win most league nights.' : total >= 150 ? 'Solid game.' : 'The lanes are always open.'}</p>`;
      el.btnAgain.classList.remove('hidden');
      el.btnHub.textContent = 'Back to the alley';
      sfx('good');
    }
    el.results.classList.remove('hidden');
    renderSheet();
  }

  function newGame() {
    if (window.GameAudio) { GameAudio.resume(); GameAudio.startMusic(); }   // unlock audio on the PLAY gesture
    G.frame = 0; G.ball = 1; G.phase = 'setup'; G.gutters = 0; G.betsWon = {};
    DR.i = 0; DR.hits = 0; DR.marks = []; DR.racks = DRILL ? L.drillRacks(DRILL.id) : null;
    freshFrames();
    el.title.classList.add('hidden');
    el.results.classList.add('hidden');
    el.coach.classList.add('hidden'); TUT.on = false;
    if (flick && (TUT.ask || !store(tutKey()))) { TUT.ask = false; tutStart(); }
    startTurn();
    renderSheet();
  }

  // ---------- input ----------
  function bindInput() {
    $('btn-play').addEventListener('click', newGame);
    el.btnAgain.addEventListener('click', newGame);
    if (el.btnHub) el.btnHub.addEventListener('click', leave);
    $('link-hub').addEventListener('click', leave);
    const q = $('btn-quit');
    if (q) {
      q.appendChild(Icons.el('door', 1));
      q.addEventListener('click', () => {
        if (G.phase === 'title' || G.phase === 'gameover') { leave(); return; }
        const out = () => { if (DRILL) stopClock(); leave(); };
        UI.confirm('Leave the lane?', night() ? (CHALLENGE ? 'The match is not finished. Your frames so far are lost, but Dutch will wait.' : 'This league night is not finished. Your frames so far are lost, but the match stays on the schedule.') : DRILL ? 'Stop this drill? The balls so far will not count.' : 'End this practice game?', 'Leave', 'Keep bowling', out);
      });
    }
    el.btnThrow.addEventListener('click', () => throwBall());
    el.pad.addEventListener('pointerdown', padDown);
    el.pad.addEventListener('pointermove', padMove);
    el.pad.addEventListener('pointerup', padUp);
    el.pad.addEventListener('pointercancel', padUp);
    $('coach-next').addEventListener('click', () => { sfx('tick'); tutNext(); });
    $('coach-skip').addEventListener('click', () => { if (TUT.on && (G.phase === 'setup' || TUT.wait)) { sfx('tick'); tutEnd(); } });
    // the card before a game: pick how to throw, or ask Sal to show you again
    const bm = $('btn-mode'), bh = $('btn-howto');
    const paintMode = () => { bm.textContent = MODE_NAME[throwMode()]; bh.classList.toggle('hidden', !flick); bh.classList.toggle('teal', !!TUT.ask); bh.classList.toggle('ghost', !TUT.ask); };
    bm.addEventListener('click', () => { sfx('tick'); setThrowMode(MODES[(MODES.indexOf(throwMode()) + 1) % MODES.length]); paintMode(); });
    bh.addEventListener('click', () => { sfx('tick'); TUT.ask = !TUT.ask; paintMode(); });
    paintMode();

    const sliderMap = [
      [el.sAim, (v) => { G.aim = clamp(v / 100, -1, 1); }],
      [el.sPower, (v) => { G.power = clamp(v / 100, 0, 1); }],
      [el.sCurve, (v) => { G.curve = clamp(v / 100, -1, 1); }],
      [el.sSpin, (v) => { G.spin = clamp(v / 100, 0, 1); }],
    ];
    for (const [slider, apply] of sliderMap) {
      slider.addEventListener('input', () => {
        apply(parseFloat(slider.value));
        if (DRILL && (DRILL.minCurve || DRILL.minPower)) { fixCurve(); if (slider === el.sCurve) slider.value = Math.round(G.curve * 100); if (slider === el.sPower) slider.value = Math.round(G.power * 100); }
        paintValues();
        updatePreview();
      });
    }

    window.addEventListener('keydown', (e) => {
      if (window.UI && UI.windows) return;
      const typing = document.activeElement && document.activeElement.tagName === 'INPUT';
      if (e.key === 'Enter' || e.key === ' ') {
        if (G.phase === 'title') newGame();
        else if (G.phase === 'gameover') {
          if (el.btnAgain.classList.contains('hidden')) leave();
          else newGame();
        }
        else if (G.phase === 'setup' && !flick) throwBall();
        e.preventDefault();
        return;
      }
      if (typing) return;   // let a focused slider use its own arrow keys
      if (G.phase === 'setup' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        G.aim = clamp(G.aim + (e.key === 'ArrowLeft' ? -AIM_STEP : AIM_STEP), -1, 1);
        syncSliders();
        updatePreview();
        e.preventDefault();
      }
    });
  }

  // ---------- boot ----------
  function boot() {
    cacheEl();
    document.body.classList.toggle('flick', flick);
    PX.uiScale(220, (dw, dh) => (dh > dw ? 200 : 300));
    const up = (L && L.upgrades) || {};
    Scene.init($('game'), { wax: !!up.wax, disco: !!up.disco, sign: !!up.sign });
    Scene.onSettled = onSettled;
    Scene.onImpact = (k) => sfx('hit', k);
    Scene.onClack = (k) => sfx('clack', k);
    Scene.setInset($('pincam'));
    bindInput();
    freshFrames();
    renderSheet();
    updateLabels();
    syncSliders();
    // equip the ball chosen in the Pro Shop (weight -> pin carry, hook, colour)
    const ball = (L && L.equippedBall()) || { name: 'House Ball', weight: 12, hook: 1, color: 0x1b9be0 };
    const n = night(), rival = RIVAL();
    // this week's lane condition changes how much the ball hooks (practice uses it too)
    const cond = DRILL ? { oil: DRILL.oil || 'house' } : n || (L && !L.done ? L.beginNight() : null);
    const oil = (L && cond && L.OIL[cond.oil]) || { name: 'House shot', desc: 'The usual oil. Nothing tricky.', hook: 1 };
    steadyK = (L ? L.steady() : 1) * (ball.steady || 1);
    Scene.setBall(Object.assign({}, ball, { hook: ball.hook * oil.hook, steady: steadyK }));
    if (DRILL && DRILL.blind) Scene.setGuide(false);
    face(el.faceYou, 'you', 'neutral'); face($('pre-you'), 'you', 'smile');
    if (n && rival) {
      face(el.faceOpp, rival, 'neutral'); face($('pre-opp'), rival, 'smug');
      el.oppName.textContent = n.opp; el.oppTotal.textContent = '0';
      $('pre-opp-name').textContent = n.opp;
      $('pre-title').textContent = CHALLENGE ? 'The Vale Invitational' : 'Week ' + n.week + ' - League night';
      $('title-league').innerHTML = CHALLENGE ? 'Beat his <b>' + n.oppScore + '</b>. One game, no second chances.' : 'Beat their <b>' + n.oppScore + '</b> to win the night.';
    } else {
      $('face-opp').classList.add('hidden'); $('pre-opp').parentNode.classList.add('hidden');
      document.querySelector('.vsbig').classList.add('hidden'); $('vsx').classList.add('hidden'); $('opp-box').classList.add('hidden');
      $('pre-title').textContent = DRILL ? "Sal's clinic: " + DRILL.name : 'Practice game';
      if (DRILL) {
        const tw = []; if (DRILL.blind) tw.push('No guide line'); if (DRILL.clock) tw.push(DRILL.clock + ' seconds a ball'); if (DRILL.minPower) tw.push('full power'); if (DRILL.minCurve) tw.push('forced hook');
        $('title-league').innerHTML = drillGoal() + (tw.length ? '<br><b>' + tw.join(', ') + '.</b>' : '') + '<br>' + DRILL.tries + ' balls. Stars at <b>' + DRILL.need.join('</b>, <b>') + '</b> good ones.' + (DRILL.stars ? '<br>Your best: ' + DRILL.best + ' of ' + DRILL.tries + '.' : '');
        $('btn-play').textContent = 'Start';
        document.querySelector('.who .nm').textContent = 'Good balls';
      } else $('title-league').textContent = 'No stakes. Roll for a high score.';
    }
    const pb = $('pre-ball');
    pb.appendChild(Icons.el('ball', 1, '#' + ('000000' + ball.color.toString(16)).slice(-6)));
    pb.appendChild(document.createTextNode(ball.name + ', ' + ball.weight + ' lb'));
    // lane condition, side bets and tonight's event on the pre-match card
    const pc = $('pre-cond');
    const line = (icon, a, b, cls) => { const d = document.createElement('div'); d.className = 'res-line' + (cls ? ' ' + cls : ''); d.appendChild(Icons.el(icon, 0.84)); const sp = document.createElement('span'); sp.innerHTML = a; d.appendChild(sp); if (b) { const e = document.createElement('b'); e.textContent = b; d.appendChild(e); } pc.appendChild(d); };
    line('drop', '<i>' + oil.name + '.</i> ' + oil.desc, '', 'cond');
    if (DRILL && DRILL.tip) line('target', DRILL.tip, '');
    if (n && n.goals) n.goals.forEach((g) => { const b = L.betInfo(g); line('target', b.text, '+$' + b.pay); });
    const ev = n && !CHALLENGE && L.event;
    if (ev && ev.kind === 'bowl') line(ev.icon, '<i>' + ev.name + '.</i> ' + ev.desc, '', 'cond');
    if (window.UI) UI.fadeIn();
    // for automated checks: finish a game from a list of frames
    window.__bowl = { G, oil, DR, DRILL, FLICK, TUT, NEEDLE, readFlick, finish(rolls, gutters) { rolls.forEach((r, i) => { G.frames[i].rolls = r.slice(); }); G.gutters = gutters || 0; G.frame = 9; computeScores(); renderSheet(); endGame(); } };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
