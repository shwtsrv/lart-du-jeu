import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const physicsSource = await fs.readFile(new URL('../dist/games/casse-briques-1984/physics.js', import.meta.url), 'utf8');
const effectSource = await fs.readFile(new URL('../dist/games/casse-briques-1984/effects.js', import.meta.url), 'utf8');
const rendererSource = await fs.readFile(new URL('../dist/games/casse-briques-1984/renderer.js', import.meta.url), 'utf8');
const gameSource = await fs.readFile(new URL('../dist/games/casse-briques-1984/game.js', import.meta.url), 'utf8');
const soundSource = await fs.readFile(new URL('../dist/games/sound-engine.js', import.meta.url), 'utf8');

const STEP = 1 / 120;
const near = (actual, expected, epsilon = 1e-8) => assert.ok(Math.abs(actual - expected) < epsilon, `${actual} ≠ ${expected}`);

function model(options) {
  const window = {};
  vm.runInNewContext([physicsSource, effectSource].join('\n'), { window });
  const arcade = window.LartVeraCruz;
  assert.equal(arcade, window.CasseBriques1984);
  return { arcade, ...arcade.createWorld(options) };
}

function hit(world, brick, velocity = 450) {
  while (world.state.hitstopTicks) world.update(STEP);
  if (!world.state.launched) world.update(STEP, { launch: true });
  const ball = world.state.balls[0];
  Object.assign(ball, { x: brick.x + brick.w / 2, y: brick.y - ball.r - 1, vx: 0, vy: velocity });
  world.update(STEP);
  return ball;
}

function clearStage(world) {
  for (const brick of world.state.bricks) {
    if (brick.indestructible) continue;
    for (let attempt = 0; attempt < 2 && brick.hp > 0; attempt++) hit(world, brick);
    assert.equal(brick.hp, 0);
  }
  while (world.state.hitstopTicks || world.state.stageClearTicks) world.update(STEP);
}

function catchPower(world, type, capsule = world.state.capsules.find(item => !item.active)) {
  while (world.state.hitstopTicks) world.update(STEP);
  Object.assign(capsule, { active: true, type, x: world.state.paddle.x, y: world.state.paddle.y - 9.5, age: 0 });
  world.update(STEP);
  assert.equal(capsule.active, false);
}

test('three original mosaics have the specified speeds, scale, power bricks and silver deflectors', () => {
  const { arcade } = model();
  assert.deepEqual([arcade.width, arcade.height, arcade.step], [960, 540, STEP]);
  const counts = [30, 36, 42];
  const drops = [3, 4, 4];
  arcade.levels.forEach((stage, index) => {
    assert.equal(stage.speed, 390 + index * 30);
    assert.equal(stage.bricks.filter(brick => !brick.indestructible).length, counts[index]);
    assert.equal(stage.bricks.filter(brick => brick.powerup).length, drops[index]);
    assert.equal(stage.bricks.filter(brick => brick.indestructible).length, index === 2 ? 2 : 0);
    assert.ok(stage.bricks.every(brick => brick.w === 56 && brick.h === 22));
  });
});

test('paddle accelerates, coasts and tracks pointer targets while carrying the docked ball', () => {
  const world = model();
  const { paddle, balls: [ball] } = world.state;
  assert.deepEqual([paddle.x, paddle.y, paddle.w, paddle.h, ball.r], [480, 496, 124, 14, 7]);
  world.update(STEP, { direction: -1 });
  assert.ok(paddle.vx < 0 && paddle.vx > -620);
  assert.equal(ball.x, paddle.x);
  assert.equal(ball.vy, 0);
  for (let i = 0; i < 12; i++) world.update(STEP, { direction: -1 });
  near(paddle.vx, -620);
  world.update(STEP);
  assert.ok(paddle.vx < 0 && paddle.vx > -620);
  for (const [targetX, expected] of [[620, 620], [-20, 90], [1000, 870]]) {
    for (let i = 0; i < 160; i++) world.update(STEP, { targetX });
    near(paddle.x, expected, .01);
    near(ball.x, paddle.x);
  }
  assert.equal(ball.y, paddle.y - 8);
});

test('launch uses stage speed; centre and edge paddle bounces stay in the 25°–155° arc', () => {
  const events = [];
  const world = model({ onEvent: event => events.push(event) });
  const { state } = world;
  const ball = state.balls[0];
  world.update(STEP, { launch: true });
  assert.equal(state.launched, true);
  assert.ok(ball.vx > 0 && ball.vy < 0);
  near(Math.hypot(ball.vx, ball.vy), 390);
  assert.deepEqual(events, ['launch']);

  for (const [offset, expected] of [[-62, 155], [0, 90], [62, 25]]) {
    Object.assign(ball, { x: state.paddle.x + offset, y: state.paddle.y - ball.r - 1, vx: 0, vy: 390 });
    world.update(STEP);
    const angle = Math.atan2(-ball.vy, ball.vx) * 180 / Math.PI;
    near(Math.hypot(ball.vx, ball.vy), 390);
    assert.ok(angle >= 25 - 1e-8 && angle <= 155 + 1e-8);
    if (!offset) assert.ok(Math.abs(angle - expected) < 6);
    else near(angle, expected);
  }
  assert.deepEqual(events.slice(1), ['paddle', 'paddle', 'paddle']);
});

