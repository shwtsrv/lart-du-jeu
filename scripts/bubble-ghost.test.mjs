import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const physicsSource = await fs.readFile(new URL('../dist/games/bubble-ghost/physics.js', import.meta.url), 'utf8');
const gameSource = await fs.readFile(new URL('../dist/games/bubble-ghost/game.js', import.meta.url), 'utf8');
const namespace = {};
vm.runInNewContext(physicsSource, { window: namespace });
const { createWorld, levels, step, circleRect, circleTriangle, currentAt, gateAt } = namespace.BubbleGhost;
function advance(world, seconds, input = {}) {
  for (let i = 0; i < Math.ceil(seconds / step); i++) world.update(step, input);
}
function nextRoom(world) {
  Object.assign(world.state.bubble, levels[world.state.level].exit, { vx: 0, vy: 0 });
  world.update(step);
  if (world.state.phase !== 'won') advance(world, .91);
}
function placeGhostNearCandle(world, ghostOffset = 140) {
  const [candle] = world.state.candles;
  Object.assign(world.state.ghost, { x: candle.x - ghostOffset, y: candle.wickY });
  return candle;
}
function assertAim(ghost, x, y) {
  const dx = x - ghost.x, dy = y - ghost.y;
  const distance = Math.hypot(dx, dy);
  assert.ok(Math.abs(ghost.aimX - dx / distance) < 1e-9);
  assert.ok(Math.abs(ghost.aimY - dy / distance) < 1e-9);
}

test('pointer and keyboard movement use the same speed and clamp to the playfield', () => {
  const world = createWorld();
  const { ghost } = world.state;
  const { x, y } = ghost;
  world.update(step, { target: { x: x + 100, y: y + 100 } });
  assert.ok(Math.abs(Math.hypot(ghost.x - x, ghost.y - y) - 250 * step) < 1e-9);
  assert.ok(Math.abs(ghost.x - x - (ghost.y - y)) < 1e-9);
  Object.assign(ghost, { x: 38.5, y: 38.5 });
  world.update(step, { x: -1, y: -1 });
  assert.equal(ghost.x, 38);
  assert.equal(ghost.y, 38);
  Object.assign(ghost, { x: 921.5, y: 501.5 });
  world.update(step, { target: { x: 960, y: 540 } });
  assert.equal(ghost.x, 922);
  assert.equal(ghost.y, 502);
});

test('automatic wind pushes the bubble radially through all quadrants', () => {
  for (const degrees of [0, 17, 58, 113, 165, 213, 267, 319]) {
    const angle = degrees * Math.PI / 180;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const run = blow => {
      const world = createWorld();
      const { ghost, bubble } = world.state;
      Object.assign(bubble, { x: 220, y: 270 });
      Object.assign(ghost, { x: bubble.x - dx * 70, y: bubble.y - dy * 70 });
      world.update(step, { blow });
      assertAim(ghost, bubble.x, bubble.y);
      return bubble;
    };
    const pushed = run(true), idle = run(false);
    const vx = pushed.vx - idle.vx, vy = pushed.vy - idle.vy;
    assert.ok(vx * dx + vy * dy > 0, `outward force at ${degrees}°`);
    assert.ok(Math.abs(vx * dy - vy * dx) < 1e-9, `radial force at ${degrees}°`);
  }
});

test('bubble wind falls off with distance, reaches 145 pixels, and decays when released', () => {
  function pushFrom(distance) {
    const world = createWorld();
    const { bubble, ghost } = world.state;
    bubble.x = 220;
    ghost.x = bubble.x - distance;
    world.update(step, { blow: true });
    return world;
  }
  const near = pushFrom(55);
  const far = pushFrom(145);
  assert.ok(near.state.bubble.vx > far.state.bubble.vx && far.state.bubble.vx > 0);
  assert.equal(pushFrom(146).state.bubble.vx, 0);
  const velocity = near.state.bubble.vx;
  advance(near, .4);
  assert.ok(near.state.bubble.vx < velocity);
  assert.ok(near.state.bubble.vy < 0);
});

