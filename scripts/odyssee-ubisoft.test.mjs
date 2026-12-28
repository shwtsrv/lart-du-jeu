import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const physicsSource = await fs.readFile(new URL('../dist/games/odyssee-ubisoft/physics.js', import.meta.url), 'utf8');
const courseSource = await fs.readFile(new URL('../dist/games/odyssee-ubisoft/course.js', import.meta.url), 'utf8');
const motionSource = await fs.readFile(new URL('../dist/games/odyssee-ubisoft/motion.js', import.meta.url), 'utf8');
const worldSource = [physicsSource,courseSource,motionSource].join('\n');
const gameSource = await fs.readFile(new URL('../dist/games/odyssee-ubisoft/game.js', import.meta.url), 'utf8');
const namespace = {};
vm.runInNewContext(worldSource, { window: namespace });
vm.runInNewContext(gameSource, { window: namespace, document: { querySelector() { return null; } } });
const { createWorld, step, PHYSICS_CONFIG:C, eraAt, paletteStage, hazardX, roofHeight, createScoreStore } = namespace.FrenchTouchRunner;
function advance(world, seconds, input = {}) {
  for (let i = 0; i < Math.ceil(seconds / step); i++) world.update(step, input);
}
function isolated(platforms=[],onEvent) {
  const world=createWorld({onEvent});
  Object.assign(world.state,{platforms,hazards:[],collectibles:[],winds:[],hooks:[]});
  return world;
}

test('tap gives a lower jump than hold, while held descent activates a capped helicopter glide', () => {
  const tap = createWorld(), hold = createWorld();
  let tapTop = 410, holdTop = 410, glided = false;
  for (let i = 0; i < 120; i++) {
    tap.update(step, { jump: i < 5 });
    hold.update(step, { jump: true });
    tapTop = Math.min(tapTop, tap.state.player.y);
    holdTop = Math.min(holdTop, hold.state.player.y);
    if (hold.state.player.gliding) {
      glided = true;
      assert.ok(hold.state.player.vy <= 96);
    }
  }
  assert.ok(holdTop < tapTop - 55);
  assert.equal(glided, true);
  assert.equal(tap.state.player.gliding, false);
});

test('holding jump never automatically jumps again after landing; a fresh press does', () => {
  let jumps = 0;
  const world = createWorld({ onEvent: type => { if (type === 'jump') jumps++; } });
  world.state.platforms = [{x:0,y:410,w:810,kind:'roof'}];
  advance(world, 2.5, { jump: true });
  assert.equal(world.state.player.grounded, true);
  assert.equal(jumps, 1);
  world.update(step, { jump: false });
  world.update(step, { jump: true });
  assert.equal(jumps, 2);
});

test('running off the opening roof carries the player into the gap and ends the run', () => {
  const world = createWorld();
  const { player } = world.state;
  advance(world, (C.course.initialEnd - C.runner.startX) / C.runner.pace + .2);
  assert.equal(world.state.phase, 'play');
  assert.ok(player.x > C.course.initialEnd + C.collision.landingMargin);
  assert.ok(player.y > C.runner.startY);
  assert.equal(player.grounded, false);

  advance(world, 1);
  assert.equal(world.state.phase, 'over');
  assert.ok(player.y > C.collision.fallY);
});

test('late jumps use coyote time, and floating platforms support downward landings only', () => {
  const world = createWorld();
  world.state.platforms = [{ x: 0, y: 410, w: 181, kind: 'roof' }];
  world.update(step);
  world.update(step, { jump: true });
  assert.ok(world.state.player.vy < 0);
  const p = world.state.player;
  world.state.platforms = [{ x: p.x - 50, y: 320, w: 250, kind: 'floating' }];
  Object.assign(p, { y: 330, py: 330, vy: -200, grounded: false, coyote: 0 });
  world.update(step);
  assert.ok(p.y < 330 && p.y > 320, 'upward motion passes through the underside');
  Object.assign(p, { y: 319, py: 319, vy: 200 });
  world.update(step);
  assert.equal(p.y, 320);
  assert.equal(p.grounded, true);
});

