(() => {
  "use strict";

  // ---------- Config ----------
  // Phones get a smaller grid so each character is drawn bigger on screen.
  const PHONE = window.matchMedia("(max-width: 480px)");
  const TOUCH = window.matchMedia("(pointer: coarse)");
  let COLS = 20, ROWS = 16;
  const START_MS = 155, MIN_MS = 65, SPEEDUP = 3.2;
  const LCD = "#9ead86", INK = "#16211a", DIM = "#8a996f";
  const DIE_MS = 900;               // blink time before the game-over screen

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

  const CELL = 30;                  // canvas px per grid cell; the canvas is COLS×ROWS cells

  // 20×16 on desktop, 14×11 on phones (characters ~45% bigger there).
  // Only changed between games, never mid-game.
  function configureBoard() {
    const [c, r] = PHONE.matches ? [14, 11] : [20, 16];
    if (c === COLS && r === ROWS && cv.width === c * CELL) return false;
    COLS = c; ROWS = r;
    cv.width = COLS * CELL;
    cv.height = ROWS * CELL;
    return true;
  }

  // Touch screens have no Space key: tell them to tap instead.
  const hint = verb => TOUCH.matches ? `Tap to ${verb}` : `Press <b>Space</b> to ${verb}`;
  const howTo = () => TOUCH.matches ? "Catch her! Swipe or use the pad" : "Catch her heart! Arrows, WASD or swipe";

  // ---------- Sprites (10×10 pixel art, 3px per pixel = one 30px cell) ----------
  const PAL = {
    K: INK,        // outline / dark
    P: "#e46aa6",  // pink hair
    p: "#b84a82",  // pink hair, shade
    S: "#f4cfa8",  // skin
    B: "#ef8f9a",  // blush
    M: "#b5394f",  // mouth
    R: "#c8344c",  // dress
    W: "#ffffff",  // white
    H: "#c4232f",  // horns / tail spade
    h: "#ff6a6a",  // horn shine
    D: "#2b1d2a",  // his hair
    L: "#ff2f63"   // heart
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
  let hearts = [];
  let catches = [];                 // her surprised reaction when caught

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
  let acc = 0, last = 0, dieAt = 0;

  // ---------- Audio ----------
  let ac = null;
  function tone(freq, dur, gain = 0.05, type = "square", to = 0) {
    if (!sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === "suspended") ac.resume();
      const t = ac.currentTime;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch {}
  }
  const sfx = {
    eat()   { tone(880, 0.07); setTimeout(() => tone(1320, 0.06), 55); setTimeout(() => tone(900, 0.16, 0.035, "sine", 1800), 120); },
    start() { tone(523, 0.08); setTimeout(() => tone(784, 0.1), 80); },
    pause() { tone(440, 0.06, 0.04); },
    die()   { tone(220, 0.18, 0.06, "sawtooth"); setTimeout(() => tone(110, 0.35, 0.06, "sawtooth"), 150); },
    win()   { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.12), i * 110)); }
  };

  // ---------- Game ----------
  function reset() {
    const cx = Math.floor(COLS / 2), cy = Math.floor(ROWS / 2);
    snake = [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }];
    dir = { x: 1, y: 0 };
    queue = [];
    score = 0;
    eaten = 0;
    stepMs = START_MS;
    acc = 0;
    hearts = [];
    catches = [];
    placeFood();
    updateScore();
  }

  function placeFood() {
    const taken = new Set(snake.map(p => p.y * COLS + p.x));
    const free = [];
    for (let i = 0; i < COLS * ROWS; i++) if (!taken.has(i)) free.push(i);
    if (!free.length) { food = null; return; }
    const i = free[Math.floor(Math.random() * free.length)];
    food = { x: i % COLS, y: Math.floor(i / COLS) };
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

    const eating = food && x === food.x && y === food.y;
    // The tail moves out of the way this step unless we're growing.
    const body = eating ? snake : snake.slice(0, -1);
    if (body.some(p => p.x === x && p.y === y)) return die();

    snake.unshift({ x, y });

    if (eating) {
      eaten++;
      score++;
      stepMs = Math.max(MIN_MS, START_MS - eaten * SPEEDUP);
      updateScore();
      sfx.eat();
      const now = performance.now();
      catches.push({ x: x * CELL + CELL / 2, y: y * CELL + CELL / 2, t0: now });
      for (let k = 0; k < 3; k++)
        hearts.push({ x: x * CELL + CELL / 2, y: y * CELL + CELL / 2, vx: (k - 1) * 14, t0: now + k * 90 });
      placeFood();
      if (!food) return win();
    } else {
      snake.pop();
    }
  }

  function die() {
    state = "dying";
    dieAt = performance.now();
    sfx.die();
    saveBest();
  }

  function win() {
    state = "over";
    saveBest();
    sfx.win();
    showOverlay("TRUE LOVE", `He won every heart: ${score} ♥`, hint("play again"));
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
        break;
      case "playing":
        pause();
        break;
      case "paused":
        state = "playing";
        hideOverlay();
        sfx.pause();
        break;
      // "dying": ignore input until the game-over screen appears
    }
  }

  function pause() {
    if (state !== "playing") return;
    state = "paused";
    sfx.pause();
    showOverlay("BRB ♥", `${score} hearts so far`, hint("resume"));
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
  function turn(dx, dy) {
    if (state !== "playing") return;
    const ref = queue.length ? queue[queue.length - 1] : dir;
    if ((dx === ref.x && dy === ref.y) || (dx === -ref.x && dy === -ref.y)) return;
    if (queue.length < 3) queue.push({ x: dx, y: dy });
  }

  // ---------- Loop ----------
  function frame(t) {
    const dt = last ? Math.min(t - last, 250) : 0;   // clamp after tab switches
    last = t;

    if (state === "playing") {
      acc += dt;
      while (acc >= stepMs && state === "playing") {
        acc -= stepMs;
        step();
      }
    } else if (state === "dying" && t - dieAt >= DIE_MS) {
      state = "over";
      const isBest = score > 0 && score >= best;
      showOverlay("HEARTBROKEN", isBest ? `New record: ${score} hearts!` : `${score} hearts won`, hint("try again"));
    }

    draw(t);
    requestAnimationFrame(frame);
  }

  // ---------- Drawing ----------
  function draw(t) {
    ctx.fillStyle = LCD;
    ctx.fillRect(0, 0, cv.width, cv.height);

    // faint LCD pixel grid
    ctx.fillStyle = DIM;
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++)
        ctx.fillRect(x * CELL + CELL / 2 - 1, y * CELL + CELL / 2 - 1, 2, 2);

    // solid border when walls are deadly, dashed when wrapping
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.setLineDash(wrap ? [6, 6] : []);
    ctx.strokeRect(1, 1, cv.width - 2, cv.height - 2);
    ctx.setLineDash([]);

    // food: the girl, bobbing gently
    if (food) {
      const bob = Math.round(Math.sin(t / 220) * 1.5);
      ctx.drawImage(SPR.girl, food.x * CELL, food.y * CELL + bob);
    }

    // snake (blinks while dying)
    const showSnake = !(state === "dying" && Math.floor((t - dieAt) / 130) % 2);
    if (showSnake) drawSnake();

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
  }

  // She pops up surprised (sparkly eyes, big blush), sparkles burst around her
  // and a little heart bubble appears, then it all fades out.
  const CATCH_MS = 900;
  const easeOut = k => 1 - Math.pow(1 - k, 3);
  function drawCatches(t) {
    ctx.imageSmoothingEnabled = false;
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
      ctx.drawImage(SPR.girlWow, Math.round(c.x - size / 2), Math.round(c.y - size / 2 - rise), size, size);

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

  function drawSnake() {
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

    // head: the horned guy with heart eyes
    const h = snake[0];
    ctx.drawImage(SPR.guy, h.x * CELL, h.y * CELL);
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
    } else if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      if (state === "playing") pause();
      else if (state === "paused") ok();
    }
  });

  // ---------- Input: D-pad ----------
  document.querySelectorAll(".pad .btn").forEach(btn => {
    const act = () => {
      if (btn.dataset.act === "ok") ok();
      else turn(...btn.dataset.dir.split(",").map(Number));
    };
    // React on press, not release, so the pad feels immediate.
    btn.addEventListener("pointerdown", e => { e.preventDefault(); act(); });
    // Keyboard activation (Tab to a button, then Space/Enter) arrives as a click with detail 0.
    btn.addEventListener("click", e => { if (e.detail === 0) act(); });
  });

  // ---------- Input: swipe / tap on the screen ----------
  field.style.touchAction = "none";
  let swipe = null;
  field.addEventListener("pointerdown", e => {
    swipe = { x: e.clientX, y: e.clientY, turned: false };
    field.focus({ preventScroll: true });
  });
  field.addEventListener("pointermove", e => {
    if (!swipe || swipe.turned) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) turn(Math.sign(dx), 0);
    else turn(0, Math.sign(dy));
    swipe.turned = true;
  });
  field.addEventListener("pointerup", () => {
    if (swipe && !swipe.turned) ok();   // a plain tap starts / pauses
    swipe = null;
  });
  field.addEventListener("pointercancel", () => { swipe = null; });

  // ---------- Switches ----------
  function syncSwitches() {
    wrapBtn.setAttribute("aria-pressed", String(wrap));
    soundBtn.setAttribute("aria-pressed", String(sound));
  }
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