test('a nearby candle auto-locks, goes out after sustained breath, and returns aim to the bubble', () => {
  const events = [];
  const world = createWorld({ onEvent: event => events.push(event) });
  const { ghost, bubble } = world.state;
  const candle = placeGhostNearCandle(world, 166);
  advance(world, .3, { blow: true });
  assert.equal(candle.breath, 0);
  assert.equal(world.state.candleTarget, null);
  Object.assign(ghost, { x: candle.x - 144, y: candle.wickY + 70 });
  world.update(step);
  assert.equal(world.state.candleTarget, candle);
  assertAim(ghost, candle.x, candle.y - 8);
  assert.equal(world.state.inRange, false);
  assert.equal(world.state.candleInRange, true);
  advance(world, .15, { blow: true });
  assert.ok(candle.breath > 0 && candle.lit);
  world.update(step);
  advance(world, .24, { blow: true });
  assert.equal(candle.lit, true, 'separate bursts do not add up');
  advance(world, .02, { blow: true });
  assert.equal(candle.lit, false);
  assert.equal(world.state.candleTarget, null);
  assertAim(ghost, bubble.x, bubble.y);
  assert.equal(bubble.x, levels[0].start.x);
  assert.deepEqual(events, ['extinguish']);
  assert.ok(world.state.particles.some(particle => particle.kind === 'smoke' && particle.life > 0));
  assert.equal(world.state.deaths, 0);
});

test('close bubble keeps aim unless the candle is within 140 pixels, with proximity breath to 155', () => {
  const world = createWorld();
  const { bubble, ghost } = world.state;
  const candle = placeGhostNearCandle(world, 156);
  Object.assign(bubble, { x: candle.x - 200, y: candle.wickY });
  world.update(step, { blow: true });
  assert.equal(world.state.candleTarget, null);
  assert.equal(candle.breath, 0);
  ghost.x = candle.x - 140;
  world.update(step);
  assert.equal(world.state.candleTarget, candle);
  assertAim(ghost, candle.x, candle.wickY);
  ghost.x = candle.x - 155;
  world.update(step, { blow: true });
  assert.equal(world.state.candleTarget, null);
  assert.ok(candle.breath > 0);
  assertAim(ghost, bubble.x, bubble.y);
  advance(world, .26, { blow: true });
  assert.equal(candle.lit, false);
});

test('wall, flame edge and heat column edge pop the bubble and respawn once in the same room', () => {
  for (const position of [
    () => ({ x: 100, y: 142 }),
    candle => ({ x: candle.x + 22, y: candle.flameY + 11 }),
    candle => ({ x: candle.heat.x - 12, y: candle.flameY - 50 })
  ]) {
    const events = [];
    const world = createWorld({ onEvent: event => events.push(event) });
    Object.assign(world.state.bubble, position(world.state.candles[0]));
    world.update(step);
    assert.equal(world.state.phase, 'popped');
    assert.equal(world.state.deaths, 1);
    assert.ok(world.state.particles.some(particle => particle.kind === 'pop' && particle.life > 0));
    advance(world, .74);
    assert.equal(world.state.phase, 'play');
    assert.equal(world.state.level, 0);
    assert.equal(world.state.deaths, 1);
    assert.ok(Math.abs(world.state.bubble.x - levels[0].start.x) < .01);
    assert.deepEqual(events, ['pop', 'respawn']);
  }
});