test('a moving paddle transfers spin, curving the ball at the same speed on either side', () => {
  function returnBall(direction, reducedMotion = false) {
    const world = model({ reducedMotion });
    world.update(STEP, { launch: true });
    for (let i = 0; i < 12; i++) world.update(STEP, { direction });
    const { paddle, balls: [ball] } = world.state;
    const t = 1 / 390;
    Object.assign(ball, { x: paddle.x + direction * 620 * t, y: paddle.y - ball.r - 1, vx: 0, vy: 390 });
    world.update(STEP, { direction });
    const initialVX = ball.vx, initialSpin = ball.spin;
    for (let i = 0; i < 36; i++) world.update(STEP);
    near(Math.hypot(ball.vx, ball.vy), 390);
    return { initialVX, initialSpin, vx: ball.vx, vy: ball.vy, spin: ball.spin, x: ball.x };
  }
  const right = returnBall(1), left = returnBall(-1), still = returnBall(0);
  assert.ok(right.initialSpin > 0 && right.spin > 0 && right.spin < right.initialSpin);
  assert.ok(left.initialSpin < 0 && left.spin < 0 && left.spin > left.initialSpin);
  assert.ok(right.vx > right.initialVX && left.vx < left.initialVX);
  assert.ok(right.x > still.x && left.x < still.x);
  near(still.initialVX, still.vx);
  assert.equal(still.spin, 0);
  assert.deepEqual(returnBall(1, true), right);
});

test('the moving paddle catches an early impact at its swept rounded edge', () => {
  const events = [], world = model({ onEvent: event => events.push(event) });
  world.update(STEP, { launch: true });
  const { paddle, balls: [ball] } = world.state;
  paddle.vx = 1100;
  Object.assign(ball, { x: paddle.x - paddle.w / 2, y: paddle.y - ball.r - .1, vx: 0, vy: 390 });
  world.update(STEP, { targetX: paddle.x + 180 });
  assert.ok(ball.vy < 0);
  assert.ok(paddle.spring > 0 && ball.impact > 0);
  assert.equal(events.filter(event => event === 'paddle').length, 1);
});

test('a ball clears the empty part of an expanded corner and reflects off the true rounded contact', () => {
  const world = model();
  world.update(STEP, { launch: true });
  const { balls: [ball], bricks: [brick] } = world.state;
  Object.assign(ball, { x: brick.x - 10, y: brick.y - 3, vx: 390, vy: 0 });
  world.update(STEP);
  assert.equal(brick.hp, 1, 'the square around the brick corner is empty');
  near(ball.vx, 390);
  world.update(STEP);
  assert.equal(brick.hp, 0);
  near(ball.vx, 390 * (1 - 80 / 49));
  near(ball.vy, -390 * 6 * Math.sqrt(40) / 49);
});

test('shallow wall and brick side ricochets regain at least 145 px/s of vertical motion', () => {
  const world = model();
  world.update(STEP, { launch: true });
  const ball = world.state.balls[0];
  Object.assign(ball, { x: 36, y: 370, vx: -390, vy: -5 });
  world.update(STEP);
  assert.ok(ball.vx > 0 && ball.vy <= -145 && ball.x > 35);

  const brick = world.state.bricks[0];
  Object.assign(ball, { x: brick.x - ball.r - 1, y: brick.y + 10, vx: 390, vy: 5 });
  world.update(STEP);
  assert.equal(brick.hp, 0);
  assert.ok(ball.vx < 0 && ball.vy >= 145);
  near(Math.hypot(ball.vx, ball.vy), 390);
});

test('amber armor chips, freezes two ticks, then awards multiplied points on the second hit', () => {
  const events = [];
  const world = model({ onEvent: event => events.push(event) });
  const state = world.state;
  const gold = state.bricks.find(brick => brick.type === 'gold');
  const ball = hit(world, gold);
  assert.deepEqual([gold.hp, state.score, state.combo, state.multiplier], [1, 0, 1, 1]);
  assert.equal(events.at(-1), 'chip');
  assert.equal(state.hitstopTicks, 2);
  assert.equal(state.particles.filter(p => p.shard && p.life > 0).length, 4);
  const x = ball.x, y = ball.y, paddleX = state.paddle.x;
  world.update(STEP, { direction: 1 }); world.update(STEP, { direction: 1 });
  assert.deepEqual([ball.x, ball.y, state.paddle.x], [x, y, paddleX]);
  assert.equal(state.hitstopTicks, 0);
  assert.notEqual(state.fx.camera.y, 0);
  hit(world, gold);
  assert.deepEqual([gold.hp, state.score, state.combo, state.multiplier], [0, 50, 2, 2]);
  assert.equal(gold.flash, world.arcade.brickFadeTicks);
  assert.equal(events.at(-1), 'armorBreak');
  assert.ok(state.fx.popups.some(label => label.life > 0 && label.text === '+50 ×2!'));
  assert.ok(state.bricks.some(brick => brick.joltVX || brick.joltVY));
});