test('a buffered tap fires on landing, and an airborne re-press opens the glide early', () => {
  const roof={x:0,y:410,w:800,kind:'roof'};
  const buffer=isolated([roof]);
  Object.assign(buffer.state.player,{y:394,vy:220,grounded:false,coyote:0});
  buffer.update(step,{jump:true});buffer.update(step);
  assert.ok(buffer.state.player.buffer>0);
  advance(buffer,.09);
  assert.ok(buffer.state.player.vy<0);
  assert.equal(buffer.state.player.buffer,0);

  const glide=isolated([roof]);
  advance(glide,.06,{jump:true});glide.update(step);
  assert.ok(glide.state.player.vy<0);
  glide.update(step,{jump:true});
  assert.equal(glide.state.player.movement,'gliding');
  assert.ok(glide.state.player.vy>=-C.jump.regrabRise);
  const late=isolated();
  advance(late,C.jump.coyote+.04);
  late.update(step,{jump:true});assert.ok(late.state.player.vy>=0);
});

test('a clip vaults onto the roof, while a low approach slides and can wall-kick', () => {
  const roof={x:205,y:340,w:500,kind:'roof'};
  const clipped=isolated([roof]);
  Object.assign(clipped.state.player,{x:194,y:350,vy:110,grounded:false,coyote:0});
  clipped.update(step);
  assert.ok(clipped.state.player.x>=roof.x&&clipped.state.player.grounded);
  assert.equal(clipped.state.player.y,roof.y);

  const slide=isolated([roof]);
  Object.assign(slide.state.player,{x:194,y:390,vy:245,grounded:false,coyote:0});
  slide.state.flow=.8;advance(slide,.09);
  const p=slide.state.player;
  assert.equal(p.movement,'wall-slide');assert.ok(p.vy<=C.collision.wallSlide);
  assert.ok(slide.state.flow<.6);
  slide.update(step,{jump:true});
  assert.equal(p.movement,'wall-kick');assert.ok(p.vx<0&&p.vy<0);
});

test('slopes build flow and add a forward boost at the lip', () => {
  const roof={x:0,y:350,w:480,drop:C.course.slopeDrop,kind:'slope'};
  const world=isolated([roof]),p=world.state.player;
  Object.assign(p,{x:340,y:roofHeight(roof,340),vx:240,grounded:true});
  advance(world,.11);
  assert.equal(p.movement,'sliding');assert.ok(world.state.flow>0&&p.vx>240);
  assert.equal(p.y,roofHeight(roof,p.x));
  const speed=p.vx;world.update(step,{jump:true});
  assert.ok(p.vx>speed+45&&p.vy<0);
});

test('a ground slam compresses an awning and rebounds higher than a normal landing', () => {
  function bounce(dive) {
    const impacts=[];
    const awning={x:125,y:340,w:190,kind:'awning',compression:0,springVelocity:0};
    const world=isolated([awning],(type,s)=>{if(type==='bounce')impacts.push(s.player.vy);});
    const p=world.state.player;
    Object.assign(p,{y:323,vy:180,grounded:false,coyote:0});
    world.update(step,{dive});
    assert.equal(p.movement,dive?'diving':'jumping');
    advance(world,.14);
    assert.ok(awning.compression>0);
    if(dive) {
      assert.ok(world.state.particles.some(mote=>mote.kind==='slam'&&mote.life>0));
      assert.notEqual(world.state.shakeY,0);
    }
    return impacts[0];
  }
  assert.equal(bounce(false),-C.spring.bounce);
  assert.equal(bounce(true),-C.spring.slamBounce);
});

test('fragile pots award once and their debris bounces against the roof', () => {
  const roof={x:0,y:410,w:680,kind:'roof'};
  const world=isolated([roof]),p=world.state.player;
  const pot={x:181,y:410,w:28,h:37,kind:'pot'};world.state.hazards.push(pot);
  Object.assign(p,{y:384,vy:75,grounded:false,coyote:0});
  advance(world,.09,{dive:true});
  assert.equal(world.state.phase,'play');assert.ok(pot.broken);
  assert.equal(world.state.score,C.course.potPoints);
  const chip=world.state.particles.find(mote=>mote.kind==='debris'&&mote.life>0);
  assert.ok(chip);
  Object.assign(chip,{x:240,y:roof.y-chip.size*.5-.1,vx:0,vy:140});
  world.update(step);assert.ok(chip.vy<0);
  assert.equal(world.state.score,C.course.potPoints);
});