test('every candle guards a choke point that the bubble can cross once the heat is gone', () => {
  const world = createWorld();
  for (let room = 0; room < levels.length; room++) {
    const [candle] = world.state.candles;
    const { bubble } = world.state;
    const { walls, exit } = levels[room];
    assert.equal(world.state.level, room);
    assert.ok(candle.x < exit.x && candle.lit);
    assert.ok(walls.some(wall => wall.x <= candle.heat.x && wall.x + wall.w >= candle.heat.x + candle.heat.w
      && wall.y + wall.h === candle.heat.y), 'the column meets the ceiling above the candle');
    assert.ok(walls.some(wall => wall.x < candle.x && wall.x + wall.w > candle.x
      && wall.y === candle.y + candle.h), 'the candle is mounted on the pedestal');

    const approach = { x: candle.x - 29, y: candle.flameY - 40, vx: 110, vy: 0 };
    Object.assign(bubble, approach);
    advance(world, .2);
    assert.equal(world.state.phase, 'popped');
    advance(world, .74);

    placeGhostNearCandle(world);
    advance(world, .3, { blow: true });
    assert.equal(candle.lit, false);
    Object.assign(bubble, approach);
    advance(world, .95);
    assert.equal(world.state.phase, 'play');
    assert.ok(bubble.x - bubble.r > candle.heat.x + candle.heat.w, 'the bubble clears the former heat column');
    Object.assign(bubble, { x: candle.x, y: candle.y + 10, vx: 0, vy: 0 });
    world.update(step);
    assert.equal(world.state.phase, 'popped', 'the wax still collides after the flame goes out');
    advance(world, .74);
    assert.equal(candle.lit, false, 'respawning preserves the solved candle');
    nextRoom(world);
  }
  assert.equal(world.state.phase, 'won');
  const elapsed = world.state.elapsed;
  advance(world, 2);
  assert.equal(world.state.elapsed, elapsed);
  world.restart();
  assert.equal(world.state.level, 0);
  assert.equal(world.state.phase, 'play');
  assert.equal(world.state.elapsed, 0);
  assert.equal(world.state.deaths, 0);
  for (let room = 0; room < levels.length; room++) {
    assert.equal(world.state.level, room);
    assert.ok(world.state.candles.every(candle => candle.lit && candle.breath === 0));
    nextRoom(world);
  }
});

test('both S-room currents visibly push an idle bubble in the marked directions', () => {
  const world = createWorld();
  nextRoom(world);
  const { bubble, ghost } = world.state;
  const startX = ghost.x, startY = ghost.y;
  advance(world, .65);
  assert.equal(bubble.x, levels[1].start.x, 'no horizontal wind outside the marked zones');
  for (const current of levels[1].currents) {
    const flow = currentAt(current, world.state.time);
    const x = flow.x + flow.w / 2, y = flow.y + flow.h / 2;
    Object.assign(bubble, { x, y, vx: 0, vy: 0 });
    advance(world, .8);
    assert.ok((bubble.x - x) * Math.sign(flow.ax) > 6, 'visible horizontal drift');
    assert.ok((bubble.y - y) * Math.sign(flow.ay) > 4, 'visible vertical drift');
    assert.equal(world.state.phase, 'play');
  }
  assert.equal(ghost.x, startX);
  assert.equal(ghost.y, startY);
});

test('the timing gate is a moving collision hazard', () => {
  const world = createWorld();
  nextRoom(world);
  nextRoom(world);
  assert.notEqual(gateAt(levels[2], 0).y, gateAt(levels[2], 1).y);
  Object.assign(world.state.bubble, { x: 479, y: 275, vx: 0, vy: 0 });
  world.update(step);
  assert.equal(world.state.phase, 'popped');
});

test('spike collision includes triangle interiors and tangencies without false distant hits', () => {
  const triangle = [100, 100, 130, 100, 115, 130];
  assert.equal(circleTriangle({ x: 115, y: 110, r: 1 }, triangle), true);
  assert.equal(circleTriangle({ x: 115, y: 134, r: 4 }, triangle), true);
  assert.equal(circleTriangle({ x: 135, y: 130, r: 3 }, triangle), false);
  assert.equal(circleRect({ x: 98, y: 110, r: 2 }, { x: 100, y: 100, w: 30, h: 30 }), true);
  const world = createWorld();
  nextRoom(world);
  Object.assign(world.state.bubble, { x: 345, y: 278, vx: 0, vy: 0 });
  world.update(step);
  assert.equal(world.state.phase, 'popped');
});

test('fixed physics stays consistent at 60–360 Hz and particles stay within a fixed pool', () => {
  function simulate(hz) {
    const world = createWorld();
    let remainder = 0;
    for (let frame = 0; frame < hz * 2; frame++) {
      remainder += 1 / hz;
      while (remainder >= step) { world.update(step, { blow: true }); remainder -= step; }
    }
    return world;
  }
  const reference = simulate(60);
  for (const hz of [75, 90, 120, 144, 165, 240, 360]) {
    const world = simulate(hz);
    assert.ok(Math.abs(world.state.bubble.x - reference.state.bubble.x) < 1, `${hz} Hz displacement`);
  }
  advance(reference, 20, { blow: true });
  assert.equal(reference.state.particles.length, 160);
});