test('Overdrive at ×6 doubles damage, pierces weakened bricks and ends on the last miss', () => {
  const events = [], world = model({ onEvent: event => events.push(event) });
  const { state } = world;
  const cyan = state.bricks.filter(brick => brick.type === 'cyan');
  for (const brick of cyan.slice(0, 6)) hit(world, brick);
  assert.deepEqual([state.combo, state.multiplier, state.heat, state.overdrive], [6, 6, 1, true]);
  assert.equal(events.filter(event => event === 'overdrive').length, 1);
  assert.ok(state.fx.popups.some(label => label.life > 0 && label.text === 'OVERDRIVE!'));
  assert.equal(state.fx.scan.color, 'gold');
  assert.ok(state.fx.scan.life > 0);
  const armor = state.bricks.find(brick => brick.type === 'gold');
  hit(world, armor);
  assert.equal(armor.hp, 0);
  const ball = hit(world, cyan[6]);
  assert.ok(ball.vy > 0);
  near(Math.hypot(ball.vx, ball.vy), 450);
  hit(world, cyan[7]);
  assert.equal(state.multiplier, 8);
  while (state.hitstopTicks) world.update(STEP);
  Object.assign(ball, { y: 539, vy: 400 });
  world.update(STEP);
  assert.deepEqual([state.combo, state.multiplier, state.heat, state.overdrive], [0, 1, 0, false]);
  assert.equal(state.launched, false);
});

test('silver deflectors preserve score, durability and combo even in Overdrive', () => {
  const events = [], world = model({ onEvent: event => events.push(event) });
  const { state } = world;
  clearStage(world);
  clearStage(world);
  const bumper = state.bricks.find(brick => brick.indestructible);
  const before = [state.score, state.remaining, state.combo];
  const ball = hit(world, bumper);
  assert.ok(ball.vy < 0 && bumper.flash > 0);
  assert.equal(bumper.hp, 1);
  assert.deepEqual([state.score, state.remaining, state.combo], before);
  assert.equal(events.at(-1), 'deflect');
});

test('emerald cores damage adjacent bricks, drop the matching capsule and award 50 on catch', () => {
  for (const type of ['wide', 'multi', 'slow']) {
    const events = [];
    const world = model({ onEvent: (event, _state, detail) => events.push([event, detail]) });
    const { state } = world;
    const emerald = state.bricks.find(brick => brick.powerup === type);
    const ball = hit(world, emerald);
    const capsule = state.capsules.find(item => item.active);
    assert.equal(capsule.type, type);
    assert.equal(capsule.x, emerald.x + emerald.w / 2);
    assert.equal(capsule.vy, 135);
    assert.ok(state.score > 30);
    assert.ok(events.some(([name]) => name === 'chain'));
    assert.ok(state.fx.waves.some(wave => wave.life > 0 && wave.color === 'emerald'));
    assert.equal(state.hitstopTicks, 3);
    const points = state.score;
    Object.assign(ball, { x: 480, y: 410 });
    catchPower(world, type, capsule);
    assert.equal(state.score, points + 50);
    assert.deepEqual(events.at(-1), ['catch', type]);
  }
});

test('Large and Aimant expire after exactly 12 and 10 active seconds, and Aimant doubles brick points', () => {
  const wide = model();
  catchPower(wide, 'wide');
  assert.equal(wide.state.paddle.w, 176);
  for (let i = 1; i < 12 * 120; i++) wide.update(STEP, { targetX: 1000 });
  near(wide.state.paddle.x, 932 - 88, .01);
  assert.equal(wide.state.paddle.w, 176);
  wide.update(STEP);
  assert.equal(wide.state.paddle.w, 124);

  const slow = model();
  slow.update(STEP, { launch: true });
  catchPower(slow, 'slow');
  const ball = slow.state.balls[0];
  near(Math.hypot(ball.vx, ball.vy), 390 * .8);
  hit(slow, slow.state.bricks.find(brick => brick.type === 'cyan'));
  assert.equal(slow.state.score, 50 + 10 * 2);
  for (let i = 2; i < 10 * 120; i++) slow.update(STEP);
  assert.equal(slow.state.slowTicks, 1);
  slow.update(STEP);
  assert.equal(slow.state.slowTicks, 0);
  slow.update(STEP, { launch: true });
  near(Math.hypot(ball.vx, ball.vy), 390);
});

