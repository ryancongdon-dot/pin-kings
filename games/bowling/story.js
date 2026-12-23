// story.js — the cast's voices, the chapters of the main story, the character
// quests and everything the journal shows. Pure content + flags; the talking
// itself is drawn by UI.say (px/ui.js). Exposes a global `Story`.
//
// Main story: Gus owes the bank, a developer wants the building, and the note
// gets paid a little at a time. Chapters fire when you come back to the alley.
// Quests: each of the regulars has a short chain you start and turn in by
// talking to them. Progress is read from League, so nothing here needs saving
// beyond a few flags.
const Story = (() => {
  'use strict';
  const KEY = 'pinkings_story_v2';     // v2: the pixel-art rewrite has a new intro
  const L = window.League;

  const TEAM_RIVAL = {
    'Gutter Rats': 'vince', 'Split Happens': 'doreen', 'Lane Wolves': 'rex',
    'Alley Cats': 'mimi', 'Strike Force': 'kap', 'Pin Pals': 'benny',
  };
  const line = (who, text, mood) => ({ who, text, mood });
  const note = (text) => ({ who: 'narrator', text });

  // =====================================================================
  //  MAIN STORY
  // =====================================================================
  const INTRO = [
    note('Strike Valley Lanes. Forty years on this corner. Lately it collects more dust than quarters.'),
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
    line('gus', "Win the title and they move you up a night. Tougher bowlers, better money. Finish at the bottom and you go back down."),
  ];

  const CHAPTERS = [
    null,
    { title: 'New Blood', recap: 'You took a job at Strike Valley Lanes. Gus owns it, Rosa feeds it, Mac keeps it running and Sal judges everyone from the pro shop.', goal: 'Work your shifts, then bowl your first league night.' },
    { title: 'The Offer', recap: 'Preston Vale wants to turn the alley into a parking structure. Gus owes the bank $1,500. Pay the note and Vale goes away.', goal: 'Bring cash to Gus at the front desk to pay down the bank note.' },
    { title: 'Front Page', recap: 'June Okafor of the Valley Gazette is writing about the alley. Give her headlines and more people come through the door.', goal: 'Keep paying the note, and do something worth a headline.' },
    { title: 'The Closer', recap: 'Vale brought in a professional: Dutch Marlowe, three-time state champion. Beat him and Vale knocks $300 off the note.', goal: 'Talk to Vale by the front desk to bowl against Dutch. One try a week.' },
    { title: 'Paid in Ink', recap: 'You beat The Closer. Vale wrote the check himself, and Gus framed it.', goal: 'Pay off what is left of the bank note.' },
    { title: 'Landmark', recap: 'The note is paid. Strike Valley Lanes has two owners now, and one of them is you.', goal: 'Defend your title, fill the shelf and finish your journal.' },
  ];

  const OFFER = [
    note('A man in a suit is standing at the front desk. Nobody wears a suit to Strike Valley.'),
    line('vale', 'Preston Vale, Vale Development. You must be the new hire. Charming place. Very... vintage.', 'smug'),
    line('gus', 'I told you on the phone. Not for sale.', 'angry'),
    line('vale', "Gus, Gus. The bank holds a fifteen-hundred-dollar note on this building, and you're behind. I simply offered to take it off their hands.", 'smile'),
    line('vale', "Six levels of parking. The valley's first automated garage. You'd get a plaque.", 'smug'),
    line('gus', 'Get out of my alley.', 'angry'),
    line('vale', 'Pay the note and I vanish. Otherwise, come spring, I own the lanes you are standing on. Enjoy your league night.', 'smug'),
    note("Vale's shoes squeak all the way to the door."),
    line('gus', '...Fifteen hundred dollars. Might as well be fifteen million.', 'sad'),
    line('you', 'Then we pay it. A little at a time.', 'smile'),
    line('gus', "Ha. More nerve than sense. All right, kid. Bring what you can spare to the desk. I'll keep the ledger.", 'smile'),
  ];
  const REPORTER = [
    note('Someone with a notebook has been sitting at the pizza counter for an hour, ordering nothing.'),
    line('june', 'June Okafor, Valley Gazette. I cover zoning meetings and lost dogs. I would love to cover literally anything else.', 'smile'),
    line('june', "A dying bowling alley, a developer with a bulldozer and a rookie who won't quit? That is a story. If somebody gives me an ending.", 'happy'),
    line('rosa', 'She has been "researching" my garlic knots since noon.', 'smug'),
    line('june', 'Do something worth a headline and I put this place back on the front page. People read the front page. Some of them even bowl.', 'smile'),
  ];
  const INVITATIONAL = [
    note('The front door swings open. Vale is back, and this time he has brought someone.'),
    line('vale', "I hear the ledger is filling up. Admirable. Slow, but admirable.", 'smug'),
    line('vale', 'So let us make it interesting. Meet Dutch Marlowe. Three-time state champion. They call him The Closer.', 'smile'),
    line('dutch', '...', 'neutral'),
    line('vale', 'One game. Your rookie against my professional. If the kid wins, I knock three hundred dollars off the note. Out of my own pocket.', 'smile'),
    line('gus', 'And if Dutch wins?', 'neutral'),
    line('vale', 'Then I have had a pleasant evening. I am a simple man.', 'smug'),
    line('dutch', "Lane four. Whenever you're ready. I'm in no hurry.", 'smug'),
    line('gus', "Kid... he's the real thing. Get some practice in. Pick the right ball. Then go wipe that smile off Vale's face.", 'smile'),
  ];
  const BOSS_WIN = [
    line('vale', 'That was... the lanes were... Dutch, you had ONE job.', 'angry'),
    line('dutch', "Kid's got a clean release. I haven't lost a money game in six years.", 'smile'),
    line('dutch', 'Felt good, honestly. See you around, rookie.', 'happy'),
    note('Vale takes out his checkbook like it weighs forty pounds.'),
    line('gus', "Three hundred off the note. In HIS handwriting. I'm framing this.", 'happy'),
  ];
  const BOSS_WIN_AGAIN = [
    line('dutch', "Twice now. I'm starting to think it isn't luck.", 'smile'),
    line('dutch', "Here. A hundred and fifty. I pay my debts. Same time next week?", 'happy'),
  ];
  const BOSS_LOSS = [
    [line('dutch', 'Good game. Come back when it is closer.', 'smug'), line('gus', "He's beatable. I saw him blink in the seventh.", 'smile')],
    [line('dutch', 'You hooked it early in the back half. Lanes were slick tonight. Read the oil.', 'neutral'), line('vale', 'Do not coach the opposition, Dutch.', 'angry')],
    [line('vale', 'Delightful. Same time next week? I do enjoy these.', 'smug'), line('gus', 'Ignore him. You were closer that time.', 'smile')],
  ];
  const FINALE = [
    note('Gus counts the ledger twice. Then a third time, out loud.'),
    line('gus', "Fifteen hundred. That's... that's all of it. That's the whole note.", 'wow'),
    line('rosa', 'GUS. Are you crying? He is crying. Mac, come look, he is crying!', 'happy'),
    line('mac', "Leave the man alone. ...I'm a little misty too. It's the solder fumes.", 'smile'),
    note('The front door opens one last time.'),
    line('vale', 'The bank called. Paid in full. Do you know how many alleys I have bought? Eleven. Nobody ever paid the note.', 'angry'),
    line('vale', 'Keep your lanes. The parking structure goes up next to the mall. It will be very tasteful.', 'neutral'),
    line('sal', "Don't let the door hit you, Preston.", 'smug'),
    line('june', '"STRIKE VALLEY SAVED." Front page, above the fold. I am using the big font.', 'happy'),
    line('gus', 'Kid. I had the lawyer draw something up. Says here Strike Valley Lanes has two owners now.', 'smile'),
    line('gus', "Don't argue. My old man built it, I kept it standing, and you saved it. That's three generations in my book.", 'happy'),
    line('you', '...Partners.', 'happy'),
    note('The deed hangs behind the front desk now. Strike Valley Lanes is safe.'),
  ];
  const FINALE_DUTCH = [
    line('dutch', "Vale's gone, and I'm off the clock. Offer stands, rookie. No money on it but mine. Just the game.", 'smile'),
  ];

  // what the regulars say when a week has something going on
  const EVENT_SCENE = {
    birthday: [line('rosa', 'Heads up! Birthday party tonight. Twelve nine-year-olds and a clown who has seen things.', 'wow'), line('rosa', 'They want plain pies and they want them NOW. Easy orders, twice the speed.', 'smile')],
    blackout: [line('mac', 'That storm last night? Lightning hit the pole out back. Half my cabinets are dark.', 'sad'), line('mac', "It's fuses. Every one of them. Come by the bench, I'm paying extra.", 'smile')],
    inspector: [line('rosa', "The health inspector is back tonight. Routine, he says. Same deal as always: his pie has to be perfect.", 'neutral')],
    inspector1: [line('rosa', 'A health inspector. TONIGHT. Fifteen years, never a surprise inspection. Guess who plays golf with the county office?', 'angry'), line('rosa', 'My kitchen is spotless. But he will sit at my counter, and he will order. That pie has to be PERFECT.', 'neutral')],
    tourney: [line('mac', 'High-score tournament this weekend. Forty kids, and every machine has to work.', 'wow'), line('mac', "Shift's shorter, pay's better, and I'll be yelling the whole time. Lovingly.", 'smile')],
    datenight: [line('rosa', 'Date night! Candles on the counter. Couples order the fancy pies. Fewer tickets, bigger checks.', 'happy')],
    critic: [line('june', "Don't tell Rosa, but my editor wants a pizza review. I'll be at the counter tonight. Incognito.", 'smile'), line('rosa', 'I can HEAR you, June.', 'smug')],
    finals: [line('gus', "Last night of the season. House is packed, and I double the win bonus on finals night. Go earn it.", 'smile')],
    crowd: [line('gus', "Full house tonight. Word's out. Win and I add twenty to the pot.", 'happy')],
    cosmic: [line('gus', 'Cosmic night! Lights down, mirror ball up. Win bonus goes up twenty-five. Try not to trip.', 'happy')],
  };

  // =====================================================================
  //  RIVALS
  // =====================================================================
  const BANTER = {
    vince:  [line('vince', 'Fresh meat. Do me a favor and keep it out of MY gutters, rookie.', 'smug'), line('vince', "Rats have run this league three years straight. Tonight's no different.")],
    doreen: [line('doreen', "Aww, a newbie. Sweetheart, I've got bowling shoes older than you.", 'smile'), line('doreen', 'Tell you what. Beat me and the first slice is on me.', 'smug')],
    rex:    [line('rex', 'The Wolves hunt in a pack. You bowl alone. Do the math, pup.', 'angry'), line('rex', "I don't do small talk. See you at the foul line.")],
    mimi:   [line('mimi', 'Mrrow. Hope you brought your A-game. We like to play with our food.', 'smug'), line('mimi', 'Try not to stare at the ears. Everybody stares at the ears.', 'happy')],
    kap:    [line('kap', 'Discipline wins games. We drill strikes in our sleep.'), line('kap', "At ease. You'll need the rest.", 'smug')],
    benny:  [line('benny', 'Hey, no hard feelings whoever wins!', 'happy'), line('benny', "...But, uh, we're totally gonna win.", 'smile')],
  };
  // the next time you meet: they remember how the last one went
  const REMATCH = {
    vince:  { w: [line('vince', "Don't get comfortable, champ. Last time I had a blister. And the sun was in my eyes. Indoors.", 'angry'), line('vince', 'The Rats remember. Tonight we collect.', 'smug')],
              l: [line('vince', "Back for more? I'm starting to feel bad. Not really.", 'smug'), line('vince', "I'd say go easy on yourself, but I never joke about bowling.")] },
    doreen: { w: [line('doreen', "There's my favorite upstart! I still owe you that slice, don't I?", 'happy'), line('doreen', "Don't think I'll go easy. I've been icing my wrist all week.", 'smug')],
              l: [line('doreen', 'Chin up, sweetheart. I lost my first forty matches. It was 1974.', 'smile'), line('doreen', "Tonight might be your night. It won't be. But it might.", 'smug')] },
    rex:    { w: [line('rex', 'You bit the pack leader. That takes teeth.', 'neutral'), line('rex', 'Tonight the pack bites back.', 'angry')],
              l: [line('rex', 'The pack has your scent now, pup.', 'smug'), line('rex', "Run. It's more fun when you run.", 'happy')] },
    mimi:   { w: [line('mimi', "You're the one who beat us. We have been sharpening our claws.", 'angry'), line('mimi', 'Also: did you talk to Rosa about the pineapple? Priorities.', 'smile')],
              l: [line('mimi', 'Aww, the mouse came back.', 'happy'), line('mimi', "We'll try to make it quick. We won't. We like to play.", 'smug')] },
    kap:    { w: [line('kap', 'You exposed a weakness in my unit. I have corrected it. With drills.', 'neutral'), line('kap', 'So many drills.', 'sad')],
              l: [line('kap', 'Our last engagement was decisive. I expect improvement, recruit.', 'smug'), line('kap', "Shoulders square. Eyes on the arrows. I shouldn't be helping you.", 'neutral')] },
    benny:  { w: [line('benny', 'You beat us fair and square! I baked you a congratulations cake. It says "Good Job."', 'happy'), line('benny', '...I also baked one that says "Rematch."', 'smile')],
              l: [line('benny', 'Sorry about last time! I felt terrible. I mean, great. But terrible.', 'sad'), line('benny', 'Best of luck tonight! Sincerely! Mostly!', 'happy')] },
  };
  const REACT = {
    vince:  { win: [["Beginner's luck. Savor it.", 'angry'], ['The lanes were off tonight. Everybody saw it. Right?', 'angry']], loss: [['Hah! Stick to the bumpers, kid.', 'smug'], ['Rats eat. Rookies watch.', 'smug']] },
    doreen: { win: [['Well, butter my roll. Nice game, kid.', 'wow'], ['Go tell Rosa to put a slice on my tab. You earned it.', 'happy']], loss: [["That's how a veteran does it, hon.", 'smug'], ['Fifty years of practice, dear. You will get there.', 'smile']] },
    rex:    { win: [['...The pack respects a fighter. Well bowled.', 'neutral'], ['You hunt well. For someone with no pack.', 'neutral']], loss: [['Awoo! The Wolves eat tonight.', 'happy'], ['AWOOO! Sorry. Tradition.', 'happy']] },
    mimi:   { win: [['Hmph. You got the cream this time.', 'angry'], ['Fine. FINE. Enjoy it. Hss.', 'angry']], loss: [['Purrfect. Better luck next time.', 'happy'], ['We knocked you right off the shelf.', 'smug']] },
    kap:    { win: [['Outstanding form, recruit. Genuinely.', 'smile'], ['I will be reviewing the tape of this. For hours.', 'neutral']], loss: [['Textbook. Dismissed.', 'smug'], ['Drop and give me twenty. Kidding. Mostly.', 'smug']] },
    benny:  { win: [['Aw man! But hey, great match. Seriously!', 'happy'], ['You were amazing! I am devastated! Great job!', 'happy']], loss: [['We did it, guys! ...Sorry! Good game though!', 'happy'], ['I feel so bad! This is the best night of my life!', 'happy']] },
  };

  // =====================================================================
  //  SMALL TALK  (picked in rotation; a function entry reads the season)
  // =====================================================================
  const CHAT = {
    gus: [
      [line('gus', "My old man laid these lanes himself. Maple up front, pine down the middle. They don't make 'em like this.")],
      () => (ch() >= 2 && L.noteLeft > 0
        ? [line('gus', '$' + L.noteLeft + ' to go on the note. I check the ledger every night like it is a scoreboard.', 'smile')]
        : [line('gus', "See that shelf by the board? I keep it dusted. Call it stubborn.", 'smile')]),
      () => (L.buzz() >= 2
        ? [line('gus', 'Fella asked about a birthday party today. A BIRTHDAY PARTY. Here. First one in six years.', 'happy')]
        : [line('gus', 'Used to be you waited an hour for a lane on Fridays. We get this place looking right, they come back.')]),
      () => (L.rank() === 1
        ? [line('gus', "Top of the table. Don't look down, kid. Just keep throwing.", 'smile')]
        : [line('gus', "The table doesn't lie. But it doesn't finish 'til week six, either.")]),
      [line('gus', 'Tip from an old man: slow feet, loose wrist. Power is the last thing you add.')],
      () => (ch() >= 2 && ch() < 6
        ? [line('gus', "Vale's father tried to buy this place from MY father in '78. Vales don't quit. Neither do we.")]
        : [line('gus', 'Check the board before league night. Dry lanes hook more, fresh oil hooks less. Throw a practice game first.')]),
      [line('gus', 'Every team in this league will make you a side bet. Take them. It is the fastest money in the building.', 'smile')],
    ],
    rosa: [
      [line('rosa', "My nonna's dough. Three days in the fridge, minimum. Gus says I'm crazy. Gus eats four slices a day.", 'smile')],
      [line('rosa', "Rush hits when the late league lets out. You haven't seen hungry until you've seen bowlers.", 'wow')],
      () => (L.friend('pizza')
        ? [line('rosa', "You know your way around my oven now. Best help I've had in years, and I mean that.", 'happy')]
        : [line('rosa', 'Work a few shifts with me and maybe I teach you something. Maybe.', 'smug')]),
      [line('rosa', 'Bake it into the gold and get it out. A burnt pie is a free pie, and I hate free.', 'neutral')],
      () => (ch() >= 2 && ch() < 6
        ? [line('rosa', 'Vale came in for a slice once. Ate it with a knife and fork. I have never trusted him since.', 'angry')]
        : [line('rosa', 'Two decks in that oven for a reason. Build the next pie while the first one bakes.')]),
      () => (L.perk('special')
        ? [line('rosa', 'Watch the chalkboard. The special pays double, so that ticket goes first. Always.', 'smile')]
        : [line('rosa', 'Mimi asks me for pineapple every single week. Every. Single. Week.', 'neutral')]),
    ],
    mac: [
      [line('mac', "Cabinet three's been dark since the flood of '09. Board's fine. Just needs parts, and somebody who cares.", 'sad')],
      [line('mac', "Kids don't know what a quarter is anymore. They know what fun is, though. That part doesn't change.", 'smile')],
      [line('mac', 'Trace the wire before you touch anything. The machine tells you what hurts, if you listen.')],
      () => (L.friend('repair')
        ? [line('mac', "You've got the hands for this. Took me ten years to stop zapping myself.", 'happy')]
        : [line('mac', 'Come by for a shift. Steady work, honest pay, mild electrocution.', 'smile')]),
      () => (ch() >= 2 && ch() < 6
        ? [line('mac', "Vale wants a parking garage. You know what a parking garage doesn't have? A high-score table.", 'angry')]
        : [line('mac', 'A clean repair, no sparks, builds your streak. The streak is where the money is.')]),
      () => (L.perk('claw')
        ? [line('mac', "Claw tip: don't chase it. Let it come to you, then drop when it lines up.", 'smile')]
        : [line('mac', "Sal and I don't talk much. It involves a bowling ball and my truck. Long story.", 'sad')]),
    ],
    sal: [
      [line('sal', 'Weight is carry. A sixteen hits like a truck. If you can swing it straight.')],
      [line('sal', "The Hook Monster isn't a ball. It's a relationship. Treat it right and it finds the pocket from anywhere.", 'smug')],
      () => (L.questStep('sal') >= 1
        ? [line('sal', 'One pin. Thirty years, and I can still hear it not falling.', 'sad')]
        : [line('sal', "Everybody in this building has a story about lane four. Mine's the worst one.", 'neutral')]),
      () => (L.loyal()
        ? [line('sal', "Regulars get ten percent off. You're a regular. Don't make it weird.", 'smile')]
        : [line('sal', 'Buy two off my wall and we can talk about a discount.', 'smug')]),
      [line('sal', 'Fresh oil, play it straighter. Dry boards, give it room to hook. The lane tells you. Listen.')],
      () => (L.boss.open
        ? [line('sal', 'Dutch Marlowe bought his first ball from me. Paid in quarters. He was eleven.', 'smile')]
        : [line('sal', 'A spare is not a consolation prize. Spares win leagues. Strikes win arguments.')]),
    ],
    june: [
      [line('june', "My editor wants four hundred words on the new roundabout. I'd rather write four thousand on this place.", 'smile')],
      [line('june', 'Off the record: the garlic knots are the best thing in the valley. On the record: no comment.', 'happy')],
      () => [line('june', 'I have ' + L.itemsOf('clip').length + ' of your clippings on my wall. My landlord thinks I have a problem.', 'smile')],
      [line('june', 'Vale sent the paper a letter calling this alley "blight." We ran it next to a photo of his last garage.', 'smug')],
    ],
    vale: [
      [line('vale', 'You are still here? So is the note.', 'smug')],
      [line('vale', 'I have measured the lobby. The ticket booth goes right where you are standing.', 'smile')],
      [line('vale', 'Do tell Rosa the inspector sends his regards.', 'smug')],
      [line('vale', 'Every dollar you hand that old man is a dollar you will never see again. I admire the commitment.', 'neutral')],
      () => [line('vale', L.noteLeft <= 600 ? 'The ledger is... further along than I was told. No matter.' : 'At this rate you will have it paid off by the time I retire.', L.noteLeft <= 600 ? 'angry' : 'smug')],
    ],
    dutch: [
      [line('dutch', "Take your time, rookie. The pins aren't going anywhere. That's the trouble with them.", 'smile')],
      [line('dutch', 'I bowl for whoever is paying. This month that is a man who has never held a ball. It is a living.', 'neutral')],
      [line('dutch', 'Sal still running the shop? Tell her the kid with the quarters says hello.', 'smile')],
      [line('dutch', 'Fresh oil, straight line, heavy ball. That is the whole secret. Do not tell Vale I said so.', 'smug')],
    ],
  };

  const UPGRADE = {
    sign:     [line('gus', 'Look at her glow! You can see that sign from the interstate again.', 'happy')],
    cabinets: [line('mac', "She lives! Hear that hum? Best sound in the world.", 'happy')],
    wax:      [line('gus', 'Like glass. My old man would have wept.', 'smile')],
    jukebox:  [line('rosa', 'MUSIC! Finally! Do you know how long I have been humming to myself back here?', 'happy')],
    disco:    [line('gus', 'Cosmic bowling. Lord help me... the kids are going to love it.', 'wow')],
    prizes:   [line('mac', 'A prize counter! With a glass case! I am going to need so many more tickets.', 'happy')],
    oven:     [line('rosa', 'Wood-fired. Like Nonna had.', 'wow'), line('rosa', 'Nobody touch it. Nobody LOOK at it. ...Okay, you can look at it.', 'happy')],
    setters:  [line('gus', 'Hear that? No, exactly. Nothing. First time in thirty years lane six has not sounded like a tractor.', 'happy')],
    sponsor:  [line('gus', 'A sponsor. For MY league. They want their name on a banner and I said yes before they finished the sentence.', 'wow')],
  };

  // =====================================================================
  //  QUESTS  (start and turn in by talking to the person)
  // =====================================================================
  const st = (k) => L.stats[k] || 0;
  const QUESTS = [
    { id: 'gus', who: 'gus', title: 'The Empty Shelf', blurb: 'Gus sold the trophies in 2009 to keep the lights on. Help him fill the shelf by the league board again.',
      intro: [
        line('gus', 'See that shelf by the league board? Used to be so crowded my old man built a second one.'),
        line('gus', "I sold most of it in '09 to keep the lights on. An empty shelf is bad luck in a bowling alley.", 'sad'),
        line('gus', 'Help me fill it, kid. One piece at a time.', 'smile'),
      ],
      steps: [
        { text: 'Win a league night', prog: () => [Math.min(1, L.qs('gus', 'wins')), 1], reward: '$25 and a pin for the shelf', give: () => { L.addMoney(25); L.addItem('trophy:pin'); },
          done: [line('gus', 'There it is. A win. I pulled the head pin off your lane and wrote the date on it. Goes right here.', 'happy')] },
        { text: 'Bowl 170 or better on league night', prog: () => [Math.min(170, L.qs('gus', 'lgBest')), 170], reward: '$50 and a framed score sheet', give: () => { L.addMoney(50); L.addItem('trophy:plaque'); },
          done: [line('gus', "One-seventy! I framed the score sheet. Don't tell Rosa I used her good frame.", 'happy')] },
        { text: 'Win the league title', prog: () => [Math.min(1, L.titles), 1], reward: "Gus's lucky towel: +$10 on every league win", give: () => { L.setPerk('towel'); L.addItem('trophy:towel'); },
          done: [line('gus', "The cup's home. Look at that shelf.", 'happy'), line('gus', 'Here. My lucky towel. Thirty years in my back pocket. Yours now. Do not wash it.', 'smile')] },
      ] },
    { id: 'rosa', who: 'rosa', title: "Nonna's Recipe Box", blurb: "Half of Rosa's grandmother's recipe cards went missing when the roof leaked. She will bring them back once you can cook them right.",
      intro: [
        line('rosa', "You want to know why my menu is so short? Nonna's recipe box. Half the cards went missing when the roof leaked.", 'sad'),
        line('rosa', "I remember them. But nothing goes on my menu until somebody can make it right. Show me you can work, and we bring them back one at a time.", 'smile'),
      ],
      steps: [
        { text: 'Work a pizza shift', prog: () => [Math.min(1, L.qs('rosa', 'shift_pizza')), 1], reward: 'Basil goes on the menu', give: () => L.setPerk('basil'),
          done: [line('rosa', 'You kept up! Okay. Card number one: fresh basil. From my own window box. Do not drown it.', 'happy')] },
        { text: 'Serve 6 perfect pizzas', prog: () => [Math.min(6, L.qs('rosa', 'perfect')), 6], reward: 'The Daily Special: one pie pays double each shift', give: () => L.setPerk('special'),
          done: [line('rosa', 'Six golden pies. Nonna would pinch your cheek.', 'happy'), line('rosa', "Card two isn't a topping, it's a trick. The Daily Special. One pie on the chalkboard each night. Bake it right and it pays double.", 'smile')] },
        { text: 'Take home $45 or more from one pizza shift', prog: () => [Math.min(45, L.qs('rosa', 'bestPizza')), 45], reward: 'Pineapple goes on the menu, and tips go up', give: () => { L.setPerk('pine'); L.setPerk('tips'); },
          done: [line('rosa', 'Seventy dollars in one rush! Fine. FINE. The last card. Mimi has begged me for this for two years.', 'wow'), line('rosa', 'Pineapple. I said I would never. Nonna did it in secret. Do not look at me like that.', 'sad')] },
      ] },
    { id: 'mac', who: 'mac', title: 'The Claw', blurb: 'The claw machine has not paid out since 2011. Mac wants it running again, for reasons he will not fully explain.',
      intro: [
        line('mac', 'That claw machine? My daughter won a stuffed octopus out of it when she was six. Slept with it till college.', 'smile'),
        line('mac', "Motor's fine. Drive belt snapped in 2011 and nobody makes them anymore. Work a shift with me and I'll show you where everything lives."),
      ],
      steps: [
        { text: 'Work a repair shift', prog: () => [Math.min(1, L.qs('mac', 'shift_repair')), 1], reward: 'A lead on the missing part',
          done: [line('mac', 'Okay, you know a fuse from a french fry.', 'smile'), line('mac', "Here's the thing. Sal has a drawer of old drill belts in the pro shop. One might fit. She won't sell it to ME. We have history.", 'sad')] },
        { text: 'Buy the old drive belt from Sal', prog: () => [L.perk('belt') ? 1 : 0, 1], reward: 'One step closer',
          done: [line('mac', 'She actually sold you one? Huh. Fits like it was made for it.', 'wow'), line('mac', 'Last thing I need near that gearbox is slow hands. Fix five cabinets in one shift and we open her up.', 'smile')] },
        { text: 'Fix 5 cabinets in one repair shift', prog: () => [Math.min(5, L.qs('mac', 'bestCabs')), 5], reward: 'The claw machine works: $5 a try', give: () => L.setPerk('claw'),
          done: [line('mac', 'Five in a shift. All right. Hold the flashlight.', 'smile'), note('Something inside the claw machine goes clunk. Then it starts to hum.'), line('mac', 'She LIVES. Five bucks a try, house rules. And if you win the octopus, I want visitation.', 'happy')] },
        { text: 'Win all 8 prizes from the claw machine', prog: () => [L.itemsOf('plush').length, 8], reward: '$100 and the Golden Claw', give: () => { L.addMoney(100); L.addItem('trophy:claw'); },
          done: [line('mac', 'All eight. Even the crown. I have been feeding that machine since 1989 and never got the crown.', 'wow'), line('mac', 'Take this. Found it in the gearbox. Spray-painted it gold myself.', 'happy')] },
      ] },
    { id: 'sal', who: 'sal', title: 'One Pin Short', blurb: 'Sal threw a 289 in the 1991 regional final and never bowled league again. She might tell you about it, if you earn it.',
      intro: [
        line('sal', 'You bowl like you are apologizing to the pins. Hit them like they owe you money.', 'smug'),
        line('sal', 'Show me a turkey on league night. Three strikes in a row. Then I will tell you about the best game I ever threw.'),
      ],
      steps: [
        { text: 'Throw a turkey on league night (3 strikes in a row)', prog: () => [Math.min(1, L.qs('sal', 'turkeys')), 1], reward: '$40', give: () => L.addMoney(40),
          done: [line('sal', 'A turkey. So you CAN commit.', 'smile'), line('sal', '1991. Regional final. Lane four, right out there. Eleven strikes in a row. The whole building went quiet for the twelfth.', 'neutral'),
            line('sal', 'Solid hit. Nine fell. The ten pin stood there, wobbling. 289. I never bowled league again. Opened the shop that spring.', 'sad'),
            line('sal', 'A turkey is three good balls. Next league night, show me five strikes in one game. A new game. That one is spent.', 'smug')] },
        { text: 'Throw 5 strikes in one league game', prog: () => [Math.min(5, L.qs('sal', 'maxStrikes')), 5], reward: '$60', give: () => L.addMoney(60),
          done: [line('sal', 'Five in a game. You know what that means? You are good enough to choke now. Welcome to the club.', 'smug'),
            line('sal', 'One more. Come back when the board says two hundred next to your name.', 'neutral')] },
        { text: 'Bowl 200 or better on league night', prog: () => [Math.min(200, L.qs('sal', 'lgBest')), 200], reward: "Old Faithful, Sal's ball from 1991", give: () => { L.giveBall('faithful'); L.addItem('trophy:faithful'); },
          done: [line('sal', 'Two hundred. In my building. ...Wait here.', 'wow'), note('Sal comes back with a bowling bag covered in thirty years of dust.'),
            line('sal', 'Old Faithful. I threw the 289 with her. She has been in the back ever since, because I could not look at her.', 'sad'),
            line('sal', 'Go finish what I started. I will be watching lane four.', 'smile')] },
      ] },
    { id: 'june', who: 'june', title: 'Front Page', blurb: 'June writes a story every time you do something worth a headline. Clippings bring people in.', needs: () => ch() >= 3,
      intro: [
        line('june', 'Here is the deal. You make news, I write it, people read it, the alley fills up. Everybody wins except my editor.', 'smile'),
        line('june', 'Win a night, bowl a big game, fix the place up. I will be watching. I am always watching. That sounded less creepy in my head.', 'happy'),
      ],
      steps: [
        { text: 'Earn 2 newspaper clippings', prog: () => [Math.min(2, L.itemsOf('clip').length), 2], reward: '$30', give: () => L.addMoney(30),
          done: [line('june', 'Two stories in. Circulation is up eleven copies. That is a lot for us. Here, the paper pays its sources. Sort of.', 'happy')] },
        { text: 'Earn 4 newspaper clippings', prog: () => [Math.min(4, L.itemsOf('clip').length), 4], reward: 'Local fame: every shift pays 10% more', give: () => L.setPerk('fame'),
          done: [line('june', 'Four! People are cutting these out. I saw one on the fridge at the diner. You are officially local-famous.', 'happy')] },
        { text: 'Earn 7 newspaper clippings', prog: () => [Math.min(7, L.itemsOf('clip').length), 7], reward: '$100 and a press pass', give: () => { L.addMoney(100); L.addItem('trophy:press'); },
          done: [line('june', 'Seven front pages. My editor gave me a raise and a parking spot. I owe you one. Honorary press pass. Do not use it to get into zoning meetings.', 'happy')] },
      ] },
  ];
  const QBY = {}; QUESTS.forEach((q) => { QBY[q.who] = q; });

  // June's headlines. Earned by doing the thing, once she is in town.
  const CLIPS = [
    { id: 'rookie', cond: () => L.wins >= 1, head: 'ROOKIE WINS AT STRIKE VALLEY', body: 'A new face took a league night at the old lanes on Route 9 this week. Owner Gus called it "a start," then smiled, which witnesses describe as rare.' },
    { id: 'shine', cond: () => Object.keys(L.upgrades).length >= 2, head: 'OLD ALLEY, NEW SHINE', body: 'The lights are back on at Strike Valley Lanes. "I could read the score sheet," said one regular, visibly moved.' },
    { id: 'g170', cond: () => (L.best || 0) >= 170, head: '170 AND CLIMBING', body: 'The Pin Kings posted the high game of the week. Asked for the secret, the bowler said, "Slow feet, loose wrist." Gus was seen nodding.' },
    { id: 'slice', cond: () => st('critic') >= 1, head: 'A SLICE WORTH THE DRIVE', body: "Our reviewer went to Rosa's counter expecting bowling-alley pizza. She has since been back four times and would like everyone to stop asking." },
    { id: 'claw', cond: () => L.perk('claw'), head: 'CLAW MACHINE PAYS OUT, WITNESSES SAY', body: 'For the first time since 2011 the claw machine at Strike Valley has released a prize. Mechanic "Mac" credits a new belt and "somebody with fast hands."' },
    { id: 'closer', cond: () => L.boss.wins >= 1, head: 'LOCAL BOWLER SINKS "THE CLOSER"', body: 'Three-time state champion Dutch Marlowe lost a money game for the first time in six years. Developer Preston Vale declined to comment, loudly.' },
    { id: 'champs', cond: () => L.titles >= 1, head: 'PIN KINGS TAKE THE CUP', body: 'Strike Valley has a league champion of its own for the first time in twenty years. The cup is on the shelf by the league board. Gus dusts it hourly.' },
    { id: 'g200', cond: () => (L.best || 0) >= 200, head: 'WELCOME TO THE 200 CLUB', body: 'Two hundred pins in a league game. Pro shop owner Sal, who has seen everything, was observed leaving the counter to watch the tenth frame.' },
    { id: 'saved', cond: () => L.noteLeft <= 0, head: 'STRIKE VALLEY SAVED', body: 'The bank note on Strike Valley Lanes was paid in full on Friday. The parking structure will be built next to the mall. It will be very tasteful.' },
  ];

  // who is who (the journal's People tab)
  const PEOPLE = [
    { id: 'gus', role: 'Owner, Strike Valley Lanes', bio: 'Runs the alley his father built. Has not taken a day off since 1987 and will tell you so.' },
    { id: 'rosa', role: 'Pizza counter', bio: "Cooks from her grandmother's recipe box. Believes a burnt crust is a moral failing." },
    { id: 'mac', role: 'Arcade mechanic', bio: 'Keeps forty-year-old machines alive with solder, patience and bad jokes.' },
    { id: 'sal', role: 'Pro shop', bio: 'Sells bowling balls and opinions. Threw a 289 in the 1991 regional final. Do not bring up the ten pin.' },
    { id: 'june', role: 'Reporter, Valley Gazette', bio: 'Covers zoning meetings, lost dogs and, lately, you.', met: () => ch() >= 3 },
    { id: 'vale', role: 'Vale Development', bio: 'Wants to turn Strike Valley into six levels of parking. Eats pizza with a knife and fork.', met: () => ch() >= 2 },
    { id: 'dutch', role: '"The Closer"', bio: 'Three-time state champion. Bowls for whoever is paying, and is polite about it.', met: () => L.boss.open, team: 'Dutch Marlowe' },
    { id: 'vince', role: 'Captain, Gutter Rats', bio: 'Three-time league champion. Has never once let anyone forget it.', team: 'Gutter Rats' },
    { id: 'doreen', role: 'Captain, Split Happens', bio: 'Has bowled in this league longer than you have been alive. Buys the first slice for anyone who beats her.', team: 'Split Happens' },
    { id: 'rex', role: 'Captain, Lane Wolves', bio: 'Howls after strikes. Takes the league very seriously. Takes everything very seriously.', team: 'Lane Wolves' },
    { id: 'mimi', role: 'Captain, Alley Cats', bio: 'The ears are part of the uniform. Wants pineapple on the menu.', team: 'Alley Cats' },
    { id: 'kap', role: 'Captain, Strike Force', bio: 'Retired drill sergeant. Team practice is at 0500. Attendance is not optional.', team: 'Strike Force' },
    { id: 'benny', role: 'Captain, Pin Pals', bio: 'The nicest man in the league, and quietly one of the best.', team: 'Pin Pals' },
  ];

  // ---------- flags ----------
  let flags = null;
  function blank() { return { introSeen: false, beats: [], reactWeek: 0, once: {}, chat: {}, ch: 0, vs: {}, ev: '', bossSeen: '' }; }
  function load() {
    if (flags) return flags;
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) flags = s; } catch (e) { /* ignore */ }
    if (!flags) flags = blank();
    if (!flags.once) flags.once = {};
    if (!flags.chat) flags.chat = {};
    if (!flags.vs) flags.vs = {};
    if (flags.ch == null) flags.ch = flags.introSeen ? 1 : 0;
    return flags;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(flags)); } catch (e) { /* ignore */ } }
  const ch = () => load().ch;
  const say = (lines, cb) => { if (window.UI) UI.say(lines, cb); else if (cb) cb(); };

  // ---------- rivals ----------
  function rivalOf(team) { return team === 'Dutch Marlowe' ? 'dutch' : (TEAM_RIVAL[team] || null); }
  function rivalBanter(team, onDone) {
    load();
    const r = TEAM_RIVAL[team];
    const last = r && flags.vs[r];
    const lines = r && (last && REMATCH[r] ? REMATCH[r][last] : BANTER[r]);
    if (!lines) { if (onDone) onDone(); return; }
    say(lines, onDone);
  }

  // ---------- small talk ----------
  function chat(who) {
    load();
    const pool = CHAT[who]; if (!pool) return [];
    const i = (flags.chat[who] || 0) % pool.length;
    flags.chat[who] = i + 1; save();
    const e = pool[i];
    return typeof e === 'function' ? e() : e;
  }
  function upgradeScene(id, onDone) { say(UPGRADE[id] || [], onDone); }

  // ---------- quests ----------
  const open = (q) => load().introSeen && (!q.needs || q.needs());
  function questState(q) {
    const n = L.questStep(q.id);
    if (!open(q)) return 'locked';
    if (n < 0) return 'new';
    if (n >= q.steps.length) return 'done';
    const p = q.steps[n].prog();
    return p[0] >= p[1] ? 'ready' : 'active';
  }
  // someone has something for you (a quest to hand out, or a step to turn in)
  function questAlert(who) { const q = QBY[who]; if (!q) return false; const s = questState(q); return s === 'new' || s === 'ready'; }
  // Call before a person's menu. Plays the quest scene if there is one, then `then`.
  // Returns nothing; `then(toast)` gets a line to show when something was earned.
  function talk(who, then) {
    const q = QBY[who], s = q ? questState(q) : 'locked';
    if (s !== 'new' && s !== 'ready') { then(''); return; }
    const lines = [], rewards = [];
    if (s === 'new') { L.setQuest(q.id, 0); q.intro.forEach((l) => lines.push(l)); }
    // Turn in the current step. Starting a step wipes the quest's scratch pad, so
    // the loop only carries on for things you already HAVE (the cup, clippings),
    // never for a feat: those have to be earned after they are asked for.
    let n = L.questStep(q.id);
    while (n < q.steps.length) {
      const step = q.steps[n], p = step.prog();
      if (p[0] < p[1]) break;
      if (step.give) step.give();
      step.done.forEach((l) => lines.push(l));
      rewards.push(step.reward);
      n++; L.setQuest(q.id, n);
    }
    const next = q.steps[n];
    const msg = rewards.length
      ? 'Reward: ' + rewards.join('. And: ') + '.' + (next ? ' Next: ' + next.text + '.' : ' ' + q.title + ' is complete.')
      : 'New in your journal: ' + q.title + '. ' + q.steps[0].text + '.';
    say(lines, () => then(msg));
  }
  function quests() {
    return QUESTS.filter(open).map((q) => {
      const n = L.questStep(q.id), state = questState(q);
      return { id: q.id, who: q.who, title: q.title, blurb: q.blurb, state, at: Math.max(0, n),
        steps: q.steps.map((sx, i) => ({ text: sx.text, reward: sx.reward, done: i < n, current: i === n, prog: sx.prog() })) };
    });
  }

  // ---------- journal data ----------
  function chapter() { const c = CHAPTERS[Math.max(1, Math.min(6, ch() || 1))]; return Object.assign({ n: Math.max(1, ch() || 1) }, c); }
  function chapters() { return CHAPTERS.slice(1, Math.max(1, ch()) + 1).map((c, i) => Object.assign({ n: i + 1 }, c)); }
  function clips() { return CLIPS.map((c) => ({ id: c.id, head: c.head, body: c.body, have: L.hasItem('clip:' + c.id) })); }
  function people() {
    const h = L.h2h;
    return PEOPLE.map((p) => {
      const rec = p.team && h[p.team];
      const met = p.met ? p.met() : (p.team ? !!rec || L.schedule.slice(0, L.week).indexOf(p.team) >= 0 : true);
      return { id: p.id, role: p.role, bio: p.bio, met, record: rec ? rec[1] + ' - ' + rec[0] : '' };
    });
  }
  // who is hanging around the alley right now
  function present(id) {
    load();
    if (id === 'vale') return flags.ch >= 2 && flags.ch < 6;
    if (id === 'dutch') return L.boss.open;
    if (id === 'june') return flags.ch >= 3;
    return false;
  }

  // one-off moments earned by playing (trust with the shopkeepers)
  function pendingEvents() {
    load();
    const out = [];
    const once = (k, lines) => { if (!flags.once[k]) { flags.once[k] = 1; out.push(lines); } };
    if (L.friend('pizza')) once('rosa', [
      line('rosa', "Okay. You've earned this. Nonna's secret: a pinch of sugar in the sauce.", 'smile'),
      line('rosa', "Tips go UP. Don't tell Gus.", 'smug'),
      note('Pizza shifts now pay 30% more.'),
    ]);
    if (L.friend('repair')) once('mac', [
      line('mac', 'Here. My spare multimeter. Had it thirty years.', 'smile'),
      line('mac', "You'll work faster with it. Bring it back in one piece."),
      note('Repair shifts now pay 30% more.'),
    ]);
    if (L.loyal()) once('sal', [
      line('sal', "Two balls off my wall. You're a regular now.", 'smile'),
      note('Everything in the Pro Shop is 10% off.'),
    ]);
    if (out.length) save();
    return out;
  }

  // Decide what plays when the alley loads; calls onDone when the talking stops.
  // onDone gets { intro, toasts:[...], ending } so the hub can follow up.
  function onHubLoad(onDone) {
    load();
    const scenes = [], toasts = [];
    let intro = false, ending = false;

    if (!flags.introSeen) { scenes.push(INTRO); flags.introSeen = true; flags.ch = 1; intro = true; }
    else if ((L.season || 1) > (flags.season || 1) && !L.done) scenes.push(NEW_SEASON);
    flags.season = L.season || 1;

    // react to a league match that just finished
    const last = L && L.lastResult;
    if (last && last.week > flags.reactWeek) {
      flags.reactWeek = last.week;
      const r = TEAM_RIVAL[last.opp], rl = r && REACT[r];
      const react = [];
      if (rl) { const opts = last.win ? rl.win : rl.loss, x = opts[(L.season + last.week) % opts.length]; react.push(line(r, x[0], x[1])); flags.vs[r] = last.win ? 'w' : 'l'; }
      react.push(last.win
        ? line('gus', ["HA! You see that?! Get outta here, you're really somethin'.", 'That is how it is done! Put it on the board!', 'Another one! I am running out of chalk.'][last.week % 3], 'happy')
        : line('gus', ["Shake it off. It's a long season. We get 'em next week.", 'Bad night. Everybody has them. Even me. Once.', 'Forget it. Eat something, sleep, come back swinging.'][last.week % 3], 'smile'));
      scenes.push(react);
    }

    // react to a challenge match against Dutch
    const boss = L.boss;
    if (boss.last && boss.last !== flags.bossSeen) {
      const won = boss.wins > (flags.bossWins || 0);
      flags.bossSeen = boss.last; flags.bossWins = boss.wins;
      if (won && boss.wins === 1) { scenes.push(BOSS_WIN); if (flags.ch === 4) flags.ch = 5; toasts.push('$' + L.bossCut + ' came off the bank note.'); }
      else if (won) scenes.push(BOSS_WIN_AGAIN);
      else scenes.push(BOSS_LOSS[(flags.bossLosses = (flags.bossLosses || 0) + 1) % BOSS_LOSS.length]);
    }

    // midseason turn (once a season, from week 4 on)
    if (L && !L.done && L.week >= 4 && flags.beats.indexOf('mid') < 0) {
      flags.beats.push('mid');
      scenes.push([
        line('rosa', 'Have you SEEN the crowd lately? Sold more pizza this week than all of last year!', 'wow'),
        line('gus', "Word's getting 'round town. Folks are comin' just to watch you bowl. Don't let 'em down now.", 'smile'),
      ]);
    }

    // season finale (once, when the season ends)
    if (L && L.done && flags.beats.indexOf('end') < 0) {
      flags.beats.push('end');
      scenes.push(L.rank() === 1 ? [
        line('gus', '...We did it. Champions. First trophy this place has seen in twenty years.', 'wow'),
        line('rosa', 'The whole town was watching! I sold out of dough. I have NEVER sold out of dough!', 'happy'),
        line('gus', 'League purse is two hundred dollars, and it is yours. Go put that cup on the shelf, kid.', 'happy'),
      ] : [
        line('gus', "Came up short. Stings, I won't lie.", 'sad'),
        line('rosa', 'But look around. This place is ALIVE again. That is because of you.', 'smile'),
        line('gus', "We regroup. New season, new shot. I'm not done fighting for this place, and neither are you."),
      ]);
    }

    // the main story: at most one chapter turns per visit
    const aw = L.absWeek;
    if (flags.ch >= 2 && flags.ch < 6 && L.noteLeft <= 0) {
      scenes.push(FINALE.filter((l) => l.who !== 'june' || flags.ch >= 3));
      if (!L.boss.open) { L.openBoss(); scenes.push(FINALE_DUTCH); }
      flags.ch = 6; ending = true;
    } else if (flags.ch === 1 && aw >= 2) {
      scenes.push(OFFER); flags.ch = 2;
      toasts.push('New goal: pay the bank note at the front desk.', 'Your journal keeps track of everything. Press J or tap the book.');
    } else if (flags.ch === 2 && aw >= 3 && (L.notePaid >= 100 || aw >= 4)) {
      scenes.push(REPORTER); flags.ch = 3;
      toasts.push('June is at the pizza counter. Her clippings go in your journal.');
    } else if (flags.ch === 3 && (L.notePaid >= 500 || aw >= 6)) {
      scenes.push(INVITATIONAL); flags.ch = 4; L.openBoss();
      toasts.push('New challenge: talk to Vale to bowl against Dutch.');
    }

    // this week's event, announced once
    const ev = L.event, evKey = L.season + '-' + L.week;
    if (ev && flags.ev !== evKey && !intro) {
      flags.ev = evKey;
      const sc = (ev.id === 'inspector' && L.season === 1) ? EVENT_SCENE.inspector1 : EVENT_SCENE[ev.id];
      if (sc && (ev.id !== 'critic' || flags.ch >= 3)) scenes.push(sc);
      toasts.push('This week: ' + ev.name + '. ' + ev.desc);
    }

    for (const e of pendingEvents()) scenes.push(e);

    // June files a story for anything new you have done
    if (flags.ch >= 3) {
      const fresh = CLIPS.filter((c) => c.cond() && L.addItem('clip:' + c.id));
      if (fresh.length === 1) toasts.push('New clipping: "' + fresh[0].head + '"');
      else if (fresh.length > 1) toasts.push(fresh.length + ' new clippings in your journal.');
    }

    save();
    const lines = [].concat(...scenes);
    const out = { intro, toasts, ending };
    if (!lines.length) { if (onDone) onDone(out); return false; }
    say(lines, () => { if (onDone) onDone(out); });
    return true;
  }

  function reset() { flags = blank(); save(); }
  // keep the story so far, but let a fresh season replay its midseason/finale beats
  function newSeason() { load(); flags.beats = []; flags.reactWeek = 0; save(); }
  function init() { load(); }

  return { init, onHubLoad, rivalBanter, rivalOf, chat, upgradeScene, pendingEvents, reset, newSeason, TEAM_RIVAL,
    talk, questAlert, quests, chapter, chapters, clips, people, present,
    get introSeen() { return load().introSeen; },
    get ch() { return ch(); } };
})();
if (typeof window !== 'undefined') window.Story = Story;
