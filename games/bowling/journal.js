// journal.js — the player's journal: the story so far, quests, the people of
// Strike Valley, everything collected, and the record book. A window built on
// the UI kit; reads Story and League. Plain global `Journal`.
const Journal = (() => {
  'use strict';
  const L = window.League, S = window.Story;
  const h = UI.h;
  const TABS = [['story', 'Story', 'book'], ['quests', 'Quests', 'star'], ['people', 'People', 'chat'], ['stuff', 'Collection', 'trophy'], ['records', 'Records', 'cal'], ['awards', 'Awards', 'trophy']];
  let tab = 'story';

  // a copy of a portrait, optionally blacked out for people you have not met
  function face(id, mood, hidden) {
    const src = Chars.portrait(id, mood || 'neutral');
    const cv = h('canvas', 'j-face'); cv.width = src.width; cv.height = src.height;
    const g = cv.getContext('2d'); g.drawImage(src, 0, 0);
    if (hidden) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#1c1432'; g.fillRect(0, 0, cv.width, cv.height); }
    return cv;
  }
  const bar = (a, b, cls) => '<span class="px-bar ' + (cls || '') + '"><i style="width:' + Math.round(Math.min(1, b ? a / b : 0) * 100) + '%"></i></span>';
  const money = (n) => '$' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  // ---------------- Story ----------------
  function story(el) {
    const c = S.chapter();
    el.appendChild(h('div', 'j-chap', 'CHAPTER ' + c.n));
    el.appendChild(h('div', 'j-title', c.title));
    el.appendChild(h('p', 'j-recap', c.recap));
    el.appendChild(h('div', 'j-goal', Icons.html('arrow', 0.84) + '<span>' + c.goal + '</span>'));
    if (S.ch >= 2) {
      const paid = L.notePaid, tot = L.noteTotal;
      el.appendChild(h('div', 'sect', 'THE BANK NOTE'));
      el.appendChild(h('div', 'j-note', Icons.html('bill', 1) + bar(paid, tot, 'gold') + '<b class="px-num">' + money(paid) + '</b><span class="px-dim">of ' + money(tot) + '</span>' +
        (L.noteLeft > 0 ? '' : '<span class="px-teal">PAID IN FULL</span>')));
    }
    // what is going on this week
    if (!L.done) {
      const n = L.beginNight(), ev = L.event, oil = L.OIL[n.oil] || L.OIL.house;
      el.appendChild(h('div', 'sect', 'THIS WEEK'));
      const box = h('div', 'px-list');
      const row = (icon, name, desc) => box.appendChild(h('div', 'px-row', Icons.html(icon, 1) + '<div class="grow"><div class="name">' + name + '</div><div class="desc">' + desc + '</div></div>'));
      row('trophy', 'League night: ' + n.opp, 'Beat ' + n.oppScore + ' to win the night.');
      row('drop', 'Lanes: ' + oil.name, oil.desc);
      n.goals.forEach((g) => { const b = L.betInfo(g); row('target', (b.from === 'gus' ? "Gus's goal" : 'Side bet') + ': ' + b.text, 'Pays $' + b.pay + ', win or lose.'); });
      if (ev) row(ev.icon, ev.name, ev.desc);
      el.appendChild(box);
    }
    const past = S.chapters().slice(0, -1);
    if (past.length) {
      el.appendChild(h('div', 'sect j-gap', 'THE STORY SO FAR'));
      past.forEach((p) => el.appendChild(h('p', 'j-past', '<b>' + p.n + '. ' + p.title + '.</b> ' + p.recap)));
    }
  }

  // ---------------- Quests ----------------
  function quests(el) {
    const qs = S.quests();
    const list = h('div', 'px-list');
    const TAG = { new: ['NEW', 'px-gold'], active: ['', ''], ready: ['READY!', 'px-teal'], done: ['COMPLETE', 'px-teal'] };
    for (const q of qs) {
      const name = Chars.SPEC[q.who].name;
      const row = h('div', 'px-row j-quest' + (q.state === 'ready' || q.state === 'new' ? ' on' : ''));
      row.appendChild(face(q.who, q.state === 'done' ? 'happy' : 'smile'));
      const main = h('div', 'grow');
      main.appendChild(h('div', 'name', q.title + (TAG[q.state][0] ? ' <span class="px-num ' + TAG[q.state][1] + '">' + TAG[q.state][0] + '</span>' : '')));
      main.appendChild(h('div', 'desc', q.blurb));
      if (q.state === 'new') main.appendChild(h('div', 'perk', 'Talk to ' + name + ' to start.'));
      else {
        const steps = h('div', 'j-steps');
        q.steps.forEach((sx, i) => {
          if (i > q.at && q.state !== 'done') return;                 // later steps stay a surprise
          const cur = sx.current, ready = cur && sx.prog[0] >= sx.prog[1];
          steps.appendChild(h('div', 'j-step' + (sx.done ? ' done' : ' cur'),
            Icons.html(sx.done ? 'check' : 'arrow', 0.67) + '<span>' + sx.text + '</span>' +
            (cur && !ready && sx.prog[1] > 1 ? '<span class="px-num px-dim">' + sx.prog[0] + '/' + sx.prog[1] + '</span>' : '')));
          if (cur) steps.appendChild(h('div', 'j-reward', (ready ? '<span class="px-teal">Go see ' + name + '.</span> ' : '') + 'Reward: ' + sx.reward));
        });
        main.appendChild(steps);
      }
      row.appendChild(main); list.appendChild(row);
    }
    el.appendChild(list);
    if (!qs.length) el.appendChild(h('p', 'px-dim center', 'Nothing yet. Talk to people around the alley.'));
  }

  // ---------------- People ----------------
  function people(el) {
    const grid = h('div', 'j-grid');
    for (const p of S.people()) {
      const card = h('div', 'j-card');
      card.appendChild(face(p.id, 'smile', !p.met));
      card.appendChild(h('div', 'grow', p.met
        ? '<div class="name">' + Chars.SPEC[p.id].name + (p.record ? ' <span class="px-num px-gold">' + p.record + '</span>' : '') + '</div><div class="perk">' + p.role + '</div><div class="desc">' + p.bio + '</div>'
        : '<div class="name px-dim">? ? ?</div><div class="desc">Someone you have not met yet.</div>'));
      grid.appendChild(card);
    }
    el.appendChild(grid);
    el.appendChild(h('p', 'px-dim center', 'The gold numbers are your wins and losses against each captain.'));
  }

  // ---------------- Collection ----------------
  const TROPHIES = [
    ['pin', 'pin', 'The head pin', 'From a league night you won. Gus wrote the date on it.', () => L.hasItem('trophy:pin')],
    ['plaque', 'cal', 'Framed score sheet', 'A 170 game, in a frame Rosa is still looking for.', () => L.hasItem('trophy:plaque')],
    ['cup', 'trophy', 'League cup', 'Strike Valley League champions.', () => L.titles > 0],
    ['towel', 'heart', "Gus's lucky towel", 'Thirty years in his back pocket. Do not wash it.', () => L.hasItem('trophy:towel')],
    ['check', 'bill', "Vale's check", 'Three hundred dollars off the note, in his own handwriting.', () => L.boss.wins > 0],
    ['claw', 'claw', 'The Golden Claw', 'Found in the gearbox. Spray-painted by Mac.', () => L.hasItem('trophy:claw')],
    ['press', 'paper', 'Press pass', 'Honorary. Not valid at zoning meetings.', () => L.hasItem('trophy:press')],
    ['faithful', 'ball', 'Old Faithful', "Sal's ball from the 1991 final.", () => L.hasItem('trophy:faithful')],
    ['clinic', 'target', 'Clinic diploma', 'Ninety stars at the practice lane. Signed "S." and nothing else.', () => L.hasItem('trophy:clinic')],
    ['masters', 'trophy', 'Masters cup', 'Champions of the Sunday Masters League. There is nothing above it.', () => L.hasItem('trophy:masters')],
    ['deed', 'star', 'The deed', 'Strike Valley Lanes. Two owners.', () => S.ch >= 6],
  ];
  function stuff(el) {
    const got = TROPHIES.filter((t) => t[4]());
    el.appendChild(h('div', 'sect', 'THE SHELF  ' + got.length + '/' + TROPHIES.length));
    if (got.length) {
      const shelf = h('div', 'j-grid');
      got.forEach((t) => shelf.appendChild(h('div', 'j-card', Icons.html(t[1], 1.5) +
        '<div class="grow"><div class="name">' + t[2] + (t[0] === 'cup' && L.titles > 1 ? ' x' + L.titles : '') + '</div><div class="desc">' + t[3] + '</div></div>')));
      el.appendChild(shelf);
    }
    // whatever is still missing stays a row of locked boxes
    const left = TROPHIES.length - got.length;
    if (left) el.appendChild(h('div', 'j-locks', Icons.html('lock', 1).repeat(left) + '<span class="px-dim">' + (got.length ? left + ' more to earn.' : 'Nothing on the shelf yet. Gus has ideas about that.') + '</span>'));

    if (window.Claw) {
      const mine = L.itemsOf('plush');
      el.appendChild(h('div', 'sect j-gap', 'CLAW MACHINE PRIZES  ' + mine.length + '/' + Claw.PLUSH.length));
      const row = h('div', 'j-plush');
      Claw.PLUSH.forEach((p) => {
        const have = mine.indexOf(p.id) >= 0;
        const cell = h('div', 'j-toy' + (have ? '' : ' locked'));
        cell.appendChild(Claw.toy(p.id, !have));
        cell.appendChild(h('span', null, have ? p.name : '?'));
        row.appendChild(cell);
      });
      el.appendChild(row);
      if (!L.perk('claw')) el.appendChild(h('p', 'px-dim', 'The claw machine is out of order. Mac might know why.'));
    }

    const clips = S.clips(), have = clips.filter((c) => c.have).length;
    if (S.ch >= 3) {
      el.appendChild(h('div', 'sect j-gap', 'VALLEY GAZETTE CLIPPINGS  ' + have + '/' + clips.length));
      const list = h('div', 'j-grid');
      clips.forEach((c) => list.appendChild(h('div', 'j-clip' + (c.have ? '' : ' locked'),
        c.have ? '<h5>' + c.head + '</h5><p>' + c.body + '</p>' : '<h5>? ? ?</h5><p>June has not written this one yet.</p>')));
      el.appendChild(list);
    }
  }

  // ---------------- Records ----------------
  function records(el) {
    const st = L.stats, v = (k) => st[k] || 0;
    const me = L.standings().find((t) => t.name === L.player);
    const sect = (title, rows) => {
      const d = h('div');
      d.appendChild(h('div', 'sect', title));
      rows.forEach((r) => d.appendChild(h('div', 'res', '<span style="flex:1">' + r[0] + '</span><span class="px-gold">' + r[1] + '</span>')));
      return d;
    };
    const two = h('div', 'two');
    two.appendChild(sect('BOWLING', [
      ['Season ' + L.season + ' record', me.w + ' - ' + me.l], ['League', L.divName], ['League wins, all time', L.wins], ['League titles', L.titles],
      ['Best league game', L.best || '-'], ['Best game anywhere', v('high') || '-'], ['Games bowled', v('games')],
      ['Strikes', v('strikes')], ['Spares', v('spares')], ['Longest strike run', v('maxStreak')], ['Gutter balls', v('gutters')],
      ['Wins over Dutch', L.boss.wins],
      ['Clinic stars', L.drillStars() + ' / 120'], ['Drills bowled', v('drills')],
    ]));
    const right = h('div');
    right.appendChild(sect('THE ALLEY', [
      ['Rank with Rosa', L.job('pizza').rank + '. ' + L.job('pizza').name], ['Pizza shifts', L.jobs.pizza || 0], ['Pizzas served', v('pies')], ['Perfect pizzas', v('perfect')], ['Best pizza shift', v('bestPizza') ? money(v('bestPizza')) : '-'],
      ['Rank with Mac', L.job('repair').rank + '. ' + L.job('repair').name], ['Repair shifts', L.jobs.repair || 0], ['Cabinets fixed', v('cabs')], ['Most in one shift', v('bestCabs') || '-'], ['Best repair shift', v('bestRepair') ? money(v('bestRepair')) : '-'],
    ]));
    right.appendChild(sect('MONEY', [['Earned, all time', money(v('earned'))], ['Paid on the note', money(L.notePaid)], ['Renovations', Object.keys(L.upgrades).length + ' / ' + L.upgradeCatalog().length]]));
    two.appendChild(right);
    el.appendChild(two);
  }

  const PAGES = { story, quests, people, stuff, records, awards: (el) => Ach.page(el) };
  function open(t) {
    if (t && PAGES[t]) tab = t;
    UI.hideToast();
    return UI.win({ title: 'Journal', icon: 'book', size: 'wide', body: (el, api) => {
      const tabs = h('div', 'j-tabs');
      TABS.forEach(([id, label, icon]) => {
        const b = h('button', 'px-btn small ' + (id === tab ? '' : 'ghost'));
        b.appendChild(Icons.el(icon, 0.67)); b.appendChild(h('span', null, label));
        if (id === 'quests' && S.quests().some((q) => q.state === 'ready' || q.state === 'new')) b.appendChild(h('i', 'j-dot'));
        b.addEventListener('click', () => { if (window.GameAudio) GameAudio.play('tick'); tab = id; api.refresh(); el.scrollTop = 0; });
        tabs.appendChild(b);
      });
      el.appendChild(tabs);
      const page = h('div', 'j-page');
      PAGES[tab](page);
      el.appendChild(page);
    } });
  }
  // something in the journal wants attention
  function alert() { return S.quests().some((q) => q.state === 'ready'); }

  return { open, alert };
})();
if (typeof window !== 'undefined') window.Journal = Journal;