test('the swing holds a fixed pendulum radius and releases with tangent momentum', () => {
  const world=isolated(),s=world.state,p=s.player;
  const hook={x:300,y:230,used:false};s.hooks.push(hook);
  Object.assign(p,{x:230,y:325,vy:120,grounded:false,coyote:0});
  world.update(step,{jump:true});
  assert.equal(p.movement,'swinging');assert.equal(p.swing.hook,hook);
  const {angle,length}=p.swing;
  advance(world,.23,{jump:true});
  assert.notEqual(p.swing.angle,angle);
  assert.ok(Math.abs(Math.hypot(p.x-hook.x,p.y-C.swing.fistHeight-hook.y)-length)<1e-7);
  const before=p.vx;world.update(step);
  assert.equal(p.swing,null);
  assert.ok(p.vx>=Math.min(C.runner.maxSpeed,before+C.swing.launchBoost)-2);
  assert.ok(s.flow>.15&&hook.used);
});

test('gliding amplifies updraft lift and forward speed', () => {
  const plain=isolated(),glide=isolated();
  for(const world of [plain,glide]) {
    world.state.winds.push({x:110,y:130,w:400,h:350});
    Object.assign(world.state.player,{y:365,vy:80,grounded:false,coyote:0});
  }
  advance(plain,.16);advance(glide,.16,{jump:true});
  assert.equal(glide.state.player.movement,'gliding');
  assert.ok(glide.state.player.vy<0&&glide.state.player.y<plain.state.player.y);
  assert.ok(glide.state.player.vx>plain.state.player.vx);
});

test('crumbling ledges lose support and nearby Lums spring into the runner', () => {
  const ledge={x:120,y:330,w:250,kind:'crumble',countdown:null,fallV:0,fallY:0};
  const world=isolated([ledge]),s=world.state;
  Object.assign(s.player,{y:330,grounded:true});
  const lum={x:250,y:300,kind:'lum',value:10};s.collectibles.push(lum);
  world.update(step);
  assert.ok(ledge.countdown>0&&lum.x<250&&lum.vx<0);
  advance(world,C.course.crumbleTime+.08);
  assert.ok(ledge.falling&&ledge.fallY>0&&!s.player.grounded);
  assert.equal(s.score,10);
});

test('limb, scarf and camera springs react to air time without changing the collision body', () => {
  const world=isolated([{x:0,y:410,w:800,kind:'roof'}]);
  const {state}=world,p=state.player;
  const before=p.limbs[0].x;
  advance(world,.32,{jump:true});
  assert.notEqual(p.limbs[0].x,before);assert.equal(p.scarf.length,C.rig.scarfNodes);
  for(let i=1;i<p.scarf.length;i++)assert.ok(Math.hypot(p.scarf[i].x-p.scarf[i-1].x,p.scarf[i].y-p.scarf[i-1].y)<C.rig.scarfSegment*1.5);
  assert.ok(state.cameraY<0&&state.zoom<1);
  assert.deepEqual([p.w,p.h],[24,42]);
});

test('Lums score exactly 10, rare artefacts score exactly 50, and each is collected once', () => {
  const events = [];
  const world = createWorld({ onEvent: type => events.push(type) });
  world.state.collectibles = [
    { x: 182, y: 380, kind: 'lum', value: 10, collected: false },
    { x: 182, y: 380, kind: 'artifact', value: 50, collected: false }
  ];
  world.update(step);
  assert.equal(world.state.score, 60);
  advance(world, .1);
  assert.equal(world.state.score, 60);
  assert.deepEqual(events, ['lum', 'artifact']);
});

test('a high jump can reach a rare artefact above the rooftops', () => {
  const world = createWorld();
  world.state.collectibles = [{ x: 275, y: 273, kind: 'artifact', value: 50, collected: false }];
  advance(world, .55, { jump: true });
  assert.equal(world.state.score, 50);
});

test('chimneys, spikes, patrols, and falls end the run and freeze its score and position', () => {
  for (const kind of ['chimney', 'spikes', 'patrol', 'fall']) {
    const world = createWorld();
    if (kind === 'fall') world.state.player.y = C.collision.fallY+1;
    else world.state.hazards = [{ x: 180, y: 410, w: 46, h: 40, phase: 0, kind }];
    world.update(step);
    assert.equal(world.state.phase, 'over', kind);
    const x = world.state.player.x;
    const score = world.state.score;
    advance(world, 1, { jump: true });
    assert.equal(world.state.player.x, x);
    assert.equal(world.state.score, score);
  }
});

