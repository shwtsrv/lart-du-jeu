(() => {
  'use strict';
  const { width, height, left, right, top } = window.LartVeraCruz;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function createCamera() {
    const camera = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0 };
    return {
      camera,
      kick(nx, ny, force) {
        camera.vx = clamp(camera.vx + nx * force, -340, 340);
        camera.vy = clamp(camera.vy + ny * force, -340, 340);
      },
      update(dt) {
        camera.px = camera.x; camera.py = camera.y;
        camera.vx -= (camera.x * 385 + camera.vx * 17) * dt;
        camera.vy -= (camera.y * 385 + camera.vy * 17) * dt;
        camera.x += camera.vx * dt; camera.y += camera.vy * dt;
      },
      clear() { camera.x = camera.y = camera.px = camera.py = camera.vx = camera.vy = 0; }
    };
  }

  function createEffects(state) {
    const view = createCamera();
    const particles = Array.from({ length: 128 }, () => ({ life: 0 }));
    const waves = Array.from({ length: 18 }, () => ({ life: 0 }));
    const traces = Array.from({ length: 12 }, () => ({ life: 0 }));
    const popups = Array.from({ length: 24 }, () => ({ life: 0 }));
    const spools = [336, 624].map((x, i) => ({ x, y: 179, angle: 0, previous: 0, direction: i ? -1 : 1, kick: 0, flash: 0 }));
    const scan = { life: 0 }, pickup = { life: 0 };
    const fx = { camera: view.camera, particles, waves, traces, popups, spools, scan, pickup, age: 0, hudPulse: 0 };
    let particleIndex = 0, waveIndex = 0, traceIndex = 0, popupIndex = 0, seed = 17;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

    function emitParticles(x, y, nx, ny, color, count, shard) {
      if (state.reducedMotion) count = shard ? 0 : Math.ceil(count / 4);
      const heading = Math.atan2(ny, nx);
      for (let i = 0; i < count; i++) {
        const particle = particles[particleIndex];
        particleIndex = (particleIndex + 1) % particles.length;
        const angle = heading + (random() - .5) * (shard ? 3.4 : 2.6);
        const speed = (shard ? 80 : 100) + random() * (shard ? 210 : 270);
        particle.x = particle.px = x + (random() - .5) * (shard ? 20 : 3);
        particle.y = particle.py = y;
        particle.vx = Math.cos(angle) * speed;
        particle.vy = Math.sin(angle) * speed - (shard ? 90 : 0);
        particle.angle = particle.previousAngle = random() * Math.PI;
        particle.spin = (random() - .5) * 22;
        particle.life = particle.maxLife = shard ? .7 + random() * .55 : .14 + random() * .21;
        particle.size = shard ? 4 + Math.floor(random() * 6) : 2 + Math.floor(random() * 3);
        particle.color = color;
        particle.shard = shard;
      }
    }

    function wave(x, y, color, radius) {
      const ring = waves[waveIndex];
      waveIndex = (waveIndex + 1) % waves.length;
      ring.x = x; ring.y = y; ring.color = color; ring.radius = radius;
      ring.life = ring.maxLife = state.reducedMotion ? .16 : .42;
    }

    function popup(x, y, text, color) {
      const label = popups[popupIndex];
      popupIndex = (popupIndex + 1) % popups.length;
      label.halfWidth = text.length * (text === 'OVERDRIVE!' ? 8 : 6.4) + 6;
      label.x = clamp(x, label.halfWidth + 16, width - label.halfWidth - 16);
      label.y = clamp(y, 29, height - 25);
      label.text = text; label.color = color;
      const baseline = clamp(label.y - 43, 32, height - 30);
      label.targetY = baseline;
      for (const offset of [0, -24, 24, -48, 48, -72, 72, -96, 96]) {
        const line = baseline + offset;
        if (line < 28 || line > height - 25) continue;
        if (popups.some(other => other !== label && other.life > .22 && Math.abs(line - other.targetY) < 23 &&
            Math.abs(label.x - other.x) < label.halfWidth + other.halfWidth)) continue;
        label.targetY = line;
        break;
      }
      label.life = label.maxLife = .88;
    }

    function impact(x, y, nx, ny, color, { sparks = 9, shards = 0, force = 45, radius = 0, trace = 0 } = {}) {
      emitParticles(x, y, -nx, -ny, color, sparks, false);
      if (shards) emitParticles(x, y, nx, ny, color, shards, true);
      if (radius) wave(x, y, color, radius);
      if (trace) {
        const mark = traces[traceIndex];
        traceIndex = (traceIndex + 1) % traces.length;
        const life = state.reducedMotion ? .12 : .27;
        Object.assign(mark, { x, y, angle: Math.atan2(ny, nx) + Math.PI / 2, color, span: trace, life, maxLife: life });
      }
      if (!state.reducedMotion) view.kick(nx, ny, force);
    }

    function sweep(color, duration, upward = false) {
      if (!state.reducedMotion) Object.assign(scan, { color, upward, life: duration, maxLife: duration });
    }

    function chargePaddle(color, offset) {
      const life = state.reducedMotion ? .28 : .54;
      Object.assign(pickup, { color, offset, life, maxLife: life });
    }

    function joltSpools(x, y) {
      if (state.level !== 0 || state.reducedMotion) return;
      for (const spool of spools) {
        if (Math.hypot(x - spool.x, y - spool.y) > 126) continue;
        spool.kick = 13; spool.flash = .25;
        emitParticles(spool.x, spool.y, spool.direction, -.4, 'cyan', 5, false);
      }
    }

    function update(dt) {
      fx.age += dt;
      fx.hudPulse = Math.max(0, fx.hudPulse - dt * 3.1);
      view.update(dt);
      scan.life = Math.max(0, scan.life - dt);
      pickup.life = Math.max(0, pickup.life - dt);
      for (const ring of waves) if (ring.life > 0) ring.life -= dt;
      for (const trace of traces) if (trace.life > 0) trace.life -= dt;
      for (const label of popups) if (label.life > 0) label.life -= dt;
      for (const spool of spools) {
        spool.previous = spool.angle;
        spool.flash = Math.max(0, spool.flash - dt);
        if (state.level !== 0 || state.reducedMotion) continue;
        spool.angle += spool.direction * (.65 + state.multiplier * .63 + spool.kick) * dt;
        spool.kick *= Math.exp(-14 * dt);
      }
      for (const particle of particles) {
        if (particle.life <= 0) continue;
        particle.life -= dt;
        particle.px = particle.x; particle.py = particle.y; particle.previousAngle = particle.angle;
        particle.x += particle.vx * dt; particle.y += particle.vy * dt;
        particle.vy += (particle.shard ? 660 : 115) * dt;
        if (!particle.shard) continue;
        particle.angle += particle.spin * dt;
        const r = particle.size / 2;
        if (particle.x < left + r || particle.x > right - r) {
          particle.x = clamp(particle.x, left + r, right - r);
          particle.vx *= -.59; particle.spin *= -.78;
        }
        if (particle.y < top + r) { particle.y = top + r; particle.vy = Math.abs(particle.vy) * .52; }
        const paddle = state.paddle;
        if (particle.py <= paddle.y - r && particle.y > paddle.y - r) {
          const t = (paddle.y - r - particle.py) / (particle.y - particle.py);
          const px = paddle.px + (paddle.x - paddle.px) * t;
          const at = particle.px + (particle.x - particle.px) * t;
          if (Math.abs(at - px) <= paddle.w / 2 + r) {
            particle.y = paddle.y - r;
            particle.vy *= -.54; particle.vx += (paddle.x - paddle.px) / dt * .17;
            particle.spin *= -.8;
          }
        }
        if (particle.y > height + r) particle.life = 0;
      }
    }

    function reset() {
      fx.age = fx.hudPulse = scan.life = pickup.life = 0;
      view.clear();
      for (const slots of [particles, waves, traces, popups]) for (const slot of slots) slot.life = 0;
      for (const spool of spools) spool.angle = spool.previous = spool.kick = spool.flash = 0;
      particleIndex = waveIndex = traceIndex = popupIndex = 0; seed = 17;
    }

    function reduce() {
      view.clear();
      scan.life = pickup.life = 0;
      for (const trace of traces) trace.life = 0;
      for (const particle of particles) if (particle.shard) particle.life = 0;
      for (const spool of spools) spool.kick = spool.flash = 0;
    }

    return { fx, impact, wave, popup, sweep, chargePaddle, update, reset, reduce, joltSpools };
  }

  window.LartVeraCruz.createEffects = createEffects;
})();
