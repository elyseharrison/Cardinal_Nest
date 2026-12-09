/* Cardinal Nest - a small canvas game. Runs entirely in the browser. */
(() => {
  'use strict';

  // ---------- Constants ----------
  const W = 960;
  const H = 600;
  const GROUND_Y = 530;
  // Nest sits on the branch of the autumn tree in the cartoon campus scene.
  const NEST = { x: 650, y: 262 };
  const NEST_REACH = 62;
  const BUILD_GOAL = 8;
  const MAX_LIVES = 3;
  const SPEED = 260;
  const CHICK_DRAIN = 2.4;
  const FEED_GAIN = 35;
  const FLEDGE_AGE = 50;
  const BEST_KEY = 'cardinal-nest-best';

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const ui = {
    score: $('hud-score'),
    best: $('hud-best'),
    lives: $('hud-lives'),
    phase: $('hud-phase'),
    nest: $('hud-nest'),
    carry: $('hud-carry'),
    start: $('start-screen'),
    pause: $('pause-screen'),
    end: $('end-screen'),
    endTitle: $('end-title'),
    endText: $('end-text'),
    peck: $('peck-btn'),
    startBtn: $('start-btn'),
    resumeBtn: $('resume-btn'),
    restartBtn: $('restart-btn'),
  };

  // ---------- Helpers ----------
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const show = (el) => el.classList.remove('hidden');
  const hide = (el) => el.classList.add('hidden');

  // ---------- State ----------
  let state = 'menu'; // menu | playing | paused | over
  let game = null;
  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch (_) { /* storage unavailable */ }

  const keys = { up: false, down: false, left: false, right: false };
  const KEYDIR = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  };
  const pointer = { down: false, x: 0, y: 0 };
  let pendingPeck = false;

  // ---------- Game setup ----------
  function spawnTwig() {
    let x;
    do { x = rand(20, W - 20); } while (x > 520 && x < 690);
    game.twigs.push({ x, y: rand(300, 520), rot: rand(-0.8, 0.8), ph: rand(0, 6.28) });
  }

  function spawnBug() {
    game.bugs.push({
      x: rand(20, W - 20), y: rand(330, H - 30),
      vx: rand(-60, 60), vy: rand(-30, 30), t: rand(0.8, 1.6),
    });
  }

  function newGame() {
    game = {
      time: 0,
      score: 0,
      lives: MAX_LIVES,
      phase: 'build', // build | raise
      sticks: 0,
      items: [], // { type: 'egg', t } or { type: 'chick', hunger, age }
      fledged: 0,
      carry: null, // null | 'twig' | 'bug'
      bird: { x: 220, y: 330, vx: 0, vy: 0, facing: 1, tilt: 0, flap: 0, invuln: 0, peckT: 0, peckCd: 0 },
      twigs: [],
      bugs: [],
      enemies: [],
      particles: [],
      texts: [],
      banner: null,
      twigTimer: 0,
      bugTimer: 0,
      eagleTimer: 0,
      snakeTimer: 0,
      feedHint: 0,
    };
    for (let i = 0; i < 14; i++) spawnTwig();
    return game;
  }

  function banner(text, color = '#ffffff') {
    game.banner = { text, color, t: 2.8 };
  }

  function floatText(text, x, y, color = '#ffffff') {
    game.texts.push({ text, x, y, t: 0, color });
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      game.particles.push({
        x, y, vx: rand(-140, 140), vy: rand(-180, 40),
        t: 0, life: rand(0.5, 0.9), color, s: rand(2, 4),
      });
    }
  }

  function startGame() {
    if (state !== 'menu' && state !== 'over') return;
    newGame();
    state = 'playing';
    hide(ui.start);
    hide(ui.end);
    hide(ui.pause);
    banner('Gather twigs and drop them in the dashed nest ring!', '#ffe066');
  }

  function endGame(won, text) {
    if (state !== 'playing') return;
    state = 'over';
    if (game.score > best) {
      best = game.score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (_) { /* ignore */ }
    }
    ui.endTitle.textContent = won ? 'Family fledged!' : 'The nest was lost';
    ui.endText.textContent = `${text} Score: ${game.score}. Best: ${best}.`;
    show(ui.end);
  }

  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      show(ui.pause);
    } else if (state === 'paused') {
      state = 'playing';
      hide(ui.pause);
    }
  }

  // ---------- Game rules ----------
  function layEggs() {
    const g = game;
    g.phase = 'raise';
    g.items = [{ type: 'egg', t: 9 }, { type: 'egg', t: 11.5 }, { type: 'egg', t: 14 }];
    g.twigs = [];
    g.eagleTimer = 6;
    g.snakeTimer = 12;
    g.bugTimer = 0;
    banner('The nest is ready! Three eggs laid. Feed the chicks!', '#ffe066');
  }

  function deposit() {
    const g = game;
    if (g.carry === 'twig') {
      g.sticks += 1;
      g.carry = null;
      g.score += 5;
      floatText('+1 twig', NEST.x, NEST.y - 52, '#ffe066');
      if (g.sticks >= BUILD_GOAL) layEggs();
    } else if (g.carry === 'bug') {
      let target = null;
      for (const it of g.items) {
        if (it.type === 'chick' && it.hunger < 100 && (!target || it.hunger < target.hunger)) target = it;
      }
      if (!target) {
        if (g.feedHint <= 0) {
          floatText('No hungry chicks right now', NEST.x, NEST.y - 52, '#ffffff');
          g.feedHint = 2.5;
        }
        return;
      }
      target.hunger = Math.min(100, target.hunger + FEED_GAIN);
      g.carry = null;
      g.score += 10;
      floatText('Yum! +10', NEST.x, NEST.y - 52, '#b7f7c4');
    }
  }

  function peckHit(x, y, r) {
    const b = game.bird;
    return b.peckT > 0 && dist(b.x + b.facing * 34, b.y - 2, x, y) < r;
  }

  function hurt(sx, sy) {
    const g = game;
    const b = g.bird;
    g.lives -= 1;
    b.invuln = 1.6;
    const dx = b.x - sx, dy = b.y - sy, d = Math.hypot(dx, dy) || 1;
    b.vx = (dx / d) * 340;
    b.vy = (dy / d) * 340;
    burst(b.x, b.y, '#c1121f', 16);
    floatText(g.lives > 0 ? 'Ouch! Feather lost' : 'Ouch!', b.x, b.y - 30, '#ff9e9e');
    if (g.lives <= 0) endGame(false, 'Your cardinal was knocked out of the sky.');
  }

  function spawnEagle() {
    const left = Math.random() < 0.5;
    game.enemies.push({
      type: 'eagle', state: 'approach',
      x: left ? -60 : W + 60, y: rand(50, 90),
      tx: NEST.x + rand(-140, 140), ty: 100,
      t: 0, face: left ? 1 : -1, cx: 0, cy: 0, vx: 0, vy: 0, dead: false,
    });
  }

  function spawnSnake() {
    const left = Math.random() < 0.5;
    const sx = left ? -30 : W + 30;
    const sy = GROUND_Y + 12;
    const dx = NEST.x - sx, dy = NEST.y + 14 - sy, d = Math.hypot(dx, dy);
    game.enemies.push({
      type: 'snake', state: 'move', x: sx, y: sy, sx, sy,
      vx: (dx / d) * 70, vy: (dy / d) * 70, t: 0, dead: false,
    });
  }

  function eagleArrives(e) {
    const g = game;
    if (g.items.length) {
      const i = Math.floor(Math.random() * g.items.length);
      const it = g.items.splice(i, 1)[0];
      banner(`The eagle snatched a ${it.type === 'egg' ? 'egg' : 'chick'}!`, '#ff8a80');
      burst(NEST.x, NEST.y - 10, '#ffffff', 14);
    } else {
      floatText('The eagle found an empty nest', NEST.x, NEST.y - 50, '#ffffff');
    }
    e.state = 'leave';
    e.vx = rand(-80, 80);
    e.vy = -280;
  }

  function repelEagle(e) {
    e.state = 'flee';
    e.vx = (e.x < NEST.x ? -1 : 1) * 150;
    e.vy = -260;
    game.score += 100;
    floatText('Eagle repelled! +100', e.x, e.y - 50, '#ffd166');
    burst(e.x, e.y, '#ffd166', 18);
  }

  function updateEagle(e, dt) {
    const b = game.bird;
    const active = e.state === 'approach' || e.state === 'circle' || e.state === 'dive';

    if (active && peckHit(e.x, e.y, 40)) {
      repelEagle(e);
      return;
    }

    if (e.state === 'approach') {
      const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy);
      const step = 230 * dt;
      if (d <= step) {
        e.x = e.tx;
        e.y = e.ty;
        e.state = 'circle';
        e.t = 0;
        e.cx = e.x - 70;
        e.cy = e.y;
      } else {
        e.x += (dx / d) * step;
        e.y += (dy / d) * step;
      }
      e.face = dx >= 0 ? 1 : -1;
    } else if (e.state === 'circle') {
      // Circling above the nest: the shadow on the nest is the warning.
      const a = e.t * 2.2;
      e.x = e.cx + Math.cos(a) * 70;
      e.y = e.cy + Math.sin(a) * 30;
      e.face = Math.sin(a) < 0 ? 1 : -1;
      if (e.t > 2.6) e.state = 'dive';
    } else if (e.state === 'dive') {
      const dx = NEST.x - e.x, dy = (NEST.y - 4) - e.y, d = Math.hypot(dx, dy);
      const step = 440 * dt;
      if (d <= step || d < 4) {
        e.x = NEST.x;
        e.y = NEST.y - 4;
        eagleArrives(e);
      } else {
        e.x += (dx / d) * step;
        e.y += (dy / d) * step;
      }
      e.face = dx >= 0 ? 1 : -1;
    } else {
      // leave / flee: fly up and off screen
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.y < -90 || e.x < -150 || e.x > W + 150) e.dead = true;
      return;
    }

    if (active && b.invuln <= 0 && dist(b.x, b.y, e.x, e.y) < 34) hurt(e.x, e.y);
  }

  function updateSnake(e, dt) {
    const g = game;
    const b = g.bird;
    if (e.state === 'move') {
      if (peckHit(e.x, e.y, 30)) {
        e.state = 'flee';
        g.score += 30;
        floatText('Snake scared off! +30', e.x, e.y - 30, '#c6f7a0');
        burst(e.x, e.y, '#c6f7a0', 12);
        return;
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (dist(e.x, e.y, NEST.x, NEST.y + 14) < 18) {
        if (g.items.length) {
          const i = Math.floor(Math.random() * g.items.length);
          const it = g.items.splice(i, 1)[0];
          banner(`A snake snatched an ${it.type === 'egg' ? 'egg' : 'chick'}!`, '#ff8a80');
          burst(NEST.x, NEST.y, '#ffffff', 12);
        }
        e.dead = true;
        return;
      }
      if (b.invuln <= 0 && dist(b.x, b.y, e.x, e.y) < 26) hurt(e.x, e.y);
    } else {
      // Slithers back to where it came from.
      const dx = e.sx - e.x, dy = e.sy - e.y, d = Math.hypot(dx, dy);
      if (d < 20) e.dead = true;
      else {
        e.x += (dx / d) * 170 * dt;
        e.y += (dy / d) * 170 * dt;
      }
    }
  }

  function update(dt) {
    const g = game;
    const b = g.bird;
    g.time += dt;
    g.feedHint = Math.max(0, g.feedHint - dt);
    if (g.banner) {
      g.banner.t -= dt;
      if (g.banner.t <= 0) g.banner = null;
    }

    // Effects
    for (const p of g.particles) {
      p.t += dt;
      p.vy += 300 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    g.particles = g.particles.filter((p) => p.t < p.life);
    for (const m of g.texts) m.t += dt;
    g.texts = g.texts.filter((m) => m.t < 1.4);

    // ----- Movement: keyboard, or drag/touch target -----
    let ix = 0, iy = 0;
    if (keys.left) ix -= 1;
    if (keys.right) ix += 1;
    if (keys.up) iy -= 1;
    if (keys.down) iy += 1;
    let tx = 0, ty = 0;
    if (ix || iy) {
      const l = Math.hypot(ix, iy);
      tx = (ix / l) * SPEED;
      ty = (iy / l) * SPEED;
    } else if (pointer.down) {
      const dx = pointer.x - b.x, dy = pointer.y - b.y, d = Math.hypot(dx, dy);
      if (d > 6) {
        const s = Math.min(1, d / 90);
        tx = (dx / d) * SPEED * s;
        ty = (dy / d) * SPEED * s;
      }
    }
    const k = Math.min(1, dt * 6);
    b.vx += (tx - b.vx) * k;
    b.vy += (ty - b.vy) * k;
    b.x = clamp(b.x + b.vx * dt, 16, W - 16);
    b.y = clamp(b.y + b.vy * dt, 30, GROUND_Y - 12);
    if (Math.abs(b.vx) > 25) b.facing = b.vx > 0 ? 1 : -1;
    b.tilt = clamp(b.vy * 0.0015, -0.3, 0.3);
    const speed = Math.hypot(b.vx, b.vy);
    b.flap += dt * (speed > 40 ? 16 : 6);
    b.invuln = Math.max(0, b.invuln - dt);
    b.peckT = Math.max(0, b.peckT - dt);
    b.peckCd = Math.max(0, b.peckCd - dt);
    if (pendingPeck && b.peckCd <= 0) {
      b.peckT = 0.22;
      b.peckCd = 0.4;
    }
    pendingPeck = false;

    // ----- Pick up / drop off -----
    if (g.carry && dist(b.x, b.y, NEST.x, NEST.y) < NEST_REACH) deposit();
    if (!g.carry) {
      if (g.phase === 'build') {
        const i = g.twigs.findIndex((t) => dist(b.x, b.y, t.x, t.y) < 24);
        if (i >= 0) {
          g.twigs.splice(i, 1);
          g.carry = 'twig';
        }
      } else {
        const i = g.bugs.findIndex((t) => dist(b.x, b.y, t.x, t.y) < 22);
        if (i >= 0) {
          g.bugs.splice(i, 1);
          g.carry = 'bug';
        }
      }
    }

    // ----- Phase 1: nest building -----
    if (g.phase === 'build') {
      g.twigTimer -= dt;
      if (g.twigTimer <= 0) {
        if (g.twigs.length < 12) spawnTwig();
        g.twigTimer = 2;
      }
    } else {
      // ----- Phase 2: insects, eggs, chicks -----
      g.bugTimer -= dt;
      if (g.bugTimer <= 0) {
        if (g.bugs.length < 7) spawnBug();
        g.bugTimer = rand(1.0, 1.8);
      }
      for (const bug of g.bugs) {
        bug.t -= dt;
        if (bug.t <= 0) {
          bug.t = rand(0.8, 1.6);
          bug.vx = rand(-70, 70);
          bug.vy = rand(-35, 35);
        }
        bug.x += bug.vx * dt;
        bug.y += bug.vy * dt;
        if (bug.x < 10 || bug.x > W - 10) {
          bug.vx *= -1;
          bug.x = clamp(bug.x, 10, W - 10);
        }
        if (bug.y < 330 || bug.y > H - 14) {
          bug.vy *= -1;
          bug.y = clamp(bug.y, 330, H - 14);
        }
      }

      for (const it of g.items) {
        if (it.type === 'egg') {
          it.t -= dt;
          if (it.t <= 0) {
            it.type = 'chick';
            it.hunger = 75;
            it.age = 0;
            floatText('A chick hatched!', NEST.x, NEST.y - 52, '#ffe066');
          }
        } else {
          it.age += dt;
          it.hunger -= CHICK_DRAIN * dt;
        }
      }

      const starved = g.items.filter((i) => i.type === 'chick' && i.hunger <= 0);
      if (starved.length) {
        g.items = g.items.filter((i) => !starved.includes(i));
        banner('A chick starved. Keep the others fed!', '#ff8a80');
      }

      const grown = g.items.filter((i) => i.type === 'chick' && i.age >= FLEDGE_AGE);
      if (grown.length) {
        g.items = g.items.filter((i) => !grown.includes(i));
        g.fledged += grown.length;
        g.score += 200 * grown.length;
        banner(`A chick fledged and flew off! +${200 * grown.length}`, '#b7f7c4');
      }

      // Predator spawns get faster over time.
      const diff = Math.max(0.5, 1 - g.time / 300);
      g.eagleTimer -= dt;
      g.snakeTimer -= dt;
      if (g.eagleTimer <= 0) {
        const activeEagles = g.enemies.filter((e) =>
          e.type === 'eagle' && (e.state === 'approach' || e.state === 'circle' || e.state === 'dive')).length;
        if (g.items.length && activeEagles < 2) spawnEagle();
        g.eagleTimer = rand(9, 13) * diff;
      }
      if (g.snakeTimer <= 0) {
        const activeSnakes = g.enemies.filter((e) => e.type === 'snake' && e.state === 'move').length;
        if (g.items.length && activeSnakes < 2) spawnSnake();
        g.snakeTimer = rand(14, 20) * diff;
      }
    }

    // ----- Enemies -----
    for (const e of g.enemies) {
      e.t += dt;
      if (e.type === 'eagle') updateEagle(e, dt);
      else updateSnake(e, dt);
      if (state !== 'playing') break;
    }
    g.enemies = g.enemies.filter((e) => !e.dead);
    if (state !== 'playing') return;

    // ----- Outcome -----
    if (g.phase === 'raise' && g.items.length === 0) {
      if (g.fledged > 0) endGame(true, `${g.fledged} chick${g.fledged === 1 ? '' : 's'} learned to fly.`);
      else endGame(false, 'All of the eggs and chicks were lost.');
    }
  }

  // ---------- Rendering ----------
  // ---------- Cartoon campus background (drawn once, then reused) ----------
  const bgCanvas = document.createElement('canvas');
  bgCanvas.width = W;
  bgCanvas.height = H;
  const bg = bgCanvas.getContext('2d');

  function bgBlob(x, y, r, color) {
    bg.fillStyle = color;
    bg.beginPath();
    bg.arc(x, y, r, 0, Math.PI * 2);
    bg.fill();
  }

  function bgCloud(x, y, s) {
    bg.fillStyle = 'rgba(255,255,255,0.92)';
    bg.beginPath();
    bg.arc(x, y, 22 * s, 0, Math.PI * 2);
    bg.arc(x + 26 * s, y - 10 * s, 28 * s, 0, Math.PI * 2);
    bg.arc(x + 54 * s, y, 22 * s, 0, Math.PI * 2);
    bg.fill();
  }

  function buildScene() {
    // Sky and sun
    const sky = bg.createLinearGradient(0, 0, 0, 340);
    sky.addColorStop(0, '#5fb3e6');
    sky.addColorStop(1, '#d7f0ff');
    bg.fillStyle = sky;
    bg.fillRect(0, 0, W, H);
    bg.fillStyle = 'rgba(255,236,160,0.35)';
    bg.beginPath(); bg.arc(120, 80, 70, 0, Math.PI * 2); bg.fill();
    bg.fillStyle = '#ffe98a';
    bg.beginPath(); bg.arc(120, 80, 34, 0, Math.PI * 2); bg.fill();
    bgCloud(330, 56, 0.9);
    bgCloud(520, 110, 0.7);

    // Distant trees behind the bell tower
    bgBlob(40, 170, 62, '#2d6a4f');
    bgBlob(120, 130, 70, '#40916c');
    bgBlob(210, 150, 60, '#2d6a4f');
    bgBlob(260, 110, 50, '#52b788');

    // Brick academic building
    bg.fillStyle = '#b8553a';
    bg.fillRect(300, 60, 340, 240);
    bg.fillStyle = '#8c3f2a';
    bg.fillRect(290, 48, 360, 16);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 5; col++) {
        const wx = 325 + col * 66;
        const wy = 80 + row * 70;
        bg.fillStyle = '#f3e9d2';
        bg.fillRect(wx - 4, wy - 4, 46, 46);
        bg.fillStyle = '#3d5a73';
        bg.fillRect(wx, wy, 38, 38);
        bg.fillStyle = 'rgba(255,255,255,0.25)';
        bg.fillRect(wx, wy, 18, 18);
      }
    }
    // Covered arcade along the ground floor
    bg.fillStyle = '#f3e9d2';
    bg.fillRect(330, 232, 290, 10);
    bg.fillStyle = '#7a3324';
    bg.fillRect(330, 242, 290, 58);
    bg.fillStyle = '#e8dcc0';
    for (const x of [330, 390, 450, 510, 570, 618]) bg.fillRect(x, 242, 10, 58);

    // Wooden bell tower (left)
    bg.fillStyle = '#b07a45';
    bg.fillRect(172, 118, 12, 215);
    bg.fillRect(296, 118, 12, 215);
    bg.fillRect(166, 150, 150, 10);
    bg.fillStyle = '#d4a017';
    bg.beginPath(); bg.ellipse(240, 170, 10, 12, 0, 0, Math.PI * 2); bg.fill();
    bg.fillStyle = '#8a6a10';
    bg.beginPath(); bg.arc(240, 183, 3, 0, Math.PI * 2); bg.fill();
    bg.fillStyle = '#c8643b';
    bg.beginPath();
    bg.moveTo(146, 122); bg.lineTo(334, 122); bg.lineTo(296, 86); bg.lineTo(184, 86);
    bg.closePath(); bg.fill();
    bg.fillRect(200, 70, 80, 16);
    bg.strokeStyle = '#a24f2c';
    bg.lineWidth = 1.5;
    for (let y = 92; y < 122; y += 6) {
      bg.beginPath(); bg.moveTo(150, y); bg.lineTo(330, y); bg.stroke();
    }

    // Autumn tree on the right: trunk, branch for the nest, canopy
    bg.fillStyle = '#6b4226';
    bg.beginPath();
    bg.moveTo(742, 500); bg.lineTo(778, 500); bg.lineTo(768, 300); bg.lineTo(752, 300);
    bg.closePath(); bg.fill();
    bg.strokeStyle = '#6b4226';
    bg.lineCap = 'round';
    bg.lineWidth = 8;
    bg.beginPath(); bg.moveTo(756, 300); bg.lineTo(640, 270); bg.stroke();
    bg.lineWidth = 6;
    bg.beginPath(); bg.moveTo(762, 310); bg.lineTo(860, 280); bg.stroke();
    const leaves = [
      [690, 250, 40, '#d68c45'], [720, 180, 48, '#e9a23b'], [760, 130, 66, '#f4a261'],
      [830, 110, 60, '#e76f51'], [880, 190, 60, '#d68c45'], [800, 220, 64, '#f2c14e'],
      [870, 260, 44, '#c8642e'], [910, 130, 46, '#f4a261'], [730, 80, 44, '#e9c46a'],
    ];
    for (const [x, y, r, c] of leaves) bgBlob(x, y, r, c);

    // Brick paving (middle band)
    const pave = bg.createLinearGradient(0, 330, 0, GROUND_Y);
    pave.addColorStop(0, '#c9785a');
    pave.addColorStop(1, '#b5664a');
    bg.fillStyle = pave;
    bg.fillRect(0, 330, W, GROUND_Y - 330);
    bg.strokeStyle = 'rgba(90,40,25,0.22)';
    bg.lineWidth = 1;
    for (let y = 340; y < GROUND_Y; y += 10) {
      bg.beginPath(); bg.moveTo(0, y); bg.lineTo(W, y); bg.stroke();
    }
    for (let row = 0; row < 20; row++) {
      const y0 = 330 + row * 10;
      const off = (row % 2) * 14;
      for (let x = off; x < W; x += 28) {
        bg.beginPath(); bg.moveTo(x, y0); bg.lineTo(x, y0 + 10); bg.stroke();
      }
    }
    bg.fillStyle = 'rgba(60,20,10,0.22)';
    bg.beginPath(); bg.ellipse(770, 478, 90, 14, 0, 0, Math.PI * 2); bg.fill();

    // Lawn with grass blades
    const lawn = bg.createLinearGradient(0, GROUND_Y, 0, H);
    lawn.addColorStop(0, '#7cc46a');
    lawn.addColorStop(1, '#4f9a45');
    bg.fillStyle = lawn;
    bg.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    bg.strokeStyle = '#3f8337';
    bg.lineWidth = 2;
    for (let x = 5; x < W; x += 23) {
      const h = 8 + (x % 3) * 3;
      bg.beginPath(); bg.moveTo(x, GROUND_Y + 4); bg.lineTo(x + h * 0.3, GROUND_Y + 4 - h); bg.stroke();
    }

    // Bushes and a flower bed by the tower
    for (const [x, y, r] of [[60, 528, 26], [190, 524, 22], [380, 530, 28], [470, 526, 20]]) {
      bgBlob(x, y, r, '#3a7d44');
      bgBlob(x + r * 0.9, y + 4, r * 0.8, '#3a7d44');
      bgBlob(x - r * 0.9, y + 4, r * 0.8, '#3a7d44');
    }
    bg.fillStyle = '#e63946';
    for (const [x, y] of [[225, 520], [245, 514], [262, 522], [236, 528]]) {
      bg.beginPath(); bg.arc(x, y, 3, 0, Math.PI * 2); bg.fill();
    }
  }

  function drawNest() {
    const g = game;
    const s = Math.min(1, g.sticks / BUILD_GOAL);
    const R = 18 + 14 * s;
    if (g.phase === 'build') {
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(NEST.x, NEST.y, NEST_REACH, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#7a4a24';
    ctx.beginPath(); ctx.ellipse(NEST.x, NEST.y + 6, R, R * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4e2e14';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    for (let i = 0; i < g.sticks; i++) {
      const a = i * 1.1 + 0.3;
      const x = NEST.x + Math.cos(a) * R * 0.85;
      const y = NEST.y + 6 + Math.sin(a) * R * 0.45;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a + 1.2) * 9, y + Math.sin(a + 1.2) * 4 + 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#5a3418';
    ctx.beginPath(); ctx.ellipse(NEST.x, NEST.y + 4, R * 0.72, R * 0.32, 0, 0, Math.PI * 2); ctx.fill();
  }

  function drawItems() {
    const items = game.items;
    const n = items.length;
    items.forEach((it, i) => {
      const x = NEST.x + (i - (n - 1) / 2) * 22;
      const y = NEST.y - 6;
      if (it.type === 'egg') {
        ctx.fillStyle = '#f7f1e3';
        ctx.strokeStyle = '#c9b79c';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(x, y, 8, 10.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#8d6e63';
        for (const [dx, dy] of [[-3, -3], [2, 1], [-1, 4]]) {
          ctx.beginPath(); ctx.arc(x + dx, y + dy, 1.3, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        const hungry = it.hunger < 50;
        const bob = Math.sin(game.time * 6 + i) * (hungry ? 1.2 : 0.3);
        ctx.fillStyle = '#f7c6b8';
        ctx.beginPath(); ctx.arc(x, y - 4 + bob, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2b2b2b';
        ctx.beginPath(); ctx.arc(x + 3, y - 7 + bob, 1.8, 0, Math.PI * 2); ctx.fill();
        const open = hungry ? 3 + 2 * Math.abs(Math.sin(game.time * 8)) : 0;
        ctx.fillStyle = hungry ? '#ff6b35' : '#ffb347';
        ctx.beginPath();
        ctx.moveTo(x + 9, y - 6 + bob - open / 2);
        ctx.lineTo(x + 16, y - 4 + bob);
        ctx.lineTo(x + 9, y - 2 + bob + open / 2);
        ctx.closePath();
        ctx.fill();
        const pct = clamp(it.hunger / 100, 0, 1);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(x - 12, y - 25, 24, 4);
        ctx.fillStyle = pct > 0.5 ? '#80ed99' : pct > 0.25 ? '#ffd166' : '#ef476f';
        ctx.fillRect(x - 12, y - 25, 24 * pct, 4);
      }
    });
  }

  function drawBug(bug) {
    const dir = bug.vx >= 0 ? 1 : -1;
    const leg = Math.sin(game.time * 22 + bug.x) * 3;
    ctx.save();
    ctx.translate(bug.x, bug.y);
    ctx.scale(dir, 1);
    ctx.strokeStyle = '#2d3b1f';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (const sx of [-3, 0, 3]) {
      ctx.moveTo(sx, 2); ctx.lineTo(sx - 2, 6 + leg);
      ctx.moveTo(sx, -2); ctx.lineTo(sx - 2, -6 - leg);
    }
    ctx.stroke();
    ctx.fillStyle = '#6abf4b';
    ctx.beginPath(); ctx.ellipse(0, 0, 6, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(6, 0, 2.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawTwigsAndBugs() {
    const g = game;
    ctx.lineCap = 'round';
    for (const t of g.twigs) {
      const y = t.y + Math.sin(g.time * 1.5 + t.ph) * 3;
      ctx.save();
      ctx.translate(t.x, y);
      ctx.rotate(t.rot);
      ctx.strokeStyle = '#7a4e2d';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-12, 0); ctx.lineTo(12, 0);
      ctx.moveTo(6, 0); ctx.lineTo(11, -6);
      ctx.stroke();
      ctx.restore();
    }
    for (const bug of g.bugs) drawBug(bug);
  }

  function drawShadows() {
    for (const e of game.enemies) {
      if (e.type !== 'eagle' || (e.state !== 'circle' && e.state !== 'dive')) continue;
      const p = e.state === 'dive' ? clamp(1 - dist(e.x, e.y, NEST.x, NEST.y) / 300, 0, 1) : 0.2;
      ctx.fillStyle = `rgba(0,0,0,${(0.12 + 0.25 * p).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(NEST.x, NEST.y + 8, 30 + 20 * p, 7 + 4 * p, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawEagle(e) {
    const diving = e.state !== 'approach' && e.state !== 'circle';
    const up = diving ? 0.2 : (Math.sin(e.t * 9) + 1) / 2;
    const tipY = 14 - 46 * up;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.scale(e.face || 1, 1);
    ctx.fillStyle = '#2e1c0e';
    ctx.beginPath(); ctx.moveTo(-14, -2); ctx.lineTo(-34, -7); ctx.lineTo(-32, 4); ctx.lineTo(-14, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a3a22';
    ctx.beginPath();
    ctx.moveTo(6, -4);
    ctx.quadraticCurveTo(-4, tipY - 6, -16, tipY);
    ctx.quadraticCurveTo(-6, tipY + 10, -2, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4b2e1a';
    ctx.beginPath(); ctx.ellipse(0, 0, 18, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fbfbf7';
    ctx.beginPath(); ctx.arc(15, -6, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c230';
    ctx.beginPath(); ctx.moveTo(21, -9); ctx.quadraticCurveTo(31, -8, 27, 2); ctx.lineTo(21, -2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(17, -8, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(17.5, -8, 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawSnake(e) {
    const sp = Math.hypot(e.vx, e.vy) || 1;
    const ux = e.vx / sp, uy = e.vy / sp;
    const px = -uy, py = ux;
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const f = i / 12;
      const w = Math.sin(e.t * 11 - i * 0.9) * 5 * f;
      pts.push([e.x - ux * f * 60 + px * w, e.y - uy * f * 60 + py * w]);
    }
    const trace = () => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#4d7f2e';
    ctx.lineWidth = 9;
    trace();
    ctx.strokeStyle = '#c5e07a';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 6]);
    trace();
    ctx.setLineDash([]);
    ctx.fillStyle = '#5f9e44';
    ctx.beginPath(); ctx.arc(e.x, e.y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(e.x + ux * 3 + px * 3.5, e.y + uy * 3 + py * 3.5, 2, 0, Math.PI * 2); ctx.fill();
    if (Math.sin(e.t * 14) > 0.3) {
      ctx.strokeStyle = '#e63946';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(e.x + ux * 8, e.y + uy * 8);
      ctx.lineTo(e.x + ux * 17, e.y + uy * 17);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBird() {
    const b = game.bird;
    const up = (Math.sin(b.flap) + 1) / 2;
    ctx.save();
    if (b.invuln > 0 && Math.floor(game.time * 16) % 2 === 0) ctx.globalAlpha = 0.35;
    ctx.translate(b.x, b.y);
    ctx.scale(b.facing, 1);
    ctx.rotate(b.tilt);

    ctx.fillStyle = '#9b1d20';
    ctx.beginPath(); ctx.moveTo(-9, -1); ctx.lineTo(-31, -6); ctx.lineTo(-27, 7); ctx.closePath(); ctx.fill();

    ctx.strokeStyle = '#6b4f3a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-2, 9); ctx.lineTo(-4, 16); ctx.moveTo(4, 9); ctx.lineTo(3, 16); ctx.stroke();

    ctx.fillStyle = '#d62828';
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 11, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#a4161a';
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.lineTo(-8, -6 - 16 * up);
    ctx.lineTo(-17, -4 - 8 * up);
    ctx.lineTo(-6, 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#d62828';
    ctx.beginPath(); ctx.arc(12, -7, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(4, -13); ctx.lineTo(1, -25); ctx.lineTo(13, -15); ctx.closePath(); ctx.fill();

    ctx.fillStyle = '#1b1b1b';
    ctx.beginPath(); ctx.ellipse(16, -5, 5, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(12, -9, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(12.5, -9, 1, 0, Math.PI * 2); ctx.fill();

    const open = b.peckT > 0 ? 4 : 0;
    ctx.fillStyle = '#f4a03a';
    ctx.beginPath();
    ctx.moveTo(19, -8);
    ctx.lineTo(28 + open, -4);
    ctx.lineTo(19, -2 + open * 0.3);
    ctx.closePath();
    ctx.fill();

    if (b.peckT > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(30, -4, 14, -0.7, 0.7); ctx.stroke();
    }
    ctx.restore();
  }

  function drawCarried() {
    const g = game;
    const b = g.bird;
    if (!g.carry) return;
    const x = b.x + b.facing * 32;
    const y = b.y + 1;
    if (g.carry === 'twig') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(0.25 * b.facing);
      ctx.strokeStyle = '#7a4e2d';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.stroke();
      ctx.restore();
    } else {
      drawBug({ x, y, vx: b.facing });
    }
  }

  function drawEffects() {
    ctx.textAlign = 'left';
    for (const p of game.particles) {
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.s, p.s);
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 16px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    for (const m of game.texts) {
      ctx.globalAlpha = 1 - m.t / 1.4;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.strokeText(m.text, m.x, m.y);
      ctx.fillStyle = m.color;
      ctx.fillText(m.text, m.x, m.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function drawBanner() {
    const bn = game.banner;
    if (!bn) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, bn.t);
    ctx.font = 'bold 18px Arial, Helvetica, sans-serif';
    const w = ctx.measureText(bn.text).width + 32;
    ctx.fillStyle = 'rgba(20,20,30,0.6)';
    ctx.fillRect(W / 2 - w / 2, 58, w, 36);
    ctx.fillStyle = bn.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bn.text, W / 2, 76);
    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(bgCanvas, 0, 0);
    drawNest();
    drawItems();
    drawTwigsAndBugs();
    drawShadows();
    for (const e of game.enemies) {
      if (e.type === 'eagle') drawEagle(e);
      else drawSnake(e);
    }
    drawBird();
    drawCarried();
    drawEffects();
    drawBanner();
  }

  // ---------- HUD (DOM) ----------
  const hudCache = {};
  function setText(key, el, text) {
    if (hudCache[key] !== text) {
      hudCache[key] = text;
      el.textContent = text;
    }
  }

  function updateHud() {
    const g = game;
    if (!g) return;
    setText('score', ui.score, String(g.score));
    setText('best', ui.best, String(Math.max(best, g.score)));
    setText('lives', ui.lives,
      '\u2665'.repeat(Math.max(0, g.lives)) + '\u2661'.repeat(Math.max(0, MAX_LIVES - g.lives)));
    if (g.phase === 'build') {
      setText('phase', ui.phase, 'Phase 1: Build the nest');
      setText('nest', ui.nest, `Twigs: ${g.sticks}/${BUILD_GOAL}`);
    } else {
      const eggs = g.items.filter((i) => i.type === 'egg').length;
      const chicks = g.items.length - eggs;
      setText('phase', ui.phase, 'Phase 2: Raise the chicks');
      setText('nest', ui.nest, `Eggs: ${eggs} | Chicks: ${chicks} | Fledged: ${g.fledged}`);
    }
    setText('carry', ui.carry, `Carrying: ${g.carry || 'nothing'}`);
  }

  // ---------- Input ----------
  window.addEventListener('keydown', (e) => {
    const dir = KEYDIR[e.code];
    if (dir) {
      keys[dir] = true;
      e.preventDefault();
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat) return;
      if (state === 'playing') pendingPeck = true;
      else startGame();
      return;
    }
    if (e.code === 'Enter' && !e.repeat) {
      if (state === 'menu' || state === 'over') startGame();
      return;
    }
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) togglePause();
  });

  window.addEventListener('keyup', (e) => {
    const dir = KEYDIR[e.code];
    if (dir) keys[dir] = false;
  });

  window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
    pointer.down = false;
    if (state === 'playing') togglePause();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') togglePause();
  });

  function toWorld(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.button === 2) {
      if (state === 'playing') pendingPeck = true;
      return;
    }
    const p = toWorld(e);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointer.down) return;
    const p = toWorld(e);
    pointer.x = p.x;
    pointer.y = p.y;
  });

  const releasePointer = () => { pointer.down = false; };
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  ui.peck.addEventListener('click', () => {
    if (state === 'playing') pendingPeck = true;
  });
  ui.startBtn.addEventListener('click', startGame);
  ui.restartBtn.addEventListener('click', startGame);
  ui.resumeBtn.addEventListener('click', togglePause);

  // ---------- Loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state === 'playing') update(dt);
    if (!game) newGame();
    render();
    updateHud();
    requestAnimationFrame(frame);
  }

  buildScene();
  newGame(); // idle preview behind the start screen
  requestAnimationFrame(frame);
})();
