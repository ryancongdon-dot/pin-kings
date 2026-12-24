// scene3d.js — WebGL 3D bowling lane + cannon.js physics.
// Exposes a global `Scene` the game state machine (game.js) drives.
// Requires THREE (three.min.js) and CANNON (cannon.min.js) loaded first.
//
// Look: the same pixel grid and palette as the 2D alley. The scene renders to a
// low-res buffer at the art-pixel scale, then a small post pass tone-maps it and
// snaps it to a limited, dithered set of colours so the 3D reads as pixel art.
// The back wall carries the same sunset murals and neon as the room you walk in.
const Scene = (() => {
  'use strict';

  // ---------- tuning / dimensions (metres) ----------
  // Real bowling dimensions: lane is ~60ft (18.29m) foul-line to head pin, ~41.5" wide.
  const LANE_LEN = 21.0;      // foul line (z=0) to pit (z=-LANE_LEN)
  const LANE_HW = 0.527;      // lane half-width (41.5" lane)
  const GUTTER_W = 0.24;      // gutter channel width each side
  const GUTTER_DROP = 0.16;   // how far gutters sit below the lane
  const BALL_R = 0.109;       // ~8.6" diameter ball
  // A regulation pin: 15" tall, 4.75" across the belly, standing on a 2.25" base,
  // 3 lb 6 oz, with its weight low. The physics body is built from those numbers
  // (flat base + round belly + neck + head), so pins wobble, topple and deflect the
  // ball the way real ones do instead of sliding around like boxes.
  const PIN_HH = 0.19;        // half the pin's height (the mesh is centred here)
  const PIN_COM = 0.147;      // centre of mass above the lane (5.8")
  const PIN_BASE = 0.030;     // half-width of the flat base
  const PIN_BELLY_R = 0.0605, PIN_BELLY_Y = 0.114;
  const PIN_NECK_R = 0.030, PIN_NECK_Y = 0.245;
  const PIN_HEAD_R = 0.032, PIN_HEAD_Y = 0.345;
  const PIN_MASS = 1.53;      // kg
  const BALL_K = 2.6;         // ball mass = real weight x this: heavy enough to carry through the rack
  const Z_HEAD = -18.29;      // head-pin z (60ft from the foul line)
  const DX = 0.1524;          // half the 12" pin spacing
  const DZ = 0.264;           // row depth spacing
  // The lane ends just behind the back row, as a real pin deck does. Past it is the
  // pit: the ball and any pin knocked back there drop out of play.
  const LANE_END = Z_HEAD - 3 * DZ - 0.32;
  const LANE_BOX_LEN = 1.5 - LANE_END, LANE_BOX_Z = (1.5 + LANE_END) / 2;   // every lane-long box runs from z=1.5 to the pit
  const PIT_DROP = 0.55;      // how far the pit floor sits below the lane
  // Small fixed step prevents the fast ball from tunnelling THROUGH the thin pins
  // (at 1/60 a 22mph ball moves further than a ball+pin radius per step).
  const FIXED = 1 / 240;       // small steps: a fast ball moves 4 cm a step, never through a pin
  const MAX_SUBSTEPS = 12;

  // ---------- SHOT FEEL (tune these after playing a few frames) ----------
  // Bowling "feel" always needs playtest iteration — these are the main dials.
  // The shot. POWER -> realistic forward speed. CURVE/SPIN shape a KINEMATIC arc:
  // the ball steers along a designed lateral path (a big U) while its forward
  // motion stays physical, so the on-lane path is 100% predictable and the drawn
  // preview line matches it exactly. Steering hands off to pure physics just
  // before the pins so the strike is a real collision.
  const SHOT = {
    speedMin: 4.3, speedMax: 9.8,    // forward m/s (~10–22 mph) from POWER 0..1
    bulge: 0.62,                     // max lateral arc (m) per unit CURVE at full SPIN
    spinBase: 0.30,                  // arc present at SPIN 0 (fraction of bulge)
    humpSkew: 1.18,                  // >1 pushes the arc's apex slightly down-lane
    flickHook: 0.8, breakPow: 2.6,   // a flicked hook: share of `bulge` it finishes off line, and how late it breaks
    fwdDecay: 0.02,                  // mild forward slow-down per second (keep carry)
    steerStopZ: 0.7,                 // stop steering this far before the head pin
    spinViz: 9,                      // visual ball spin (rad/s) from curve+spin
    // Nobody releases a ball perfectly. The harder the throw, the further it can
    // drift from the drawn line by the time it reaches the pins (metres, 1 sigma).
    driftMin: 0.006, driftMax: 0.030,
    carry: 0.5,                      // share of its speed the ball always keeps through the pins
  };
  // how pins, ball and deck meet (wood-on-wood numbers; see makePinBody)
  const TUNE = {
    pinLaneF: 0.38, pinLaneE: 0.2,    // pin on the deck: grippy, a small bounce
    ballPinF: 0.1, ballPinE: 0.35,    // ball into pin
    pinPinF: 0.22, pinPinE: 0.5,      // pin into pin
    pinAngD: 0.1, pinLinD: 0.02,      // a standing pin: free to wobble
    downAngD: 0.55, downLinD: 0.3,    // a fallen pin: drags on the deck, rolls a little, stops
    steadyTilt: 0.995, steadyAngD: 0.9,   // an upright pin within about 6 degrees (it tips at 11.5) once the ball has gone
    maxUp: 2.2, maxSpeed: 13,         // pins hop and scatter; they never rocket into the ceiling
  };
  let muted = false;                // true while measuring throws off-screen
  let guide = true;                // the drawn line; Sal's no-line drills switch it off
  let driftK = 1;                  // steadier hands (Sal's clinic) shrink the drift
  const driftSigma = (power) => driftK * (SHOT.driftMin + (SHOT.driftMax - SHOT.driftMin) * power * power);
  // a bell-curve random number, clipped so a throw is never absurdly unlucky
  function gauss() { let u = 0; for (let i = 0; i < 4; i++) u += Math.random(); return clamp((u - 2) * 1.732, -2.2, 2.2); }

  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // The 10 pin spots, indexed 0..9 (0 = head pin).
  const PIN_SPOTS = [
    [0, Z_HEAD],
    [-DX, Z_HEAD - DZ], [DX, Z_HEAD - DZ],
    [-2 * DX, Z_HEAD - 2 * DZ], [0, Z_HEAD - 2 * DZ], [2 * DX, Z_HEAD - 2 * DZ],
    [-3 * DX, Z_HEAD - 3 * DZ], [-DX, Z_HEAD - 3 * DZ], [DX, Z_HEAD - 3 * DZ], [3 * DX, Z_HEAD - 3 * DZ],
  ];

  // ---------- module state ----------
  let renderer, scene, camera, canvas;
  let world;
  let ballMesh, ballBody;
  let pins = [];              // { mesh, body, spot:[x,z] }
  let arrowsGroup, aimLine;
  let look = { wax: false, disco: false, sign: false };   // renovations bought in the alley
  let rt = null, postScene = null, postCam = null, postMat = null;
  let discoLights = [], clockT = 0;

  // rolling state
  let rolling = false;
  let shot = { aimX: 0, power: 0.7, curve: 0, spin: 0.4 };
  let curSpeed = 0;                 // current forward speed during the roll
  let steering = false;            // kinematic lateral control active?
  let hookScale = 1;               // equipped ball's hook multiplier (Pro Shop)
  let rollTime = 0;
  let inGutter = false;
  let carrySpeed = 0;               // the least forward speed the ball keeps while it is among the pins
  let settleTimer = 0;
  let onSettled = null;
  let onImpact = null;              // fired when the ball strikes a pin (strength 0..1)
  let onClack = null;               // fired when pins knock into each other or the deck
  let lastImpactMs = 0, lastClackMs = 0;
  let simClock = 0;                 // physics time, for rate-limiting sounds
  let shakeT = 0;                   // camera-shake energy (decays)
  let bursts = [];                  // impact dust particles

  // camera rig: a bowler's-eye view. Low enough that the whole lane AND the
  // pin deck sit between the scoresheet and the control panel while you aim.
  const camHome = new THREE.Vector3(0, 1.3, 4.55);
  const camLookHome = new THREE.Vector3(0, -0.34, -2.6);
  // chase-cam while rolling; it pulls up short of the rack and watches the pins fly
  const CAM = { trail: 4.5, lookAhead: 4.2, ease: 3.0, stop: 3.0, lookStop: 0.45, lookY: 0.12 };
  let camLookY = -0.34;
  // the PIN CAM: a close-up of the deck, drawn into a small window (see setInset)
  let pinCam = null, insetEl = null, inset = null, bufW = 4, bufH = 4, bufScale = 1;
  let aimSpread = null;        // bar by the pins: how far this throw may drift
  const camPos = camHome.clone();
  const camLook = camLookHome.clone();
  let aimTarget;              // marker disc at the predicted entry point

  // ---------- pin mesh (real bowling-pin silhouette via LatheGeometry) ----------
  let PIN_GEO = null;
  function pinGeometry() {
    if (PIN_GEO) return PIN_GEO;
    // (radius, height) profile, centred on y=0 so it matches the physics box
    const profile = [
      [0.018, -0.190], [0.030, -0.176], [0.040, -0.152], [0.047, -0.112],
      [0.046, -0.074], [0.038, -0.034], [0.027, 0.004], [0.021, 0.036],
      [0.027, 0.076], [0.030, 0.106], [0.026, 0.140], [0.017, 0.170], [0.001, 0.190],
    ].map((p) => new THREE.Vector2(p[0], p[1]));
    PIN_GEO = new THREE.LatheGeometry(profile, 22);
    return PIN_GEO;
  }
  function makePinMesh() {
    const g = new THREE.Group();
    // no fog on the pins: they have to read from the far end of the lane
    const white = new THREE.MeshStandardMaterial({ color: 0xf7f7f2, roughness: 0.4, metalness: 0.0, fog: false });
    const red = new THREE.MeshStandardMaterial({ color: 0xe8453c, roughness: 0.45, fog: false });
    const inner = new THREE.Group();
    inner.position.y = PIN_HH - PIN_COM;          // the group follows the body, whose origin is the pin's centre of mass
    g.add(inner);
    const body = new THREE.Mesh(pinGeometry(), white);
    body.castShadow = true; inner.add(body);
    // two red collar stripes on the neck
    for (const [yy, rr] of [[0.052, 0.0245], [0.084, 0.0285]]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.011, 22), red);
      ring.position.y = yy; ring.castShadow = true; inner.add(ring);
    }
    return g;
  }

  // canvas -> crisp texture
  function pxTex(w, h, paint, repeatX) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    paint(cv.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(cv);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    if (repeatX) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = repeatX; }
    return t;
  }
  const hasPX = () => typeof window !== 'undefined' && !!window.PX;
  function muralTex() {                           // the sunset panels over every pin deck
    return pxTex(48, 32, (c, w, h) => {
      if (!hasPX()) { c.fillStyle = '#6b2f8f'; c.fillRect(0, 0, w, h); return; }
      PX.vbands(c, 0, 0, w, h - 4, ['#3d1a52', '#6b2f8f', '#b3327a', '#e8564f', '#f49a44']);
      PX.disc(c, 24, h - 4, 11, '#ffd13d'); PX.disc(c, 24, h - 4, 8, '#fff2a6');
      ['#f49a44', '#e8564f', '#b3327a'].forEach((col, i) => PX.R(c, 10, h - 12 + i * 3, 29, 1, col));
      PX.R(c, 0, h - 4, w, 4, '#120d1f'); PX.R(c, 0, h - 4, w, 1, '#3a2c66');
      PX.R(c, 0, 0, 1, h, '#1b1335'); PX.R(c, w - 1, 0, 1, h, '#1b1335');
    }, 7);
  }
  function wallTex() {                            // hall side walls with the teal / pink racing stripes
    return pxTex(8, 64, (c, w, h) => {
      c.fillStyle = '#221a44'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#1b1335'; c.fillRect(0, 0, w, 20);
      c.fillStyle = '#119c96'; c.fillRect(0, 40, w, 3);
      c.fillStyle = '#e23a8c'; c.fillRect(0, 45, w, 2);
      c.fillStyle = '#171029'; c.fillRect(0, 58, w, 6);
    }, 6);
  }
  function carpetTex() {
    const t = pxTex(64, 64, (c, w, h) => {
      c.fillStyle = '#261c4b'; c.fillRect(0, 0, w, h);
      if (!hasPX()) return;
      const r = PX.rng(11), cols = ['#3ddfcd', '#ff7ab6', '#ffd13d', '#a257d6', '#4c97f2'];
      for (let i = 0; i < 70; i++) { c.fillStyle = PX.mix(cols[Math.floor(r() * 5)], '#261c4b', 0.5); c.fillRect(Math.floor(r() * w), Math.floor(r() * h), r() < 0.5 ? 2 : 1, 1); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4);
    return t;
  }
  function signTex(on) {
    return pxTex(132, 22, (c) => {
      if (!hasPX()) return;
      PX.neon(c, 'STRIKE VALLEY', 4, 4, on ? '#ffd0ea' : '#ff7ab6', '#ff3d94', 5, 2, on);
    });
  }

  function buildLane() {
    // lane surface (warm honey wood, the bright crisp playfield layer)
    const laneMat = new THREE.MeshStandardMaterial({ color: 0xeaa23a, roughness: look.wax ? 0.14 : 0.36, metalness: look.wax ? 0.12 : 0.05 });
    const lane = new THREE.Mesh(new THREE.BoxGeometry(LANE_HW * 2, 0.2, LANE_BOX_LEN), laneMat);
    lane.position.set(0, -0.1, LANE_BOX_Z);
    lane.receiveShadow = true;
    scene.add(lane);

    // subtle board seams (thin dark lines down the lane) for readable depth
    const seamMat = new THREE.MeshStandardMaterial({ color: 0x8a5a23, roughness: 0.6 });
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.205, LANE_BOX_LEN), seamMat);
      seam.position.set(i * (LANE_HW / 3.5), -0.097, LANE_BOX_Z);
      scene.add(seam);
    }

    // gutters (cool blue channels — contrast against the warm lane)
    const gutMat = new THREE.MeshStandardMaterial({ color: 0x2b2752, roughness: 0.45 });
    for (const s of [-1, 1]) {
      const gut = new THREE.Mesh(new THREE.BoxGeometry(GUTTER_W, 0.2, LANE_BOX_LEN), gutMat);
      gut.position.set(s * (LANE_HW + GUTTER_W / 2), -0.1 - GUTTER_DROP, LANE_BOX_Z);
      gut.receiveShadow = true;
      scene.add(gut);
    }

    // approach floor behind the foul line (darker foreground framing layer)
    const appMat = new THREE.MeshStandardMaterial({ color: 0xd0903c, roughness: 0.5 });   // the approach is wood too
    const approach = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 5), appMat);
    approach.position.set(0, -0.11, 3.0);
    approach.receiveShadow = true;
    scene.add(approach);

    // foul line
    const foul = new THREE.Mesh(new THREE.BoxGeometry(LANE_HW * 2 + GUTTER_W * 2, 0.205, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xf2e6c0, roughness: 0.5 }));
    foul.position.set(0, -0.097, 0.2);
    scene.add(foul);

    // pin deck + back wall (the hazy BACKGROUND layer)
    // the pit floor behind the lane, wide enough to run behind the neighbour lanes too
    const deck = new THREE.Mesh(new THREE.BoxGeometry(12, 0.2, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x15101f, roughness: 0.8 }));
    deck.position.set(0, -0.1 - PIT_DROP, LANE_END - 1.6);
    deck.receiveShadow = true;
    scene.add(deck);

    const wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 4),
      new THREE.MeshStandardMaterial({ color: 0x120d1f, roughness: 0.95 }));
    wall.position.set(0, 1.0, -LANE_LEN - 1.4);
    scene.add(wall);

    // a soft glowing masking strip above the pins (arcade marquee vibe, gentle)

    // aiming arrows painted on the lane (real lanes have these — great clarity aid)
    arrowsGroup = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({ color: 0x7a4418, roughness: 0.6 });
    for (let i = -3; i <= 3; i++) {
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.18, 4), arrowMat);
      a.rotation.x = -Math.PI / 2;
      a.rotation.z = Math.PI / 4;
      a.position.set(i * 0.12, -0.094, -4.2 - Math.abs(i) * 0.18);
      arrowsGroup.add(a);
    }
    scene.add(arrowsGroup);

    // aim guide line (shown while aiming, hidden while rolling)
    const lineMat = new THREE.LineBasicMaterial({ color: 0x8fd6ff });
    const lg = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0, 0.02, -6),
    ]);
    aimLine = new THREE.Line(lg, lineMat);
    aimLine.position.y = 0.005;
    scene.add(aimLine);

    buildRoom();
  }

  // The alley AROUND the lane, so it isn't floating in a void: neighbouring
  // lanes, side walls, ceiling with lamp strips, and a masking unit with lights.
  function buildRoom() {
    const ROOM_HW = 6.5;                       // room half-width
    // neighbouring lanes (slightly dimmer, beyond each gutter)
    const dimLane = new THREE.MeshStandardMaterial({ color: 0xd9953a, roughness: 0.45 });
    const dimGut = new THREE.MeshStandardMaterial({ color: 0x211d42, roughness: 0.6 });
    const pinMatV = new THREE.MeshStandardMaterial({ color: 0xe6e4da, roughness: 0.5 });
    const pitch = LANE_HW * 2 + GUTTER_W * 2 + 0.16;
    for (const s of [-1, 1]) for (let k = 1; k <= 2; k++) {
      const nx = s * k * pitch;
      const lane = new THREE.Mesh(new THREE.BoxGeometry(LANE_HW * 2, 0.2, LANE_BOX_LEN), dimLane);
      lane.position.set(nx, -0.105, LANE_BOX_Z);
      lane.receiveShadow = true;
      scene.add(lane);
      for (const g of [-1, 1]) {
        const gut = new THREE.Mesh(new THREE.BoxGeometry(GUTTER_W, 0.2, LANE_BOX_LEN), dimGut);
        gut.position.set(nx + g * (LANE_HW + GUTTER_W / 2), -0.1 - GUTTER_DROP, LANE_BOX_Z);
        scene.add(gut);
      }
      // a full rack on each neighbour lane (set dressing, no physics)
      for (const sp of PIN_SPOTS) {
        const pin = new THREE.Mesh(pinGeometry(), pinMatV);
        pin.position.set(nx + sp[0], 0.19, sp[1]);
        scene.add(pin);
      }
      const nl = new THREE.PointLight(0xffe8c4, 0.2, 4);
      nl.position.set(nx, 1.5, Z_HEAD - 0.2); scene.add(nl);
    }
    // divider caps between lanes (the ball-return humps)
    const capMat = new THREE.MeshStandardMaterial({ color: 0x3a2c66, roughness: 0.6 });
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, LANE_BOX_LEN), capMat);
      cap.position.set(s * (pitch / 2 + k * pitch), -0.04, LANE_BOX_Z);
      scene.add(cap);
    }
    // carpet flanks between approach and walls
    const carpet = new THREE.MeshStandardMaterial({ map: carpetTex(), roughness: 0.95 });
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(ROOM_HW, 0.18, 6), carpet);
      c.position.set(s * (ROOM_HW / 2 + 3), -0.12, 3.0);
      scene.add(c);
    }
    // side walls + ceiling
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex(), roughness: 0.95 });
    for (const s of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(LANE_LEN + 14, 6), wallMat);
      wall.position.set(s * ROOM_HW, 2.6, -LANE_LEN / 2 + 2);
      wall.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
      scene.add(wall);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HW * 2, LANE_LEN + 14),
      new THREE.MeshStandardMaterial({ color: 0x171029, roughness: 1 }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, 4.6, -LANE_LEN / 2 + 2);
    scene.add(ceil);
    // glowing lamp strips down the ceiling
    for (let i = 0; i < 5; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.35),
        new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0xffe2a8, emissiveIntensity: 1.3 }));
      strip.position.set(0, 4.55, -2 - i * 3.6);
      scene.add(strip);
    }
    // masking unit framing the pin pocket, with glowing lights
    const maskBox = new THREE.Mesh(new THREE.BoxGeometry(ROOM_HW * 2, 1.3, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x1b1430, roughness: 0.9 }));
    maskBox.position.set(0, 2.1, -LANE_LEN - 1.0);
    scene.add(maskBox);
    // sunset murals across the masking units, like the ones you see from the concourse
    const mural = new THREE.Mesh(new THREE.PlaneGeometry(ROOM_HW * 2, 1.3),
      new THREE.MeshBasicMaterial({ map: muralTex(), fog: false, toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5) }));
    mural.position.set(0, 2.1, -LANE_LEN - 0.74);
    scene.add(mural);
    // the big neon sign: dark until you pay Gus to fix it
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1.1),
      new THREE.MeshBasicMaterial({ map: signTex(look.sign), transparent: true, fog: false, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6) }));
    sign.position.set(0, 3.45, -LANE_LEN - 0.9);
    scene.add(sign);
    if (look.sign) { const sl = new THREE.PointLight(0xff3d94, 0.4, 12); sl.position.set(0, 3.3, -LANE_LEN + 1.5); scene.add(sl); }
    // warm glow strip just above the pins (lights the deck visually)
    const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(ROOM_HW * 2, 0.08, 0.3),
      new THREE.MeshStandardMaterial({ color: 0xfff2c8, emissive: 0xffdf9e, emissiveIntensity: 1.5 }));
    glowStrip.position.set(0, 1.42, -LANE_LEN - 0.7);
    scene.add(glowStrip);
    // cosmic bowling kit: coloured lights that drift over the lanes
    if (look.disco) {
      [0xff3d94, 0x3ddfcd, 0xffd13d].forEach((col, i) => {
        const l = new THREE.PointLight(col, 1.5, 9);
        l.userData.ph = i * 2.1; scene.add(l); discoLights.push(l);
      });
      const mb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), new THREE.MeshStandardMaterial({ color: 0xd7d5e4, roughness: 0.15, metalness: 0.9, flatShading: true, emissive: 0x45435a }));
      mb.position.set(0, 4.1, -6); scene.add(mb); discoLights.ball = mb;
    }

    // foreground furniture so the approach isn't an empty slab:
    // ball-return console with spare balls…
    const console_ = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x6b1f2e, roughness: 0.5 }));
    console_.position.set(2.2, 0.25, 2.2); console_.castShadow = true; scene.add(console_);
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x1c1432, roughness: 0.7 });
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 1.6), trackMat);
    track.position.set(2.2, 0.52, 2.2); scene.add(track);
    for (let i = 0; i < 2; i++) {
      const sb = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10),
        new THREE.MeshStandardMaterial({ color: i ? 0xff7d4d : 0xb84dff, roughness: 0.2, metalness: 0.2 }));
      sb.position.set(2.2, 0.62, 1.9 + i * 0.5); sb.castShadow = true; scene.add(sb);
    }
    // …and a scorer's bench on the other side
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xf29a4a, roughness: 0.6 }));
    bench.position.set(-2.6, 0.25, 2.6); bench.castShadow = true; scene.add(bench);
    const benchBack = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x119c96, roughness: 0.6 }));
    benchBack.position.set(-2.6, 0.8, 2.92); scene.add(benchBack);
  }

  // ---------- physics world ----------
  function buildPhysics() {
    world = new CANNON.World();
    world.gravity.set(0, -9.82, 0);
    world.broadphase = new CANNON.NaiveBroadphase();
    world.solver.iterations = 18;
    world.defaultContactMaterial.friction = 0.25;

    const laneMat = new CANNON.Material('lane');
    const ballMat = new CANNON.Material('ball');
    const pinMat = new CANNON.Material('pin');
    const softMat = new CANNON.Material('cushion');
    // low lane↔ball friction keeps forward speed ~steady. Pins grip the deck like
    // wood on wood, so a nudge makes one wobble instead of skating away.
    world.addContactMaterial(new CANNON.ContactMaterial(laneMat, ballMat, { friction: 0.04, restitution: 0.0 }));
    world.addContactMaterial(new CANNON.ContactMaterial(laneMat, pinMat, { friction: TUNE.pinLaneF, restitution: TUNE.pinLaneE }));
    // the ball is only a few times heavier than a pin now, so it knocks pins back
    // and is deflected by them; it no longer bulldozes the rack.
    world.addContactMaterial(new CANNON.ContactMaterial(ballMat, pinMat, { friction: TUNE.ballPinF, restitution: TUNE.ballPinE }));
    world.addContactMaterial(new CANNON.ContactMaterial(pinMat, pinMat, { friction: TUNE.pinPinF, restitution: TUNE.pinPinE }));
    // the pit curtain swallows whatever reaches it
    world.addContactMaterial(new CANNON.ContactMaterial(softMat, pinMat, { friction: 0.6, restitution: 0.0 }));
    world.addContactMaterial(new CANNON.ContactMaterial(softMat, ballMat, { friction: 0.6, restitution: 0.0 }));

    // lane floor (top at y=0)
    const lane = new CANNON.Body({ mass: 0, material: laneMat,
      shape: new CANNON.Box(new CANNON.Vec3(LANE_HW, 0.1, LANE_BOX_LEN / 2)) });
    lane.position.set(0, -0.1, LANE_BOX_Z);
    world.addBody(lane);

    // gutters (lower floors) + outer walls so a wide ball drops in and rolls on
    for (const s of [-1, 1]) {
      const gut = new CANNON.Body({ mass: 0, material: laneMat,
        shape: new CANNON.Box(new CANNON.Vec3(GUTTER_W / 2, 0.1, LANE_BOX_LEN / 2)) });
      gut.position.set(s * (LANE_HW + GUTTER_W / 2), -0.1 - GUTTER_DROP, LANE_BOX_Z);
      world.addBody(gut);
      const wall = new CANNON.Body({ mass: 0,
        shape: new CANNON.Box(new CANNON.Vec3(0.05, 0.3, LANE_BOX_LEN / 2)) });
      wall.position.set(s * (LANE_HW + GUTTER_W + 0.05), 0.1, LANE_BOX_Z);
      world.addBody(wall);
    }
    // back wall behind the pins (stops everything in the pit)
    const back = new CANNON.Body({ mass: 0, material: softMat, shape: new CANNON.Box(new CANNON.Vec3(3, 1, 0.1)) });
    back.position.set(0, 0.8 - PIT_DROP, LANE_END - 1.1);
    world.addBody(back);
    const pit = new CANNON.Body({ mass: 0, material: softMat, shape: new CANNON.Box(new CANNON.Vec3(3, 0.1, 0.8)) });
    pit.position.set(0, -0.1 - PIT_DROP, LANE_END - 0.8);
    world.addBody(pit);
    for (const s of [-1, 1]) {   // pit side walls, so nothing rolls out from behind the lane
      const side = new CANNON.Body({ mass: 0, material: softMat, shape: new CANNON.Box(new CANNON.Vec3(0.05, 1, 0.8)) });
      side.position.set(s * (LANE_HW + GUTTER_W + 0.1), 0.3 - PIT_DROP, LANE_END - 0.8);
      world.addBody(side);
    }
    // A bowling ball is far too heavy to hop. Without this it rode up over the
    // pins' bases and sailed through the air, so it is held to the lane after
    // every physics step until it drops into the pit.
    world.addEventListener('postStep', () => {
      const b = ballBody;
      if (b.type !== CANNON.Body.DYNAMIC) return;
      if (b.velocity.y > 0) b.velocity.y = 0;
      if (b.position.z < LANE_END) { b.linearDamping = 0.9; return; }   // in the pit: come to rest
      if (b.position.y > BALL_R) b.position.y = BALL_R;
      // it also keeps most of its pace through the rack instead of stalling on a fallen pin
      if (rolling && !inGutter && b.velocity.z > -carrySpeed) b.velocity.z = -carrySpeed;
    });

    Scene._pinMat = pinMat;
    Scene._ballMat = ballMat;

    // ball
    ballBody = new CANNON.Body({ mass: 7.0, material: ballMat, shape: new CANNON.Sphere(BALL_R) });
    ballBody.linearDamping = 0.0;     // forward speed handled by the SHOT model, not damping
    ballBody.angularDamping = 0.02;
    world.addBody(ballBody);

    // The ball striking a pin. Cannon reports a contact on every step two bodies
    // touch, so only a real blow counts: a ball resting against fallen pins in the
    // pit used to re-trigger the hit sound over and over.
    ballBody.addEventListener('collide', (e) => {
      const other = e.body;
      if (!other || !other.__isPin || muted) return;
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (v < 1.0 || simClock - lastImpactMs < 0.09) return;
      lastImpactMs = simClock;
      const k = Math.min(1, v / 8);
      spawnBurst(ballBody.position, k);
      shakeT = Math.min(0.5, 0.12 + v * 0.03);
      if (typeof onImpact === 'function') onImpact(k);
    });
  }

  // ---------- pins ----------
  function makePinBody(x, z) {
    const b = new CANNON.Body({ mass: PIN_MASS, material: Scene._pinMat });
    const at = (h) => new CANNON.Vec3(0, h - PIN_COM, 0);
    b.addShape(new CANNON.Box(new CANNON.Vec3(PIN_BASE, 0.03, PIN_BASE)), at(0.03));   // the flat base it stands on
    b.addShape(new CANNON.Sphere(PIN_BELLY_R), at(PIN_BELLY_Y));                      // the belly the ball meets
    b.addShape(new CANNON.Sphere(PIN_NECK_R), at(PIN_NECK_Y));
    b.addShape(new CANNON.Sphere(PIN_HEAD_R), at(PIN_HEAD_Y));
    b.__isPin = true;
    b.position.set(x, PIN_COM, z);
    b.angularDamping = TUNE.pinAngD;
    b.linearDamping = TUNE.pinLinD;
    b.allowSleep = true; b.sleepSpeedLimit = 0.08; b.sleepTimeLimit = 0.5;
    // pins clattering off each other and the deck (never the ball: that has its own sound)
    b.addEventListener('collide', (e) => {
      if (muted || !e.body || e.body === ballBody) return;
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (v < 1.3 || simClock - lastClackMs < 0.07) return;
      lastClackMs = simClock;
      if (typeof onClack === 'function') onClack(Math.min(1, v / 6));
    });
    return b;
  }

  // (re)place a rack. `standing` = array of 10 booleans (true = pin present).
  // Pass null for a full fresh rack.
  function setRack(standing) {
    for (const p of pins) { scene.remove(p.mesh); world.removeBody(p.body); }
    pins = [];
    for (let i = 0; i < 10; i++) {
      if (standing && !standing[i]) continue;
      const [x, z] = PIN_SPOTS[i];
      const mesh = makePinMesh();
      mesh.position.set(x, PIN_COM, z);
      scene.add(mesh);
      const body = makePinBody(x, z);
      world.addBody(body);
      pins.push({ mesh, body, spot: [x, z], idx: i, down: false });
    }
  }

  // A pin is down when it has fallen over (or left the deck). One that was only
  // shoved off its spot and is still standing counts as standing, like the real rule.
  const _up = new CANNON.Vec3(), _y = new CANNON.Vec3(0, 1, 0);
  function pinTilt(p) { p.body.quaternion.vmult(_y, _up); return _up.y; }   // 1 = upright
  function pinIsDown(p) {
    const b = p.body.position;
    return pinTilt(p) < 0.85 || b.y < PIN_COM - 0.06 || Math.abs(b.x) > LANE_HW + 0.02 || b.z < LANE_END;
  }

  function placeBall(x) {
    inGutter = false;
    ballBody.velocity.set(0, 0, 0);
    ballBody.linearDamping = 0;
    ballBody.angularVelocity.set(0, 0, 0);
    ballBody.position.set(clamp(x, -LANE_HW + BALL_R, LANE_HW - BALL_R), BALL_R, 0.15);
    ballBody.quaternion.set(0, 0, 0, 1);
    ballBody.sleepState = 0;
    if (typeof ballBody.wakeUp === 'function') ballBody.wakeUp();
    aimLine.visible = guide;
    if (aimTarget) aimTarget.visible = guide;
    if (aimSpread) aimSpread.visible = guide;
  }

  // ---- the kinematic curve ----
  // progress p: 0 at the foul line, 1 at the head pin.
  function progressFromZ(z) { return clamp((0.15 - z) / (0.15 - Z_HEAD), 0, 1); }

  // designed lateral position at progress p — a big U that ends near the middle,
  // straight when curve=0. (Forward speed is separate & physical.)
  // A flicked throw says where it is heading itself (`endX`, from the direction of
  // the flick); a slider throw with curve ends nearer the middle.
  function curveTargetX(p, aimX, curve, spin, toX) {
    const mag = Math.abs(curve), dir = Math.sign(curve);
    const endX = toX != null ? toX : aimX * (1 - mag);   // more curve -> ends nearer middle
    const bulge = mag * SHOT.bulge * hookScale * (SHOT.spinBase + (1 - SHOT.spinBase) * spin);
    // A flicked ball runs out along the line it was sent on and breaks late, the way
    // the thumb curled: it finishes `bulge` to that side. (The slider throw swings out
    // and comes back to its line instead.)
    if (toX != null) return lerp(aimX, endX, p) + dir * bulge * SHOT.flickHook * Math.pow(clamp(p, 0, 1), SHOT.breakPow);
    const hump = Math.sin(Math.PI * Math.pow(clamp(p, 0, 1), SHOT.humpSkew));
    return lerp(aimX, endX, p) + dir * bulge * hump;
  }

  const GUTTER_LINE = LANE_HW - BALL_R * 0.4;

  // The path is purely geometric in z, so the drawn preview is exactly the lane
  // path the ball will steer along (independent of speed).
  function pathPoints(aimX, curve, spin, toX) {
    const pts = [];
    const N = 48;
    for (let i = 0; i <= N; i++) {
      const z = lerp(0.15, Z_HEAD, i / N);
      const x = curveTargetX(progressFromZ(z), aimX, curve, spin, toX);
      pts.push(new THREE.Vector3(clamp(x, -LANE_HW, LANE_HW), 0.025, z));
      if (Math.abs(x) > GUTTER_LINE) break;              // leaves the lane -> gutter
    }
    return pts;
  }

  // position the ball at the start spot and draw the predicted trajectory
  function previewShot({ aimX, curve, spin, power, endX, spread }) {
    const x = clamp(aimX, -LANE_HW + BALL_R, LANE_HW - BALL_R);
    ballBody.velocity.set(0, 0, 0);
    ballBody.angularVelocity.set(0, 0, 0);
    ballBody.position.set(x, BALL_R, 0.15);
    const pts = pathPoints(x, curve, spin, endX);
    aimLine.geometry.setFromPoints(pts);
    aimLine.visible = guide;
    if (aimTarget) {
      const end = pts[pts.length - 1];
      aimTarget.position.set(end.x, 0.02, end.z);
      aimTarget.visible = guide;
      if (aimSpread) {
        aimSpread.position.set(end.x, 0.012, Z_HEAD + 0.26);
        aimSpread.scale.x = 2 * (1.6 * driftSigma(power == null ? 0.7 : clamp(power, 0, 1)) + 0.012);
        aimSpread.visible = guide && spread !== false;
      }
    }
  }

  // The flick throw: the ball follows the thumb back from the foul line (metres).
  function windUp(x, back) {
    if (rolling) return;
    ballBody.position.set(clamp(x, -LANE_HW + BALL_R, LANE_HW - BALL_R), BALL_R, 0.15 + clamp(back || 0, 0, 1.2));
    ballBody.quaternion.set(0, 0, 0, 1);
  }
  // how many CSS pixels one metre across the lane covers at the foul line
  const _pa = new THREE.Vector3(), _pb = new THREE.Vector3();
  function pxPerMetre() {
    if (!camera) return 200;
    camera.updateMatrixWorld();
    _pa.set(-0.5, 0, 0.15).project(camera); _pb.set(0.5, 0, 0.15).project(camera);
    return Math.max(40, Math.abs(_pb.x - _pa.x) / 2 * window.innerWidth);
  }

  // equip a ball (from the Pro Shop): weight(lb) -> mass (pin carry),
  // hook -> curve multiplier, color -> ball appearance.
  function setBall(opts) {
    opts = opts || {};
    const lb = clamp(opts.weight != null ? opts.weight : 12, 6, 16);
    // lb -> kg. A 12 lb house ball weighs about nine pins, a 16 lb ball about
    // twelve: heavier balls are deflected less and carry more.
    ballBody.mass = lb * 0.4536 * BALL_K;
    if (ballBody.type === CANNON.Body.DYNAMIC) ballBody.updateMassProperties();
    hookScale = (opts.hook != null) ? opts.hook : 1;
    driftK = (opts.steady != null) ? opts.steady : 1;
    if (opts.color != null && ballMesh) ballMesh.material.color.setHex(opts.color);
  }

  // launch! opts: { power 0..1, curve -1..1, spin 0..1 }
  function roll(opts) {
    const power = clamp(opts.power, 0, 1);
    const curve = clamp(opts.curve, -1, 1);
    const spin = clamp(opts.spin, 0, 1);
    const aimX = ballBody.position.x;
    // how far this release will wander off the drawn line by the pins
    // (`loose` widens it: a shaky flick wanders more than a smooth one)
    const drift = opts.drift != null ? opts.drift : gauss() * driftSigma(power) * (opts.loose || 1);
    const endX = opts.endX != null ? clamp(opts.endX, -LANE_HW - 0.3, LANE_HW + 0.3) : null;
    shot = { aimX, power, curve, spin, drift, endX };

    const speed = lerp(SHOT.speedMin, SHOT.speedMax, power);
    curSpeed = speed;
    // initial lateral velocity = the path tangent at the foul line
    const laneTravel = 0.15 - Z_HEAD;
    const dpdt = speed / laneTravel;
    const dxdp = (curveTargetX(0.004, aimX, curve, spin, endX) - curveTargetX(0, aimX, curve, spin, endX)) / 0.004;

    // glue the ball to the lane during the approach (KINEMATIC = no gravity, so
    // it can't bounce on release); it switches back to DYNAMIC just before the
    // pins so the strike is a real, mass-driven collision.
    ballBody.type = CANNON.Body.KINEMATIC;
    ballBody.updateMassProperties();
    ballBody.position.y = BALL_R;
    ballBody.velocity.set(dxdp * dpdt, 0, -speed);
    // NOTE: forward roll about X must be NEGATIVE for travel in -Z. With the wrong
    // sign the ball slips against the lane once it turns dynamic and friction kills
    // its speed right at the pins — the "slows down for no reason" bug.
    ballBody.angularVelocity.set(-speed / BALL_R, -Math.sign(curve) * spin * SHOT.spinViz, 0);
    if (ballBody.wakeUp) ballBody.wakeUp();

    // wake every pin so the whole rack reacts (no sleeping pins shrugging off hits)
    for (const p of pins) { if (p.body.wakeUp) p.body.wakeUp(); p.body.sleepState = 0; }

    steering = true;
    rolling = true;
    rollTime = 0;
    settleTimer = 0;
    inGutter = false;
    aimLine.visible = false;
    if (aimTarget) aimTarget.visible = false;
    if (aimSpread) aimSpread.visible = false;
  }

  // ---------- per-frame update ----------
  function stepPhysics(dt) {
    if (rolling) {
      rollTime += dt;
      const b = ballBody;
      curSpeed *= (1 - SHOT.fwdDecay * dt);

      // a gutter ball leaves the lane before the pins; one knocked sideways off the deck is not
      if (!inGutter && b.position.z > Z_HEAD && Math.abs(b.position.x) > LANE_HW + 0.01) inGutter = true;

      // kinematic lateral steering along the designed arc, until just before the
      // pins — then hand off to pure physics so the strike is a real collision.
      const steerActive = steering && b.position.z > (Z_HEAD + SHOT.steerStopZ) && !inGutter;
      if (steerActive) {
        const pr = progressFromZ(b.position.z);
        const tx = curveTargetX(pr, shot.aimX, shot.curve, shot.spin, shot.endX) + shot.drift * pr * Math.sqrt(pr);
        if (Math.abs(tx) > GUTTER_LINE) {
          steering = false;                          // arc runs off the lane -> gutter
        } else {
          b.velocity.x = (tx - b.position.x) / dt;   // steer sideways toward the path
          b.velocity.z = -curSpeed;                  // hold the forward speed
          b.position.y = BALL_R; b.velocity.y = 0;   // glued to the lane while steering
        }
      } else {
        steering = false;
      }

      // once steering ends, hand back to a dynamic body so the strike is a real,
      // mass-driven collision (heavier ball = more pin carry). Re-assert full
      // forward speed so the transition can't shave any velocity.
      if (!steerActive && b.type === CANNON.Body.KINEMATIC) {
        b.type = CANNON.Body.DYNAMIC;
        b.updateMassProperties();
        b.velocity.z = -curSpeed; b.velocity.y = 0;
        carrySpeed = curSpeed * SHOT.carry; b.linearDamping = 0;
        if (b.wakeUp) b.wakeUp();
      }
    }

    world.step(FIXED, dt, MAX_SUBSTEPS);
    simClock += dt;
    // once the ball is through, a pin that is still upright and barely rocking is steadied,
    // so the result is not held up for seconds by a wobble that was never going to tip it
    const ballDone = rolling && (ballBody.position.z < LANE_END - BALL_R || (inGutter && ballBody.position.z < -6));
    for (const p of pins) {
      const b = p.body, v = b.velocity, tilt = pinTilt(p), fallen = tilt < 0.6;
      b.angularDamping = fallen ? TUNE.downAngD : (ballDone && tilt > TUNE.steadyTilt) ? TUNE.steadyAngD : TUNE.pinAngD;
      b.linearDamping = fallen ? TUNE.downLinD : TUNE.pinLinD;
      if (v.y > TUNE.maxUp) v.y = TUNE.maxUp;
      const sp = v.length();
      if (sp > TUNE.maxSpeed) v.scale(TUNE.maxSpeed / sp, v);
    }

    if (rolling) {
      const ballStopped = ballBody.velocity.lengthSquared() < 0.04;
      const ballPastPins = ballBody.position.z < LANE_END - BALL_R;
      const ballGuttered = inGutter && ballBody.position.z < -6;
      // standing pins must be dead still (one may yet topple); fallen ones only slow
      let pinsCalm = true;
      // A pin already in the pit or a gutter is out of play: it is down whatever it does
      // next, and cannot reach a standing pin, so nobody waits for it to stop rattling.
      // A fallen pin still on the deck only matters while it is travelling.
      let anyUp = false;
      for (const p of pins) {
        const bp = p.body.position;
        if (bp.z < LANE_END || bp.y < -0.02 || Math.abs(bp.x) > LANE_HW + 0.02) continue;
        const fallen = pinTilt(p) < 0.6, v2 = p.body.velocity.lengthSquared(), w2 = p.body.angularVelocity.lengthSquared();
        if (!fallen) anyUp = true;
        if (fallen ? v2 > 0.12 : (v2 > 0.03 || w2 > 0.08)) { pinsCalm = false; break; }
      }
      if ((ballStopped || ballPastPins || ballGuttered) && pinsCalm) settleTimer += dt;
      else settleTimer = Math.max(0, settleTimer - dt * 0.5);

      // hard timeout so a stuck ball never hangs the turn. With every pin down there is nothing left to watch.
      if (settleTimer > (pinsCalm && !anyUp ? 0.25 : 0.5) || rollTime > 11) {
        rolling = false;
        finishRoll();
      }
    }
  }

  function finishRoll() {
    const down = [];
    for (const p of pins) {
      const isDown = pinIsDown(p);
      p.down = isDown;
      if (isDown) down.push(p.idx);
    }
    if (typeof onSettled === 'function') {
      onSettled({ down, gutter: inGutter, standing: pins.filter((p) => !p.down).map((p) => p.idx) });
    }
  }

  // Throw a ball off-screen as fast as the machine allows and report what fell.
  // Used to tune the physics against real pinfall numbers (see tools/pinfall).
  function simulate(o) {
    const keep = onSettled; let res = null;
    muted = true; onSettled = (r) => { res = r; };
    setRack(o.standing || null); placeBall(o.aimX || 0);
    roll({ power: o.power == null ? 0.7 : o.power, curve: o.curve || 0, spin: o.spin == null ? 0.4 : o.spin, drift: o.drift, endX: o.endX, loose: o.loose });
    let n = 0, entryX = null, exitV = null, maxY = 0, ballMaxY = 0;
    while (rolling && n++ < 1500) {
      stepPhysics(1 / 60);
      const bz = ballBody.position.z;
      if (entryX == null && bz <= Z_HEAD + BALL_R + 0.07) entryX = ballBody.position.x;
      if (exitV == null && bz <= Z_HEAD - 3 * DZ - 0.25) exitV = -ballBody.velocity.z;
      for (const p of pins) if (p.body.position.y > maxY) maxY = p.body.position.y;
      if (ballBody.position.y > ballMaxY) ballMaxY = ballBody.position.y;
    }
    muted = false; onSettled = keep;
    return { down: res ? res.down : [], gutter: res ? res.gutter : false, entryX, exitV, secs: n / 60, maxY, ballMaxY, ballEnd: { x: ballBody.position.x, y: ballBody.position.y, z: ballBody.position.z } };
  }

  // impact dust: a short-lived burst of glowing specks
  function spawnBurst(pos, strength) {
    const n = 14 + Math.floor(strength * 12);
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(n * 3);
    const vels = [];
    for (let i = 0; i < n; i++) {
      arr[i * 3] = pos.x; arr[i * 3 + 1] = pos.y + 0.05; arr[i * 3 + 2] = pos.z;
      vels.push(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.4 + 0.6, (Math.random() - 0.6) * 3));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffe8b0, size: 0.07, transparent: true, opacity: 0.95 });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    bursts.push({ pts, vels, life: 0.55 });
  }
  function updateBursts(dt) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life -= dt;
      const pos = b.pts.geometry.attributes.position;
      for (let k = 0; k < b.vels.length; k++) {
        b.vels[k].y -= 6 * dt;
        pos.array[k * 3] += b.vels[k].x * dt;
        pos.array[k * 3 + 1] += b.vels[k].y * dt;
        pos.array[k * 3 + 2] += b.vels[k].z * dt;
      }
      pos.needsUpdate = true;
      b.pts.material.opacity = Math.max(0, b.life / 0.55);
      if (b.life <= 0) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
    }
  }

  // sync three meshes from cannon bodies
  function syncMeshes() {
    ballMesh.position.copy(ballBody.position);
    ballMesh.quaternion.copy(ballBody.quaternion);
    for (const p of pins) {
      p.mesh.position.copy(p.body.position);
      p.mesh.quaternion.copy(p.body.quaternion);
    }
  }

  function updateCamera(dt) {
    // Chase cam: while the ball travels, trail behind it and look ahead toward
    // the pins; otherwise sit at the framing "home" pose. Always keeps the ball
    // high in frame and shows the pin impact.
    let posX, posZ, lookX, lookZ;
    const active = rolling || ballBody.position.z < -0.4;
    if (active) {
      posX = ballBody.position.x * 0.4;
      posZ = ballBody.position.z + CAM.trail;
      lookX = ballBody.position.x * 0.5;
      lookZ = ballBody.position.z - CAM.lookAhead;
    } else {
      posX = ballBody.position.x * 0.3;
      posZ = camHome.z;
      lookX = ballBody.position.x * 0.3;
      lookZ = camLookHome.z;
    }
    posZ = Math.max(posZ, Z_HEAD + CAM.stop);        // stop short of the rack and watch it
    lookZ = Math.max(lookZ, Z_HEAD - CAM.lookStop);
    // as the camera pulls up, it lifts its eyes from the lane to the pins
    const near = active ? clamp(1 - (posZ - (Z_HEAD + CAM.stop)) / 5, 0, 1) : 0;
    const lookY = lerp(camLookHome.y, CAM.lookY, near);
    const k = Math.min(1, dt * CAM.ease);
    camPos.x += (posX - camPos.x) * k;
    camPos.z += (posZ - camPos.z) * k;
    camLook.x += (lookX - camLook.x) * k;
    camLook.z += (lookZ - camLook.z) * k;
    camLookY += (lookY - camLookY) * k;
    // impact shake (decays fast)
    let sx = 0, sy = 0;
    if (shakeT > 0) {
      shakeT = Math.max(0, shakeT - dt * 1.6);
      const m = shakeT * 0.09;
      sx = (Math.random() - 0.5) * m; sy = (Math.random() - 0.5) * m;
    }
    camera.position.set(camPos.x + sx, camHome.y + sy, camPos.z);
    camera.lookAt(camLook.x, camLookY, camLook.z);
  }

  let last = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    const now = t / 1000;
    let dt = last ? now - last : FIXED;
    last = now;
    dt = Math.min(dt, 0.05);
    stepPhysics(dt);
    syncMeshes();
    updateBursts(dt);
    updateCamera(dt);
    clockT += dt;
    for (const l of discoLights) {
      const a = clockT * 0.7 + l.userData.ph;
      l.position.set(Math.sin(a) * 2.6, 1.7, -9 + Math.cos(a * 0.8) * 8);
    }
    if (discoLights.ball) discoLights.ball.rotation.y = clockT * 0.6;
    if (rt) {
      renderer.setRenderTarget(rt); renderer.render(scene, camera);
      if (inset) {
        rt.viewport.set(inset.x, inset.y, inset.w, inset.h); rt.scissor.set(inset.x, inset.y, inset.w, inset.h); rt.scissorTest = true;
        renderer.setRenderTarget(rt); renderer.render(scene, pinCam);
        rt.scissorTest = false; rt.viewport.set(0, 0, bufW, bufH); rt.scissor.set(0, 0, bufW, bufH);
      }
      renderer.setRenderTarget(null); renderer.render(postScene, postCam);
    } else {
      renderer.render(scene, camera);
      if (inset) {
        renderer.setViewport(inset.x, inset.y, inset.w, inset.h); renderer.setScissor(inset.x, inset.y, inset.w, inset.h); renderer.setScissorTest(true);
        renderer.render(scene, pinCam);
        renderer.setScissorTest(false); renderer.setViewport(0, 0, bufW, bufH);
      }
    }
  }

  // The pin cam is drawn straight into the low-res picture, inside the screen
  // rectangle of a (transparent, framed) DOM element.
  function setInset(elm) { insetEl = elm || null; placeInset(); }
  function placeInset() {
    inset = null;
    if (!insetEl || !pinCam) return;
    const r = insetEl.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return;
    const k = (window.devicePixelRatio || 1) / bufScale;
    const x = Math.round(r.left * k), w = Math.round(r.width * k), h = Math.round(r.height * k);
    const y = bufH - Math.round(r.top * k) - h;
    if (x < 0 || y < 0 || x + w > bufW || y + h > bufH) return;
    inset = { x, y, w, h };
    pinCam.aspect = w / h; pinCam.updateProjectionMatrix();
  }

  // tone-map, then snap to a small dithered set of colours (the pixel-art pass)
  function setupPost() {
    try {
      const gl = renderer.getContext();
      const float = renderer.capabilities.isWebGL2 && !!gl.getExtension('EXT_color_buffer_float');
      rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: float ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: true });
      postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      postMat = new THREE.ShaderMaterial({
        uniforms: { tMap: { value: rt.texture }, uLevels: { value: 9.0 }, uExposure: { value: 1.9 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: [
          'precision highp float;',
          'uniform sampler2D tMap; uniform float uLevels; uniform float uExposure; varying vec2 vUv;',
          'float b2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }',
          'float b4(vec2 a){ return b2(0.5 * a) * 0.25 + b2(a); }',
          'void main(){',
          '  vec3 c = 1.0 - exp(-texture2D(tMap, vUv).rgb * uExposure);',   // soft shoulder; colours stay as authored
          '  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.3);',
          '  float d = b4(gl_FragCoord.xy) - 0.5;',
          '  c = floor(c * uLevels + 0.5 + d * 0.85) / uLevels;',
          '  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);',
          '}'].join('\n'),
        depthTest: false, depthWrite: false, toneMapped: false,
      });
      postScene = new THREE.Scene();
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat); quad.frustumCulled = false;
      postScene.add(quad);
    } catch (e) { rt = null; }
  }

  // ---------- setup ----------
  // Same integer art-pixel scale as the 2D screens (see PX.stage), one step
  // finer so distant pins keep their shape.
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const dw = Math.round(window.innerWidth * dpr), dh = Math.round(window.innerHeight * dpr);
    let s = Math.max(1, Math.round(dh / 220));
    while (s > 1 && dw / s < (dh > dw ? 200 : 300)) s--;
    if (s > 2) s--;
    const lowW = Math.ceil(dw / s), lowH = Math.ceil(dh / s);
    renderer.setPixelRatio(1);
    renderer.setSize(lowW, lowH, false);   // low-res buffer; CSS upscales (pixelated)
    canvas.style.width = (lowW * s / dpr) + 'px'; canvas.style.height = (lowH * s / dpr) + 'px';
    if (rt) rt.setSize(lowW, lowH);
    bufW = lowW; bufH = lowH; bufScale = s;
    camera.aspect = lowW / lowH;
    camera.fov = lowW < lowH ? 50 : 40;               // tall phones need the wider lens to keep the lane in frame
    camLookHome.y = lowW < lowH ? -0.75 : -0.34;      // ...and look a little further down, so the pins sit clear of the scoresheet
    camera.updateProjectionMatrix();
    placeInset();
  }

  function init(canvasEl, opts) {
    canvas = canvasEl;
    look = Object.assign(look, opts || {});
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x120d1f);
    scene.fog = new THREE.Fog(0x1b1335, 12, LANE_LEN + 12); // hazy far layer

    camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
    camera.position.copy(camHome);
    camera.lookAt(camLookHome);
    pinCam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 30);
    pinCam.position.set(0, 1.05, Z_HEAD + 1.95);
    pinCam.lookAt(0, 0.2, Z_HEAD - 0.38);

    // restrained lighting: soft fill + one warm key with gentle shadows
    scene.add(new THREE.HemisphereLight(0xe0d4e8, 0x2a1f4d, 0.4));
    // pin-deck spotlight so you can SEE what you're aiming at
    const deckLight = new THREE.PointLight(0xffe8c4, 0.42, 7);
    deckLight.position.set(0, 1.8, Z_HEAD - 0.4);
    scene.add(deckLight);
    const key = new THREE.DirectionalLight(0xffe6c0, 0.8);
    key.position.set(2.5, 6, 2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1; key.shadow.camera.far = 30;
    key.shadow.camera.left = -3; key.shadow.camera.right = 3;
    key.shadow.camera.top = 4; key.shadow.camera.bottom = -20;
    key.shadow.bias = -0.0006;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x6f8cff, 0.18);
    rim.position.set(-3, 4, -8);
    scene.add(rim);
    // neon spill from the room: pink from the left, teal from the right
    const pinkL = new THREE.PointLight(0xff3d94, 0.45, 14); pinkL.position.set(-5, 2.4, -6); scene.add(pinkL);
    const tealL = new THREE.PointLight(0x3ddfcd, 0.4, 14); tealL.position.set(5, 2.4, -13); scene.add(tealL);
    setupPost();

    buildLane();
    buildPhysics();

    // ball mesh — glossy two-tone with a swirl-ish accent
    const bg = new THREE.SphereGeometry(BALL_R, 24, 18);
    ballMesh = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({
      color: 0x1b9be0, roughness: 0.18, metalness: 0.25, emissive: 0x06202e, emissiveIntensity: 0.4,
    }));
    ballMesh.castShadow = true;
    scene.add(ballMesh);
    // finger holes on TOP of the ball (front-facing dots read as a cartoon face)
    const hole = new THREE.MeshStandardMaterial({ color: 0x06151f, roughness: 0.6 });
    for (const off of [[-0.028, 0.02], [0.028, 0.02], [0, -0.032]]) {
      const h = new THREE.Mesh(new THREE.CircleGeometry(0.011, 8), hole);
      h.position.set(off[0], BALL_R - 0.002, off[1]);
      h.rotation.x = -Math.PI / 2;
      ballMesh.add(h);
    }

    // predicted-entry marker (a small bright ring on the pin deck)
    aimTarget = new THREE.Mesh(
      new THREE.RingGeometry(0.06, 0.10, 18),
      new THREE.MeshBasicMaterial({ color: 0xff2f8e, transparent: true, opacity: 0.95, side: THREE.DoubleSide, fog: false })
    );
    aimTarget.rotation.x = -Math.PI / 2;
    aimTarget.position.set(0, 0.02, Z_HEAD);
    scene.add(aimTarget);
    // how far the release may wander: a wider bar at higher power
    aimSpread = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xff2f8e, transparent: true, opacity: 0.8, side: THREE.DoubleSide, fog: false })
    );
    aimSpread.rotation.x = -Math.PI / 2;
    aimSpread.position.set(0, 0.012, Z_HEAD + 0.26);
    scene.add(aimSpread);

    setRack(null);
    placeBall(0);

    window.addEventListener('resize', resize);
    resize();
    requestAnimationFrame(loop);
  }

  return {
    init, setRack, placeBall, previewShot, roll, setBall, windUp, pxPerMetre, setGuide(on) { guide = !!on; },
    set onSettled(fn) { onSettled = fn; },
    set onImpact(fn) { onImpact = fn; },
    set onClack(fn) { onClack = fn; },
    simulate, TUNE, setInset, layout: placeInset,
    get isRolling() { return rolling; },
    LANE_HW,
    _pinMat: null, _ballMat: null,
  };
})();
