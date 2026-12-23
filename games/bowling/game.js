// game.js — Pin Kings: state machine, the power/curve/spin shot, scoring & UI.
// Drives the 3D `Scene`. Loaded after scene3d.js.
//
// THE SHOT (the heart of the game): you DELIBERATELY dial in your shot, then
// throw. Adjust AIM (where you stand), POWER, CURVE (hook side & amount) and
// SPIN (rev rate; amplifies the back-end hook) with the sliders. A live line on
// the lane previews exactly where the ball will go — then hit THROW.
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
  const night = () => ((PRACTICE || !L) ? null : CHALLENGE ? L.challenge : MODE === 'challenge' ? null : L.activeNight());
  const RIVAL = () => { const n = night(); return (n && window.Story) ? Story.rivalOf(n.opp) : null; };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const $ = (id) => document.getElementById(id);
  const sfx = (n, a) => { if (window.GameAudio) GameAudio.play(n, a); };
  const leave = () => { if (window.UI) UI.go('index.html'); else window.location.href = 'index.html'; };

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
    Scene.previewShot({ aimX: aimToWorld(G.aim), power: G.power, curve: G.curve, spin: G.spin });
  }

  // ---------- phase flow ----------
  function startTurn() {
    if (G.ball === 1) {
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
    el.setup.classList.toggle('hidden', !inSetup);
    el.btnThrow.disabled = !inSetup;
    el.phaseHint.classList.toggle('hidden', !inSetup || G.frame > 0 || G.ball > 1);
    if (inSetup) el.phaseHint.textContent = 'Aim for the pocket, just beside the head pin. More power drifts wider.';
  }

  function updateLabels() {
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

  function throwBall() {
    if (G.phase !== 'setup') return;
    setPhase('rolling');
    sfx('roll', 18.4 / (4.3 + 5.5 * G.power));       // the rumble lasts until the ball reaches the pins
    Scene.roll({ power: G.power, curve: G.curve, spin: G.spin });
  }

  // called by Scene when the ball + pins settle
  function onSettled(res) {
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
    freshFrames();
    el.title.classList.add('hidden');
    el.results.classList.add('hidden');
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
        UI.confirm('Leave the lane?', night() ? (CHALLENGE ? 'The match is not finished. Your frames so far are lost, but Dutch will wait.' : 'This league night is not finished. Your frames so far are lost, but the match stays on the schedule.') : 'End this practice game?', 'Leave', 'Keep bowling', leave);
      });
    }
    el.btnThrow.addEventListener('click', throwBall);

    const sliderMap = [
      [el.sAim, (v) => { G.aim = clamp(v / 100, -1, 1); }],
      [el.sPower, (v) => { G.power = clamp(v / 100, 0, 1); }],
      [el.sCurve, (v) => { G.curve = clamp(v / 100, -1, 1); }],
      [el.sSpin, (v) => { G.spin = clamp(v / 100, 0, 1); }],
    ];
    for (const [slider, apply] of sliderMap) {
      slider.addEventListener('input', () => {
        apply(parseFloat(slider.value));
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
        else if (G.phase === 'setup') throwBall();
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
    const cond = n || (L && !L.done ? L.beginNight() : null);
    const oil = (L && cond && L.OIL[cond.oil]) || { name: 'House shot', desc: 'The usual oil. Nothing tricky.', hook: 1 };
    Scene.setBall(Object.assign({}, ball, { hook: ball.hook * oil.hook }));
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
      $('pre-title').textContent = 'Practice game';
      $('title-league').textContent = 'No stakes. Roll for a high score.';
    }
    const pb = $('pre-ball');
    pb.appendChild(Icons.el('ball', 1, '#' + ('000000' + ball.color.toString(16)).slice(-6)));
    pb.appendChild(document.createTextNode(ball.name + ', ' + ball.weight + ' lb'));
    // lane condition, side bets and tonight's event on the pre-match card
    const pc = $('pre-cond');
    const line = (icon, a, b, cls) => { const d = document.createElement('div'); d.className = 'res-line' + (cls ? ' ' + cls : ''); d.appendChild(Icons.el(icon, 0.84)); const sp = document.createElement('span'); sp.innerHTML = a; d.appendChild(sp); if (b) { const e = document.createElement('b'); e.textContent = b; d.appendChild(e); } pc.appendChild(d); };
    line('drop', '<i>' + oil.name + '.</i> ' + oil.desc, '', 'cond');
    if (n && n.goals) n.goals.forEach((g) => { const b = L.betInfo(g); line('target', b.text, '+$' + b.pay); });
    const ev = n && !CHALLENGE && L.event;
    if (ev && ev.kind === 'bowl') line(ev.icon, '<i>' + ev.name + '.</i> ' + ev.desc, '', 'cond');
    if (window.UI) UI.fadeIn();
    // for automated checks: finish a game from a list of frames
    window.__bowl = { G, oil, finish(rolls, gutters) { rolls.forEach((r, i) => { G.frames[i].rolls = r.slice(); }); G.gutters = gutters || 0; G.frame = 9; computeScores(); renderSheet(); endGame(); } };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