test('Multi diverges upwards, caps at three and counts only the last falling ball as a miss', () => {
  const events = [];
  const world = model({ onEvent: event => events.push(event) });
  const { state } = world;
  const brick = state.bricks[0];
  hit(world, brick);
  const a = state.balls[0];
  catchPower(world, 'multi');
  const b = state.balls[1];
  assert.ok(b.active && b.vy < 0 && b.vx !== a.vx);
  near(b.x, a.x);
  near(b.y, a.y);
  catchPower(world, 'multi');
  catchPower(world, 'multi');
  assert.equal(state.ballCount, 3);
  const c = state.balls[2];
  assert.ok(c.active && c.vy < 0 && c.vx !== b.vx);

  for (const [i, ball] of [c, a, b].entries()) {
    Object.assign(ball, { y: 539, vy: 360 });
    world.update(STEP);
    assert.equal(state.lostBalls, i === 2 ? 1 : 0);
  }
  assert.equal(events.filter(event => event === 'lost').length, 1);
  assert.equal(state.launched, false);
  assert.equal(state.ballCount, 1);
  assert.equal(state.balls[0].x, state.paddle.x);
  assert.equal(state.balls[0].y, 488);
  assert.equal(state.combo, 0);
  assert.equal(state.score, 10 + 3 * 50);
  assert.equal(brick.hp, 0);

  catchPower(world, 'multi');
  assert.equal(state.launched, false, 'catching Multi while aiming does not launch the ball');
  world.update(STEP, { launch: true });
  assert.equal(state.ballCount, 2);
});

test('clearing all three boards freezes the active clock and restart resets the entire run', () => {
  const events = [];
  const world = model({ onEvent: event => events.push(event) });
  const { state } = world;
  world.update(STEP, { launch: true });
  Object.assign(state.balls[0], { y: 539, vy: 360 });
  world.update(STEP);
  assert.equal(state.lostBalls, 1);
  for (let stage = 0; stage < 3; stage++) {
    assert.equal(state.level, stage);
    assert.equal(state.launched, false);
    world.update(STEP, { launch: true });
    near(Math.hypot(state.balls[0].vx, state.balls[0].vy), (390 + stage * 30) * (stage ? 1.14 : 1));
    clearStage(world);
  }
  assert.equal(state.phase, 'victory');
  assert.equal(state.remaining, 0);
  const finish = state.elapsed;
  world.update(STEP, { direction: -1 });
  assert.equal(state.elapsed, finish);
  assert.deepEqual(events.filter(event => event === 'level' || event === 'victory'), ['level', 'level', 'victory']);
  world.restart();
  assert.deepEqual([state.phase, state.level, state.elapsed, state.score, state.lostBalls, state.remaining], ['play', 0, 0, 0, 0, 30]);
  assert.equal(state.launched, false);
  assert.ok(state.capsules.every(capsule => !capsule.active));
  assert.ok(state.particles.every(particle => particle.life === 0));
});

test('spark slots are reused and reduced motion shortens the effects without changing the simulation', () => {
  const normal = model(), reduced = model({ reducedMotion: true });
  for (const world of [normal, reduced]) hit(world, world.state.bricks[0]);
  const alive = world => world.state.particles.filter(p => p.life > 0).length;
  assert.ok(alive(reduced) > 0 && alive(reduced) < alive(normal));
  assert.equal(normal.state.score, reduced.state.score);
  const pool = normal.state.particles.slice();
  clearStage(normal);
  clearStage(normal);
  clearStage(normal);
  assert.equal(normal.state.particles.length, 128);
  pool.forEach((slot, index) => assert.equal(normal.state.particles[index], slot));
});

test('ricochet and pickup cues fade on active ticks and clear when motion is reduced', () => {
  const world = model(), { state, arcade } = world;
  world.update(STEP, { launch: true });
  const ball = state.balls[0];
  Object.assign(ball, { x: arcade.left + ball.r + .5, y: 360, vx: -340, vy: -160 });
  world.update(STEP);
  const trace = state.fx.traces.find(mark => mark.life > 0);
  near(trace.x, arcade.left, .01);
  near(trace.angle, Math.PI / 2);

  catchPower(world, 'wide');
  assert.equal(state.fx.pickup.color, 'wide');
  assert.ok(trace.life < trace.maxLife);
  assert.ok(state.fx.pickup.life > 0);
  for (let tick = 0; tick < 36; tick++) world.update(STEP);
  assert.ok(trace.life <= 0);
  assert.ok(state.fx.pickup.life > 0);

  world.setReducedMotion(true);
  assert.equal(state.fx.pickup.life, 0);
  const brick = state.bricks.find(tile => tile.hp === 1 && !tile.indestructible);
  hit(world, brick);
  assert.equal(brick.flash, 0);
  world.restart();
  assert.ok(state.fx.traces.every(mark => mark.life === 0));
  assert.equal(state.fx.scan.life, 0);
});

test('physical shards rebound from the walls and the moving paddle without changing the ball', () => {
  const world = model(), { state } = world;
  hit(world, state.bricks[0]);
  const [side, top, paddle] = state.particles.filter(p => p.life > 0 && p.shard);
  const ballVelocity = [state.balls[0].vx, state.balls[0].vy];
  Object.assign(side, { x: 28 + side.size / 2 + .1, y: 200, vx: -150, vy: 0 });
  Object.assign(top, { x: 480, y: 28 + top.size / 2 + .1, vx: 0, vy: -150 });
  Object.assign(paddle, { x: state.paddle.x, y: state.paddle.y - paddle.size / 2 - .1, vx: 0, vy: 150 });
  world.update(STEP, { direction: 1 });
  assert.ok(side.vx > 0 && top.vy > 0 && paddle.vy < 0 && paddle.vx > 0);
  assert.deepEqual([state.balls[0].vx, state.balls[0].vy], ballVelocity);
});