class Events {
  listeners = new Map();
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
  }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  fire(type, detail = {}) {
    const event = { type, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...detail };
    for (const fn of [...this.listeners.get(type) || []]) fn(event);
    return event;
  }
}
function fixture() {
  const window = new Events(), document = new Events(), media = new Events();
  const pending = new Map(), observers = [], resizeObservers = [];
  const stats = { paints: 0, bounds: 0, disconnected: 0 };
  const classes = new Set();
  document.documentElement = { classList: { contains: value => classes.has(value) } };
  document.hidden = false;
  class Element extends Events {
    textContent = ''; hidden = false; attributes = new Map(); dataset = {}; captures = new Set();
    focus() { const previous = document.activeElement; document.activeElement = this; if (previous && previous !== this) previous.fire('blur'); }
    blur() { if (document.activeElement === this) { document.activeElement = document.body; this.fire('blur'); } }
    setAttribute(name, value) { this.attributes.set(name, value); }
    getBoundingClientRect() { stats.bounds++; return this.box || { left: 0, top: 0, right: 960, bottom: 540, width: 960, height: 540 }; }
    hasPointerCapture(id) { return this.captures.has(id); }
    setPointerCapture(id) { this.captures.add(id); }
    releasePointerCapture(id) { this.captures.delete(id); }
    scrollIntoView() {}
  }
  document.body = new Element(); document.activeElement = document.body;
  const selectors = ['.bg-canvas', '.bg-overlay', '[data-bg-heading]', '[data-bg-description]', '[data-bg-start]', '[data-bg-pause]', '[data-bg-blow]', '[data-bg-status]', '[data-bg-level]', '[data-bg-time]', '[data-bg-deaths]', '[data-bg-wind]', '[data-bg-hint]', '[data-bg-restart]'];
  const nodes = new Map(selectors.map(selector => [selector, new Element()]));
  const root = new Element(); root.dataset.state = 'idle'; root.querySelector = selector => nodes.get(selector);
  document.querySelector = () => null;
  let frameId = 0;
  window.requestAnimationFrame = fn => { pending.set(++frameId, fn); return frameId; };
  window.cancelAnimationFrame = id => pending.delete(id);
  window.matchMedia = () => media;
  window.innerWidth = 960;
  window.innerHeight = 540;
  window.IntersectionObserver = class {
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe() {}
    disconnect() { stats.disconnected++; }
  };
  window.ResizeObserver = class {
    constructor(callback) { this.callback = callback; resizeObservers.push(this); }
    observe() {}
    disconnect() { stats.disconnected++; }
  };
  vm.runInNewContext(physicsSource, { window });
  window.BubbleGhost.createRenderer = () => ({ draw() { stats.paints++; }, resize() {}, get paints() { return stats.paints; } });
  vm.runInNewContext(gameSource, { window, document });
  const game = window.BubbleGhost.createGame(root);
  const canvas = nodes.get('.bg-canvas');
  const intersect = visible => observers[0].callback([{ isIntersecting: visible, intersectionRatio: visible ? 1 : 0 }]);
  const frame = timestamp => { const batch = [...pending.values()]; pending.clear(); batch.forEach(fn => fn(timestamp)); };
  return { game, window, document, media, pending, stats, root, canvas, nodes, classes, intersect, frame };
}

test('idle and paused games schedule no frames; only focused play captures arrows and Space', () => {
  const f = fixture();
  f.intersect(true);
  assert.equal(f.pending.size, 0);
  assert.equal(f.canvas.fire('keydown', { code: 'ArrowDown' }).defaultPrevented, false);
  f.game.start(); f.game.start();
  assert.equal(f.pending.size, 1, 'repeated start cannot fork the render loop');
  assert.equal(f.canvas.fire('keydown', { code: 'ArrowDown' }).defaultPrevented, true);
  assert.equal(f.canvas.fire('keydown', { code: 'Space' }).defaultPrevented, true);
  assert.equal(f.canvas.fire('keydown', { code: 'Tab' }).defaultPrevented, false);
  assert.equal(f.canvas.fire('keydown', { code: 'ArrowDown', ctrlKey: true }).defaultPrevented, false);
  f.frame(0); f.frame(17);
  f.game.pause({ release: true });
  const paints = f.stats.paints;
  f.frame(1000);
  assert.equal(f.stats.paints, paints);
  assert.equal(f.pending.size, 0);
  assert.equal(f.canvas.fire('keydown', { code: 'Space' }).defaultPrevented, false);
  assert.equal(f.canvas.fire('keyup', { code: 'ArrowDown' }).defaultPrevented, false);
});

