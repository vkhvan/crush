(() => {
  "use strict";

  // ---------- Config ----------
  // Phones get a smaller grid so each character is drawn bigger on screen.
  const PHONE = window.matchMedia("(max-width: 480px)");
  const TOUCH = window.matchMedia("(pointer: coarse)");
  let COLS = 20, ROWS = 16;
  // Speed: ms per move. Phones top out slower: the board is smaller and a thumb
  // reacts slower than a key. Picked with the board, between games only.
  const SPEEDS = {
    desk:  { start: 155, min: 65, step: 3.2 },
    phone: { start: 160, min: 95, step: 2.2 },
  };
  let SPEED = SPEEDS.desk;
  const INK = "#16211a";
  const DIE_MS = 1700;              // losing animation before the game-over screen
  const LEVEL_EVERY = 10;           // hearts per level
  const WALL_GHOST_MS = 1500;       // new walls flicker harmlessly this long before turning solid
  const BONUS_CHANCE = 0.3;         // chance a bonus appears after each catch
  const BONUS_MS = 6000;            // how long a bonus stays (play time only)
  const BONUS_PTS = 3;

  // Screen tint per level: [background, grid dots]
  const TINTS = [
    ["#9ead86", "#8a996f"],   // green
    ["#a9b8c4", "#93a2ae"],   // blue-grey
    ["#c8bb8e", "#b2a578"],   // amber
    ["#b9a9c6", "#a393b0"],   // lavender
    ["#a2c0b4", "#8caa9e"]    // teal
  ];

  // ---------- Elements ----------
  const cv = document.getElementById("board");
  const ctx = cv.getContext("2d");
  const field = document.getElementById("field");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovMsg = document.getElementById("ovMsg");
  const ovHint = overlay.querySelector(".ov-hint");
  const wrapBtn = document.getElementById("wrapBtn");
  const soundBtn = document.getElementById("soundBtn");
  const roleBtn = document.getElementById("roleBtn");

  const CELL = 30;                  // canvas px per grid cell; the canvas is COLS×ROWS cells
  const FONT = '"SF Mono", Menlo, Consolas, monospace';

  // 20×16 on desktop, 14×11 on phones (characters ~45% bigger there).
  // Only changed between games, never mid-game.
  function configureBoard() {
    const [c, r] = PHONE.matches ? [14, 11] : [20, 16];
    SPEED = PHONE.matches || TOUCH.matches ? SPEEDS.phone : SPEEDS.desk;
    if (c === COLS && r === ROWS && cv.width === c * CELL) return false;
    COLS = c; ROWS = r;
    cv.width = COLS * CELL;
    cv.height = ROWS * CELL;
    return true;
  }

  // Touch screens have no Space key: tell them to tap instead.
  const hint = verb => TOUCH.matches ? `Tap to ${verb}` : `Press <b>Space</b> to ${verb}`;
  const howTo = () => {
    const t = pair().target, obj = t === "her" ? "her" : "him", poss = t === "her" ? "her" : "his";
    return TOUCH.matches ? `Catch ${obj}! Swipe, or tap and slide on the pad` : `Catch ${poss} heart! Arrows, WASD or swipe`;
  };

  // ---------- Sprites (pixel art, 3px per pixel; 10×10 fills one 30px cell) ----------
  const PAL = {
    K: INK,        // outline / dark
    P: "#e46aa6",  // pink hair
    p: "#b84a82",  // pink hair, shade
    S: "#f4cfa8",  // skin
    B: "#ef8f9a",  // blush
    M: "#b5394f",  // mouth
    R: "#c8344c",  // dress / rose
    W: "#ffffff",  // white
    H: "#c4232f",  // horns / tail spade
    h: "#ff6a6a",  // horn shine
    D: "#2b1d2a",  // his hair
    L: "#ff2f63",  // heart / ribbon
    G: "#2f6e34",  // stem
    g: "#4f9a4a",  // leaf
    C: "#5b3222",  // chocolate
    c: "#8d5a3c"   // chocolate shine
  };
  const BODY = "#5e2350", BODY_HI = "#8c3f75";
  const ART = {
    girl: [
      "..P....P..",
      ".PPPPPPPP.",
      "PPPPPPPPPP",
      "PPSSSSSSPP",
      "PPSKSSKSPP",
      "PPSKSSKSPP",
      "P.SBSSBS.P",
      "p.SSSMSS.p",
      "p..SSSS..p",
      "..RRWWRR.."
    ],
    girlWow: [
      "..P....P..",
      ".PPPPPPPP.",
      "PPPPPPPPPP",
      "PPSSSSSSPP",
      "PPKWSSKWPP",
      "PPKKSSKKPP",
      "P.BBSSBB.P",
      "p.SSMMSS.p",
      "p..SSSS..p",
      "..RRWWRR.."
    ],
    girlHmph: [
      "..P....P..",
      ".PPPPPPPP.",
      "PPPPPPPPPP",
      "PPSSSSSSPP",
      "PPSSSSSSPP",
      "PPKKSSKKPP",
      "P.SBSSBS.P",
      "p.SSKKSS.p",
      "p..SSSS..p",
      "..RRWWRR.."
    ],
    guy: [
      "H........H",
      "Hh......hH",
      ".HDDDDDDH.",
      ".DDDDDDDD.",
      "DSSSSSSSSD",
      "DLSLSSLSLD",
      "DSLSSSSLSD",
      "DSSSSSSSSD",
      ".SSKWWKSS.",
      "..SSSSSS.."
    ],
    guyDazed: [
      "H........H",
      "Hh......hH",
      ".HDDDDDDH.",
      ".DDDDDDDD.",
      "DSSSSSSSSD",
      "DKSKSSKSKD",
      "DSKSSSSKSD",
      "DKSKSSKSKD",
      ".SSSKKSSS.",
      "..SSSSSS.."
    ],
    girlChase: [
      "H........H",
      "Hh.PPPP.hH",
      ".HPPPPPPH.",
      "PPPPPPPPPP",
      "PPSSSSSSPP",
      "PLSLSSLSLP",
      "PSLSSSSLSP",
      "pSBSSSSBSp",
      "p.SKWWKS.p",
      "p..SSSS..p"
    ],
    girlDazed: [
      "H........H",
      "Hh.PPPP.hH",
      ".HPPPPPPH.",
      "PPPPPPPPPP",
      "PPSSSSSSPP",
      "PKSKSSKSKP",
      "PSKSSSSKSP",
      "pKSKSSKSKp",
      "p.SSSSSS.p",
      "p..SKKS..p"
    ],
    boy: [
      "...DDDD...",
      ".DDDDDDDD.",
      "DDDDDDDDDD",
      "DDSSSSSSDD",
      "DSSKSSKSSD",
      ".SSKSSKSS.",
      ".SSSSSSSS.",
      ".SSSKKSSS.",
      "..SSSSSS..",
      "..KKWWKK.."
    ],
    boyWow: [
      "...DDDD...",
      ".DDDDDDDD.",
      "DDDDDDDDDD",
      "DDSSSSSSDD",
      "DSKWSSKWSD",
      ".SKKSSKKS.",
      ".BBSSSSBB.",
      ".SSSMMSSS.",
      "..SSMMSS..",
      "..KKWWKK.."
    ],
    boyHmph: [
      "...DDDD...",
      ".DDDDDDDD.",
      "DDDDDDDDDD",
      "DDSSSSSSDD",
      "DSSSSSSSSD",
      ".SKKSSKKS.",
      ".SBSSSSBS.",
      ".SSKKKKSS.",
      "..SSSSSS..",
      "..KKWWKK.."
    ],
    rose: [
      "...RRRR...",
      "..RRLRRR..",
      "..RLRLRR..",
      "..RRLLRR..",
      "...RRRR...",
      "....GG....",
      ".gg.G.....",
      "..gGG.....",
      "....G.gg..",
      "....GGg..."
    ],
    choco: [
      "..........",
      ".CCC..CCC.",
      "CcCCCCCcCC",
      "CcCCLLCCCC",
      "LLLLLLLLLL",
      "CCCCLLCCCC",
      ".CCCLLCCC.",
      "..CCLLCC..",
      "...CLLC...",
      "....LL...."
    ],
    sparkle: [
      "..L..",
      ".LWL.",
      "LWWWL",
      ".LWL.",
      "..L.."
    ],
    heart: [
      "LL.LL",
      "LLLLL",
      ".LLL.",
      "..L.."
    ],
    broken: [
      ".LL.LL.",
      "LLLKLLL",
      "LLKLLLL",
      ".LLKLL.",
      "..LKL..",
      "...L..."
    ]
  };
  function makeSprite(rows, px = 3) {
    const c = document.createElement("canvas");
    c.width = rows[0].length * px;
    c.height = rows.length * px;
    const g = c.getContext("2d");
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === ".") return;
      g.fillStyle = PAL[ch];
      g.fillRect(x * px, y * px, px, px);
    }));
    return c;
  }
  const SPR = Object.fromEntries(Object.entries(ART).map(([k, v]) => [k, makeSprite(v)]));

  // ---------- Storage (may be blocked in sandboxed contexts) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };

  // ---------- State ----------
  let snake, dir, queue, food, score, eaten, stepMs;
  let state = "title";              // title | playing | paused | dying | over
  let best = store.get("snake.best", 0);
  let wrap = store.get("snake.wrap", false);
  let sound = store.get("snake.sound", true);

  // Who chases whom. The chaser is the snake's head (devil horns, heart eyes);
  // the target is what it catches. Changed only between games, from the switch.
  const PAIRS = [
    { chaser: "he",  target: "her", label: "HE ♥ HER" },
    { chaser: "she", target: "him", label: "SHE ♥ HIM" },
    { chaser: "she", target: "her", label: "SHE ♥ HER" },
    { chaser: "he",  target: "him", label: "HE ♥ HIM" },
  ];
  let pairIx = Math.min(Math.max(0, store.get("snake.pair", 0) | 0), PAIRS.length - 1);
  const pair = () => PAIRS[pairIx];
  // sprites for the current pairing
  const look = {
    get head()   { return pair().chaser === "he" ? SPR.guy : SPR.girlChase; },
    get dazed()  { return pair().chaser === "he" ? SPR.guyDazed : SPR.girlDazed; },
    get target() { return pair().target === "her" ? SPR.girl : SPR.boy; },
    get wow()    { return pair().target === "her" ? SPR.girlWow : SPR.boyWow; },
    get hmph()   { return pair().target === "her" ? SPR.girlHmph : SPR.boyHmph; },
  };
  let acc = 0, last = 0, dieAt = 0;
  let playT = 0;                    // ms spent actually playing (stops while paused)
  let level = 1, lcd = TINTS[0][0], dim = TINTS[0][1];
  let walls = new Set(), wallsSolid = true, wallsSolidAt = 0;
  let bonus = null;                 // { x, y, kind: "rose" | "choco", until }
  let dead = false, leave = null;   // losing animation
  let hearts = [], catches = [], popups = [], banner = null;

  const key = (x, y) => y * COLS + x;

  // ---------- Audio ----------
  // Every note is scheduled on the audio engine's own clock, never by a JS timer.
  // Browsers (Safari especially) slow timers down to save power, which made notes
  // come out late, stretched, or in bursts.
  let ac = null;
  let resumeSince = 0;              // when we started waiting for a paused engine to wake up
  const diag = { played: 0, dropped: 0, states: [], maxGap: 0 };
  function audio() {
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        ac.addEventListener("statechange", () => {
          diag.states.push(`${(performance.now() / 1000).toFixed(1)}s ${ac.state}`);
          if (diag.states.length > 4) diag.states.shift();
          if (ac.state === "running") resumeSince = 0;
        });
      }
      // "suspended" before the first gesture; "interrupted" after an app switch or screen lock
      if (ac.state !== "running") {
        if (!resumeSince) resumeSince = performance.now();
        const p = ac.resume();
        if (p && p.catch) p.catch(() => {});
      }
      return ac;
    } catch { return null; }
  }
  // A sound is only worth playing now. If the engine has been paused for more than a
  // moment, drop the sound instead of letting it pile up and burst out later.
  function canPlay() {
    if (!sound || !audio()) return false;
    if (ac.state === "running") return true;
    return performance.now() - resumeSince < 250;   // just woken by a gesture: starts in a few ms
  }
  function note(freq, when, dur, gain, type, to = 0, dest = null) {
    try {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, when);
      if (to) o.frequency.exponentialRampToValueAtTime(to, when + dur);
      g.gain.setValueAtTime(gain, when);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      o.connect(g).connect(dest || ac.destination);
      o.start(when);
      o.stop(when + dur + 0.02);
    } catch {}
  }
  // Play a short sequence in one go: [[freq, startOffsetSec, dur, gain?, type?, sweepTo?], ...]
  function play(seq) {
    if (!canPlay()) { diag.dropped++; return; }
    const t0 = ac.currentTime + 0.01;
    for (const [f, at, dur, gain = 0.05, type = "square", to = 0] of seq) note(f, t0 + at, dur, gain, type, to);
    diag.played++;
  }
  const tone = (f, dur, gain, type, to) => play([[f, 0, dur, gain, type, to]]);
  const later = (ms, fn) => setTimeout(fn, ms);

  // Browsers only let audio start during certain gestures: a click, a key press or
  // the end of a touch. A finger landing on the D-pad doesn't count, so starting with
  // OK on a phone stayed silent. Wake audio up on any such gesture anywhere on the page.
  let unlocked = false;
  function unlockAudio() {
    if (!sound || (unlocked && ac && ac.state === "running")) return;
    if (!audio()) return;
    try {
      // a silent one-sample sound played inside the gesture fully unlocks output on iOS
      const src = ac.createBufferSource();
      src.buffer = ac.createBuffer(1, 1, 22050);
      src.connect(ac.destination);
      src.start(0);
      unlocked = true;
    } catch {}
  }
  ["pointerup", "touchend", "mousedown", "keydown", "click"].forEach(ev =>
    window.addEventListener(ev, unlockAudio, { capture: true, passive: true }));

  const sfx = {
    eat()   { play([[880, 0, 0.07], [1320, 0.055, 0.06], [900, 0.12, 0.16, 0.035, "sine", 1800]]); },
    start() { play([[523, 0, 0.08], [784, 0.08, 0.1]]); },
    pause() { tone(440, 0.06, 0.04); },
    // crash, then her "hmph"
    die()   { play([[220, 0, 0.18, 0.06, "sawtooth"], [110, 0.15, 0.35, 0.06, "sawtooth"],
                    [520, 0.35, 0.09, 0.04, "sine", 380], [420, 0.46, 0.14, 0.04, "sine", 260]]); },
    ping()  { play([[1568, 0, 0.05, 0.03, "triangle"], [2093, 0.06, 0.07, 0.03, "triangle"]]); },
    bonus() { play([784, 988, 1175, 1568].map((f, i) => [f, i * 0.05, 0.08, 0.045, "triangle"])); },
    level() { play([523, 659, 784, 659, 784, 1047].map((f, i) => [f, i * 0.085, 0.09, 0.045])); },
    win()   { play([523, 659, 784, 1047].map((f, i) => [f, i * 0.11, 0.12])); }
  };

  // Background tune: a quiet chiptune loop that plays only during a game and gets a
  // little faster each level. Notes are queued 1.5 s ahead by a timer that runs 4×
  // a second, so even if the browser slows that timer to once a second the tune
  // doesn't gap. They go through their own volume knob, so pausing silences the
  // ones already queued.
  const midi = s => {
    const m = /^([A-G])(#?)(\d)$/.exec(s);
    return 12 * (+m[3] + 1) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] ? 1 : 0);
  };
  const hz = s => 440 * Math.pow(2, (midi(s) - 69) / 12);
  const MELODY = ("E5 G5 A5 G5 E5 C5 D5 E5  G5 E5 D5 C5 D5 E5 D5 -  " +
                  "E5 G5 A5 C6 B5 A5 G5 E5  F5 E5 D5 B4 C5 - C5 -").split(/\s+/);
  const BASS = "C3 C3 A2 A2 F2 F2 G2 G2 C3 C3 A2 A2 F2 G2 C3 C3".split(" ");
  const AHEAD = 1.5;
  const music = {
    on: false, step: 0, next: 0, len: 0.15, timer: 0, bus: null, lastTick: 0,
    start() {
      if (this.on || !sound || !audio()) return;
      this.on = true;
      this.bus = ac.createGain();
      this.bus.connect(ac.destination);
      this.next = ac.currentTime + 0.1;
      this.lastTick = performance.now();
      this.timer = setInterval(() => this.tick(), 250);
      this.tick();
    },
    stop() {
      if (!this.on) return;
      this.on = false;
      clearInterval(this.timer);
      // rewind past the notes that were queued but never heard, so resuming picks up where it stopped
      const unplayed = Math.max(0, Math.round((this.next - ac.currentTime) / this.len));
      this.step = Math.max(0, this.step - unplayed);
      const bus = this.bus;
      this.bus = null;
      try { bus.gain.setValueAtTime(0, ac.currentTime); later(100, () => bus.disconnect()); } catch {}
    },
    tick() {
      const now = performance.now();
      diag.maxGap = Math.max(diag.maxGap, now - this.lastTick);
      this.lastTick = now;
      if (ac.state !== "running") return;                         // engine paused: queue nothing
      this.len = Math.max(0.1, 0.15 - (level - 1) * 0.008);       // seconds per eighth note
      if (this.next < ac.currentTime) this.next = ac.currentTime + 0.05;  // fell behind: don't burst
      while (this.next < ac.currentTime + AHEAD) {
        const i = this.step % MELODY.length;
        if (MELODY[i] !== "-") note(hz(MELODY[i]), this.next, this.len * 0.85, 0.012, "square", 0, this.bus);
        if (i % 2 === 0) note(hz(BASS[i / 2]), this.next, this.len * 1.9, 0.045, "triangle", 0, this.bus);
        this.next += this.len;
        this.step++;
      }
    }
  };

  // Hidden audio info panel (press I): shows what the browser is doing with sound.
  let diagEl = null, diagTimer = 0;
  function toggleDiag() {
    if (diagEl) { diagEl.remove(); diagEl = null; clearInterval(diagTimer); return; }
    diagEl = document.createElement("pre");
    diagEl.style.cssText = "position:absolute;left:16px;top:16px;z-index:5;margin:0;padding:6px 8px;" +
      "border-radius:4px;background:rgba(0,0,0,.78);color:#9f9;font:11px/1.45 " + FONT + ";pointer-events:none;white-space:pre";
    field.appendChild(diagEl);
    const show = () => {
      diagEl.textContent =
        `audio engine: ${ac ? ac.state : "not started"}${ac ? `  (clock ${ac.currentTime.toFixed(1)} s)` : ""}\n` +
        `sounds played: ${diag.played}   dropped: ${diag.dropped}\n` +
        `music: ${music.on ? "on" : "off"}   worst timer gap: ${Math.round(diag.maxGap)} ms\n` +
        `page: ${document.visibilityState}   SOUND switch: ${sound ? "on" : "off"}\n` +
        `state changes: ${diag.states.join(" → ") || "none"}`;
      diag.maxGap *= 0.9;              // let old spikes fade so the gap shows recent behaviour
    };
    show();
    diagTimer = setInterval(show, 250);
  }

  // ---------- Game ----------
  function reset() {
    const cx = Math.floor(COLS / 2), cy = Math.floor(ROWS / 2);
    snake = [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }];
    dir = { x: 1, y: 0 };
    queue = [];
    score = 0;
    eaten = 0;
    stepMs = SPEED.start;
    acc = 0;
    playT = 0;
    level = 1;
    walls = new Set();
    wallsSolid = true;
    bonus = null;
    dead = false;
    leave = null;
    hearts = [];
    catches = [];
    popups = [];
    banner = null;
    applyTint();
    placeFood();
    updateScore();
  }

  function freeCells(avoid) {
    const taken = new Set(walls);
    snake.forEach(p => taken.add(key(p.x, p.y)));
    if (avoid) taken.add(key(avoid.x, avoid.y));
    const free = [];
    for (let i = 0; i < COLS * ROWS; i++) if (!taken.has(i)) free.push(i);
    return free;
  }
  function pick(free) {
    const i = free[Math.floor(Math.random() * free.length)];
    return { x: i % COLS, y: Math.floor(i / COLS) };
  }
  function placeFood() {
    const free = freeCells(bonus);
    food = free.length ? pick(free) : null;
  }
  function spawnBonus() {
    const free = freeCells(food);
    if (!free.length) return;
    bonus = { ...pick(free), kind: Math.random() < 0.5 ? "rose" : "choco", until: playT + BONUS_MS };
    sfx.ping();
  }

  // Wall layouts, scaled to the board so they work on desktop and phone grids.
  // Level 1 has none; after that the four layouts repeat.
  function layout(lv) {
    const C = COLS, R = ROWS, cells = [];
    const add = (x, y) => { if (x >= 0 && x < C && y >= 0 && y < R) cells.push(key(x, y)); };
    const hline = (x0, x1, y) => { for (let x = x0; x <= x1; x++) add(x, y); };
    const vline = (x, y0, y1) => { for (let y = y0; y <= y1; y++) add(x, y); };
    if (lv <= 1) return cells;
    const n = (lv - 2) % 4;
    const L = Math.max(3, Math.floor(C / 5));
    if (n === 0) {                       // corner brackets
      hline(2, 1 + L, 2);          vline(2, 3, L);
      hline(C - 2 - L, C - 3, 2);  vline(C - 3, 3, L);
      hline(2, 1 + L, R - 3);      vline(2, R - 1 - L, R - 4);
      hline(C - 2 - L, C - 3, R - 3); vline(C - 3, R - 1 - L, R - 4);
    } else if (n === 1) {                // two pillars with a gap in the middle
      const xa = Math.floor(C / 3), xb = C - 1 - xa, mid = Math.floor(R / 2);
      for (const x of [xa, xb]) { vline(x, 2, mid - 2); vline(x, mid + 1, R - 3); }
    } else if (n === 2) {                // a box with a doorway in each side
      const x0 = 3, x1 = C - 4, y0 = 3, y1 = R - 4;
      const mx = Math.floor((x0 + x1) / 2), my = Math.floor((y0 + y1) / 2);
      for (let x = x0; x <= x1; x++) if (x !== mx && x !== mx + 1) { add(x, y0); add(x, y1); }
      for (let y = y0 + 1; y < y1; y++) if (y !== my && y !== my + 1) { add(x0, y); add(x1, y); }
    } else {                             // zig-zag bars
      const ya = Math.floor(R / 3), yb = R - 1 - ya;
      hline(0, C - 5, ya);
      hline(4, C - 1, yb);
    }
    return cells;
  }

  function setLevel(lv) {
    level = lv;
    walls = new Set(layout(lv));
    wallsSolid = false;
    wallsSolidAt = playT + WALL_GHOST_MS;
    if (food && walls.has(key(food.x, food.y))) placeFood();
    if (bonus && walls.has(key(bonus.x, bonus.y))) bonus = null;
    applyTint();
    banner = { text: `LEVEL ${lv}`, t0: performance.now() };
    sfx.level();
  }

  // When the flicker ends, drop any wall that would land on him or right in front of him.
  function solidifyWalls() {
    snake.forEach(p => walls.delete(key(p.x, p.y)));
    const h = snake[0], d = queue.length ? queue[queue.length - 1] : dir;
    for (let k = 1; k <= 2; k++) {
      let x = h.x + d.x * k, y = h.y + d.y * k;
      if (wrap) { x = (x + COLS) % COLS; y = (y + ROWS) % ROWS; }
      walls.delete(key(x, y));
    }
    wallsSolid = true;
  }

  function applyTint() {
    [lcd, dim] = TINTS[(level - 1) % TINTS.length];
    const n = parseInt(lcd.slice(1), 16);
    overlay.style.background = `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},.9)`;
  }

  function burstHearts(cx, cy, now) {
    for (let k = 0; k < 3; k++) hearts.push({ x: cx, y: cy, vx: (k - 1) * 14, t0: now + k * 90 });
  }

  function step() {
    if (queue.length) dir = queue.shift();

    let x = snake[0].x + dir.x;
    let y = snake[0].y + dir.y;

    if (wrap) {
      x = (x + COLS) % COLS;
      y = (y + ROWS) % ROWS;
    } else if (x < 0 || x >= COLS || y < 0 || y >= ROWS) {
      return die();
    }
    if (wallsSolid && walls.has(key(x, y))) return die();

    const eating = food && x === food.x && y === food.y;
    const gotBonus = bonus && x === bonus.x && y === bonus.y;
    const growing = eating || gotBonus;
    // The tail moves out of the way this step unless we're growing.
    const body = growing ? snake : snake.slice(0, -1);
    if (body.some(p => p.x === x && p.y === y)) return die();

    snake.unshift({ x, y });
    const cx = x * CELL + CELL / 2, cy = y * CELL + CELL / 2, now = performance.now();

    if (gotBonus) {
      bonus = null;
      score += BONUS_PTS;
      updateScore();
      sfx.bonus();
      popups.push({ x: cx, y: cy, t0: now, text: `+${BONUS_PTS}` });
      burstHearts(cx, cy, now);
    }

    if (eating) {
      eaten++;
      score++;
      stepMs = Math.max(SPEED.min, SPEED.start - eaten * SPEED.step);
      updateScore();
      sfx.eat();
      catches.push({ x: cx, y: cy, t0: now });
      burstHearts(cx, cy, now);
      placeFood();
      if (!food) return win();
      if (!bonus && score >= 3 && Math.random() < BONUS_CHANCE) later(400, () => { if (state === "playing" && !bonus) spawnBonus(); });
    }

    if (!growing) snake.pop();

    const lv = 1 + Math.floor(score / LEVEL_EVERY);
    if (lv > level) setLevel(lv);
  }

  function die() {
    state = "dying";
    dead = true;
    dieAt = performance.now();
    music.stop();
    sfx.die();
    if (food) leave = { x: food.x * CELL, y: food.y * CELL, dir: food.x >= snake[0].x ? 1 : -1, t0: dieAt };
    bonus = null;
    saveBest();
  }

  function win() {
    state = "over";
    music.stop();
    saveBest();
    sfx.win();
    showOverlay("TRUE LOVE", `${pair().chaser === "he" ? "He" : "She"} won every heart: ${score} ♥`, hint("play again"));
  }

  function saveBest() {
    if (score > best) { best = score; store.set("snake.best", best); }
    updateScore();
  }

  function updateScore() {
    scoreEl.textContent = score;
    bestEl.textContent = Math.max(best, score);
  }

  // ---------- Flow ----------
  function ok() {
    switch (state) {
      case "title":
      case "over":
        configureBoard();
        reset();
        state = "playing";
        hideOverlay();
        sfx.start();
        music.step = 0;
        music.start();
        break;
      case "playing":
        pause();
        break;
      case "paused":
        state = "playing";
        hideOverlay();
        sfx.pause();
        music.start();
        break;
      // "dying": ignore input until the game-over screen appears
    }
  }

  function pause() {
    if (state !== "playing") return;
    state = "paused";
    music.stop();
    sfx.pause();
    showOverlay("BRB ♥", `${score} hearts · level ${level}`, hint("resume"));
  }

  function showOverlay(title, msg, hint) {
    ovTitle.textContent = title;
    ovMsg.textContent = msg;
    ovHint.innerHTML = hint;
    overlay.classList.remove("is-hidden");
  }
  function hideOverlay() { overlay.classList.add("is-hidden"); }

  // Queue turns so quick taps (e.g. up-then-left within one tick) aren't lost,
  // and refuse a 180° turn relative to the last queued direction.
  // The direction the snake will have once queued turns are done.
  const heading = () => queue.length ? queue[queue.length - 1] : dir;
  function turn(dx, dy) {
    if (state !== "playing") return;
    const ref = heading();
    if ((dx === ref.x && dy === ref.y) || (dx === -ref.x && dy === -ref.y)) return;
    if (queue.length < 3) { queue.push({ x: dx, y: dy }); showOptions(); }
  }

  // ---------- Loop ----------
  function frame(t) {
    // While playing, the whole page is a swipe surface: no scrolling or text selection.
    if (document.body.classList.contains("playing") !== (state === "playing"))
      document.body.classList.toggle("playing", state === "playing");
    showOptions();
    if (roleBtn.disabled === betweenGames()) roleBtn.disabled = !betweenGames();   // pairing: between games only
    const dt = last ? Math.min(t - last, 250) : 0;   // clamp after tab switches
    last = t;

    if (state === "playing") {
      playT += dt;
      acc += dt;
      if (!wallsSolid && playT >= wallsSolidAt) solidifyWalls();
      if (bonus && playT >= bonus.until) bonus = null;
      while (acc >= stepMs && state === "playing") {
        acc -= stepMs;
        step();
      }
    } else if (state === "dying" && t - dieAt >= DIE_MS) {
      state = "over";
      const isBest = score > 0 && score >= best;
      showOverlay("HEARTBROKEN", isBest ? `New record: ${score} hearts!` : `${score} hearts · level ${level}`, hint("try again"));
    }

    draw(t);
    requestAnimationFrame(frame);
  }

  // ---------- Drawing ----------
  const easeOut = k => 1 - Math.pow(1 - k, 3);

  function draw(t) {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = lcd;
    ctx.fillRect(0, 0, cv.width, cv.height);

    // faint LCD pixel grid
    ctx.fillStyle = dim;
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++)
        ctx.fillRect(x * CELL + CELL / 2 - 1, y * CELL + CELL / 2 - 1, 2, 2);

    // solid border when walls are deadly, dashed when wrapping
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.setLineDash(wrap ? [6, 6] : []);
    ctx.strokeRect(1, 1, cv.width - 2, cv.height - 2);
    ctx.setLineDash([]);

    drawWalls(t);
    if (bonus) drawBonus(t);

    // food: the girl bobbing gently, or walking off in a huff after he crashes
    if (leave) drawLeave(t);
    else if (food) ctx.drawImage(look.target, food.x * CELL, food.y * CELL + Math.round(Math.sin(t / 220) * 1.5));

    drawSnake(t);

    // hearts floating up from where she was caught
    for (let i = hearts.length - 1; i >= 0; i--) {
      const hp = hearts[i], age = (t - hp.t0) / 800;
      if (age >= 1) { hearts.splice(i, 1); continue; }
      if (age < 0) continue;                       // staggered: not started yet
      ctx.globalAlpha = 1 - age * age;
      ctx.drawImage(SPR.heart, Math.round(hp.x + hp.vx * age - 7), Math.round(hp.y - age * 34 - 6));
      ctx.globalAlpha = 1;
    }

    drawCatches(t);
    drawPopups(t);
    drawBanner(t);
  }

  // Walls look like dark bricks. New ones flicker (and are harmless) until they settle.
  function drawWalls(t) {
    if (!walls.size) return;
    if (!wallsSolid) ctx.globalAlpha = 0.2 + 0.25 * (Math.floor(t / 140) % 2);
    walls.forEach(k => {
      const x = (k % COLS) * CELL, y = Math.floor(k / COLS) * CELL;
      ctx.fillStyle = INK;
      ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
      ctx.fillStyle = dim;                                   // mortar lines
      ctx.fillRect(x + 1, y + CELL / 2 - 1, CELL - 2, 2);
      ctx.fillRect(x + CELL / 2 - 1, y + 1, 2, CELL / 2 - 2);
      ctx.fillRect(x + 7, y + CELL / 2 + 1, 2, CELL / 2 - 2);
      ctx.fillRect(x + CELL - 9, y + CELL / 2 + 1, 2, CELL / 2 - 2);
    });
    ctx.globalAlpha = 1;
  }

  // A rose or a box of chocolates; blinks during its last 1.5 s.
  function drawBonus(t) {
    if (bonus.until - playT < 1500 && Math.floor(t / 120) % 2) return;
    const x = bonus.x * CELL, y = bonus.y * CELL + Math.round(Math.sin(t / 180) * 2);
    ctx.drawImage(SPR[bonus.kind], x, y);
    if (Math.floor(t / 350) % 2) ctx.drawImage(SPR.sparkle, x + CELL - 12, y - 3);
  }

  // After he crashes: she pouts, says "hmph" and hops away, fading out.
  function drawLeave(t) {
    const age = (t - leave.t0) / DIE_MS;
    if (age >= 1) return;
    const walk = Math.max(0, (age - 0.2) / 0.8);
    const x = leave.x + leave.dir * walk * CELL * 5;
    const y = leave.y - Math.abs(Math.sin(walk * Math.PI * 6)) * 4;
    ctx.globalAlpha = walk > 0.7 ? 1 - (walk - 0.7) / 0.3 : 1;
    ctx.drawImage(look.hmph, Math.round(x), Math.round(y));
    if (age < 0.75) textBubble("hmph", x + CELL / 2, y - 3);
    ctx.globalAlpha = 1;
  }

  function textBubble(text, cx, bottom) {
    ctx.font = `bold 12px ${FONT}`;
    const w = Math.ceil(ctx.measureText(text).width) + 10, h = 18;
    const bx = Math.round(Math.max(3, Math.min(cx - w / 2, cv.width - w - 3)));
    const by = Math.round(Math.max(3, bottom - h));
    ctx.fillStyle = INK;
    ctx.fillRect(bx - 2, by - 2, w + 4, h + 4);
    ctx.fillStyle = PAL.W;
    ctx.fillRect(bx, by, w, h);
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, bx + w / 2, by + h / 2 + 1);
  }

  // "+3" floating up when a bonus is collected
  function drawPopups(t) {
    ctx.font = `bold 18px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i], age = (t - p.t0) / 900;
      if (age >= 1) { popups.splice(i, 1); continue; }
      const y = Math.max(12, p.y - 12 - easeOut(age) * 28);
      ctx.globalAlpha = 1 - age * age;
      ctx.lineWidth = 5;
      ctx.strokeStyle = PAL.W;
      ctx.strokeText(p.text, p.x, y);
      ctx.fillStyle = PAL.L;
      ctx.fillText(p.text, p.x, y);
    }
    ctx.globalAlpha = 1;
  }

  // "LEVEL 2" pops in over the board and fades out
  function drawBanner(t) {
    if (!banner) return;
    const age = (t - banner.t0) / 1700;
    if (age >= 1) { banner = null; return; }
    const s = age < 0.15 ? 0.6 + 0.4 * easeOut(age / 0.15) : 1;
    ctx.save();
    ctx.globalAlpha = age > 0.7 ? 1 - (age - 0.7) / 0.3 : 1;
    ctx.translate(cv.width / 2, cv.height / 2);
    ctx.scale(s, s);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.font = `bold 44px ${FONT}`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = lcd;
    ctx.strokeText(banner.text, 0, -8);
    ctx.fillStyle = INK;
    ctx.fillText(banner.text, 0, -8);
    ctx.font = `bold 14px ${FONT}`;
    ctx.lineWidth = 5;
    ctx.strokeText("watch the walls ♥", 0, 26);
    ctx.fillText("watch the walls ♥", 0, 26);
    ctx.restore();
  }

  // She pops up surprised (sparkly eyes, big blush), sparkles burst around her
  // and a little heart bubble appears, then it all fades out.
  const CATCH_MS = 900;
  function drawCatches(t) {
    for (let i = catches.length - 1; i >= 0; i--) {
      const c = catches[i], age = (t - c.t0) / CATCH_MS;
      if (age >= 1) { catches.splice(i, 1); continue; }
      const fade = age > 0.6 ? 1 - (age - 0.6) / 0.4 : 1;
      const rise = easeOut(age) * 14;

      // sparkles flying outward
      ctx.globalAlpha = Math.max(0, 1 - age * 1.2);
      const r = 8 + easeOut(age) * 30;
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 + age * 1.5;
        ctx.drawImage(SPR.sparkle, Math.round(c.x + Math.cos(a) * r - 7), Math.round(c.y + Math.sin(a) * r - 7));
      }

      // her, popping up with a little bounce
      const pop = age < 0.25 ? 1 + 0.7 * easeOut(age / 0.25) : 1.7 - 0.3 * ((age - 0.25) / 0.75);
      const size = Math.round(CELL * pop);
      ctx.globalAlpha = fade;
      ctx.drawImage(look.wow, Math.round(c.x - size / 2), Math.round(c.y - size / 2 - rise), size, size);

      // speech bubble with a heart, up and to the right of her
      if (age > 0.15) {
        const bw = 23, bh = 20;
        let bx = Math.round(c.x + size / 2 - 6), by = Math.round(c.y - size / 2 - rise - bh + 2);
        bx = Math.min(bx, cv.width - bw - 2);
        by = Math.max(by, 2);
        ctx.fillStyle = INK;
        ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
        ctx.fillRect(bx, by + bh + 2, 6, 4);           // tail
        ctx.fillStyle = PAL.W;
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillRect(bx + 2, by + bh, 3, 3);
        ctx.drawImage(SPR.heart, bx + 4, by + 4);
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawSnake(t) {
    const INSET = 6;
    const adj = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
    const n = snake.length;

    // body links between neighbouring segments (skipped where it wraps across an edge)
    ctx.fillStyle = BODY;
    for (let i = 1; i < n - 1; i++) {
      const a = snake[i - 1], b = snake[i];
      if (!adj(a, b)) continue;
      ctx.fillRect(
        Math.min(a.x, b.x) * CELL + INSET, Math.min(a.y, b.y) * CELL + INSET,
        (Math.abs(a.x - b.x) + 1) * CELL - INSET * 2, (Math.abs(a.y - b.y) + 1) * CELL - INSET * 2
      );
    }

    // body segments with a little shine
    for (let i = 1; i < n - 1; i++) {
      const x = snake[i].x * CELL, y = snake[i].y * CELL;
      ctx.fillStyle = BODY;
      ctx.fillRect(x + INSET, y + INSET, CELL - INSET * 2, CELL - INSET * 2);
      ctx.fillStyle = BODY_HI;
      ctx.fillRect(x + INSET + 3, y + INSET + 3, 6, 3);
    }

    // devil's tail: a thin stem ending in a spade, pointing away from the body
    const tail = snake[n - 1], prev = snake[n - 2];
    let dx = tail.x - prev.x, dy = tail.y - prev.y;
    if (Math.abs(dx) > 1) dx = -Math.sign(dx);   // wrapped
    if (Math.abs(dy) > 1) dy = -Math.sign(dy);
    ctx.save();
    ctx.translate(tail.x * CELL + CELL / 2, tail.y * CELL + CELL / 2);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = BODY;
    ctx.fillRect(adj(tail, prev) ? -CELL / 2 - INSET : -CELL / 2, -3, CELL / 2 + 4, 6);
    ctx.fillStyle = PAL.H;
    ctx.beginPath();
    ctx.moveTo(14, 0); ctx.lineTo(2, -9); ctx.lineTo(6, 0); ctx.lineTo(2, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // head: heart eyes while chasing; X eyes, a wobble and a broken heart after a crash
    const h = snake[0];
    let hx = h.x * CELL;
    const hy = h.y * CELL;
    if (dead && t - dieAt < 350) hx += Math.round(Math.sin((t - dieAt) / 18) * 3);
    ctx.drawImage(dead ? look.dazed : look.head, hx, hy);
    if (dead) {
      const by = h.y === 0 ? hy + CELL + 2 : hy - 16;
      ctx.drawImage(SPR.broken, hx + 4, by + Math.round(Math.sin(t / 150) * 1.5));
    }
  }

  // ---------- Input: keyboard ----------
  const KEYS = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
    W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0]
  };

  window.addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const onButton = e.target instanceof HTMLButtonElement;

    if (KEYS[e.key]) {
      e.preventDefault();
      turn(...KEYS[e.key]);
    } else if (e.key === " " || e.key === "Enter") {
      if (onButton) return;            // let the focused button's own click handle it
      e.preventDefault();
      if (!e.repeat) ok();
    } else if (e.key === "i" || e.key === "I") {
      toggleDiag();
    } else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      if (state === "playing") pause();
      else if (state === "paused") ok();
    }
  });

  // ---------- Input: steering ----------
  // At any moment only two turns are possible: moving right, the snake can only
  // go up or down. All touch input reads just the motion or position along that
  // axis and ignores the rest, so sloppy, diagonal or drifting thumbs still turn
  // the right way.
  const TURN_PX = 14;                    // perpendicular motion that makes a turn
  // Turn by motion (dx, dy) from an anchor: only the part across the heading counts.
  function steerBy(dx, dy) {
    const h = heading();
    if (h.x !== 0) { if (Math.abs(dy) >= TURN_PX) { turn(0, Math.sign(dy)); return true; } }
    else           { if (Math.abs(dx) >= TURN_PX) { turn(Math.sign(dx), 0); return true; } }
    return false;
  }

  // ---------- Input: touch area ----------
  // A press picks one of the two possible turns by which half of the area it lands
  // in: top/bottom while moving sideways, left/right while moving up or down. A
  // centre line shows the current split and the two possible arrows glow. Sliding
  // without lifting keeps steering, as with swipes. A press never pauses a running
  // game; when the game isn't running, a press starts or resumes it.
  const pad = document.querySelector(".pad");
  const arrows = {};
  pad.querySelectorAll(".arrow").forEach(el => { arrows[el.dataset.dir] = el; });
  let shownAxis = "";
  function showOptions() {
    const axis = state !== "playing" ? "" : heading().x !== 0 ? "h" : "v";
    if (axis === shownAxis) return;
    shownAxis = axis;
    pad.classList.toggle("split-h", axis === "h");   // moving sideways: choose up / down
    pad.classList.toggle("split-v", axis === "v");   // moving vertically: choose left / right
    Object.entries(arrows).forEach(([d, el]) => {
      const vertical = d.startsWith("0,");
      el.classList.toggle("is-option", axis === "h" ? vertical : axis === "v" ? !vertical : false);
    });
  }
  let litTimer = 0;
  function flash(k) {
    Object.entries(arrows).forEach(([d, el]) => el.classList.toggle("is-on", d === k));
    clearTimeout(litTimer);
    litTimer = setTimeout(() => flash(""), 220);
  }
  const lastTurn = () => { const h = heading(); return `${h.x},${h.y}`; };
  let stick = null;                      // { id, x, y }: the anchor for sliding
  pad.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (state !== "playing") { ok(); return; }      // start / resume; never pauses
    stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { pad.setPointerCapture(e.pointerId); } catch {}
    const r = pad.getBoundingClientRect(), h = heading();
    if (h.x !== 0) turn(0, e.clientY < r.top + r.height / 2 ? -1 : 1);
    else           turn(e.clientX < r.left + r.width / 2 ? -1 : 1, 0);
    flash(lastTurn());
  });
  pad.addEventListener("pointermove", e => {
    if (!stick || e.pointerId !== stick.id) return;
    if (steerBy(e.clientX - stick.x, e.clientY - stick.y)) {
      stick.x = e.clientX; stick.y = e.clientY;
      flash(lastTurn());
    }
  });
  const stickEnd = e => { if (stick && e.pointerId === stick.id) stick = null; };
  pad.addEventListener("pointerup", stickEnd);
  pad.addEventListener("pointercancel", stickEnd);

  // ---------- Input: swipe anywhere ----------
  // Swipes work on the whole page, not just the board, so the thumb can stay low.
  // One touch can make several turns: after each turn the anchor moves to the
  // finger. A plain tap on the board (no real movement) starts / pauses.
  let swipe = null;
  document.addEventListener("pointerdown", e => {
    if (e.target.closest(".pad, button")) return;
    const onField = field.contains(e.target);
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, onField };
    if (onField) field.focus({ preventScroll: true });
  });
  document.addEventListener("pointermove", e => {
    if (!swipe || e.pointerId !== swipe.id) return;
    if (Math.hypot(e.clientX - swipe.x0, e.clientY - swipe.y0) >= TURN_PX) swipe.moved = true;
    if (steerBy(e.clientX - swipe.x, e.clientY - swipe.y)) { swipe.x = e.clientX; swipe.y = e.clientY; }
  });
  document.addEventListener("pointerup", e => {
    if (!swipe || e.pointerId !== swipe.id) return;
    if (!swipe.moved && swipe.onField) ok();    // a plain tap on the board starts / pauses
    swipe = null;
  });
  document.addEventListener("pointercancel", () => { swipe = null; });

  // ---------- Switches ----------
  const betweenGames = () => state === "title" || state === "over";
  function syncSwitches() {
    wrapBtn.setAttribute("aria-pressed", String(wrap));
    soundBtn.setAttribute("aria-pressed", String(sound));
    roleBtn.textContent = pair().label;
    roleBtn.setAttribute("aria-label", `Who chases whom: ${pair().label.replace("♥", "chases")}. Tap to change`);
    roleBtn.disabled = !betweenGames();
  }
  roleBtn.addEventListener("click", () => {
    if (!betweenGames()) return;           // only between games
    pairIx = (pairIx + 1) % PAIRS.length;
    store.set("snake.pair", pairIx);
    syncSwitches();
    if (state === "title") ovMsg.textContent = howTo();
    tone(523, 0.05, 0.04);
  });
  wrapBtn.addEventListener("click", () => {
    wrap = !wrap;
    store.set("snake.wrap", wrap);
    syncSwitches();
    tone(wrap ? 660 : 330, 0.05, 0.04);
  });
  soundBtn.addEventListener("click", () => {
    sound = !sound;
    store.set("snake.sound", sound);
    syncSwitches();
    tone(660, 0.05, 0.04);
    if (!sound) music.stop();
    else if (state === "playing") music.start();
  });

  // Rotating or resizing between games: switch grid size and redraw.
  PHONE.addEventListener("change", () => {
    if ((state === "title" || state === "over") && configureBoard()) reset();
  });

  // Pause automatically when the tab is hidden.
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

  // ---------- Boot ----------
  syncSwitches();
  configureBoard();
  reset();
  showOverlay("CRUSH", howTo(), hint("start"));
  field.focus({ preventScroll: true });
  requestAnimationFrame(frame);
})();