test('score opens the two later eras and palette interpolation is continuous at every boundary', () => {
  assert.deepEqual([eraAt(199), eraAt(200), eraAt(649), eraAt(650)], [0, 1, 1, 2]);
  assert.equal(paletteStage(200).blend, 0);
  assert.ok(paletteStage(349.99).blend > .999);
  assert.equal(paletteStage(350).from, 1);
  assert.equal(paletteStage(650).blend, 0);
  assert.equal(paletteStage(800).blend, 1);
  const events = [];
  const world = createWorld({ onEvent: type => events.push(type) });
  world.state.score = 190;
  world.state.collectibles = [{ x: 182, y: 380, kind: 'lum', value: 10 }];
  world.update(step);
  assert.equal(world.state.era, 1);
  assert.ok(events.includes('era'));
  assert.ok(world.state.visualScore < world.state.score, 'the art eases toward the new palette');
});

test('reduced motion changes decoration without changing course generation or movement', () => {
  const normal = createWorld(), reduced = createWorld({ reducedMotion: true });
  for (let i = 0; i < 420; i++) { normal.update(step); reduced.update(step); }
  assert.equal(normal.state.player.x, reduced.state.player.x);
  assert.equal(normal.state.player.y, reduced.state.player.y);
  assert.equal(normal.state.score, reduced.state.score);
  assert.equal(JSON.stringify(normal.state.platforms), JSON.stringify(reduced.state.platforms));
  assert.equal(JSON.stringify(normal.state.hazards), JSON.stringify(reduced.state.hazards));
});

test('fixed steps keep travel consistent across display cadences from 60 to 360 Hz', () => {
  function simulate(hz) {
    const world = createWorld();
    for (let frame=0;frame<hz*2;frame++)world.update(1/hz,{jump:true});
    const {player,score,camera,cameraY,time}=world.state;
    return [player.x,player.y,score,camera,cameraY,time];
  }
  const reference = simulate(60);
  for (const hz of [75,90,120,144,165,240,360])assert.deepEqual(simulate(hz),reference);
  const stalled=createWorld();stalled.update(4);
  assert.ok(stalled.state.time<=C.timing.maxDelta+1e-9);
});

test('a sustained jump-only run reaches the neon era while all course and particle pools stay bounded', () => {
  const world = createWorld();
  let mode='gap',started=0,landingX=0,held=false;
  let maxPlatforms = 0, maxItems = 0, maxHazards = 0;
  for (let frame = 0; frame < 120 * 38; frame++) {
    const state = world.state, p = state.player;
    let jump = false;
    if(p.swing)jump=p.x<p.swing.hook.x+36;
    else if(p.grounded) {
      const support=state.platforms.find(r=>!r.falling&&p.x>=r.x-.02&&p.x<=r.x+r.w+.02&&Math.abs(roofHeight(r,p.x)-p.y)<1.65);
      const edge=support ? support.x+support.w : Infinity;
      const hazard=state.hazards.find(h=>!h.broken&&hazardX(h,state.time)-p.x>-10&&hazardX(h,state.time)-p.x<73&&Math.abs(h.y-p.y)<36);
      if(!held&&(hazard||edge-p.x<46)) {
        mode=hazard?'hazard':'gap';started=state.time;jump=true;
        landingX=(state.platforms.find(r=>['roof','slope'].includes(r.kind)&&r.x>edge)?.x??edge+190)+32;
      }
    } else if(p.wallTime>0&&!held) {jump=true;mode='gap';landingX=p.wall.x+38;}
    else jump=mode==='gap'?p.x<landingX:state.time-started<.08;
    world.update(step, { jump });
    held=jump;
    maxPlatforms = Math.max(maxPlatforms, state.platforms.length);
    maxItems = Math.max(maxItems, state.collectibles.length);
    maxHazards = Math.max(maxHazards, state.hazards.length);
    assert.equal(state.phase, 'play', state.cause);
  }
  assert.equal(world.state.era, 2);
  assert.ok(world.state.score >= 650);
  assert.ok(maxPlatforms < 10 && maxItems < 40 && maxHazards < 8);
  assert.equal(world.state.particles.length, 128);
});

test('high scores survive replay and reload; invalid or unavailable storage never blocks play', () => {
  const values = new Map(); let writes = 0;
  const storage = { getItem: key => values.get(key), setItem: (key, value) => { writes++; values.set(key, value); } };
  const record = createScoreStore(storage);
  record.record(60); record.save(); record.save(); record.record(10); record.save();
  assert.equal(writes, 1);
  assert.equal(createScoreStore(storage).value, 60);
  for (const invalid of ['NaN', '-50', 'Infinity', '1.5', '9999999999999999999']) {
    assert.equal(createScoreStore({ getItem: () => invalid }).value, 0);
  }
  const blocked = createScoreStore({ getItem() { throw Error('denied'); }, setItem() { throw Error('quota'); } });
  blocked.record(80); blocked.save();
  assert.equal(blocked.value, 80);
});

