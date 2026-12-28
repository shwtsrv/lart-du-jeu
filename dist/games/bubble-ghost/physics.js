(() => {
  'use strict';
  const width = 960;
  const height = 540;
  const step = 1 / 120;
  const candleBreathTime = .25;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const frame = [
    { x: 20, y: 20, w: 920, h: 20 }, { x: 20, y: 500, w: 920, h: 20 },
    { x: 20, y: 40, w: 20, h: 460 }, { x: 920, y: 40, w: 20, h: 460 }
  ];
  const levels = [
    {
      name: 'Le couloir des bougies', hint: 'Approchez de la bougie et soufflez pour l’éteindre. Placez-vous ensuite derrière la bulle pour la pousser vers la sortie.',
      start: { x: 140, y: 270 }, exit: { x: 883, y: 270 },
      walls: [...frame, { x: 40, y: 40, w: 880, h: 100 }, { x: 40, y: 400, w: 880, h: 100 },
        { x: 480, y: 140, w: 60, h: 38 }, { x: 484, y: 338, w: 52, h: 62 }],
      candles: [{ x: 510, y: 291, h: 47 }], spikes: [], currents: [], gate: null
    },
    {
      name: 'Les courants contraires', hint: 'Les flèches montrent où le courant pousse la bulle. Passez sous le premier mur, puis au-dessus du second et éteignez la bougie.',
      start: { x: 140, y: 150 }, exit: { x: 883, y: 345 },
      walls: [...frame, { x: 300, y: 40, w: 36, h: 300 }, { x: 600, y: 200, w: 36, h: 300 },
        { x: 744, y: 40, w: 52, h: 164 }, { x: 748, y: 365, w: 44, h: 135 }],
      candles: [{ x: 770, y: 317, h: 48 }],
      spikes: [[336, 265, 352, 278, 336, 291], [600, 225, 584, 238, 600, 251]],
      currents: [{ x: 370, y: 357, w: 175, h: 100, ax: 48, ay: -70, phase: 0 }, { x: 568, y: 80, w: 153, h: 105, ax: -74, ay: 34, phase: 2 }], gate: null
    },
    {
      name: 'Le passage des heures', hint: 'Franchissez la herse mobile, puis éteignez la bougie gardienne pour libérer l’accès à SORTIE.',
      start: { x: 140, y: 275 }, exit: { x: 883, y: 275 },
      walls: [...frame, { x: 460, y: 40, w: 38, h: 180 }, { x: 460, y: 330, w: 38, h: 170 },
        { x: 688, y: 40, w: 44, h: 124 }, { x: 688, y: 325, w: 44, h: 175 }],
      candles: [{ x: 710, y: 277, h: 48 }],
      spikes: [[644, 40, 659, 68, 674, 40], [790, 500, 805, 472, 820, 500]],
      currents: [], gate: { x: 460, y: 252, w: 38, h: 45, travel: 68, speed: 1.2 }
    }
  ];

  function circleRect(circle, rect) {
    const dx = circle.x - clamp(circle.x, rect.x, rect.x + rect.w);
    const dy = circle.y - clamp(circle.y, rect.y, rect.y + rect.h);
    return dx * dx + dy * dy <= circle.r * circle.r;
  }
  function circleTriangle(circle, points) {
    let positive = false;
    let negative = false;
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      const ax = points[i * 2], ay = points[i * 2 + 1];
      const bx = points[j * 2], by = points[j * 2 + 1];
      const cross = (bx - ax) * (circle.y - ay) - (by - ay) * (circle.x - ax);
      positive ||= cross > 0;
      negative ||= cross < 0;
      const dx = bx - ax, dy = by - ay;
      const t = clamp(((circle.x - ax) * dx + (circle.y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
      if (Math.hypot(circle.x - ax - t * dx, circle.y - ay - t * dy) <= circle.r) return true;
    }
    return !(positive && negative);
  }
  function gateAt(level, time) {
    return level.gate ? { ...level.gate, y: level.gate.y + Math.sin(time * level.gate.speed) * level.gate.travel } : null;
  }
  function currentAt(current, time) {
    return { ...current, x: current.x + Math.sin(time * .7 + current.phase) * 20, strength: .82 + .18 * Math.sin(time * 1.3 + current.phase) };
  }
  function lightCandle({ x, y, h }) {
    const flameY = y - 18;
    return {
      x, y, h, flameY, wickY: y - 8, lit: true, breath: 0, bend: 0,
      body: { x: x - 9, y, w: 18, h },
      heat: { x: x - 13, y: flameY - 95, w: 26, h: 95 }
    };
  }
  function hitsCandle(bubble, candle) {
    return circleRect(bubble, candle.body) || (candle.lit && (
      circleRect(bubble, candle.heat) || Math.hypot(bubble.x - candle.x, bubble.y - candle.flameY) <= bubble.r + 12
    ));
  }

  function createWorld({ onEvent = () => {}, reducedMotion = false } = {}) {
    const ghost = { x: 80, y: 270, px: 80, py: 270, aimX: 1, aimY: 0, r: 18 };
    const bubble = { x: 140, y: 270, px: 140, py: 270, vx: 0, vy: 0, r: 13 };
    const particles = Array.from({ length: 160 }, () => ({ life: 0, maxLife: 1, x: 0, y: 0, vx: 0, vy: 0, kind: null }));
    const state = { level: 0, phase: 'play', elapsed: 0, time: 0, deaths: 0, delay: 0, blowing: false, inRange: false, candleInRange: false, candleTarget: null, candles: [], ghost, bubble, particles, reducedMotion };
    let particleIndex = 0;
    let effectSeed = 17;
    const random = () => { effectSeed = (effectSeed * 16807) % 2147483647; return (effectSeed - 1) / 2147483646; };
    const emit = type => onEvent(type, state);
    function spawnParticle(x, y, vx, vy, life, kind) {
      const particle = particles[particleIndex];
      particleIndex = (particleIndex + 1) % particles.length;
      Object.assign(particle, { x, y, vx, vy, life, maxLife: life, kind });
    }
    function burst(x, y, kind) {
      const count = state.reducedMotion ? 16 : 38;
      for (let i = 0; i < count; i++) {
        const angle = random() * Math.PI * 2;
        const speed = 28 + random() * 100;
        spawnParticle(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, .4 + random() * .45, kind);
      }
    }
    function placeAtStart() {
      const start = levels[state.level].start;
      Object.assign(bubble, { x: start.x, y: start.y, px: start.x, py: start.y, vx: 0, vy: 0 });
      Object.assign(ghost, { x: start.x - 64, y: start.y, px: start.x - 64, py: start.y, aimX: 1, aimY: 0 });
      state.blowing = state.inRange = state.candleInRange = false;
      state.candleTarget = null;
    }
    function loadLevel(index) {
      state.level = index;
      state.time = 0;
      state.phase = 'play';
      state.delay = 0;
      state.candles = levels[index].candles.map(lightCandle);
      particles.forEach(particle => { particle.life = 0; });
      placeAtStart();
    }
    function pop() {
      if (state.phase !== 'play') return;
      state.phase = 'popped';
      state.delay = .72;
      state.deaths++;
      state.blowing = false;
      burst(bubble.x, bubble.y, 'pop');
      emit('pop');
    }
    function findCandleTarget(bubbleDistance) {
      let nearest = null;
      let nearestDistance = Infinity;
      for (const candle of state.candles) {
        if (!candle.lit) continue;
        const distance = Math.hypot(candle.x - ghost.x, candle.wickY - ghost.y);
        if (distance <= 165 && distance < nearestDistance &&
            (distance < bubbleDistance || bubbleDistance > 95 || distance <= 140)) {
          nearest = candle;
          nearestDistance = distance;
        }
      }
      return nearest;
    }
    function aimAt(x, y) {
      const dx = x - ghost.x, dy = y - ghost.y;
      const distance = Math.hypot(dx, dy);
      if (distance === 0) return;
      ghost.aimX = dx / distance;
      ghost.aimY = dy / distance;
    }
    function update(dt, input = {}) {
      if (state.phase === 'won' || !Number.isFinite(dt) || dt <= 0) return;
      dt = Math.min(dt, step);
      state.elapsed += dt;
      state.time += dt;
      ghost.px = ghost.x; ghost.py = ghost.y;
      bubble.px = bubble.x; bubble.py = bubble.y;
      for (const particle of particles) {
        if (particle.life <= 0) continue;
        particle.life -= dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
      }
      if (state.phase !== 'play') {
        state.delay -= dt;
        if (state.delay <= 0) {
          if (state.phase === 'popped') {
            placeAtStart();
            state.phase = 'play';
            emit('respawn');
          } else {
            loadLevel(state.level + 1);
            emit('level');
          }
        }
        return;
      }
      const level = levels[state.level];
      const moveX = input.target ? clamp(input.target.x, 38, width - 38) - ghost.x : input.x || 0;
      const moveY = input.target ? clamp(input.target.y, 38, height - 38) - ghost.y : input.y || 0;
      const length = Math.hypot(moveX, moveY);
      if (length > 0) {
        const travel = input.target ? Math.min(length, 250 * dt) : 250 * dt;
        ghost.x += moveX / length * travel;
        ghost.y += moveY / length * travel;
      }
      ghost.x = clamp(ghost.x, 38, width - 38);
      ghost.y = clamp(ghost.y, 38, height - 38);
      const dx = bubble.x - ghost.x, dy = bubble.y - ghost.y;
      const bubbleDistance = Math.hypot(dx, dy);
      state.blowing = Boolean(input.blow);
      state.inRange = bubbleDistance <= 145;
      const lockedCandle = findCandleTarget(bubbleDistance);
      state.candleInRange = false;
      let extinguished = 0;
      for (const candle of state.candles) {
        if (!candle.lit) continue;
        const cx = candle.x - ghost.x;
        const distance = Math.hypot(cx, candle.wickY - ghost.y);
        const inReach = candle === lockedCandle || distance <= 155;
        candle.breath = state.blowing && inReach ? candle.breath + dt : 0;
        if (candle.breath >= candleBreathTime) {
          candle.lit = false;
          burst(candle.x, candle.flameY, 'smoke');
          extinguished++;
        } else {
          state.candleInRange ||= inReach;
          candle.bend = cx / Math.max(1, distance);
        }
      }
      state.candleTarget = lockedCandle?.lit === false ? findCandleTarget(bubbleDistance) : lockedCandle;
      state.candleInRange ||= Boolean(state.candleTarget);
      let ax = 0, ay = -3.5;
      if (state.blowing && !state.candleTarget && state.inRange && bubbleDistance > 0) {
        const force = 185 * (1 - bubbleDistance / 260);
        ax += dx / bubbleDistance * force;
        ay += dy / bubbleDistance * force;
      }
      for (const current of level.currents) {
        const flow = currentAt(current, state.time);
        if (circleRect(bubble, flow)) {
          ax += flow.ax * flow.strength;
          ay += flow.ay * flow.strength;
        }
      }
      const damping = Math.exp(-1.35 * dt);
      bubble.vx = clamp((bubble.vx + ax * dt) * damping, -115, 115);
      bubble.vy = clamp((bubble.vy + ay * dt) * damping, -115, 115);
      bubble.x += bubble.vx * dt;
      bubble.y += bubble.vy * dt;
      aimAt(state.candleTarget?.x ?? bubble.x, state.candleTarget?.wickY ?? bubble.y);
      for (let i = 0; i < extinguished; i++) emit('extinguish');
      const gate = gateAt(level, state.time);
      if (level.walls.some(wall => circleRect(bubble, wall)) ||
          level.spikes.some(spike => circleTriangle(bubble, spike)) ||
          (gate && circleRect(bubble, gate)) ||
          state.candles.some(candle => hitsCandle(bubble, candle))) {
        pop();
        return;
      }
      if (Math.hypot(bubble.x - level.exit.x, bubble.y - level.exit.y) < 27) {
        state.blowing = false;
        burst(bubble.x, bubble.y, 'win');
        if (state.level === levels.length - 1) {
          state.phase = 'won';
          emit('win');
        } else {
          state.phase = 'transition';
          state.delay = .9;
          emit('exit');
        }
      }
    }
    loadLevel(0);
    return {
      state, update,
      restart() { state.elapsed = state.deaths = 0; loadLevel(0); },
      setReducedMotion(value) { state.reducedMotion = Boolean(value); }
    };
  }
  window.BubbleGhost = { width, height, step, levels, candleBreathTime, circleRect, circleTriangle, gateAt, currentAt, createWorld };
})();