function cabinet({ canvasAvailable = true } = {}) {
  const window = new Events(), document = new Events(), media = new Events();
  const frames = new Map(), intersections = [], sizes = [], sounds = [];
  let frameId = 0, reads = 0, scrolls = 0, syncs = 0, draws = 0, gradients = 0;
  let rect = { left: 40, top: 110, right: 520, bottom: 380, width: 480, height: 270 };
  const noop = () => {};
  const ctx = {
    createRadialGradient() { gradients++; return { addColorStop: noop }; },
    beginPath: noop, arc: noop, stroke: noop, fillText: noop, fillRect: noop, strokeRect: noop,
    save: noop, restore: noop, translate: noop, rotate: noop, scale: noop, moveTo: noop, lineTo: noop, closePath: noop,
    drawImage() { draws++; }, setTransform: noop
  };
  class Node extends Events {
    dataset = {}; textContent = ''; hidden = false; width = 960; height = 540;
    captures = new Set(); style = { setProperty: noop };
    classList = new Set();
    getContext() { return canvasAvailable ? ctx : null; }
    focus() {
      const previous = document.activeElement;
      document.activeElement = this;
      if (previous !== this) previous?.dispatchEvent({ type: 'blur' });
    }
    blur() {
      if (document.activeElement !== this) return;
      document.activeElement = document.body;
      this.dispatchEvent({ type: 'blur' });
    }
    getBoundingClientRect() { reads++; return rect; }
    scrollIntoView() {
      scrolls++;
      rect = { ...rect, top: 110, bottom: 110 + rect.height };
    }
    setPointerCapture(id) { this.captures.add(id); }
    hasPointerCapture(id) { return this.captures.has(id); }
    releasePointerCapture(id) { this.captures.delete(id); }
  }
  const nodes = new Map();
  const root = new Node();
  const find = selector => {
    if (!nodes.has(selector)) nodes.set(selector, new Node());
    return nodes.get(selector);
  };
  root.querySelector = find;
  const canvas = find('.vc-canvas');
  const overlay = find('.vc-overlay');
  document.querySelector = selector => selector === '#vera-cruz-game' ? root : null;
  document.createElement = () => new Node();
  document.documentElement = { classList: { contains: () => false } };
  document.body = document.activeElement = new Node();
  document.hidden = media.matches = false;
  const observer = list => class {
    constructor(callback) { this.callback = callback; list.push(this); }
    observe(node) { this.node = node; }
    disconnect() { this.disconnected = true; }
  };
  Object.assign(window, {
    innerWidth: 1200, innerHeight: 900, devicePixelRatio: 3,
    matchMedia: () => media,
    IntersectionObserver: observer(intersections), ResizeObserver: observer(sizes),
    requestAnimationFrame(fn) { frames.set(++frameId, fn); return frameId; },
    cancelAnimationFrame(id) { frames.delete(id); },
    LartSound: { play: name => sounds.push(name), sync: () => syncs++ }
  });
  vm.runInNewContext([physicsSource, effectSource, rendererSource, gameSource].join('\n'), { window, document });
  const arcade = window.CasseBriques1984;
  assert.equal(arcade, window.LartVeraCruz);
  const game = arcade.game;
  function fire(node, type, fields) {
    let prevented = false;
    node.dispatchEvent({ type, preventDefault() { prevented = true; }, ...fields });
    return prevented;
  }
  return {
    window, document, media, root, find, canvas, overlay, game, frames, sounds, fire, nodes, intersections, sizes,
    key: (code, type = 'keydown', fields) => fire(canvas, type, { code, ...fields }),
    start: () => fire(find('[data-vc-start]'), 'click'),
    frame(time) {
      const batch = [...frames.values()];
      frames.clear();
      batch.forEach(fn => fn(time));
    },
    show(visible) { intersections[0].callback([{ isIntersecting: visible, intersectionRatio: Number(visible) }]); },
    moveRect(position) { rect = { ...rect, ...position }; },
    stats: () => ({ reads, scrolls, syncs, draws, gradients })
  };
}

test('the real renderer draws once while idle, caches its sprites and caps pixel density', () => {
  const f = cabinet();
  assert.equal(f.root.dataset.state, 'idle');
  assert.equal(f.game.paints, 1);
  assert.equal(f.canvas.width, 960, '480 CSS pixels at a maximum of 2×');
  assert.equal(f.frames.size, 0);
  assert.equal(f.stats().syncs, 1);
  const gradients = f.stats().gradients;
  f.sizes[0].callback([{ contentRect: { width: 480 } }]);
  assert.equal(f.game.paints, 1, 'initial ResizeObserver notification does not redraw at the same size');
  f.start();
  f.frame(0); f.frame(1000 / 60);
  assert.equal(f.game.paints, 3);
  assert.ok(f.stats().draws > 30);
  assert.equal(f.stats().gradients, gradients, 'frames reuse the cached CRT and sprites');
  f.game.destroy();
});