class Events {
  listeners = new Map();
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(fn); }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  fire(type, detail = {}) {
    const event = { type, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...detail };
    for (const fn of [...this.listeners.get(type) || []]) fn(event);
    return event;
  }
}
function fixture() {
  const window = new Events(), document = new Events(), media = new Events();
  const classes = new Set(), pending = new Map(), observers = [];
  const values = new Map(), stats = { paints: 0, disconnected: 0 };
  document.documentElement = { classList: { contains: value => classes.has(value) } };
  document.hidden = false;
  class Element extends Events {
    textContent = ''; hidden = false; attributes = new Map(); dataset = {}; captures = new Set();
    focus() { const previous = document.activeElement; document.activeElement = this; if (previous && previous !== this) previous.fire('blur'); }
    blur() { if (document.activeElement === this) { document.activeElement = document.body; this.fire('blur'); } }
    setAttribute(name, value) { this.attributes.set(name, value); }
    getBoundingClientRect() { return this.box || { left: 0, top: 0, right: 960, bottom: 540, width: 960, height: 540 }; }
    scrollIntoView() {}
    hasPointerCapture(id) { return this.captures.has(id); }
    setPointerCapture(id) { this.captures.add(id); }
    releasePointerCapture(id) { this.captures.delete(id); }
  }
  const selectors = ['.ftr-canvas', '.ftr-overlay', '[data-ftr-heading]', '[data-ftr-description]', '[data-ftr-start]', '[data-ftr-pause]', '[data-ftr-jump]', '[data-ftr-dive]', '[data-ftr-status]', '[data-ftr-score]', '[data-ftr-best]', '[data-ftr-distance]', '[data-ftr-era]', '[data-ftr-movement]', '[data-ftr-restart]'];
  const nodes = new Map(selectors.map(selector => [selector, new Element()]));
  const root = new Element(); root.dataset.state = 'idle'; root.querySelector = selector => nodes.get(selector);
  document.body = new Element(); document.activeElement = document.body; document.querySelector = () => null;
  let id = 0;
  window.innerWidth = 960; window.innerHeight = 540;
  window.requestAnimationFrame = fn => { pending.set(++id, fn); return id; };
  window.cancelAnimationFrame = key => pending.delete(key);
  window.matchMedia = () => media;
  window.localStorage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  window.IntersectionObserver = class { constructor(callback) { this.callback = callback; observers.push(this); } observe() {} disconnect() { stats.disconnected++; } };
  window.ResizeObserver = class { observe() {} disconnect() { stats.disconnected++; } };
  vm.runInNewContext(worldSource, { window });
  window.FrenchTouchRunner.createRenderer = () => ({ draw() { stats.paints++; }, resize() {}, get paints() { return stats.paints; } });
  vm.runInNewContext(gameSource, { window, document });
  const game = window.FrenchTouchRunner.createGame(root);
  const frame = timestamp => { const batch = [...pending.values()]; pending.clear(); batch.forEach(fn => fn(timestamp)); };
  const intersect = visible => observers[0].callback([{ isIntersecting: visible, intersectionRatio: visible ? 1 : 0 }]);
  return { window, document, media, classes, game, root, nodes, canvas: nodes.get('.ftr-canvas'), pending, frame, intersect, stats, values };
}

