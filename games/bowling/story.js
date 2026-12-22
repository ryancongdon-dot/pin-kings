// story.js — the cast's voices and the season's beats (the "soul" layer).
// Pure content + flags; the talking itself is drawn by UI.say (px/ui.js).
// Exposes a global `Story`.
//
// What it drives: first visit -> intro; walking up to this week's rival ->
// trash talk; back from a match -> rival + Gus react; a midseason turn; a
// finale; one-off moments when you earn Rosa's, Mac's or Sal's trust; and a
// short scene every time a renovation goes in.
const Story = (() => {
  'use strict';
  const KEY = 'pinkings_story_v2';     // v2: the pixel-art rewrite has a new intro
  const L = window.League;

  const TEAM_RIVAL = {
    'Gutter Rats': 'vince', 'Split Happens': 'doreen', 'Lane Wolves': 'rex',
    'Alley Cats': 'mimi', 'Strike Force': 'kap', 'Pin Pals': 'benny',
  };
  const line = (who, text, mood) => ({ who, text, mood });

  const INTRO = [
    line('narrator', 'Strike Valley Lanes. Forty years on this corner. Lately it collects more dust than quarters.'),
    line('gus', "You'd be the new blood. Name's Gus. I own this old barn. For now, anyway."),
    line('gus', "Bank's circling. Sign's dead, lanes are dull, half the arcade's unplugged.", 'sad'),
    line('gus', 'But the league trophy still means something in this town. Win it, and folks remember we exist.', 'smile'),
    line('rosa', "Don't let the grump scare you! I'm Rosa. The pizza counter's mine. Need cash? I always need hands.", 'happy'),
    line('mac', "Mac. I keep the arcade breathing. Bring a steady hand and I'll pay you for it.", 'smile'),
    line('sal', "Sal. Pro shop. That house ball will do for a week. Come see me when you're serious.", 'smug'),
    line('gus', "Two shifts a week, then it's league night. And every dollar you put into this place, I'll put to work."),
    line('you', "...Let's roll.", 'smile'),
  ];
  const NEW_SEASON = [
    line('gus', "New season. They know your name now. Means they'll be gunning for you.", 'smile'),
    line('gus', "Everybody's been practicing. Don't expect the scores you saw last year."),
  ];

  const BANTER = {
    vince:  [line('vince', 'Fresh meat. Do me a favor and keep it out of MY gutters, rookie.', 'smug'), line('vince', "Rats have run this league three years straight. Tonight's no different.")],
    doreen: [line('doreen', "Aww, a newbie. Sweetheart, I've got bowling shoes older than you.", 'smile'), line('doreen', 'Tell you what. Beat me and the first slice is on me.', 'smug')],
    rex:    [line('rex', 'The Wolves hunt in a pack. You bowl alone. Do the math, pup.', 'angry'), line('rex', "I don't do small talk. See you at the foul line.")],
    mimi:   [line('mimi', 'Mrrow. Hope you brought your A-game. We like to play with our food.', 'smug'), line('mimi', 'Try not to stare at the ears. Everybody stares at the ears.', 'happy')],
    kap:    [line('kap', 'Discipline wins games. We drill strikes in our sleep.'), line('kap', "At ease. You'll need the rest.", 'smug')],
    benny:  [line('benny', 'Hey, no hard feelings whoever wins!', 'happy'), line('benny', "...But, uh, we're totally gonna win.", 'smile')],
  };
  const REACT = {
    vince:  { win: ["Beginner's luck. Savor it.", 'angry'], loss: ["Hah! Stick to the bumpers, kid.", 'smug'] },
    doreen: { win: ['Well, butter my roll. Nice game, kid.', 'wow'], loss: ["That's how a veteran does it, hon.", 'smug'] },
    rex:    { win: ['...The pack respects a fighter. Well bowled.', 'neutral'], loss: ['Awoo! The Wolves eat tonight.', 'happy'] },
    mimi:   { win: ['Hmph. You got the cream this time.', 'angry'], loss: ['Purrfect. Better luck next time.', 'happy'] },
    kap:    { win: ['Outstanding form, recruit. Genuinely.', 'smile'], loss: ['Textbook. Dismissed.', 'smug'] },
    benny:  { win: ['Aw man! But hey, great match. Seriously!', 'happy'], loss: ['We did it, guys! ...Sorry! Good game though!', 'happy'] },
  };

  // small talk, picked in rotation; a function entry gets the season state
  const CHAT = {
    gus: [
      [line('gus', "My old man laid these lanes himself. Maple up front, pine down the middle. They don't make 'em like this.")],
      [line('gus', "See that shelf by the board? Been empty since '04. I keep it dusted anyway. Call it stubborn.", 'sad')],
      () => (L.buzz() >= 2
        ? [line('gus', 'Fella asked about a birthday party today. A BIRTHDAY PARTY. Here. First one in six years.', 'happy')]
        : [line('gus', 'Used to be you waited an hour for a lane on Fridays. We get this place looking right, they come back.')]),
      () => (L.rank() === 1
        ? [line('gus', "Top of the table. Don't look down, kid. Just keep throwing.", 'smile')]
        : [line('gus', "The table doesn't lie. But it doesn't finish 'til week six, either.")]),
      [line('gus', 'Tip from an old man: slow feet, loose wrist. Power is the last thing you add.')],
    ],
    rosa: [
      [line('rosa', "My nonna's dough. Three days in the fridge, minimum. Gus says I'm crazy. Gus eats four slices a day.", 'smile')],
      [line('rosa', "Rush hits when the late league lets out. You haven't seen hungry until you've seen bowlers.", 'wow')],
      () => (L.friend('pizza')
        ? [line('rosa', "You know your way around my oven now. Best help I've had in years, and I mean that.", 'happy')]
        : [line('rosa', 'Work a few shifts with me and maybe I teach you something. Maybe.', 'smug')]),
      [line('rosa', 'Bake it into the gold and get it out. A burnt pie is a free pie, and I hate free.', 'neutral')],
    ],
    mac: [
      [line('mac', "Cabinet three's been dark since the flood of '09. Board's fine. Just needs parts, and somebody who cares.", 'sad')],
      [line('mac', "Kids don't know what a quarter is anymore. They know what fun is, though. That part doesn't change.", 'smile')],
      [line('mac', 'Trace the wire before you touch anything. The machine tells you what hurts, if you listen.')],
      () => (L.friend('repair')
        ? [line('mac', "You've got the hands for this. Took me ten years to stop zapping myself.", 'happy')]
        : [line('mac', 'Come by for a shift. Steady work, honest pay, mild electrocution.', 'smile')]),
    ],
    sal: [
      [line('sal', 'Weight is carry. A sixteen hits like a truck. If you can swing it straight.')],
      [line('sal', "The Hook Monster isn't a ball. It's a relationship. Treat it right and it finds the pocket from anywhere.", 'smug')],
      [line('sal', "I threw a 289 on lane four in '91. One pin. I still see it standing there.", 'sad')],
      () => (L.loyal()
        ? [line('sal', "Regulars get ten percent off. You're a regular. Don't make it weird.", 'smile')]
        : [line('sal', 'Buy two off my wall and we can talk about a discount.', 'smug')]),
    ],
  };

  const UPGRADE = {
    sign:     [line('gus', 'Look at her glow! You can see that sign from the interstate again.', 'happy')],
    cabinets: [line('mac', "She lives! Hear that hum? Best sound in the world.", 'happy')],
    wax:      [line('gus', 'Like glass. My old man would have wept.', 'smile')],
    jukebox:  [line('rosa', 'MUSIC! Finally! Do you know how long I have been humming to myself back here?', 'happy')],
    disco:    [line('gus', 'Cosmic bowling. Lord help me... the kids are going to love it.', 'wow')],
  };

  // ---------- flags ----------
  let flags = null;
  function load() {
    if (flags) return flags;
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) flags = s; } catch (e) { /* ignore */ }
    if (!flags) flags = { introSeen: false, beats: [], reactWeek: 0 };
    if (!flags.once) flags.once = {};
    if (!flags.chat) flags.chat = {};
    return flags;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(flags)); } catch (e) { /* ignore */ } }
  const say = (lines, cb) => { if (window.UI) UI.say(lines, cb); else if (cb) cb(); };

  // ---------- public triggers ----------
  function rivalOf(team) { return TEAM_RIVAL[team] || null; }
  function rivalBanter(team, onDone) {
    const r = TEAM_RIVAL[team], lines = r && BANTER[r];
    if (!lines) { if (onDone) onDone(); return; }
    say(lines, onDone);
  }
  function chat(who) {                              // next small-talk line for a shopkeeper
    load();
    const pool = CHAT[who]; if (!pool) return [];
    const i = (flags.chat[who] || 0) % pool.length;
    flags.chat[who] = i + 1; save();
    const e = pool[i];
    return typeof e === 'function' ? e() : e;
  }
  function upgradeScene(id, onDone) { say(UPGRADE[id] || [], onDone); }

  // one-off moments earned by playing (trust with the shopkeepers)
  function pendingEvents() {
    load();
    const out = [];
    const once = (k, lines) => { if (!flags.once[k]) { flags.once[k] = 1; out.push(lines); } };
    if (L.friend('pizza')) once('rosa', [
      line('rosa', "Okay. You've earned this. Nonna's secret: a pinch of sugar in the sauce.", 'smile'),
      line('rosa', "Tips go UP. Don't tell Gus.", 'smug'),
      line('narrator', 'Pizza shifts now pay 30% more.'),
    ]);
    if (L.friend('repair')) once('mac', [
      line('mac', 'Here. My spare multimeter. Had it thirty years.', 'smile'),
      line('mac', "You'll work faster with it. Bring it back in one piece."),
      line('narrator', 'Repair shifts now pay 30% more.'),
    ]);
    if (L.loyal()) once('sal', [
      line('sal', "Two balls off my wall. You're a regular now.", 'smile'),
      line('narrator', 'Everything in the Pro Shop is 10% off.'),
    ]);
    if (out.length) save();
    return out;
  }

  // Decide what plays when the alley loads; calls onDone when the talking stops.
  function onHubLoad(onDone) {
    load();
    const scenes = [];
    let intro = false;

    if (!flags.introSeen) { scenes.push(INTRO); flags.introSeen = true; intro = true; }
    else if ((L.season || 1) > (flags.season || 1) && !L.done) scenes.push(NEW_SEASON);
    flags.season = L.season || 1;

    // react to a match that just finished
    const last = L && L.lastResult;
    if (last && last.week > flags.reactWeek) {
      flags.reactWeek = last.week;
      const r = TEAM_RIVAL[last.opp], rl = r && REACT[r];
      const react = [];
      if (rl) { const x = last.win ? rl.win : rl.loss; react.push(line(r, x[0], x[1])); }
      react.push(last.win
        ? line('gus', "HA! You see that?! Get outta here, you're really somethin'.", 'happy')
        : line('gus', "Shake it off. It's a long season. We get 'em next week.", 'smile'));
      scenes.push(react);
    }

    // midseason turn (once, from week 4 on)
    if (L && !L.done && L.week >= 4 && flags.beats.indexOf('mid') < 0) {
      flags.beats.push('mid');
      scenes.push([
        line('rosa', 'Have you SEEN the crowd lately? Sold more pizza this week than all of last year!', 'wow'),
        line('gus', "Word's getting 'round town. Folks are comin' just to watch you bowl. Don't let 'em down now.", 'smile'),
      ]);
    }

    // finale (once, when the season ends)
    if (L && L.done && flags.beats.indexOf('end') < 0) {
      flags.beats.push('end');
      scenes.push(L.rank() === 1 ? [
        line('gus', '...We did it. Champions. First trophy this place has seen in twenty years.', 'wow'),
        line('rosa', "The bank called. They're backing off. Strike Valley's a landmark again!", 'happy'),
        line('gus', "You saved this old barn, kid. Couldn'ta done it without ya. Go put that cup on the shelf.", 'happy'),
      ] : [
        line('gus', "Came up short. Stings, I won't lie.", 'sad'),
        line('rosa', 'But look around. This place is ALIVE again. That is because of you.', 'smile'),
        line('gus', "We regroup. New season, new shot. I'm not done fighting for this place, and neither are you."),
      ]);
    }

    for (const ev of pendingEvents()) scenes.push(ev);
    save();
    const lines = [].concat(...scenes);
    if (!lines.length) { if (onDone) onDone({ intro: false }); return false; }
    say(lines, () => { if (onDone) onDone({ intro }); });
    return true;
  }

  function reset() { flags = { introSeen: false, beats: [], reactWeek: 0, once: {}, chat: {} }; save(); }
  // keep the intro seen, but let a fresh season replay its midseason/finale beats
  function newSeason() { load(); flags.beats = []; flags.reactWeek = 0; save(); }
  function init() { load(); }

  return { init, onHubLoad, rivalBanter, rivalOf, chat, upgradeScene, pendingEvents, reset, newSeason, TEAM_RIVAL,
    get introSeen() { return load().introSeen; } };
})();
if (typeof window !== 'undefined') window.Story = Story;
