# 🕹️ Arcade

A small collection of browser games that play well on **phone, tablet (iPad),
and desktop**. No build step and no install — just open the HTML.

## Games

### 🧸 Claw Craze — `games/claw-machine/`
A **real 3D** claw machine (WebGL) with neon-bloom glow, environment-lit
reflections, and a full arcade cabinet (marquee, control panel, coin door, glossy
floor). You line up a clumsy claw over a **physics-driven heap** of plushies and
try to snag one. Grabbing is **skill-based**: the better you center the claw
(watch the aim ring go green), the higher your odds — and rare prizes are
slippery. Plus a 20-second timer and the occasional fumble on the way to the chute.

**How to play**
- You start with **3 coins**; insert one to begin a turn.
- You have **20 seconds** to move the claw — `◀ ▶` left/right, `▲ ▼` for depth —
  then hit **DROP** (or let the timer auto-drop it).
- **Drag the cabinet** to look around and enjoy the 3D depth.
- Desktop: **arrow keys** to move, **Space** to drop.
- The claw physically shoves the heap, grabs, and carries the prize to the chute
  — but it only holds on ~40% of well-aimed grabs, and there's a **~5% chance it
  fumbles mid-carry**, for a real ~20-40% win rate.
- Win prizes to earn **points**, fill your **collection**, and unlock new
  **machine themes**. Progress saves automatically (localStorage).

**Tuning** — gameplay knobs live at the top of
[`games/claw-machine/game.js`](games/claw-machine/game.js): `AIM_TIME`,
`GRAB_MIN`/`GRAB_MAX`/`AIM_SHARPNESS` (the skill curve), `GRIP_BY_RARITY` (how
slippery rare prizes are), `CHAOS_DROP_CHANCE`, prize values/weights, and the
unlock thresholds in `THEMES`. Scene/physics/render knobs (cabinet size, grab
reach `GRASP`, heap size `PILE_TARGET`, and the `BLOOM` settings) live in
[`scene3d.js`](games/claw-machine/scene3d.js).

### Pin Kings — `games/bowling/`
A league-bowling story game in original pixel art. Every sprite, icon, room and
screen is drawn by code in this repository; nothing is downloaded.

You are the new hire at **Strike Valley Lanes**. A developer wants to turn the alley
into a parking structure, and the owner has a $1,500 bank note to pay off. The story
runs in six chapters, from your first league night to the deed on the wall. Each
week you get two free shifts and then league night:

- **The alley** (`index.html`) is a place you walk around: front desk, eight lanes,
  Rosa's pizza counter, Mac's arcade and Sal's pro shop. Talk to people, check the
  league board, and watch the light through the doors change from afternoon to night.
- **Rosa's dinner rush** (`pizza.html`): take orders, top the pie, juggle two oven
  decks and pull each pizza while it is golden. You keep a cut of the sales and the tips.
- **Mac's repair bench** (`arcade.html`): cabinets roll in with one to three faults,
  from five different jobs: rewire the harness, find the blown fuses with the test
  pulse, tune the signal, turn the circuit tiles until power reaches the chip, and
  play back the pattern on the cabinet's buttons.
- **League night** (`lanes.html`): 3D ten-pin bowling with real physics. Pins are
  regulation weight and shape, so the pocket (just beside the head pin) strikes and a
  dead-centre hit leaves a split. Set aim, power, curve and spin, read the preview
  line and the pin cam, and beat this week's rival team. More power hits harder but
  drifts further from the line.
- **Lane conditions** change week to week (dry boards hook more, fresh oil hooks
  less), every league night carries two **side bets**, and Vale's hired professional
  can be challenged once a week for money off the note.
- **Quests.** Gus, Rosa, Mac, Sal and June the reporter each have a story of their
  own. They unlock new pizza toppings and the Daily Special, a working claw machine
  with eight prizes to collect, a gift ball, trophies for the shelf and perks.
- **Weekly events** change the shifts: a birthday party, date night, a surprise
  health inspection, storm damage, tournament prep, finals night.
- **The journal** (the book button, or `J`) tracks the story, quests, everyone you
  have met, your collection, newspaper clippings and a record book.
- **Money** goes to bowling balls (weight and hook change the physics), to five
  renovations that visibly change the alley and pay you back, and to the bank note.
- **Seasons** are six weeks. Cash, balls and renovations carry over, and the league
  gets tougher each season. The game keeps going after the story ends.