test('the active clock advances the same number of steps at 60 through 360 Hz', () => {
  for (const hz of [60, 75, 90, 120, 144, 165, 240, 360]) {
    const f = fixture();
    f.intersect(true);
    f.game.start();
    for (let frame = 0; frame <= hz; frame++) f.frame(1000 * frame / hz);
    assert.ok(Math.abs(f.game.state.elapsed - 1) < 1e-9, hz + ' Hz');
    f.game.destroy();
  }
});

test('WASD, ZQSD and arrows move immediately with normalized diagonals', () => {
  for (const [right, up] of [['KeyD', 'KeyW'], ['KeyD', 'KeyZ'], ['ArrowRight', 'ArrowUp']]) {
    const f = fixture(); f.intersect(true); f.game.start();
    const { ghost, bubble } = f.game.state;
    const { x, y } = ghost;
    f.frame(0);
    f.canvas.fire('keydown', { code: right });
    f.canvas.fire('keydown', { code: up });
    f.frame(9);
    assert.ok(ghost.x > x && ghost.y < y);
    assert.ok(Math.abs(Math.hypot(ghost.x - x, ghost.y - y) - 250 * step) < 1e-9);
    assert.ok(Math.abs(ghost.x - x + ghost.y - y) < 1e-9);
    assertAim(ghost, bubble.x, bubble.y);
  }
});

test('move near a candle and hold Space to extinguish it with the bubble at the start', () => {
  const f = fixture(); f.intersect(true); f.game.start();
  const { ghost, bubble, candles: [candle] } = f.game.state;
  Object.assign(ghost, { x: candle.x - 170, y: candle.wickY + 30 });
  f.canvas.fire('keydown', { code: 'KeyD' });
  for (let ms = 0; ms <= 68; ms += 17) f.frame(ms);
  f.canvas.fire('keyup', { code: 'KeyD' });
  assert.equal(f.game.state.candleTarget, candle);
  assertAim(ghost, candle.x, candle.wickY);
  f.canvas.fire('keydown', { code: 'Space' });
  f.frame(85);
  assert.equal(f.nodes.get('[data-bg-wind]').textContent, 'Actif');
  for (let ms = 102; ms <= 391; ms += 17) f.frame(ms);
  f.canvas.fire('keyup', { code: 'Space' });
  assert.equal(candle.lit, false);
  assert.equal(f.game.state.candleTarget, null);
  assert.equal(bubble.x, levels[0].start.x);
  assertAim(ghost, bubble.x, bubble.y);
});

test('Escape releases focus and held inputs; resuming excludes paused time', () => {
  const f = fixture(); f.intersect(true); f.game.start();
  f.canvas.fire('keydown', { code: 'ArrowRight' });
  f.canvas.fire('keydown', { code: 'Space' });
  f.frame(0); f.frame(20);
  assert.equal(f.canvas.fire('keydown', { code: 'Escape' }).defaultPrevented, true);
  assert.equal(f.document.activeElement, f.nodes.get('[data-bg-pause]'));
  assert.equal(f.pending.size, 0);
  const elapsed = f.game.state.elapsed, x = f.game.state.ghost.x;
  f.game.start(); f.frame(60000); f.frame(60017);
  assert.ok(f.game.state.elapsed - elapsed < .02);
  assert.equal(f.game.state.ghost.x, x);
  assert.equal(f.game.state.blowing, false);
});

test('start measures current visibility before a delayed observer and refuses a fully offscreen canvas', () => {
  const visible = fixture();
  visible.game.start();
  assert.equal(visible.pending.size, 1, 'an observer notification is not required for a visible start button');
  const hidden = fixture();
  hidden.canvas.box = { left: 0, right: 960, top: 600, bottom: 1140, width: 960, height: 540 };
  hidden.game.start();
  assert.equal(hidden.pending.size, 0);
});

