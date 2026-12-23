// icons.js — the pixel icon set (12x12), drawn from character grids.
// Replaces every emoji in the UI. Plain global `Icons`.
const Icons = (() => {
  'use strict';
  const C = {
    k: '#1c1432', w: '#ffffff', c: '#f7edd6', s: '#e4d3b1',
    y: '#ffd13d', o: '#f49a44', g: '#d6951a', n: '#84520f',
    r: '#d1383e', R: '#96203a', p: '#ff7ab6',
    b: '#4c97f2', B: '#2a55bd', t: '#3ddfcd', T: '#119c96',
    G: '#6dd169', e: '#2c9150', v: '#a257d6', V: '#6b2f8f',
    a: '#d7d5e4', A: '#a7a5bb', d: '#737189', D: '#45435a',
  };
  const I = {
    chip: `..k.k..k.k..
..a.a..a.a..
kkkkkkkkkkkk
kDDDDDDDDDDk
kDyyDDDDGDDk
kDyDDDDDDDDk
kDyyyyyyDDDk
kDDDDDDyDDDk
kDGDDDDyyDDk
kkkkkkkkkkkk
..a.a..a.a..
..k.k..k.k..`,
    pad: `............
.kkkkkkkkkk.
kDDDDDDDDDDk
kDrrDDDDyyDk
kDrrDDDDyyDk
kDDDDDDDDDDk
kDDDDDDDDDDk
kDGGDDDDbbDk
kDGGDDDDbbDk
kDDDDDDDDDDk
.kkkkkkkkkk.
............`,
    coin: `....kkkk....
..kkyyyykk..
.kyywwyyygk.
.kywyyyyygk.
kyywyggyyygk
kyyyygyyyygk
kyyyygyyyygk
kyyyyggyyygk
.kyyyyyyygk.
.kygyyyyggk.
..kkggggkk..
....kkkk....`,
    trophy: `.kkkkkkkkkk.
.kyywyyyygk.
kkyywyyyygkk
kykywyyyykgk
kkkyyyyyykkk
..kyyyyygk..
...kyyygk...
....kygk....
....kygk....
...kkygkk...
..kyyyyggk..
..kkkkkkkk..`,
    pin: `.....kk.....
....kwwk....
....kwak....
....krrk....
....kwak....
...kwwwak...
..kwwwwaak..
..kwwwwaak..
..kwwwwaak..
..kwwwwaak..
...kwwaak...
....kkkk....`,
    ball: `....kkkk....
..kkbbbbkk..
.kbbwbbbbBk.
.kbwbbkbbBk.
kbbbbbbkbbBk
kbbbbkbbbbBk
kbbbbbbbbbBk
kbbbbbbbbBBk
.kbbbbbbBBk.
.kBbbbBBBBk.
..kkBBBBkk..
....kkkk....`,
    pizza: `kkkkkkkkkkkk
kooooooooogk
kyyyyyyyyyyk
.kyyrryyyyk.
.kyyrryyyyk.
..kyyyyrrk..
..kyyyyrrk..
...kyeyyk...
...kyyyyk...
....kyyk....
....kygk....
.....kk.....`,
    wrench: `.......kkkk.
......kaak..
.....kaak..k
.....kaak.kk
.....kaaakak
....kaaaaaAk
...kaaAkkkk.
..kaaAk.....
.kaaAk......
kaaAk.......
kaAk........
.kk.........`,
    sun: `.....yy.....
.y...yy...y.
..y......y..
....yyyy....
...ywyyyy...
yy.yyyyyo.yy
yy.yyyyyo.yy
...yyyyoo...
....yooo....
..y......y..
.y...yy...y.
.....yy.....`,
    dusk: `............
.....oo.....
.o...oo...o.
..o......o..
....oooo....
...oyyyyo...
..oyywyyyo..
..oyyyyyyo..
pppppppppppp
..vvvvvvvv..
....vvvv....
............`,
    moon: `....cccc....
..cccccs....
.cccss......
.ccs........
cccs........
cccs........
cccs......c.
cccss.......
.cccss...ss.
.ccccsssss..
..ccccccs...
....ssss....`,
    star: `.....kk.....
....kyyk....
....kywk....
kkkkywyykkkk
kyyywyyyyygk
.kyyyyyyygk.
..kyyyyygk..
..kyyyyygk..
.kyyygyyygk.
.kyygkkgygk.
kyggk..kggk.
kkk......kk.`,
    heart: `............
..kk....kk..
.kppk..kprk.
kpwppkkprrrk
kpppppprrrrk
kpppppprrrrk
.kpppprrrrk.
..kppprrrk..
...kpprrk...
....kprk....
.....kk.....
............`,
    gear: `.....kk.....
..k.kaak.k..
.kakkaakkak.
..kaaaaaak..
.kkaakkaakk.
kaaak..kaaak
kaaak..kaaak
.kkaakkaakk.
..kaaaaaak..
.kakkaakkak.
..k.kaak.k..
.....kk.....`,
    sound: `......kk....
.....kak....
....kaak.a..
kkkkaaak..a.
kaaaaaak.a.a
kaaaaaak.a.a
kaaaaaak.a.a
kkkkaaak..a.
....kaak.a..
.....kak....
......kk....
............`,
    mute: `......kk....
.....kak....
....kaak....
kkkkaaak....
kaaaaaakr..r
kaaaaaak.rr.
kaaaaaak.rr.
kkkkaaakr..r
....kaak....
.....kak....
......kk....
............`,
    bolt: `......kkkk..
.....kyyk...
....kyyk....
...kyyk.....
..kyyykkkk..
.kyyyyyyk...
..kkkyyk....
....kyyk....
...kyyk.....
...kyk......
..kyk.......
..kk........`,
    note: `.....kkkkkk.
.....ktttTk.
.....ktkkTk.
.....kTk.kk.
.....kTk....
.....kTk....
..kkkkTk....
.kttttTk....
ktwtttTk....
kttttTTk....
.kTTTTk.....
..kkkk......`,
    cal: `..kk....kk..
kkkkkkkkkkkk
krrrrrrrrrRk
krrrrrrrrrRk
kcccccccccsk
kckkckkckksk
kcccccccccsk
kckkckkcrrsk
kcccccccrrsk
kckkckkcccsk
kssssssssssk
kkkkkkkkkkkk`,
    check: `............
..........kk
.........kGk
........kGGk
.kk....kGGk.
kGGk..kGGk..
kGGGkkGGk...
.kGGGGGk....
..kGGGk.....
...kGk......
....k.......
............`,
    lock: `...kkkkkk...
..kaakkaak..
..kak..kak..
..kak..kak..
.kkkkkkkkkk.
.kyyyyyyygk.
.kyyykkyygk.
.kyyykkyygk.
.kyyyykyygk.
.kyyyyyyygk.
.kggggggggk.
.kkkkkkkkkk.`,
    book: `.kkkkkkkkk..
kRrrrrrrrrk.
kRrrrrrrrrk.
kRryyyyyrrk.
kRrrrrrrrrk.
kRryyyrrrrk.
kRrrrrrrrrk.
kRrrrrrrrrk.
kRrrrrrrrrk.
kRkkkkkkkkk.
kcccccccccsk
.kkkkkkkkkk.`,
    paper: `.kkkkkkkkkk.
kcccccccccck
kckkkkkkkkck
kcccccccccck
kcddddcdddck
kcccccccccck
kcdddcaaaack
kcccccaaaack
kcdddcaaaack
kcccccccccck
kcddddddddck
.kkkkkkkkkk.`,
    target: `....kkkk....
..kkrrrrkk..
.krrwwwwrrk.
.krwwrrwwrk.
krwwrwwrwwrk
krwrwrrwrwrk
krwrwrrwrwrk
krwwrwwrwwrk
.krwwrrwwrk.
.krrwwwwrrk.
..kkrrrrkk..
....kkkk....`,
    drop: `.....kk.....
....kttk....
....kttk....
...kttttk...
...ktwttk...
..ktwttttk..
..ktwttttk..
.kttwttttTk.
.kttttttTTk.
.ktttttTTTk.
..kttTTTTk..
...kkkkkk...`,
    bill: `............
............
kkkkkkkkkkkk
kGGGGGGGGGGk
kGeGGyyGGeGk
kGGGyGGyGGGk
kGGGyGGyGGGk
kGeGGyyGGeGk
kGGGGGGGGGGk
kkkkkkkkkkkk
............
............`,
    claw: `.....kk.....
.....kk.....
....kaak....
...kaaaak...
..kakaakak..
.kak.kk.kak.
.kak....kak.
.kak....kak.
..kak..kak..
...kk..kk...
............
............`,
    chat: `.kkkkkkkkkk.
kcccccccccck
kcccccccccck
kckkckkckkck
kcccccccccck
kcccccccccck
kcccccccccsk
.kkkkccskkk.
....kcsk....
....kck.....
....kk......
............`,
    door: `..kkkkkkkk..
.knnnnnnnnk.
.knoooooonk.
.knoooooonk.
.knoooooonk.
.knooooyonk.
.knooooyonk.
.knoooooonk.
.knoooooonk.
.knoooooonk.
.knoooooonk.
kkkkkkkkkkkk`,
    bag: `...aaaaaa...
..aa....aa..
..a......a..
.kkkkkkkkkk.
.kttttttttTk
.ktwtttttTTk
.kttttttttTk
.kttttttttTk
.kttttttttTk
.ktttttttTTk
.kTTTTTTTTTk
.kkkkkkkkkkk`,
    bang: `....kkkk....
...kyyyyk...
...kyyyyk...
...kyyyyk...
...kyyyyk...
....kyyk....
....kyyk....
.....kk.....
....kkkk....
...kyyyyk...
...kyyyyk...
....kkkk....`,
    arrow: `............
............
kkkkkkkkkkkk
kyyyyyyyyyyk
.kyyyyyyyyk.
..kyyyyyyk..
...kyyyyk...
....kyyk....
.....kk.....
............
............
............`,
    shoe: `............
............
..kkkk......
..kcck......
..kcckk.....
..kccrrkk...
.kkccrrcckk.
.kcccccccck.
.kccccccccck
.kssssssssk.
.kkkkkkkkkk.
............`,
    clock: `....kkkk....
..kkcccckk..
.kccckcccck.
.kccckccccsk
kcccckcccccs
kcccckkkccsk
kcccccccccsk
kcccccccccsk
.kcccccccsk.
.kscccccssk.
..kkssskkk..
....kkkk....`,
    x: `............
.kk......kk.
krrk....krrk
.krrk..krrk.
..krrkkrrk..
...krrrrk...
...krrrrk...
..krrkkrrk..
.krrk..krrk.
krrk....krrk
.kk......kk.
............`,
    flame: `.....kk.....
....kok.....
....koyk....
...koyyk.k..
..koyyykkok.
..koywyyoyk.
.koyywyyyyok
.koywwyyyyok
.koywwwyyyok
..koywwyyok.
...kooyyok..
....kkkkk...`,
  };

  const cache = {};
  function canvas(name, scale = 1, tint) {
    const key = name + '|' + scale + '|' + (tint || '');
    if (cache[key]) return cache[key];
    const rows = (I[name] || I.bang).split('\n');
    const cv = document.createElement('canvas');
    cv.width = 12 * scale; cv.height = rows.length * scale;
    const ctx = cv.getContext('2d');
    for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
      const ch = rows[y][x];
      if (ch === '.' || ch === ' ') continue;
      let col = C[ch] || '#ff00ff';
      if (tint && (ch === 'b' || ch === 'B')) col = ch === 'b' ? tint : PX.dark(tint, 0.35);
      ctx.fillStyle = col; ctx.fillRect(x * scale, y * scale, scale, scale);
    }
    return (cache[key] = cv);
  }
  // DOM element sized on the art grid (12u x 12u by default)
  function el(name, size = 1, tint) {
    const src = canvas(name, 1, tint);
    const cv = document.createElement('canvas');
    cv.width = src.width; cv.height = src.height;
    cv.getContext('2d').drawImage(src, 0, 0);
    cv.className = 'px-ico';
    cv.style.width = 'calc(var(--u) * ' + (12 * size) + ')';
    cv.style.height = 'calc(var(--u) * ' + (12 * size) + ')';
    return cv;
  }
  const html = (name, size = 1) => '<i class="px-i" data-ico="' + name + '" data-size="' + size + '"></i>';
  // swap every <i class="px-i" data-ico="coin"> placeholder inside root for its canvas
  function hydrate(root) {
    (root || document).querySelectorAll('i.px-i[data-ico]').forEach((n) => {
      n.replaceWith(el(n.dataset.ico, parseFloat(n.dataset.size || '1'), n.dataset.tint || undefined));
    });
  }
  return { canvas, el, html, hydrate, names: Object.keys(I) };
})();
if (typeof window !== 'undefined') window.Icons = Icons;