Play it at the GitHub Pages link for this repository, under `/games/bowling/`.
It works on desktop (keyboard and mouse) and on phones (touch; landscape is best),
and can be added to a phone's home screen.

**For developers.** No build step. Plain scripts, loaded in order:
`px/px.js` (palette, sprite buffers, bitmap fonts, canvas scaling), `px/chars.js`
(the cast), `px/world.js` (the alley), `px/icons.js`, `px/ui.js` + `px/ui.css`
(dialogue, menus, windows), `px/mini.js` (minigame frame), `league.js` (save, season,
economy, quests, events), `story.js` (chapters, quests, dialogue), `journal.js`,
`claw.js`, `audio.js` (synthesised sound and music), `main.js` (the alley),
`game.js` + `scene3d.js` (bowling, three.js + cannon.js), `pizza.js`, `arcade.js`. The save lives in the browser's localStorage.

**iPhone app.** [`pinkings-ios/`](pinkings-ios/README.md) wraps the game with
Capacitor and builds it on GitHub's Macs. That README lists the App Store steps.

## Run it
**Windows, easiest:** after pulling the latest code, double-click **`PLAY.bat`** in the
repo root — it starts a local server and opens the game. Keep its window open while
playing; close it when done. (Refresh the browser tab with **Ctrl+F5** after each pull.)

Otherwise, open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

The 3D libraries are vendored locally (`games/claw-machine/vendor/`), so the game
still works offline and by double-clicking — no network or npm needed.

## Project layout
```
index.html                 # arcade hub (lists games)
games/
  claw-machine/
    index.html             # game shell (loads the scripts below)
    style.css              # responsive, mobile-first styling
    game.js                # state machine, scoring, UI, controls
    scene3d.js             # WebGL 3D scene + cannon.js physics (Three.js)
    audio.js               # generated chiptune music + SFX (Web Audio)
    vendor/                # three.min.js (r0.149 UMD) + cannon.min.js (vendored)
  bowling/
    index.html             # the ALLEY HUB (home screen / entry point)
    hub.css, hub.js        # hub styling + logic (matchup, standings, spots)
    league.js              # season model + Pro Shop balls, shared everywhere
    story.js               # cast, dialogue engine + season story beats (the "soul")
    sprites.js             # code-drawn characters (no emoji) + dialogue face portraits
    alley.html, alley.js, alley.css # walkable alley scene (beta) — move around & interact
    proshop.html, proshop.js # buy & equip bowling balls (weight = pin carry, hook)
    pizza.html, pizza.js, pizza.css # Pizza Counter side job (earn league money)
    arcade.html, arcade.js, arcade.css # Repair Bay side job (rewire cabinets)
    lanes.html             # the bowling game shell
    style.css              # flat, high-contrast corner HUD (crisp over pixelated 3D)
    game.js                # shot state machine (aim/power/curve/spin), 10-pin scoring
    scene3d.js             # WebGL 3D lane + cannon.js physics, pixelated render, SHOT tuning
    audio.js               # procedural Web Audio SFX (roll / pin crash / strike)
    vendor/                # three.min.js + cannon.min.js (vendored, self-contained)
```

## Roadmap → "real app-store game"
Built so it can keep growing:

- **Graphics** — real 3D (Three.js) with a hand-written post pipeline: HDR scene
  buffer → bright-pass → separable Gaussian bloom → exposure tone-map composite,
  plus procedural PMREM environment lighting and a glossy reflective floor. The
  next jump is **modeled glTF plushies/props** — they drop into `makePlushMesh`
  (scene3d.js) without touching the state machine. (Fetching CC0 models needs a
  network the build env may block; supply `.glb` files in the repo to wire them in.)
- **Physics** — cannon.js drives the plush heap and claw collisions. Tune mass,
  friction, and `GRASP`/`GRAB_CHANCE` for feel.
- **Audio** — `audio.js` generates music + SFX procedurally. Replace with licensed
  tracks behind the same `GameAudio.play()` / `startMusic()` API.
- **Monetization** — the "Get Free Coins" button is a stub where a rewarded ad or
  coin-pack IAP would live.
- **Store packaging** — wrap the web build with **Capacitor** (recommended) or
  Cordova to ship the same codebase to the iOS App Store and Google Play.
- **Backend** — add leaderboards / cloud saves (currently localStorage).