test('canvas blur, offscreen scrolling, window blur, and hidden pages stop the loop without auto-resume', () => {
  for (const leave of [f => f.canvas.blur(), f => f.intersect(false), f => f.window.fire('blur'), f => { f.document.hidden = true; f.document.fire('visibilitychange'); }]) {
    const f = fixture(); f.intersect(true); f.game.start(); leave(f);
    assert.equal(f.game.running, false);
    assert.equal(f.pending.size, 0);
    f.document.hidden = false;
    f.document.fire('visibilitychange'); f.intersect(true); f.window.fire('focus');
    assert.equal(f.pending.size, 0, 'returning to the page requires an explicit resume');
  }
});

test('pointer storms read geometry once per frame and pointer cancellation ends blowing', () => {
  const f = fixture(); f.intersect(true); f.game.start();
  const boundsAtStart = f.stats.bounds;
  for (let i = 0; i < 200; i++) f.canvas.fire('pointermove', { clientX: 70 + i, clientY: 270 });
  assert.equal(f.stats.bounds, boundsAtStart);
  f.frame(0); f.frame(17);
  assert.equal(f.stats.bounds, boundsAtStart + 1);
  assertAim(f.game.state.ghost, f.game.state.bubble.x, f.game.state.bubble.y);
  f.canvas.fire('pointerdown', { clientX: 200, clientY: 270, button: 0, pointerType: 'mouse', pointerId: 1 });
  f.frame(34);
  assert.equal(f.game.state.blowing, true);
  f.canvas.fire('pointercancel', { pointerId: 1, pointerType: 'mouse' }); f.frame(51);
  assert.equal(f.game.state.blowing, false);
});

test('dragging and holding Blow keep separate touch owners until their own release', () => {
  const f = fixture(); f.intersect(true); f.game.start();
  const blow = f.nodes.get('[data-bg-blow]');
  const drag = { clientX: 700, clientY: 270, button: 0, pointerType: 'touch', pointerId: 1 };
  const breath = { button: 0, pointerType: 'touch', pointerId: 2 };
  f.canvas.fire('pointerdown', drag);
  blow.fire('pointerdown', breath);
  f.frame(0); f.frame(17);
  assert.equal(f.game.state.blowing, true);
  const x = f.game.state.ghost.x;
  f.canvas.fire('pointermove', { ...drag, clientX: 0, pointerId: 3 });
  f.canvas.fire('pointercancel', { pointerId: 3, pointerType: 'touch' });
  blow.fire('pointercancel', { pointerId: 3, pointerType: 'touch' });
  f.frame(34);
  assert.equal(f.game.state.blowing, true);
  assert.ok(f.game.state.ghost.x > x);
  blow.fire('pointerup', breath);
  const releaseX = f.game.state.ghost.x;
  f.frame(51);
  assert.equal(f.game.state.blowing, false);
  assert.ok(f.game.state.ghost.x > releaseX);
  f.canvas.fire('pointerup', drag);
  const finalX = f.game.state.ghost.x;
  f.frame(68);
  assert.equal(f.game.state.ghost.x, finalX);
});

test('reduced motion removes decorative motion without starting an idle game', () => {
  const f = fixture();
  f.media.matches = true; f.media.fire('change');
  assert.equal(f.game.state.reducedMotion, true);
  assert.equal(f.pending.size, 0);
  f.classes.add('motion-full'); f.window.fire('lart-motion-change');
  assert.equal(f.game.state.reducedMotion, false);
  f.classes.add('motion-reduced'); f.window.fire('lart-motion-change');
  assert.equal(f.game.state.reducedMotion, true);
});

test('page cache pauses safely and destroy removes observers, inputs, and the pending frame', () => {
  const f = fixture(); f.intersect(true); f.game.start();
  f.window.fire('pagehide', { persisted: true });
  assert.equal(f.pending.size, 0);
  assert.equal(f.stats.disconnected, 0);
  f.game.start();
  f.window.fire('pagehide', { persisted: false });
  assert.equal(f.pending.size, 0);
  assert.equal(f.stats.disconnected, 2);
  assert.equal(f.canvas.listeners.get('keydown').size, 0);
  assert.equal(f.document.listeners.get('visibilitychange').size, 0);
  f.game.start();
  assert.equal(f.pending.size, 0);
});
