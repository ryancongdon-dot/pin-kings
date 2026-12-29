# Pin Kings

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
  dead-centre hit leaves a split. You throw with your thumb: drag the ball sideways to line
  up, pull it back and hold while a needle swings across the hook gauge, then push
  forward. Where the needle is when the push starts is the hook (the middle is a
  straight ball), the push's speed and length are the power, and a shaky push drifts
  further than a smooth one. Truer balls swing the needle more slowly. Sal walks you
  through three warm-up throws the first time.
- **Lane conditions** change week to week (dry boards hook more, fresh oil hooks
  less), every league night carries two **side bets**, and Vale's hired professional
  can be challenged once a week for money off the note.
- **Ranks.** Every pizza served and cabinet fixed counts toward eight ranks with Rosa
  and eight with Mac. Each rank makes the shift harder (hungrier customers, a rush when
  the late league lets out, machines with more wrong with them) and pays 8% more.
  Every pay figure is in the `PAY` block at the top of `league.js`.
- **Sal's clinic** (talk to Sal): forty set pin layouts on the practice lane, in five
  tiers, with three stars each. Single pins, buckets, splits, pick shots, drills with
  the guide line switched off, random leaves on a shot clock and strikes on demand.
  It is free and does not use a shift. Stars open the harder tiers and earn a spare
  ball, steadier hands and a diploma for the shelf.
- **Quests.** Gus, Rosa, Mac, Sal and June the reporter each have a story of their
  own. They unlock new pizza toppings and the Daily Special, a working claw machine
  with eight prizes to collect, a gift ball, trophies for the shelf and perks.
- **Weekly events** change the shifts: a birthday party, date night, a surprise
  health inspection, storm damage, tournament prep, finals night.
- **The journal** (the book button, or `J`) tracks the story, quests, everyone you
  have met, your collection, newspaper clippings and a record book.
- **Money** is tight on purpose. It goes to bowling balls (weight, hook and how true
  the ball runs all change the physics; the best ones cost thousands), to nine
  renovations that pay you back, five of which visibly change the alley, and to the
  bank note.
- **Seasons** are six weeks. Cash, balls and renovations carry over, and the league
  has five tiers, from the Rookie League to the Sunday Masters: win a title to move up
  to tougher bowlers and bigger money, finish in the bottom two to drop back.

Play it at the GitHub Pages link for this repository (the root page opens the game).
It works on desktop (keyboard and mouse) and on phones (touch; landscape is best),
and can be added to a phone's home screen.

## For developers

The game is in `games/bowling/`. No build step. Plain scripts, loaded in order:
`px/px.js` (palette, sprite buffers, bitmap fonts, canvas scaling), `px/chars.js`
(the cast), `px/world.js` (the alley), `px/icons.js`, `px/ui.js` + `px/ui.css`
(dialogue, menus, windows), `px/mini.js` (minigame frame), `league.js` (save, season,
economy, quests, events), `achievements.js` (awards, and Game Center in the iPhone app), `story.js` (chapters, quests, dialogue), `journal.js`,
`claw.js`, `audio.js` (synthesised sound and music), `main.js` (the alley),
`game.js` + `scene3d.js` (bowling, three.js + cannon.js), `pizza.js`, `arcade.js`. The save lives in the browser's localStorage.

## iPhone app

[`pinkings-ios/`](pinkings-ios/README.md) wraps the game with
Capacitor and builds it on GitHub's Macs. That README lists the App Store steps.

## Android app

The same wrapper builds an Android app on a GitHub Linux machine.
[`pinkings-ios/ANDROID.md`](pinkings-ios/ANDROID.md) covers the build, the
signing key and what differs from the iPhone app.

## Run it
**Windows, easiest:** after pulling the latest code, double-click **`PLAY.bat`** in the
repo root. It starts a local server and opens the game. Keep its window open while
playing, and refresh the browser tab with **Ctrl+F5** after each pull.

Otherwise, serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

The 3D libraries and fonts are included in the repo, so the game needs no npm install.

## Project layout
```
index.html           # opens the game
PLAY.bat             # local server for Windows
games/bowling/       # the game
pinkings-ios/        # iPhone and iPad app, App Store guide and screenshots
pinkings-ios/android # Android app (guide: pinkings-ios/ANDROID.md)
.github/workflows/   # iOS build and TestFlight upload, Android build
```