test('only focused active play captures Arrow and Space keys, and repeated starts keep one frame', () => {
  const f = fixture();
  assert.equal(f.pending.size, 0);
  assert.equal(f.canvas.fire('keydown', { code: 'Space' }).defaultPrevented, false);
  f.game.start(); f.game.start();
  assert.equal(f.pending.size, 1);
  for (const code of ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW']) assert.equal(f.canvas.fire('keydown', { code }).defaultPrevented, true);
  assert.equal(f.canvas.fire('keydown', { code: 'Tab' }).defaultPrevented, false);
  assert.equal(f.canvas.fire('keydown', { code: 'ArrowRight', ctrlKey: true }).defaultPrevented, false);
  f.game.pause({ release: true });
  assert.equal(f.pending.size, 0);
  assert.equal(f.canvas.fire('keydown', { code: 'ArrowDown' }).defaultPrevented, false);
});

test('Escape releases focus and held jump, with zero inactive paints or paused-time simulation', () => {
  const f = fixture(); f.game.start();
  f.canvas.fire('keydown', { code: 'Space' }); f.frame(0); f.frame(17);
  f.canvas.fire('keydown', { code: 'Escape' });
  assert.equal(f.document.activeElement, f.nodes.get('[data-ftr-pause]'));
  assert.equal(f.pending.size, 0);
  const paints = f.stats.paints, time = f.game.state.time;
  f.frame(60000); assert.equal(f.stats.paints, paints);
  f.game.start(); f.frame(60000); f.frame(60017);
  assert.ok(f.game.state.time - time < .02);
  assert.equal(f.game.state.player.gliding, false);
});

test('blur, offscreen scrolling, hidden pages, and window focus loss cancel the loop until explicit resume', () => {
  for (const leave of [f => f.canvas.blur(), f => f.intersect(false), f => f.window.fire('blur'), f => { f.document.hidden = true; f.document.fire('visibilitychange'); }]) {
    const f = fixture(); f.game.start(); leave(f);
    assert.equal(f.pending.size, 0);
    assert.equal(f.game.running, false);
    f.document.hidden = false; f.document.fire('visibilitychange'); f.intersect(true); f.window.fire('focus');
    assert.equal(f.pending.size, 0);
  }
  const offscreen = fixture();
  offscreen.canvas.box = { left: 0, right: 960, top: 700, bottom: 1240, width: 960, height: 540 };
  offscreen.game.start(); assert.equal(offscreen.pending.size, 0);
});

test('pointer cancellation and touch release clear jump; idle motion preference changes stay idle', () => {
  const f = fixture(); f.game.start();
  f.canvas.fire('pointerdown', { button: 0, pointerId: 1 }); f.frame(0); f.frame(17);
  assert.ok(f.game.state.player.vy < 0);
  f.canvas.fire('pointercancel'); f.frame(34);
  assert.ok(f.game.state.player.vy > -250, 'release cuts the upward jump');
  f.game.pause({ release: true });
  f.media.matches = true; f.media.fire('change');
  assert.equal(f.game.state.reducedMotion, true);
  assert.equal(f.pending.size, 0);
  f.classes.add('motion-full'); f.window.fire('lart-motion-change');
  assert.equal(f.game.state.reducedMotion, false);
});

test('keyboard jump and dive taps between rendered frames are applied once', () => {
  const f=fixture();f.game.start();f.frame(0);
  f.canvas.fire('keydown',{code:'Space'});f.canvas.fire('keyup',{code:'Space'});
  f.frame(17);
  assert.ok(f.game.state.player.vy<0&&f.game.state.player.vy>-C.jump.speed*.55);
  f.frame(50);f.frame(83);f.frame(116);
  f.canvas.fire('keydown',{code:'KeyS'});f.canvas.fire('keyup',{code:'KeyS'});
  f.frame(133);
  assert.equal(f.game.state.player.movement,'diving');
  assert.equal(f.nodes.get('[data-ftr-movement]').textContent,'Plongeon');
  f.game.destroy();
});

test('game over saves the record and stops rendering; replay resets the score and keeps the record', () => {
  const f = fixture(); f.game.start();
  f.game.state.score = 90;
  f.game.state.hazards = [{ x: 180, y: 410, w: 28, h: 40, kind: 'chimney' }];
  f.frame(0); f.frame(17);
  assert.equal(f.game.state.phase, 'over');
  assert.equal(f.pending.size, 0);
  assert.equal(f.nodes.get('[data-ftr-start]').textContent, 'Rejouer');
  assert.equal(f.game.highScore, 90);
  assert.ok([...f.values.values()].includes('90'));
  f.game.start();
  assert.equal(f.game.state.phase, 'play');
  assert.equal(f.game.state.score, 0);
  assert.equal(f.game.highScore, 90);
});

test('page cache pauses; teardown disconnects observers and all input listeners', () => {
  const f = fixture(); f.game.start();
  f.window.fire('pagehide', { persisted: true });
  assert.equal(f.pending.size, 0);
  assert.equal(f.stats.disconnected, 0);
  f.game.start(); f.window.fire('pagehide', { persisted: false });
  assert.equal(f.pending.size, 0);
  assert.equal(f.stats.disconnected, 2);
  assert.equal(f.canvas.listeners.get('keydown').size, 0);
  assert.equal(f.document.listeners.get('visibilitychange').size, 0);
  f.game.start(); assert.equal(f.pending.size, 0);
});
