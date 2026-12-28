import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const scripts = ['waves', 'physics', 'renderer', 'game'];
const sources = await Promise.all(scripts.map(name =>
  fs.readFile(new URL('../dist/games/eclipse-neon/' + name + '.js', import.meta.url), 'utf8')));
const window = {};
vm.runInNewContext(sources.slice(0, 2).join('\n'), { window });
const api = window.EclipseNeon;
const { createWorld, waves, rankFor, step: STEP, cx, cy, radius, coreRadius, maxIntegrity } = api;
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`);
const speed = orb => Math.hypot(orb.vx, orb.vy);

function steps(world, count, input) {
  for (let i = 0; i < count; i++) world.update(STEP, input);
}

function stepUntil(world, condition) {
  for (let i = 0; i < 240 && !condition(); i++) world.update(STEP);
  assert.ok(condition(), 'expected condition within two active seconds');
}

function placeOrb(state, fields = {}) {
  const orb = state.projectiles.find(slot => !slot.active);
  Object.assign(orb, {
    active: true, parryable: false, returned: false, kind: 'hazard', damage: 0,
    x: state.player.x, y: state.player.y, vx: 0, vy: 0, ...fields
  });
  orb.px = orb.x; orb.py = orb.y;
  return orb;
}

function clearOrbs(state) {
  for (const orb of state.projectiles) orb.active = false;
}

function returnOrb(state, damage = waves[state.wave].parryDamage) {
  placeOrb(state, { x: cx + coreRadius + 14, y: cy, vx: -720, returned: true, parryable: true, kind: waves[state.wave].gold ? 'gold' : 'cyan', damage });
}

function queueFinishingParries(state) {
  const count = Math.ceil(state.boss.hp / waves[state.wave].parryDamage);
  for (let i = 0; i < count; i++) returnOrb(state);
}

function breakCore(world) {
  queueFinishingParries(world.state);
  world.update(STEP);
}

function enterWave(world, index) {
  for (let wave = 0; wave < index; wave++) {
    breakCore(world);
    steps(world, 90);
    assert.equal(world.state.wave, wave + 1);
  }
}

test('three configured bosses and all hit-based rank boundaries are exposed by both public names', () => {
  assert.equal(window.FrenchTouchQuiz, api);
  assert.equal(api.createArena, createWorld);
  assert.deepEqual([api.width, api.height, STEP, cx, cy, radius], [960, 540, 1 / 120, 480, 270, 235]);
  assert.deepEqual(Array.from(waves, wave => [wave.name, wave.maxHp]), [
    ['Le Gardien Cinétique', 100], ['La Ruche Cellulaire', 100], ['Le Monolithe Clair-Obscur', 100]
  ]);
  assert.equal(rankFor(0).title, 'Légende de la French Touch !');
  assert.equal(rankFor(1), rankFor(0));
  assert.equal(rankFor(2).title, 'Maître de l’Arène Néon');
  assert.equal(rankFor(4), rankFor(2));
  assert.equal(rankFor(5).title, 'Apprenti du Sabre Clair-Obscur');
  assert.equal(rankFor(99), rankFor(5));
});

test('movement is normalized, the pointer glides without overshoot, and the arena and core contain the player', () => {
  const world = createWorld();
  const { player } = world.state;
  assert.deepEqual([player.x, player.y, player.r], [480, 430, 14]);
  world.update(STEP, { moveX: 1, moveY: -1 });
  near(Math.hypot(player.x - 480, player.y - 430), 280 * STEP);
  const targetX = player.x + 1, targetY = player.y + .5;
  world.update(STEP, { targetX, targetY });
  near(player.x, targetX); near(player.y, targetY);
  steps(world, 50, { moveX: 1, moveY: 1 });
  near(Math.hypot(player.x - cx, player.y - cy), radius - player.r);
  world.restart();
  steps(world, 48, { moveY: -1 });
  near(Math.hypot(player.x - cx, player.y - cy), coreRadius + player.r + 3);
});

test('dash travels at 760 px/s for 0.15 s, has a 0.55 s cooldown, and grants 0.05 s of grace', () => {
  const events = [];
  const world = createWorld({ onEvent: event => events.push(event) });
  const { player } = world.state;
  Object.assign(player, { x: 360, y: 410 });
  world.update(STEP, { moveX: 1, dash: true });
  near(player.x, 360 + 760 * STEP);
  near(player.cooldown, .55);
  assert.equal(events.at(-1), 'dash');
  placeOrb(world.state);
  steps(world, 17);
  near(player.x, 360 + .15 * 760);
  assert.equal(player.dashRemaining, 0);
  assert.equal(world.state.hits, 0);
  near(player.grace, .05 + STEP);
  placeOrb(world.state);
  world.update(STEP, { dash: true });
  assert.equal(world.state.hits, 0, 'the dash grace covers an overlapping hazard');
  assert.equal(events.filter(event => event === 'dash').length, 1);
  near(player.grace, .05);
  steps(world, 5);
  assert.equal(world.state.hits, 0);
  world.update(STEP);
  assert.equal(world.state.hits, 1, 'the same hazard hits once the grace ends');
  steps(world, 41);
  assert.ok(player.cooldown > 0);
  world.update(STEP, { dash: true });
  assert.equal(events.filter(event => event === 'dash').length, 2);
});

test('cyan parries recharge the dash immediately, return at 720 px/s, and deal 14 damage on impact', () => {
  const events = [];
  const world = createWorld({ onEvent: event => events.push(event) });
  const { state } = world;
  for (const [index, expected] of [[0, 100], [1, 300], [2, 600], [3, 900]]) {
    Object.assign(state.player, { x: cx, y: cy + 160, cooldown: 0, dashRemaining: 0 });
    const orb = placeOrb(state, { y: state.player.y - 20, kind: 'cyan', parryable: true, damage: 14 });
    const hp = state.boss.hp;
    world.update(STEP, { moveY: -1, dash: true });
    assert.equal(orb.returned, true);
    assert.equal(state.boss.hp, hp);
    assert.equal(state.player.cooldown, 0);
    near(speed(orb), 720);
    assert.ok(orb.vy < 0);
    assert.equal(state.score, expected);
    assert.equal(state.multiplier, Math.min(3, index + 1));
    Object.assign(state.player, { x: cx, y: cy + 193, dashRemaining: 0 });
    stepUntil(world, () => !orb.active);
    assert.equal(state.boss.hp, hp - 14);
  }
  assert.equal(events.filter(event => event === 'parry').length, 4);
  assert.equal(state.phase, 'play');
  for (let i = 0; i < 3; i++) returnOrb(state);
  world.update(STEP);
  assert.equal(state.boss.hp, 2, 'seven cyan impacts leave 2 HP');
  returnOrb(state);
  world.update(STEP);
  assert.equal(state.phase, 'transition');
});

test('a drone slash destroys the swarmer, awards points and enables another dash as soon as the burst ends', () => {
  const world = createWorld();
  enterWave(world, 1);
  const { state } = world;
  const drone = state.drones[0];
  Object.assign(drone, { active: true, x: cx, y: cy + 148, angle: Math.PI / 2, orbit: 148, speed: 0 });
  world.update(STEP, { dash: true, moveY: -1 });
  assert.equal(drone.active, false);
  assert.equal(state.boss.hp, 90);
  assert.equal(state.score, 50);
  assert.equal(state.player.cooldown, 0);
  steps(world, 18);
  world.update(STEP, { dash: true, moveX: 1 });
  world.update(STEP);
  assert.ok(state.player.dashRemaining > 0);
  near(state.player.dx, 1);
});

test('the repulsor deals 6 direct damage once per 1.4 s and knocks back repeated dashes', () => {
  const world = createWorld();
  const { state } = world;
  const dashAtCore = () => {
    Object.assign(state.player, { x: cx, y: cy + 69, cooldown: 0 });
    world.update(STEP, { dash: true, moveY: -1 });
  };
  dashAtCore();
  assert.equal(state.boss.hp, 94);
  assert.equal(state.player.dashRemaining, 0);
  near(state.player.y - cy, 206);
  near(state.player.grace, .05);
  near(state.boss.repulsor, 1.4);
  const score = state.score;
  dashAtCore();
  assert.equal(state.boss.hp, 94);
  assert.equal(state.score, score);
  assert.equal(state.player.dashRemaining, 0);
  near(state.player.y - cy, 206);
  near(state.boss.repulsor, 1.4 - STEP);
  assert.ok(state.particles.some(spark => spark.life && spark.color === '#ffb16f'));
  returnOrb(state);
  world.update(STEP);
  assert.equal(state.boss.hp, 80, 'the shield does not block a returned orb');
  steps(world, 165);
  assert.ok(state.boss.repulsor > 0);
  dashAtCore();
  assert.equal(state.boss.hp, 74);
  world.restart();
  assert.equal(state.boss.repulsor, 0);
});

test('a hit clears only nearby hostile projectiles and resets the combo without restoring boss health', () => {
  const world = createWorld();
  enterWave(world, 1);
  const { state } = world;
  state.boss.hp = 55; state.score = 650; state.streak = 3; state.multiplier = 3;
  placeOrb(state);
  const close = placeOrb(state, { x: cx + 95 });
  const far = placeOrb(state, { x: cx - 96 });
  const friendly = placeOrb(state, { x: cx + 45, returned: true });
  world.update(STEP);
  assert.deepEqual([state.hits, state.streak, state.multiplier, state.score, state.wave, state.boss.hp], [1, 0, 1, 650, 1, 55]);
  assert.equal(close.active, false);
  assert.equal(far.active, true);
  assert.equal(friendly.active, true);
  near(state.player.hitProtection, .65);
  placeOrb(state);
  steps(world, 77);
  assert.equal(state.hits, 1);
  placeOrb(state);
  world.update(STEP);
  assert.equal(state.hits, 2);
  assert.equal(state.boss.hp, 55);
});

test('the guardian rotates 3:1 hazard volleys every 1.15 s and aims a 300 px/s fan every 2.4 s', () => {
  const world = createWorld();
  const { state } = world;
  const aim = Math.atan2(state.player.y - cy, state.player.x - cx);
  let previousAngle;
  for (const time of [.36, 1.51]) {
    while (state.waveTime + 1e-8 < time) world.update(STEP);
    const shots = state.projectiles.filter(orb => orb.active);
    assert.equal(shots.length, 12);
    assert.equal(shots.filter(orb => orb.kind === 'hazard').length, 9);
    assert.ok(shots.every(orb => speed(orb) >= 240 - 1e-7 && speed(orb) <= 275 + 1e-7));
    const targets = shots.filter(orb => orb.kind === 'cyan' && orb.vx * Math.cos(aim) + orb.vy * Math.sin(aim) > 0);
    assert.ok(targets.length === 1 || targets.length === 2);
    const angle = Math.atan2(shots[0].vy, shots[0].vx);
    if (previousAngle !== undefined) near(angle - previousAngle, .36);
    previousAngle = angle;
    clearOrbs(state);
  }
  while (state.waveTime + STEP < 2.4 - 1e-8) world.update(STEP);
  assert.equal(state.projectiles.some(orb => orb.active), false);
  world.update(STEP);
  const fan = state.projectiles.filter(orb => orb.active);
  assert.deepEqual(Array.from(fan, orb => orb.kind), ['hazard', 'cyan', 'hazard']);
  fan.forEach((orb, i) => {
    near(speed(orb), 300);
    near(Math.atan2(orb.vy, orb.vx), aim + (i - 1) * .29);
  });
});

test('the hive sends opposing streams every 0.95 s and its six drones track the player’s orbit', () => {
  const world = createWorld();
  enterWave(world, 1);
  const { state } = world;
  steps(world, 44);
  const first = state.projectiles.filter(orb => orb.active).map(orb => Math.atan2(orb.vy, orb.vx));
  assert.equal(first.length, 10);
  clearOrbs(state);
  steps(world, 114);
  const shots = state.projectiles.filter(orb => orb.active);
  assert.equal(shots.length, 10);
  assert.ok(shots.some(orb => orb.kind === 'cyan') && shots.some(orb => orb.kind === 'hazard'));
  assert.ok(shots.every(orb => speed(orb) >= 265 - 1e-7 && speed(orb) <= 300 + 1e-7));
  near(Math.atan2(shots[2].vy, shots[2].vx) - first[2], .37);
  near(Math.atan2(shots[7].vy, shots[7].vx) - first[7], -.37);
  assert.equal(state.drones.filter(drone => drone.active).length, 6);
  const drone = state.drones[0], orbit = drone.orbit, angle = drone.angle;
  state.player.y = cy + 80;
  steps(world, 36);
  assert.ok(drone.orbit < orbit);
  assert.notEqual(drone.angle, angle + drone.speed * 36 * STEP);
  steps(world, 360);
  assert.equal(state.drones.filter(drone => drone.active).length, 6);
});

test('the monolith launches fast gold scatter and four guard drones, with 18 damage per gold impact', () => {
  const world = createWorld();
  enterWave(world, 2);
  const { state } = world;
  steps(world, 44);
  const shots = state.projectiles.filter(orb => orb.active);
  assert.equal(shots.length, 9);
  assert.ok(shots.every(orb => speed(orb) >= 285 - 1e-7 && speed(orb) <= 325 + 1e-7));
  const gold = shots.find(orb => orb.kind === 'gold');
  assert.ok(gold.parryable);
  assert.equal(gold.damage, 18);
  clearOrbs(state);
  Object.assign(gold, { active: true, x: cx + 15, y: cy + 160, vx: 0, vy: 0 });
  world.update(STEP, { dash: true, moveX: 1 });
  assert.equal(gold.returned, true);
  stepUntil(world, () => !gold.active);
  assert.equal(state.boss.hp, 82);
  stepUntil(world, () => state.drones.some(drone => drone.active));
  assert.equal(state.drones.filter(drone => drone.active).length, 4);
});

test('both monolith beams give a 0.60 s warning and sweep for 1.1 s without spawning scatter', () => {
  for (const direction of [-1, 1]) {
    const world = createWorld();
    enterWave(world, 2);
    const { state } = world, { beam, player } = state;
    stepUntil(world, () => beam.mode === 'warning');
    clearOrbs(state);
    for (const drone of state.drones) drone.active = false;
    const angle = beam.angle, hits = state.hits;
    Object.assign(player, { x: cx + beam.dx * 160 * direction, y: cy + beam.dy * 160 * direction, hitProtection: 0 });
    steps(world, 71);
    assert.equal(beam.mode, 'warning');
    assert.equal(beam.angle, angle);
    assert.equal(state.hits, hits);
    world.update(STEP);
    assert.equal(beam.mode, 'active');
    assert.notEqual(beam.angle, angle);
    assert.equal(state.hits, hits + 1);
    steps(world, 131);
    assert.equal(beam.mode, 'active');
    assert.equal(state.projectiles.some(orb => orb.active), false);
    world.update(STEP);
    assert.equal(beam.mode, 'off');
  }
});

test('the Guardian and Hive telegraph a single ray and twin rays respectively before dealing damage', () => {
  for (const wave of [0, 1]) {
    for (const side of [-1, 1]) {
      const world = createWorld();
      enterWave(world, wave);
      const { state } = world, { beam, player } = state;
      steps(world, Math.round(waves[wave].beamDelay / STEP));
      assert.equal(beam.mode, 'warning');
      clearOrbs(state);
      for (const drone of state.drones) drone.active = false;
      const integrity = player.integrity;
      player.x = cx + beam.dx * 160 * side;
      player.y = cy + beam.dy * 160 * side;
      player.hitProtection = 0;
      steps(world, 71);
      assert.equal(player.integrity, integrity);
      world.update(STEP);
      assert.equal(beam.mode, 'active');
      assert.equal(player.integrity, integrity - Number(side === 1 || wave === 1));
    }
  }
});

test('monolith overdrive starts below 50 HP and raises the volley rate and beam rotation by 20%', () => {
  const patterns = [50, 49].map(hp => {
    const world = createWorld();
    enterWave(world, 2);
    const { state } = world;
    returnOrb(state, 100 - hp);
    world.update(STEP);
    assert.equal(state.boss.hp, hp);
    assert.equal(state.boss.overdrive, hp < 50);
    const hasShots = () => state.projectiles.some(orb => orb.active);
    stepUntil(world, hasShots);
    const first = state.waveTime;
    clearOrbs(state);
    stepUntil(world, hasShots);
    const period = state.waveTime - first;
    stepUntil(world, () => state.beam.mode === 'active');
    const angle = state.beam.angle;
    world.update(STEP);
    const rotation = Math.abs(state.beam.angle - angle);
    world.restart();
    assert.equal(state.boss.overdrive, false);
    return { period, rotation };
  });
  near(patterns[0].period, .82 - .82 % STEP);
  assert.ok(Math.abs(patterns[1].period - patterns[0].period / 1.2) < STEP);
  near(patterns[1].rotation / patterns[0].rotation, 1.2);
});

test('ordinary movement and parry inputs can clear all three waves despite hits, and victory freezes time', () => {
  const events = [];
  const world = createWorld({ onEvent: event => events.push(event) });
  const { state } = world;
  for (let i = 0; i < 120 * 90 && state.phase !== 'victory'; i++) {
    const { player } = state;
    let target, nearest = Infinity;
    for (const orb of state.projectiles) {
      if (!orb.active || !orb.parryable || orb.returned || Math.hypot(orb.x - cx, orb.y - cy) > 210) continue;
      const distance = Math.hypot(orb.x - player.x, orb.y - player.y);
      if (distance >= nearest) continue;
      target = orb; nearest = distance;
    }
    const angle = Math.atan2(player.y - cy, player.x - cx) + .25;
    world.update(STEP, {
      targetX: target ? target.x + target.vx * .065 : cx + Math.cos(angle) * 174,
      targetY: target ? target.y + target.vy * .065 : cy + Math.sin(angle) * 174,
      dash: nearest < 96 && !player.cooldown && !player.dashRemaining
    });
  }
  assert.equal(state.phase, 'victory');
  assert.equal(state.wave, 2);
  assert.equal(state.boss.hp, 0);
  assert.equal(state.rank, rankFor(state.hits));
  assert.ok(state.hits > 0);
  assert.ok(events.filter(event => event === 'parry').length >= 15);
  assert.equal(events.filter(event => event === 'wave-clear').length, 2);
  assert.equal(events.at(-1), 'victory');
  const elapsed = state.elapsed;
  steps(world, 600);
  assert.equal(state.elapsed, elapsed);
  world.restart();
  assert.deepEqual([state.wave, state.score, state.hits, state.elapsed, state.multiplier, state.boss.hp, state.rank],
    [0, 0, 0, 0, 1, 100, null]);
  assert.equal(state.phase, 'play');
  assert.equal(state.projectiles.some(orb => orb.active), false);
  assert.equal(state.particles.some(p => p.life), false);
});

test('each wave defeats a stationary player at the spawn or the rim and then freezes', () => {
  for (const wave of [0, 1, 2]) {
    for (const atRim of [false, true]) {
      const events = [];
      const world = createWorld({ onEvent: event => events.push(event) });
      enterWave(world, wave);
      const { state } = world;
      if (atRim) {
        const offset = Math.SQRT1_2 * (radius - state.player.r);
        state.player.x = cx - offset;
        state.player.y = cy - offset;
      }
      steps(world, 120 * 25);
      assert.equal(state.wave, wave);
      assert.equal(state.phase, 'defeat');
      assert.equal(state.player.integrity, 0);
      assert.equal(state.hits, maxIntegrity);
      assert.equal(events.at(-1), 'defeat');
      assert.equal(state.beam.mode, 'off');
      assert.equal(state.projectiles.some(orb => orb.active), false);
      assert.equal(state.drones.some(drone => drone.active), false);
      const elapsed = state.elapsed;
      world.update(STEP, { moveX: 1, dash: true });
      assert.equal(state.elapsed, elapsed);
    }
  }
});

test('integrity refills on wave advance while hits remain cumulative', () => {
  const world = createWorld(), { state } = world;
  placeOrb(state);
  world.update(STEP);
  assert.equal(state.player.integrity, maxIntegrity - 1);
  enterWave(world, 1);
  assert.equal(state.player.integrity, maxIntegrity);
  assert.equal(state.hits, 1);
});

test('simulation pools remain fixed during sustained combat and restart', () => {
  const world = createWorld({ reducedMotion: true });
  const { state } = world;
  const pools = [state.projectiles, state.drones, state.particles];
  const originals = pools.map(pool => pool.slice());
  for (let i = 0; i < 12; i++) {
    enterWave(world, 1);
    steps(world, 120 * 25, { moveX: 1, moveY: -1 });
    assert.equal(state.wave, 1, 'the arena never advances from passive time or player damage');
    assert.ok(state.hits > 0);
    world.restart();
  }
  pools.forEach((pool, i) => {
    assert.equal(pool.length, [64, 12, 128][i]);
    pool.forEach((slot, j) => assert.equal(slot, originals[i][j]));
  });
  assert.equal(state.player.trailCount, 0);
});

class Events {
  listeners = new Map();
  addEventListener(name, fn) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(fn);
  }
  removeEventListener(name, fn) { this.listeners.get(name)?.delete(fn); }
  fire(type, detail = {}) {
    const event = { type, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...detail };
    for (const fn of [...this.listeners.get(type) || []]) fn(event);
    return event;
  }
}

function fixture({ reduced = false } = {}) {
  const window = new Events(), document = new Events(), media = new Events();
  const frames = new Map(), nodes = new Map(), intersections = [], sizes = [];
  const stats = { sounds: [], reads: 0, confettiPieces: 0, syncs: 0 };
  let id = 0;
  const noop = () => {};
  const ctx = {
    beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, stroke: noop, fill: noop, arc: noop, ellipse: noop,
    fillRect: noop, strokeRect: noop, fillText: noop, save: noop, restore: noop, translate: noop, rotate: noop,
    clearRect: noop, setTransform: noop, setLineDash: noop, drawImage: noop,
    createRadialGradient: () => ({ addColorStop: noop })
  };
  class Element extends Events {
    dataset = {}; hidden = false; textContent = ''; width = 960; height = 540;
    captures = new Set();
    box = { x: 50, left: 50, right: 530, top: 100, bottom: 370, width: 480, height: 270 };
    getContext() { return ctx; }
    getBoundingClientRect() { stats.reads++; return this.box; }
    scrollIntoView() { this.box = { ...this.box, top: 100, bottom: 100 + this.box.height }; }
    focus() {
      const previous = document.activeElement;
      document.activeElement = this;
      if (previous !== this) previous?.fire('blur');
    }
    blur() {
      if (document.activeElement === this) { document.activeElement = document.body; this.fire('blur'); }
    }
    setPointerCapture(id) { this.captures.add(id); }
    hasPointerCapture(id) { return this.captures.has(id); }
    releasePointerCapture(id) { this.captures.delete(id); }
  }
  const root = new Element();
  const find = selector => {
    if (!nodes.has(selector)) nodes.set(selector, new Element());
    return nodes.get(selector);
  };
  root.querySelector = find;
  const canvas = find('.qa-canvas'), celebration = find('.qa-confetti');
  celebration.getContext = () => ({ ...ctx, fillRect() { stats.confettiPieces++; } });
  document.querySelector = selector => selector === '#quiz-arcade-game' ? root : null;
  document.createElement = () => new Element();
  document.documentElement = { classList: { contains: () => false } };
  document.activeElement = document.body = new Element();
  document.hidden = false; media.matches = reduced;
  const observer = list => class {
    constructor(fn) { this.callback = fn; list.push(this); }
    observe(node) { this.node = node; }
    disconnect() { this.disconnected = true; }
  };
  Object.assign(window, {
    innerWidth: 960, innerHeight: 820, devicePixelRatio: 2,
    scrollBy({ top }) { canvas.box = { ...canvas.box, top: canvas.box.top - top, bottom: canvas.box.bottom - top }; },
    requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(key) { frames.delete(key); },
    matchMedia: () => media,
    IntersectionObserver: observer(intersections), ResizeObserver: observer(sizes),
    LartSound: { play: effect => stats.sounds.push(effect), sync() { stats.syncs++; } }
  });
  vm.runInNewContext(sources.join('\n'), { window, document });
  return {
    window, document, root, canvas, celebration, media, game: window.EclipseNeon.game,
    find, nodes, frames, stats, intersections, sizes,
    start: () => find('[data-qa-start]').fire('click'),
    frame(timestamp) {
      const batch = [...frames.values()];
      frames.clear();
      batch.forEach(fn => fn(timestamp));
    },
    intersect(visible) { intersections[0].callback([{ isIntersecting: visible, intersectionRatio: Number(visible) }]); }
  };
}

test('idle draws once, and only focused play captures navigation and dash keys', () => {
  const f = fixture();
  assert.equal(f.stats.syncs, 1);
  assert.equal(f.game.paints, 1);
  assert.equal(f.frames.size, 0);
  assert.equal(f.root.dataset.state, 'idle');
  assert.equal(f.root.dataset.phase, 'idle');
  f.canvas.focus();
  const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
  for (const code of keys) assert.equal(f.canvas.fire('keydown', { code }).defaultPrevented, false);
  f.start(); f.start();
  assert.equal(f.frames.size, 1);
  assert.equal(f.document.activeElement, f.canvas);
  assert.deepEqual([f.root.dataset.state, f.root.dataset.phase, f.root.dataset.paused], ['playing', 'question', 'false']);
  for (const code of keys) assert.equal(f.canvas.fire('keydown', { code }).defaultPrevented, true);
  assert.equal(f.canvas.fire('keydown', { code: 'ArrowLeft', altKey: true }).defaultPrevented, false);
  f.frame(0); f.frame(1000 / 60);
  assert.ok(f.stats.sounds.includes('jump'));
  assert.equal(f.canvas.fire('keydown', { code: 'Escape' }).defaultPrevented, true);
  assert.equal(f.document.activeElement, f.find('[data-qa-start]'));
  assert.deepEqual([f.root.dataset.state, f.root.dataset.paused], ['paused', 'true']);
  assert.equal(f.find('[data-qa-start]').textContent, 'Reprendre');
  assert.equal(f.frames.size, 0);
  assert.equal(f.canvas.fire('keydown', { code: 'Space' }).defaultPrevented, false);
});

test('blur, offscreen, background, dialogs and page caching stop active frames without auto-resume', () => {
  for (const interrupt of [
    f => f.canvas.blur(), f => f.window.fire('blur'), f => f.intersect(false),
    f => { f.document.hidden = true; f.document.fire('visibilitychange'); },
    f => f.window.fire('pagehide', { persisted: true }), f => f.window.fire('lart-dialog-change'),
    f => f.find('[data-qa-pause]').fire('click')
  ]) {
    const f = fixture();
    f.start();
    f.canvas.fire('keydown', { code: 'ArrowLeft' });
    f.frame(0); f.frame(1000 / 60);
    const elapsed = f.game.state.elapsed, x = f.game.state.player.x;
    interrupt(f);
    assert.equal(f.frames.size, 0);
    assert.equal(f.game.running, false);
    assert.equal(f.root.dataset.state, 'paused');
    assert.notEqual(f.document.activeElement, f.canvas);
    f.document.hidden = false; f.document.fire('visibilitychange'); f.window.fire('focus'); f.intersect(true);
    f.frame(15000);
    assert.equal(f.frames.size, 0);
    assert.equal(f.game.state.elapsed, elapsed);
    f.start(); f.frame(20000); f.frame(20000 + 1000 / 60);
    assert.equal(f.game.state.player.x, x, 'held movement is cleared');
    near(f.game.state.elapsed, elapsed + 2 * STEP);
    f.game.destroy();
  }
});

test('mouse storms coalesce bounds, click dashes, and a second touch can dash while the canvas owns focus', () => {
  const f = fixture();
  f.start(); f.frame(0);
  const reads = f.stats.reads;
  for (let i = 0; i < 250; i++) {
    f.window.fire('scroll');
    f.canvas.fire('pointermove', { pointerType: 'mouse', clientX: 350, clientY: 315 });
  }
  assert.equal(f.stats.reads, reads);
  f.frame(1000 / 60);
  assert.equal(f.stats.reads, reads + 1);
  assert.ok(f.game.state.player.x > cx);
  f.canvas.fire('pointerdown', { button: 0, pointerType: 'mouse', clientX: 350, clientY: 315 });
  f.frame(2000 / 60);
  assert.ok(f.game.state.player.dashRemaining);
  f.game.restart();
  f.start(); f.frame(0);
  const touch = { button: 0, pointerType: 'touch', pointerId: 8, clientX: 230, clientY: 280 };
  f.canvas.fire('pointerdown', touch);
  f.canvas.fire('pointermove', { ...touch, clientX: 210 });
  assert.ok(f.canvas.hasPointerCapture(8));
  f.frame(1000 / 60);
  assert.ok(f.game.state.player.x < cx);
  const dash = f.find('[data-qa-dash]');
  assert.equal(dash.fire('pointerdown', { ...touch, pointerId: 9 }).defaultPrevented, true);
  dash.fire('pointerup', { ...touch, pointerId: 9 });
  f.frame(2000 / 60);
  assert.ok(f.game.state.player.dashRemaining);
  assert.equal(f.document.activeElement, f.canvas);
  f.game.destroy();
  assert.equal(f.canvas.captures.size, 0);
});

test('simulation and attacks agree at all 60–360 Hz display cadences', () => {
  let expected;
  for (const hz of [60, 75, 90, 120, 144, 165, 180, 200, 240, 360]) {
    const f = fixture();
    f.start();
    f.canvas.fire('keydown', { code: 'ArrowLeft' });
    f.canvas.fire('keydown', { code: 'ShiftLeft' });
    f.frame(0);
    for (let i = 1; i <= hz * 3; i++) f.frame(i * 1000 / hz);
    const s = f.game.state;
    assert.equal(s.elapsed, 3);
    const actual = [s.player.x, s.player.y, s.hits, s.score, Array.from(s.projectiles.filter(orb => orb.active), orb => orb.x)];
    if (expected) assert.deepEqual(actual, expected);
    expected = actual;
    f.game.destroy();
  }
});

function win(f) {
  f.start(); f.frame(0);
  let t = 0;
  for (let i = 0; i < 3; i++) {
    queueFinishingParries(f.game.state);
    f.frame(++t * 1000 / 120);
    if (i < 2) for (let j = 0; j < 90; j++) f.frame(++t * 1000 / 120);
  }
  return t * 1000 / 120;
}

test('defeat stops the gameplay frame, focuses Replay and resets the HUD on replay', () => {
  const f = fixture();
  f.start();
  for (let i = 0; i <= 120 * 25 && f.game.running; i++) f.frame(i * 1000 / 120);
  assert.deepEqual([f.root.dataset.state, f.root.dataset.phase], ['defeat', 'finished']);
  assert.equal(f.game.running, false);
  assert.equal(f.frames.size, 0);
  assert.equal(f.stats.confettiPieces, 0);
  assert.equal(f.find('[data-qa-integrity]').textContent, '0/' + maxIntegrity);
  assert.equal(f.find('[data-qa-integrity]').dataset.low, 'true');
  assert.equal(f.find('[data-qa-heading]').textContent, 'Défaite.');
  assert.equal(f.document.activeElement, f.find('[data-qa-start]'));
  f.start();
  assert.equal(f.game.state.elapsed, 0);
  assert.equal(f.game.state.hits, 0);
  assert.equal(f.find('[data-qa-integrity]').textContent, maxIntegrity + '/' + maxIntegrity);
  assert.equal(f.find('[data-qa-integrity]').dataset.low, 'false');
  assert.equal(f.frames.size, 1);
  f.game.destroy();
});

test('victory hands its only frame to finite confetti, reduced motion paints one still, and replay resets', () => {
  for (const reduced of [false, true]) {
    const f = fixture({ reduced });
    const time = win(f), elapsed = f.game.state.elapsed, paints = f.game.paints;
    assert.equal(f.game.running, false);
    assert.deepEqual([f.root.dataset.state, f.root.dataset.phase], ['victory', 'finished']);
    assert.equal(f.find('[data-qa-heading]').textContent, rankFor(0).title);
    assert.equal(f.find('[data-qa-rank-en]').textContent, rankFor(0).en);
    assert.equal(f.stats.sounds.filter(sound => sound === 'win').length, 3);
    assert.equal(f.frames.size, reduced ? 0 : 1);
    assert.ok(f.stats.confettiPieces > 0);
    const pieces = f.stats.confettiPieces;
    f.frame(time + 16);
    f.frame(time + 1000);
    f.frame(time + 3700);
    assert.equal(f.frames.size, 0);
    assert.equal(f.game.paints, paints);
    assert.equal(f.game.state.elapsed, elapsed);
    if (reduced) assert.equal(f.stats.confettiPieces, pieces);
    f.start();
    assert.equal(f.game.state.wave, 0);
    assert.equal(f.game.state.elapsed, 0);
    assert.equal(f.frames.size, 1);
    f.game.destroy();
  }
});

test('leaving a celebration cancels it, and destroy removes observers and every game listener', () => {
  const f = fixture();
  win(f);
  assert.equal(f.frames.size, 1);
  f.intersect(false);
  assert.equal(f.frames.size, 0);
  f.intersect(true); f.frame(5000);
  assert.equal(f.frames.size, 0);
  f.window.fire('pagehide', { persisted: false });
  assert.ok([...f.intersections, ...f.sizes].every(observer => observer.disconnected));
  for (const node of [f.window, f.document, f.media, ...f.nodes.values()]) {
    assert.ok([...node.listeners.values()].every(listeners => listeners.size === 0));
  }
  f.game.start(); assert.equal(f.frames.size, 0);
});
