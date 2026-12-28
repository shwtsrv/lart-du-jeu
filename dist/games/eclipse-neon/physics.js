(() => {
  'use strict';
  const { waves, rankFor } = window.EclipseNeon;
  const width = 960, height = 540, step = 1 / 120;
  const cx = 480, cy = 270, radius = 235, coreRadius = 38, playerRadius = 14;
  const moveSpeed = 280, dashSpeed = 760, dashDuration = .15, dashCooldown = .55, dashGrace = .05;
  const coreSlashDamage = 6, repulsorCooldown = 1.4, recoilRadius = 206, droneDamage = 10;
  const maxIntegrity = 6, hitProtection = .65, hitRadius = 95;
  const telegraphTime = .60, beamActiveTime = 1.1, beamHalfWidth = 10;
  const returnSpeed = 720, fanInterval = 2.4;
  const TAU = Math.PI * 2, EPSILON = 1e-8, trailLength = 7;
  const colors = { cyan: '#7eeeff', gold: '#ffe584', drone: '#fbc779', hit: '#ff7896', shield: '#ffb16f' };
  const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
  const decay = n => n > step + EPSILON ? n - step : 0;

  function contact(a, b, range) {
    const dx = a.px - b.px, dy = a.py - b.py;
    const vx = a.x - b.x - dx, vy = a.y - b.y - dy;
    const travel = vx * vx + vy * vy;
    const t = travel ? clamp(-(dx * vx + dy * vy) / travel, 0, 1) : 0;
    return (dx + vx * t) ** 2 + (dy + vy * t) ** 2 <= range ** 2;
  }

  function createWorld({ onEvent = () => {}, reducedMotion = false } = {}) {
    const player = {
      x: cx, y: cy + 160, px: cx, py: cy + 160, r: playerRadius,
      dx: 0, dy: -1, integrity: maxIntegrity, dashRemaining: 0, cooldown: 0, grace: 0, hitProtection: 0,
      trailX: new Float32Array(trailLength), trailY: new Float32Array(trailLength),
      trailIndex: 0, trailCount: 0, trailTicks: 0, trailLife: 0
    };
    const boss = { x: cx, y: cy, r: coreRadius, hp: 100, maxHp: 100, flash: 0, repulsor: 0, overdrive: false };
    const beam = { mode: 'off', angle: 0, age: 0, direction: 1, dx: 1, dy: 0 };
    const projectiles = Array.from({ length: 64 }, () => ({
      active: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, r: 11,
      kind: 'cyan', parryable: false, returned: false, damage: 0
    }));
    const drones = Array.from({ length: 12 }, () => ({
      active: false, x: 0, y: 0, px: 0, py: 0, angle: 0, orbit: 0, speed: 0, r: 14
    }));
    const particles = Array.from({ length: 128 }, () => ({
      x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 1, color: ''
    }));
    const pulses = Array.from({ length: 6 }, () => ({ x: 0, y: 0, reach: 0, life: 0, maxLife: 1, color: '' }));
    const state = {
      phase: 'play', wave: 0, waveTime: 0, elapsed: 0, hits: 0, streak: 0, multiplier: 1,
      score: 0, rank: null, transition: 0, reducedMotion,
      player, boss, beam, projectiles, drones, particles, pulses
    };
    let ticks = 0, waveTicks = 0, volleyIn = 0, fanAt = 0, dronesAt = 0, beamAt = 0, volley = 0;
    let sparkIndex = 0, pulseIndex = 0, seed = 42, dashBuffer = 0;
    const emit = name => onEvent(name, state);
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const playerAngle = () => Math.atan2(player.y - cy, player.x - cx);

    function burst(x, y, color, count) {
      if (state.reducedMotion) count = Math.ceil(count / 4);
      for (let i = 0; i < count; i++) {
        const spark = particles[sparkIndex];
        sparkIndex = (sparkIndex + 1) % particles.length;
        const angle = random() * TAU, speed = 35 + random() * 245;
        spark.x = x; spark.y = y; spark.vx = Math.cos(angle) * speed; spark.vy = Math.sin(angle) * speed;
        spark.life = spark.maxLife = .18 + random() * .42; spark.size = 1 + random() * 3; spark.color = color;
      }
    }

    function pulse(x, y, reach, color, seconds) {
      const ring = pulses[pulseIndex];
      pulseIndex = (pulseIndex + 1) % pulses.length;
      ring.x = x; ring.y = y; ring.reach = reach; ring.color = color; ring.life = ring.maxLife = seconds;
    }

    function clearAttacks() {
      for (const orb of projectiles) orb.active = false;
      for (const drone of drones) drone.active = false;
      beam.mode = 'off';
    }

    function clearTrail() {
      player.trailIndex = player.trailCount = player.trailTicks = player.trailLife = 0;
    }

    function loadWave(index) {
      clearAttacks();
      clearTrail();
      state.wave = index;
      state.phase = 'play';
      state.waveTime = state.transition = 0;
      waveTicks = volley = dashBuffer = 0;
      volleyIn = .36; fanAt = fanInterval; dronesAt = .72; beamAt = waves[index].beamDelay;
      beam.direction = 1;
      boss.hp = boss.maxHp = waves[index].maxHp;
      boss.flash = boss.repulsor = 0; boss.overdrive = false;
      player.x = player.px = cx; player.y = player.py = cy + 160;
      player.dx = 0; player.dy = -1;
      player.integrity = maxIntegrity;
      player.dashRemaining = player.cooldown = player.grace = player.hitProtection = 0;
    }

    function score(points) {
      state.multiplier = Math.min(3, ++state.streak);
      state.score += points * state.multiplier;
    }

    function strikeCore(damage) {
      boss.hp = Math.max(0, boss.hp - damage);
      boss.flash = .2;
      const color = waves[state.wave].neon;
      burst(cx, cy, color, 18);
      if (state.wave === 2 && boss.hp > 0 && boss.hp < 50 && !boss.overdrive) {
        boss.overdrive = true;
        pulse(cx, cy, radius, colors.shield, .6);
      }
      if (boss.hp) return;
      clearAttacks();
      player.cooldown = player.dashRemaining = dashBuffer = 0;
      clearTrail();
      burst(cx, cy, color, 54);
      pulse(cx, cy, radius, color, .72);
      if (state.wave === waves.length - 1) {
        state.phase = 'victory';
        state.rank = rankFor(state.hits);
        emit('victory');
      } else {
        state.phase = 'transition';
        state.transition = .75;
        emit('wave-clear');
      }
    }

    function hitPlayer() {
      if (player.grace || player.hitProtection) return;
      state.hits++;
      player.integrity--;
      state.streak = 0; state.multiplier = 1;
      player.hitProtection = hitProtection;
      for (const orb of projectiles) {
        if (orb.active && !orb.returned && Math.hypot(orb.x - player.x, orb.y - player.y) <= hitRadius) orb.active = false;
      }
      pulse(player.x, player.y, hitRadius, colors.hit, .32);
      burst(player.x, player.y, colors.hit, 15);
      if (player.integrity) {
        emit('hit');
      } else {
        state.phase = 'defeat';
        clearAttacks();
        clearTrail();
        player.cooldown = player.dashRemaining = dashBuffer = 0;
        emit('defeat');
      }
    }

    function fireOrb(wave, angle, speed, parryable) {
      const orb = projectiles.find(slot => !slot.active);
      if (!orb) return;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      orb.active = true; orb.parryable = parryable; orb.returned = false;
      orb.kind = parryable ? (wave.gold ? 'gold' : 'cyan') : 'hazard';
      orb.damage = parryable ? wave.parryDamage : 0;
      orb.vx = dx * speed; orb.vy = dy * speed;
      orb.x = orb.px = cx + dx * 57; orb.y = orb.py = cy + dy * 57;
    }

    function fireVolley(wave) {
      if (state.wave === 0) {
        const angle = Math.PI / 2 + volley * .36;
        for (let i = 0; i < wave.orbCount; i++) {
          fireOrb(wave, angle + i * TAU / wave.orbCount, wave.orbSpeed + i % 6 * 7, i % 4 === 0);
        }
      } else if (state.wave === 1) {
        const armSize = wave.orbCount / 2;
        for (let arm = 0; arm < 2; arm++) {
          const angle = arm ? Math.PI - volley * .37 : volley * .37;
          for (let i = 0; i < armSize; i++) {
            fireOrb(wave, angle + (i - 2) * .27, wave.orbSpeed + (arm === volley % 2 ? 35 : 0), i === 2 || i === 4);
          }
        }
      } else {
        const aim = playerAngle() + Math.sin(volley * .8) * .16;
        for (let i = 0; i < wave.orbCount; i++) {
          fireOrb(wave, aim + (i - 4) * .30, wave.orbSpeed + i % 5 * 10, i % 3 === 1);
        }
      }
      volley++;
    }

    function addDrones(count) {
      const aim = playerAngle();
      for (let i = 0; i < count; i++) {
        const drone = drones[i];
        if (drone.active) continue;
        const angle = aim + (i + .5) * TAU / count;
        const orbit = 128 + (i % 3) * 18;
        drone.angle = angle; drone.orbit = orbit; drone.speed = i % 2 ? -.74 : .88;
        drone.x = drone.px = cx + Math.cos(angle) * orbit;
        drone.y = drone.py = cy + Math.sin(angle) * orbit;
        drone.active = true;
      }
    }

    function advanceBeam(wave, tempo) {
      if (beam.mode === 'off') {
        if (!wave.beam || state.waveTime + EPSILON < beamAt) return;
        beamAt += wave.beam;
        beam.direction *= -1;
        beam.mode = 'warning'; beam.age = 0;
        beam.angle = playerAngle() - beam.direction * .40;
      } else {
        beam.age += step;
        if (beam.age + EPSILON >= telegraphTime + beamActiveTime) { beam.mode = 'off'; return; }
        if (beam.age + EPSILON >= telegraphTime) {
          beam.mode = 'active';
          beam.angle += beam.direction * wave.beamSpeed * tempo * step;
        }
      }
      beam.dx = Math.cos(beam.angle); beam.dy = Math.sin(beam.angle);
    }

    function movePlayer(input) {
      let dx = input?.moveX || 0, dy = input?.moveY || 0;
      const targeting = !dx && !dy && Number.isFinite(input?.targetX) && Number.isFinite(input?.targetY);
      if (targeting) { dx = input.targetX - player.x; dy = input.targetY - player.y; }
      const distance = Math.hypot(dx, dy);
      player.px = player.x; player.py = player.y;
      player.cooldown = decay(player.cooldown);
      player.grace = decay(player.grace);
      player.hitProtection = decay(player.hitProtection);
      player.trailLife = decay(player.trailLife);
      dashBuffer = input?.dash ? .12 : decay(dashBuffer);
      if (!player.dashRemaining) {
        if (distance > EPSILON) { player.dx = dx / distance; player.dy = dy / distance; }
        if (dashBuffer && !player.cooldown) {
          dashBuffer = 0;
          player.dashRemaining = dashDuration;
          player.grace = dashDuration + dashGrace;
          player.cooldown = dashCooldown;
          clearTrail();
          emit('dash');
        }
      }
      const dashing = player.dashRemaining > 0;
      if (dashing) {
        if (!state.reducedMotion && player.trailTicks++ % 2 === 0) {
          player.trailX[player.trailIndex] = player.x;
          player.trailY[player.trailIndex] = player.y;
          player.trailIndex = (player.trailIndex + 1) % trailLength;
          player.trailCount = Math.min(trailLength, player.trailCount + 1);
        }
        player.trailLife = .13;
        const travel = Math.min(step, player.dashRemaining) * dashSpeed;
        player.x += player.dx * travel; player.y += player.dy * travel;
        player.dashRemaining = decay(player.dashRemaining);
      } else if (distance > EPSILON) {
        const travel = targeting ? Math.min(distance, moveSpeed * step) : moveSpeed * step;
        player.x += dx / distance * travel; player.y += dy / distance * travel;
      }
      const rx = player.x - cx, ry = player.y - cy;
      const fromCore = Math.hypot(rx, ry);
      const limit = clamp(fromCore, coreRadius + player.r + 3, radius - player.r);
      if (fromCore !== limit) {
        player.x = cx + (fromCore ? rx / fromCore : -player.dx) * limit;
        player.y = cy + (fromCore ? ry / fromCore : -player.dy) * limit;
      }
      return dashing;
    }

    function repelCore() {
      const angle = playerAngle();
      const x = player.x, y = player.y;
      player.x = player.px = cx + Math.cos(angle) * recoilRadius;
      player.y = player.py = cy + Math.sin(angle) * recoilRadius;
      player.dashRemaining = 0;
      player.grace = dashGrace;
      clearTrail();
      burst(x, y, colors.shield, 22);
      pulse(cx, cy, 88, colors.shield, .32);
      emit('slash');
      if (boss.repulsor) return;
      boss.repulsor = repulsorCooldown;
      score(50);
      strikeCore(coreSlashDamage);
    }

    function parry(orb) {
      const dx = cx - orb.x, dy = cy - orb.y;
      const distance = Math.hypot(dx, dy) || 1;
      orb.vx = dx / distance * returnSpeed; orb.vy = dy / distance * returnSpeed;
      orb.returned = true;
      player.cooldown = 0;
      burst(orb.x, orb.y, colors[orb.kind], 18);
      pulse(orb.x, orb.y, 76, colors[orb.kind], .39);
      score(100);
      emit('parry');
    }

    function advanceOrbs(dashing) {
      for (const orb of projectiles) {
        if (!orb.active) continue;
        orb.px = orb.x; orb.py = orb.y;
        orb.x += orb.vx * step; orb.y += orb.vy * step;
        const distance = Math.hypot(orb.x - cx, orb.y - cy);
        if (orb.returned) {
          if (distance <= coreRadius + orb.r) {
            orb.active = false;
            strikeCore(orb.damage);
            if (state.phase !== 'play') return;
          }
        } else if (distance > radius + orb.r + 8) {
          orb.active = false;
        } else if (contact(player, orb, player.r + orb.r)) {
          if (dashing && orb.parryable) parry(orb);
          else if (!dashing) hitPlayer();
        }
      }
    }

    function advanceDrones(wave, dashing) {
      if (!wave.drones) return;
      const pursuing = state.wave === 1;
      const aim = pursuing ? playerAngle() : 0;
      const orbit = pursuing ? Math.hypot(player.x - cx, player.y - cy) : 0;
      for (let i = 0; i < wave.drones; i++) {
        const drone = drones[i];
        if (!drone.active) continue;
        drone.px = drone.x; drone.py = drone.y;
        drone.angle += drone.speed * step;
        if (pursuing) {
          const offset = aim + Math.sign(drone.speed) * (.48 + i % 3 * .32) - drone.angle;
          const turn = Math.atan2(Math.sin(offset), Math.cos(offset));
          const targetOrbit = clamp(orbit - 28 + (i % 3) * 16, 96, radius - 30);
          drone.angle += clamp(turn, -1.15, 1.15) * step;
          drone.orbit += clamp(targetOrbit - drone.orbit, -38 * step, 38 * step);
        }
        drone.x = cx + Math.cos(drone.angle) * drone.orbit;
        drone.y = cy + Math.sin(drone.angle) * drone.orbit;
        if (!contact(player, drone, player.r + drone.r)) continue;
        if (dashing) {
          drone.active = false;
          player.cooldown = 0;
          burst(drone.x, drone.y, colors.drone, 26);
          pulse(drone.x, drone.y, 52, colors.drone, .31);
          score(50);
          emit('drone');
          strikeCore(droneDamage);
          if (state.phase !== 'play') return;
        } else hitPlayer();
      }
    }

    function update(dt = step, input) {
      if (state.phase === 'victory' || state.phase === 'defeat' || !Number.isFinite(dt) || dt < step) return;
      state.elapsed = ++ticks * step;
      boss.flash = decay(boss.flash);
      boss.repulsor = decay(boss.repulsor);
      for (const spark of particles) {
        if (!spark.life) continue;
        spark.life = decay(spark.life);
        spark.x += spark.vx * step; spark.y += spark.vy * step;
      }
      for (const ring of pulses) ring.life = decay(ring.life);
      if (state.phase === 'transition') {
        state.transition = decay(state.transition);
        if (!state.transition) { loadWave(state.wave + 1); emit('wave'); }
        return;
      }
      const wave = waves[state.wave];
      state.waveTime = ++waveTicks * step;
      const tempo = boss.overdrive ? 1.2 : 1;
      advanceBeam(wave, tempo);
      if (beam.mode === 'off') {
        volleyIn -= step * tempo;
        if (volleyIn <= EPSILON) { fireVolley(wave); volleyIn += wave.volley; }
      }
      if (state.wave === 0 && state.waveTime + EPSILON >= fanAt) {
        const aim = playerAngle();
        for (let i = -1; i <= 1; i++) fireOrb(wave, aim + i * .29, 300, i === 0);
        fanAt += fanInterval;
      }
      if (wave.drones && state.waveTime + EPSILON >= dronesAt) { addDrones(wave.drones); dronesAt += 2.6; }
      const dashing = movePlayer(input);
      advanceOrbs(dashing);
      if (state.phase !== 'play') return;
      advanceDrones(wave, dashing);
      if (state.phase !== 'play') return;
      const rx = player.x - cx, ry = player.y - cy;
      if (dashing && Math.hypot(rx, ry) <= coreRadius + player.r + 14 && rx * player.dx + ry * player.dy < 0) {
        repelCore();
      } else if (!dashing && beam.mode === 'active') {
        const onRay = wave.beamRays === 2 || rx * beam.dx + ry * beam.dy >= 0;
        if (onRay && Math.abs(rx * beam.dy - ry * beam.dx) <= player.r + beamHalfWidth) hitPlayer();
      }
    }

    loadWave(0);
    return {
      state, update,
      clearInput() { dashBuffer = 0; },
      restart() {
        ticks = sparkIndex = pulseIndex = 0; seed = 42;
        state.elapsed = state.hits = state.streak = state.score = 0;
        state.multiplier = 1; state.rank = null;
        for (const spark of particles) spark.life = 0;
        for (const ring of pulses) ring.life = 0;
        loadWave(0);
      },
      setReducedMotion(value) { state.reducedMotion = Boolean(value); clearTrail(); }
    };
  }

  Object.assign(window.EclipseNeon, {
    width, height, step, cx, cy, radius, coreRadius, playerRadius, trailLength,
    moveSpeed, dashSpeed, dashDuration, dashCooldown, dashGrace, maxIntegrity, telegraphTime, beamHalfWidth,
    createWorld, createArena: createWorld
  });
})();