test('an unavailable canvas disables Start and leaves the cabinet idle', () => {
  const f = cabinet({ canvasAvailable: false });
  assert.equal(f.find('[data-vc-start]').disabled, true);
  f.start();
  assert.equal(f.game.running, false);
  assert.equal(f.frames.size, 0);
});

test('explicit Start owns focus and input; Escape releases it and Resume excludes paused time', () => {
  const f = cabinet();
  f.canvas.focus();
  for (const code of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space', 'Escape']) assert.equal(f.key(code), false);
  assert.equal(f.frames.size, 0);
  f.moveRect({ top: 990, bottom: 1260 });
  f.start(); f.start();
  assert.equal(f.stats().scrolls, 1);
  assert.equal(f.root.dataset.state, 'playing');
  assert.equal(f.document.activeElement, f.canvas);
  assert.equal(f.overlay.hidden, true);
  assert.equal(f.frames.size, 1);
  assert.equal(f.key('ArrowDown'), false);
  assert.equal(f.key('ArrowLeft', 'keydown', { ctrlKey: true }), false);
  assert.equal(f.key('ArrowLeft'), true);
  assert.equal(f.key('ArrowRight', 'keyup'), true);
  assert.equal(f.key('ArrowUp'), true);
  assert.equal(f.key('Space'), true);
  f.frame(0); f.frame(1000 / 60);
  assert.ok(f.game.state.paddle.x < 480 && f.game.state.launched);
  assert.ok(f.sounds.includes('jump'));
  const elapsed = f.game.state.elapsed, x = f.game.state.paddle.x;
  assert.equal(f.key('Escape', 'keydown', { key: 'Escape' }), true);
  assert.equal(f.root.dataset.state, 'paused');
  assert.equal(f.document.activeElement, f.find('[data-vc-start]'));
  assert.equal(f.find('[data-vc-start]').textContent, 'Reprendre');
  assert.equal(f.overlay.hidden, false);
  assert.equal(f.frames.size, 0);
  assert.equal(f.key('Space'), false);
  f.frame(10_000);
  assert.equal(f.game.state.elapsed, elapsed);
  f.start(); f.frame(12_000);
  assert.equal(f.game.state.elapsed, elapsed);
  f.frame(12_000 + 1000 / 120);
  near(f.game.state.elapsed, elapsed + STEP);
  assert.equal(f.game.state.paddle.x, x, 'held keys are cleared on pause');
  f.game.destroy();
});

test('blur, offscreen scroll, hidden pages, dialogs and pagehide immediately cancel play without auto-resume', () => {
  for (const interrupt of [
    f => f.canvas.blur(),
    f => f.fire(f.window, 'blur'),
    f => f.show(false),
    f => { f.document.hidden = true; f.fire(f.document, 'visibilitychange'); },
    f => f.fire(f.window, 'pagehide', { persisted: true }),
    f => f.fire(f.window, 'lart-dialog-change'),
    f => f.fire(f.find('[data-vc-pause]'), 'click')
  ]) {
    const f = cabinet();
    f.start(); f.frame(0);
    interrupt(f);
    assert.equal(f.game.running, false);
    assert.equal(f.frames.size, 0);
    assert.equal(f.root.dataset.state, 'paused');
    assert.notEqual(f.document.activeElement, f.canvas);
    const paints = f.game.paints;
    f.document.hidden = false;
    f.fire(f.document, 'visibilitychange'); f.fire(f.window, 'focus'); f.show(true); f.frame(2000);
    assert.equal(f.game.paints, paints);
    f.game.destroy();
  }
});

test('pointer storms coalesce cached bounds; touch drag and buttons work without taking canvas focus', () => {
  const f = cabinet();
  f.start(); f.frame(0);
  const readCount = f.stats().reads;
  for (let i = 0; i < 250; i++) {
    f.fire(f.window, 'scroll');
    f.fire(f.canvas, 'pointermove', { pointerType: 'mouse', clientX: 100 + i });
  }
  assert.equal(f.stats().reads, readCount);
  assert.equal(f.frames.size, 1);
  f.frame(1000 / 60);
  assert.equal(f.stats().reads, readCount + 1);
  assert.ok(f.game.state.paddle.x > 480 && f.game.state.paddle.x < (349 - 40) * 2);
  f.fire(f.canvas, 'pointermove', { pointerType: 'mouse', clientX: 140 });
  f.frame(2000 / 60);
  assert.ok(f.game.state.paddle.vx < 1);
  assert.equal(f.stats().reads, readCount + 1);

  const touch = { pointerType: 'touch', pointerId: 4, button: 0, clientY: 140 };
  f.fire(f.canvas, 'pointerdown', { ...touch, clientX: 140 });
  f.fire(f.canvas, 'pointermove', { ...touch, clientX: 260 });
  f.fire(f.canvas, 'pointerup', { ...touch, clientX: 260 });
  let time = 2000 / 60;
  for (let i = 0; i < 45; i++) f.frame(time += 1000 / 60);
  near(f.game.state.paddle.x, 440, .01);
  assert.equal(f.game.state.launched, false, 'a drag moves without launching');
  const left = f.find('[data-vc-left]');
  assert.equal(f.fire(left, 'pointerdown', touch), true);
  f.frame(time += 1000 / 60);
  assert.ok(f.game.state.paddle.x < 440);
  f.fire(left, 'pointerup', touch);
  const launch = f.find('[data-vc-launch]');
  assert.equal(f.fire(launch, 'pointerdown', touch), true);
  f.fire(launch, 'pointerup', touch);
  f.frame(time += 1000 / 60);
  assert.equal(f.game.state.launched, true);
  assert.equal(f.document.activeElement, f.canvas);
  f.fire(f.find('[data-vc-pause]'), 'pointerup', touch);
  assert.equal(f.root.dataset.state, 'paused');
  assert.equal(f.frames.size, 0);
  f.game.destroy();
});

test('the fixed accumulator advances identical gameplay from 60 to 360 Hz', () => {
  let expected;
  for (const hz of [60, 75, 90, 120, 144, 165, 180, 200, 240, 360]) {
    const f = cabinet();
    f.start();
    f.key('Space');
    f.frame(0);
    for (let i = 1; i <= hz * 2; i++) f.frame(i * 1000 / hz);
    const s = f.game.state;
    assert.equal(s.elapsed, 2);
    assert.equal(f.find('[data-vc-time]').textContent, '00:02');
    assert.equal(f.frames.size, 1);
    const snapshot = [s.score, s.remaining, s.paddle.x, s.balls[0].x, s.balls[0].y, s.balls[0].vx, s.balls[0].vy];
    if (expected) assert.deepEqual(snapshot, expected, `${hz} Hz`);
    expected = snapshot;
    f.game.destroy();
  }
});

test('the score rolls toward the true total and reduced motion shows the exact total', () => {
  const f = cabinet();
  f.start(); f.key('Space'); f.frame(0); f.frame(1000 / 60);
  const { state } = f.game;
  const brick = state.bricks[0], ball = state.balls[0];
  Object.assign(ball, { x: brick.x + brick.w / 2, y: brick.y - ball.r - 1, vx: 0, vy: 450 });
  f.frame(2000 / 60);
  const label = f.find('[data-vc-score]');
  assert.equal(state.score, 10);
  assert.ok(Number(label.textContent) > 0 && Number(label.textContent) < state.score);
  f.media.matches = true;
  f.fire(f.media, 'change'); f.frame(3000 / 60);
  assert.equal(label.textContent, '0010');
  assert.equal(state.balls[0].trailCount, 0);
  f.game.destroy();
});

test('victory stops the frame, reports final results and Recommencer resets to idle', () => {
  const f = cabinet();
  f.start();
  f.frame(0);
  let time = 0;
  const throughController = { state: f.game.state, update(_step, input) {
    if (input?.launch) f.key('Space');
    f.frame(time += 1000 / 120);
  } };
  for (let i = 0; i < 3; i++) clearStage(throughController);
  assert.equal(f.root.dataset.state, 'victory');
  assert.equal(f.frames.size, 0);
  assert.equal(f.overlay.hidden, false);
  assert.equal(f.document.activeElement, f.find('[data-vc-start]'));
  assert.match(f.find('[data-vc-description]').textContent, /^Score : \d+ · Temps : \d\d:\d\d · Balles perdues : 00$/);
  assert.equal(f.sounds.filter(name => name === 'win').length, 3);
  f.fire(f.find('[data-vc-restart]'), 'click');
  assert.equal(f.root.dataset.state, 'idle');
  assert.equal(f.find('[data-vc-score]').textContent, '0000');
  assert.equal(f.find('[data-vc-time]').textContent, '00:00');
  assert.equal(f.game.state.remaining, 30);
  assert.equal(f.frames.size, 0);
  f.game.destroy();
});

test('destroy cancels pending work, releases pointer capture, and removes every listener and observer', () => {
  const f = cabinet();
  f.start();
  f.fire(f.canvas, 'pointerdown', { pointerId: 7, pointerType: 'touch', button: 0, clientX: 150, clientY: 150 });
  assert.equal(f.canvas.hasPointerCapture(7), true);
  f.fire(f.window, 'pagehide', { persisted: false });
  assert.equal(f.game.running, false);
  assert.equal(f.frames.size, 0);
  assert.equal(f.canvas.hasPointerCapture(7), false);
  assert.ok([...f.intersections, ...f.sizes].every(observer => observer.disconnected));
  for (const node of [f.window, f.document, f.media, ...f.nodes.values()]) {
    assert.ok([...node.listeners.values()].every(listeners => listeners.size === 0));
  }
  const paints = f.game.paints;
  f.game.destroy(); f.game.start(); f.start(); f.frame(16);
  assert.equal(f.game.paints, paints);
});

class Events {
  listeners = new Map();
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  dispatchEvent(event) { for (const fn of this.listeners.get(event.type) || []) fn(event); }
}
function soundFixture({ supported = true, rejected = false, deferred = false } = {}) {
  const window = new Events();
  const document = new Events();
  const stats = { contexts: 0, oscillators: 0, stopped: 0, disconnected: 0, suspended: 0, closed: 0 };
  const frequencies = [];
  let audio;
  let finishResume;
  const buttons = [true, false].map(header => ({
    attributes: new Map(), label: {}, english: {}, disabled: false,
    classList: { contains: name => header && name === 'sound-toggle' },
    querySelector: function(selector) { return selector.includes('english') ? this.english : this.label; },
    setAttribute: function(name, value) { this.attributes.set(name, value); }
  }));
  document.querySelectorAll = () => buttons;
  document.hidden = false;
  const parameter = () => ({ value: 0, cancelScheduledValues() {}, setTargetAtTime(value) { this.value = value; }, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  class AudioContext {
    currentTime = 1;
    state = 'suspended';
    destination = {};
    constructor() { stats.contexts++; audio = this; }
    createGain() { return { gain: parameter(), connect() {}, disconnect() {} }; }
    createOscillator() {
      stats.oscillators++;
      const frequency = parameter();
      frequencies.push(frequency);
      return { frequency, connect() {}, disconnect() { stats.disconnected++; }, start() {}, stop() { stats.stopped++; } };
    }
    async resume() {
      if (rejected) throw Error('blocked');
      if (deferred) await new Promise(resolve => { finishResume = resolve; });
      this.state = 'running';
    }
    async suspend() { this.state = 'suspended'; stats.suspended++; }
    async close() { this.state = 'closed'; stats.closed++; }
  }
  if (supported) window.AudioContext = AudioContext;
  vm.runInNewContext(soundSource, {
    window, document,
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } }
  });
  return { window, document, engine: window.LartSound, stats, buttons, frequencies, audio: () => audio, finish: () => finishResume() };
}

test('audio stays opt-in, shares one context, and synchronizes every sound control', async () => {
  const f = soundFixture();
  f.engine.play('win');
  assert.equal(f.stats.contexts, 0);
  await f.engine.setMuted(false);
  assert.equal(f.stats.contexts, 1);
  assert.ok(f.buttons.every(button => button.attributes.get('aria-pressed') === 'true'));
  f.engine.play('win');
  assert.equal(f.stats.oscillators, 4);
  f.engine.play('click');
  assert.equal(f.stats.oscillators, 4, 'rapid repeated effects are throttled');
  await f.engine.setMuted(true);
  assert.equal(f.engine.output.gain.value, 0);
  assert.ok(f.buttons.every(button => button.attributes.get('aria-pressed') === 'false'));
  f.audio().currentTime += 1;
  f.engine.play('chime');
  assert.equal(f.stats.oscillators, 4, 'mute suppresses new effects');
  await f.engine.setMuted(false);
  assert.equal(f.stats.contexts, 1);
});

test('backgrounding suspends audio, prevents effects, and teardown removes listeners', async () => {
  const f = soundFixture();
  await f.engine.setMuted(false);
  f.document.hidden = true;
  f.document.dispatchEvent({ type: 'visibilitychange' });
  f.engine.play('type');
  assert.equal(f.stats.oscillators, 0);
  assert.equal(f.stats.suspended, 1);
  f.window.dispatchEvent({ type: 'pagehide', persisted: true });
  assert.equal(f.stats.closed, 0, 'back-forward cache keeps the reusable engine');
  f.window.dispatchEvent({ type: 'pagehide', persisted: false });
  assert.equal(f.stats.closed, 1);
  assert.equal(f.document.listeners.get('click').size, 0);
  assert.equal(f.document.listeners.get('visibilitychange').size, 0);
});

test('discoveries and case outcomes stay audible immediately after terminal typing', async () => {
  const f = soundFixture();
  await f.engine.setMuted(false);
  f.engine.play('type');
  f.engine.play('chime');
  f.engine.play('win');
  f.engine.play('fail');
  assert.equal(f.stats.oscillators, 11);
});

test('Oric shatters climb a musical scale while wall and paddle retain distinct registers', async () => {
  const { engine, frequencies } = soundFixture();
  engine.play('oricBreak', 1);
  assert.equal(frequencies.length, 0);
  await engine.setMuted(false);
  engine.play('oricBreak', 1);
  engine.play('oricBreak', 6);
  engine.play('oricWall'); engine.play('oricPaddle');
  near(frequencies[3].value, frequencies[0].value * 2);
  assert.ok(frequencies[6].value > frequencies[7].value * 4);
  assert.equal(engine.muted, false);
  engine.destroy();
});

test('unavailable or blocked audio leaves the game usable and reports the unavailable state', async () => {
  for (const options of [{ supported: false }, { rejected: true }]) {
    const f = soundFixture(options);
    await f.engine.setMuted(false);
    assert.equal(f.engine.muted, true);
    assert.ok(f.buttons.every(button => button.disabled));
    assert.equal(f.buttons[0].attributes.get('aria-label'), 'Audio unavailable');
  }
});

test('a late browser audio resume cannot undo a newer mute request', async () => {
  const f = soundFixture({ deferred: true });
  const enabling = f.engine.setMuted(false);
  await f.engine.setMuted(true);
  f.finish();
  await enabling;
  assert.equal(f.engine.muted, true);
  assert.equal(f.engine.output.gain.value, 0);
  assert.ok(f.buttons.every(button => button.attributes.get('aria-pressed') === 'false'));
});
