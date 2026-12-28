(() => {
  'use strict';
  const width = 960, height = 540, step = 1 / 120;
  const left = 28, right = 932, top = 28;
  const minVertical = 145;
  const paddleWidth = 124, wideWidth = 176, paddleSpeed = 620;
  const trailLength = 20, overdriveAt = 6, maxMultiplier = 8;
  const brickFadeTicks = 26;
  const maxPaddleAngle = 65 * Math.PI / 180;
  const maxSpin = .92, spinDecay = Math.exp(-3.8 * step);
  const separation = .001;
  const launchX = .42, launchY = -Math.sqrt(1 - launchX * launchX);
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

  const types = {
    C: { type: 'cyan', hp: 1, points: 10 },
    G: { type: 'gold', hp: 2, points: 25 },
    M: { type: 'magenta', hp: 2, points: 50 },
    E: { type: 'emerald', hp: 1, points: 30 },
    S: { type: 'silver', hp: 1, points: 0, indestructible: true }
  };

  function mosaic(rows, y, powers) {
    const bricks = [];
    const x = (width - (rows[0].length - 1) * 72 - 56) / 2;
    let drop = 0;
    for (let row = 0; row < rows.length; row++) {
      for (let col = 0; col < rows[row].length; col++) {
        const tile = rows[row][col];
        if (!types[tile]) continue;
        bricks.push({ x: x + col * 72, y: y + row * 40, w: 56, h: 22, ...types[tile],
          powerup: tile === 'E' ? powers[drop++] : null });
      }
    }
    return bricks;
  }

  const levels = [
    {
      name: 'La Cassette Oric', year: 1983, watermark: 'ORIC-1 // 1983', speed: 390,
      hint: 'Lancez la bille (Espace ou clic) et brisez la mosaïque de la cassette 8-bit.',
      bricks: mosaic([
        'CGCCCCCGC',
        'CC.GCG.CC',
        'CE.GCG.EC',
        '.CCCECCC.'
      ], 108, ['wide', 'multi', 'slow'])
    },
    {
      name: 'Le Micro MO5', year: 1984, watermark: 'THOMSON MO5 // 1984', speed: 420,
      hint: 'Visez les noyaux émeraude pour déclencher une onde et libérer une capsule. Les briques ambre et magenta résistent à deux impacts.',
      bricks: mosaic([
        '.MMM.MMM.',
        '.CGE.EGC.',
        '.CCG.GCC.',
        '.MME.EMM.',
        '...CGC...',
        'CCCCGCCCC'
      ], 88, ['wide', 'multi', 'slow', 'wide'])
    },
    {
      name: 'L’Aigle d’Or', year: 1985, watermark: 'LORICIELS // 1985', speed: 450,
      hint: 'Faites rebondir la bille derrière les déflecteurs d’argent pour illuminer l’Aigle d’Or !',
      bricks: [
        ...mosaic([
          'G.........G',
          'GGG..G..GGG',
          'MGC.CGC.CGM',
          '.MGEGGGEGM.',
          '..MCCGCCM..',
          '...EGGGE...',
          '....CGC....'
        ], 84, ['slow', 'multi', 'wide', 'multi']),
        { x: 292, y: 388, w: 56, h: 22, ...types.S },
        { x: 612, y: 388, w: 56, h: 22, ...types.S }
      ]
    }
  ];

  function sweepCircle(x, y, vx, vy, r, x0, y0, x1, y1, limit, contact, topOnly = false) {
    const endX = x + vx * limit, endY = y + vy * limit;
    if (Math.max(x, endX) < x0 - r || Math.min(x, endX) > x1 + r ||
        Math.max(y, endY) < y0 - r || Math.min(y, endY) > (topOnly ? y0 : y1) + r) return false;

    let time = limit, nx = 0, ny = 0;
    if (vx && !topOnly) {
      const t = ((vx > 0 ? x0 - r : x1 + r) - x) / vx;
      const atY = y + vy * t;
      if (t >= 0 && t <= time && atY >= y0 && atY <= y1) {
        time = t; nx = vx > 0 ? -1 : 1;
      }
    }
    if (vy && (!topOnly || vy > 0)) {
      const t = ((vy > 0 ? y0 - r : y1 + r) - y) / vy;
      const atX = x + vx * t;
      if (t >= 0 && t <= time && atX >= x0 && atX <= x1) {
        time = t; nx = 0; ny = vy > 0 ? -1 : 1;
      }
    }
    const speedSquared = vx * vx + vy * vy;
    for (let sideY = -1; sideY <= (topOnly ? -1 : 1); sideY += 2) {
      for (let sideX = -1; sideX <= 1; sideX += 2) {
        const dx = x - (sideX < 0 ? x0 : x1), dy = y - (sideY < 0 ? y0 : y1);
        const approach = dx * vx + dy * vy;
        const distanceSquared = dx * dx + dy * dy - r * r;
        const discriminant = approach * approach - speedSquared * distanceSquared;
        if (approach >= 0 || discriminant <= 0 || distanceSquared < 0) continue;
        const t = distanceSquared / (-approach + Math.sqrt(discriminant));
        if (t > time) continue;
        const normalX = (dx + vx * t) / r, normalY = (dy + vy * t) / r;
        if (normalX * sideX <= 0 || normalY * sideY <= 0) continue;
        time = t; nx = normalX; ny = normalY;
      }
    }
    if (!nx && !ny) return false;
    contact.time = time; contact.nx = nx; contact.ny = ny;
    return true;
  }

  function createWorld({ onEvent = () => {}, reducedMotion = false } = {}) {
    const paddle = { x: width / 2, px: width / 2, vx: 0, y: 496, w: paddleWidth, h: 14,
      tilt: 0, previousTilt: 0, recoil: 0, previousRecoil: 0, spring: 0 };
    const contact = { time: 0, nx: 0, ny: 0 };
    const balls = Array.from({ length: 3 }, () => ({
      active: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, spin: 0, r: 7,
      trailX: new Float32Array(trailLength), trailY: new Float32Array(trailLength),
      trailIndex: 0, trailCount: 0, trailTicks: 0, impact: 0, impactAngle: 0
    }));
    const capsules = Array.from({ length: 4 }, () => ({ active: false, type: null,
      x: 0, px: 0, y: 0, py: 0, vy: 135, age: 0, swing: 0, drift: 1 }));
    const state = {
      phase: 'play', level: 0, elapsed: 0, score: 0, lostBalls: 0, combo: 0, multiplier: 1,
      wideTicks: 0, slowTicks: 0, reserve: 0, bricks: [], remaining: 0, launched: false, ballCount: 0,
      paddle, balls, capsules, reducedMotion, overdrive: false, heat: 0, hitstopTicks: 0, stageClearTicks: 0
    };
    const effects = window.LartVeraCruz.createEffects(state);
    state.fx = effects.fx;
    state.particles = effects.fx.particles;
    let ticks = 0;
    const emit = (event, detail) => onEvent(event, state, detail);
    const speed = () => levels[state.level].speed * (state.slowTicks ? .8 : 1) * (state.overdrive ? 1.14 : 1);
    const hitstop = ticks => { state.hitstopTicks = Math.max(ticks, state.hitstopTicks); };

    function putBall(ball, x, y) {
      ball.active = true;
      ball.x = ball.px = x; ball.y = ball.py = y;
      ball.vx = ball.vy = ball.spin = ball.impact = 0;
      ball.trailIndex = ball.trailCount = ball.trailTicks = 0;
    }

    function dock() {
      for (let i = 0; i < balls.length; i++) balls[i].active = false;
      putBall(balls[0], paddle.x, paddle.y - balls[0].r - 1);
      state.ballCount = 1;
      state.launched = false;
    }

    function loadLevel(index) {
      state.level = index;
      state.phase = 'play';
      state.wideTicks = state.slowTicks = state.reserve = 0;
      state.hitstopTicks = state.stageClearTicks = 0;
      paddle.x = paddle.px = width / 2;
      paddle.vx = paddle.tilt = paddle.previousTilt = paddle.recoil = paddle.previousRecoil = paddle.spring = 0;
      paddle.w = paddleWidth;
      state.remaining = 0;
      state.bricks = levels[index].bricks.map(brick => {
        if (!brick.indestructible) state.remaining++;
        return { ...brick, maxHp: brick.hp, flash: 0, joltX: 0, joltY: 0, joltVX: 0, joltVY: 0,
          introDelay: (brick.y - levels[index].bricks[0].y) * .00045 + (brick.x - left) * .00017 };
      });
      for (let i = 0; i < capsules.length; i++) capsules[i].active = false;
      effects.reset();
      dock();
    }

    function setVelocity(ball, vx, vy) {
      const target = speed();
      const length = Math.hypot(vx, vy) || 1;
      ball.vy = (vy > 0 ? 1 : -1) * Math.max(minVertical, Math.abs(vy / length) * target);
      ball.vx = (vx < 0 ? -1 : 1) * Math.sqrt(Math.max(0, target * target - ball.vy * ball.vy));
    }

    function splitBall(source) {
      if (state.ballCount === balls.length) return;
      for (let i = 0; i < balls.length; i++) {
        const ball = balls[i];
        if (ball.active) continue;
        const base = Math.atan2(source.vx, Math.abs(source.vy));
        let angle = base + (state.ballCount === 1 ? -.56 : .56);
        if (Math.abs(angle) > 1.05) angle = base * .45;
        putBall(ball, source.x, source.y);
        setVelocity(ball, Math.sin(angle), -Math.cos(angle));
        ball.spin = source.spin * .5;
        state.ballCount++;
        return;
      }
    }

    function launch() {
      state.launched = true;
      const ball = balls[0];
      setVelocity(ball, launchX, launchY);
      while (state.reserve > 0) { splitBall(ball); state.reserve--; }
      paddle.spring += 110;
      squash(ball, launchX, launchY, .16);
      effects.impact(ball.x, ball.y, 0, 1, state.overdrive ? 'gold' : 'cyan', { radius: 62, force: 64 });
      emit('launch');
    }

    function dropCapsule(brick) {
      for (let i = 0; i < capsules.length; i++) {
        const capsule = capsules[i];
        if (capsule.active) continue;
        capsule.active = true;
        capsule.type = brick.powerup;
        capsule.x = capsule.px = brick.x + brick.w / 2;
        capsule.y = capsule.py = brick.y + brick.h / 2;
        capsule.age = capsule.swing = 0;
        capsule.vy = 135;
        capsule.drift = capsule.x > width / 2 ? -1 : 1;
        return;
      }
    }

    function squash(ball, nx, ny, amount) {
      ball.impact = amount;
      ball.impactAngle = Math.atan2(ny, nx);
    }

    function hitBrick(brick, x, y, nx, ny, damage, chain = false) {
      brick.flash = 4;
      if (brick.indestructible) {
        effects.impact(x, y, nx, ny, 'silver', { force: 48, trace: 22 });
        emit('deflect');
        return;
      }

      const wasOverdrive = state.overdrive;
      state.combo++;
      state.multiplier = Math.min(maxMultiplier, state.combo);
      state.heat = Math.min(1, state.combo / overdriveAt);
      state.overdrive = state.combo >= overdriveAt;
      state.fx.hudPulse = 1;
      if (!wasOverdrive && state.overdrive) {
        retuneBalls();
        effects.popup(x, y - 33, 'OVERDRIVE!', 'gold');
        effects.wave(x, y, 'gold', 140);
        effects.sweep('gold', .48);
        hitstop(3);
        emit('overdrive');
      }

      brick.hp = Math.max(0, brick.hp - damage);
      if (brick.hp) {
        effects.impact(x, y, nx, ny, brick.type, { shards: 4, sparks: 11, force: 88 });
        hitstop(2);
        if (!chain) emit('chip');
        return;
      }

      const points = brick.points * state.multiplier * (state.slowTicks ? 2 : 1);
      brick.flash = state.reducedMotion ? 0 : brickFadeTicks;
      state.score += points;
      state.remaining--;
      const armored = brick.maxHp > 1, core = brick.type === 'emerald';
      const heavy = armored || core || state.overdrive || chain;
      effects.impact(x, y, nx, ny, brick.type, { shards: heavy ? 8 : 6, sparks: heavy ? 15 : 9,
        force: core ? 232 : heavy ? 161 : 104, radius: core ? 128 : heavy ? 89 : 55 });
      effects.popup(x, y, '+' + points + (state.multiplier > 1 ? ' ×' + state.multiplier + '!' : ''), brick.type);
      effects.joltSpools(x, y);
      if (heavy) hitstop(core || state.combo >= maxMultiplier ? 3 : 2);
      if (brick.powerup) dropCapsule(brick);
      emit(chain ? 'chain' : armored ? 'armorBreak' : core ? 'core' : 'break');

      const centerX = brick.x + brick.w / 2, centerY = brick.y + brick.h / 2;
      for (const neighbor of state.bricks) {
        if (!neighbor.hp) continue;
        const dx = neighbor.x + neighbor.w / 2 - centerX, dy = neighbor.y + neighbor.h / 2 - centerY;
        const distance = Math.hypot(dx, dy);
        if (!distance || distance > 90) continue;
        const ux = dx / distance, uy = dy / distance;
        if (!state.reducedMotion) {
          neighbor.joltVX = clamp(neighbor.joltVX + ux * 148, -220, 220);
          neighbor.joltVY = clamp(neighbor.joltVY + uy * 148, -220, 220);
        }
        if (core && distance < 78 && !neighbor.indestructible) {
          hitBrick(neighbor, neighbor.x + neighbor.w / 2, neighbor.y + neighbor.h / 2, ux, uy, 1, true);
        }
      }
    }

    function resizePaddle(w) {
      paddle.w = w;
      paddle.x = clamp(paddle.x, left + w / 2, right - w / 2);
      paddle.px = clamp(paddle.px, left + w / 2, right - w / 2);
    }

    function retuneBalls() {
      if (!state.launched) return;
      for (let i = 0; i < balls.length; i++) {
        const ball = balls[i];
        if (ball.active) setVelocity(ball, ball.vx, ball.vy);
      }
    }

    function catchCapsule(capsule) {
      capsule.active = false;
      state.score += 50;
      if (capsule.type === 'wide') {
        state.wideTicks = 12 * 120;
        resizePaddle(wideWidth);
      } else if (capsule.type === 'slow') {
        state.slowTicks = 10 * 120;
        retuneBalls();
      } else if (!state.launched) {
        state.reserve = Math.min(balls.length - 1, state.reserve + 1);
      } else {
        for (let i = 0; i < balls.length; i++) {
          if (balls[i].active) { splitBall(balls[i]); break; }
        }
      }
      state.fx.hudPulse = 1;
      effects.chargePaddle(capsule.type, capsule.x - paddle.x);
      effects.impact(capsule.x, paddle.y, 0, -1, capsule.type, { radius: 107, force: 88, sparks: 19 });
      effects.popup(capsule.x, paddle.y - 16, '+50', capsule.type);
      emit('catch', capsule.type);
    }

    function moveBall(ball) {
      ball.px = ball.x; ball.py = ball.y;
      if (!state.reducedMotion && ++ball.trailTicks === 2) {
        ball.trailTicks = 0;
        ball.trailX[ball.trailIndex] = ball.x;
        ball.trailY[ball.trailIndex] = ball.y;
        ball.trailIndex = (ball.trailIndex + 1) % trailLength;
        ball.trailCount = Math.min(trailLength, ball.trailCount + 1);
      }

      if (Math.abs(ball.spin) > .002) {
        const turn = ball.spin * step;
        const cosine = Math.cos(turn), sine = Math.sin(turn);
        setVelocity(ball, ball.vx * cosine - ball.vy * sine, ball.vy * cosine + ball.vx * sine);
        ball.spin *= spinDecay;
      } else ball.spin = 0;

      let time = step;
      const r = ball.r;
      for (let bounce = 0; bounce < 6 && time > 1e-8; bounce++) {
        const { x, y, vx, vy } = ball;
        let hit = time, nx = 0, ny = 0, target = null, hitPaddle = false;
        const side = vx > 0 ? right - r : left + r;
        const wallTime = vx ? (side - x) / vx : Infinity;
        if (wallTime >= 0 && wallTime <= hit) { hit = wallTime; nx = vx > 0 ? -1 : 1; }
        const topTime = vy < 0 ? (top + r - y) / vy : Infinity;
        if (topTime >= 0 && topTime <= hit) {
          if (Math.abs(topTime - hit) > 1e-9) nx = 0;
          hit = topTime; ny = 1;
        }

        const paddleStart = paddle.px + paddle.vx * (step - time);
        const halfPaddle = paddle.w / 2;
        if (vy > 0 && sweepCircle(x, y, vx - paddle.vx, vy, r,
            paddleStart - halfPaddle, paddle.y, paddleStart + halfPaddle, paddle.y + paddle.h,
            hit, contact, true)) {
          hit = contact.time; nx = contact.nx; ny = contact.ny; hitPaddle = true;
        }

        for (const brick of state.bricks) {
          if (!brick.hp || !sweepCircle(x, y, vx, vy, r, brick.x, brick.y, brick.x + brick.w,
              brick.y + brick.h, hit, contact)) continue;
          hit = contact.time; nx = contact.nx; ny = contact.ny; target = brick; hitPaddle = false;
        }

        ball.x += vx * hit;
        ball.y += vy * hit;
        if (!nx && !ny) break;
        time -= hit;
        ball.x = clamp(ball.x + nx * separation, left + r, right - r);
        ball.y = Math.max(top + r, ball.y + ny * separation);
        const length = Math.hypot(nx, ny);
        const ux = nx / length, uy = ny / length;
        const impactX = ball.x - ux * r, impactY = ball.y - uy * r;
        squash(ball, ux, uy, target ? .29 : .21);
        if (hitPaddle) {
          const paddleAtImpact = paddleStart + paddle.vx * hit;
          let offset = clamp((ball.x - paddleAtImpact) / halfPaddle, -1, 1);
          if (Math.abs(offset) < .09) offset = .09 * (offset < 0 || (!offset && vx < 0) ? -1 : 1);
          const sweep = clamp(paddle.vx / paddleSpeed, -1, 1);
          const aim = offset * maxPaddleAngle;
          const angle = clamp(Math.atan2(Math.sin(aim) * speed() + paddle.vx * .17, Math.cos(aim) * speed()),
            -maxPaddleAngle, maxPaddleAngle);
          setVelocity(ball, Math.sin(angle), -Math.cos(angle));
          ball.spin = sweep * maxSpin;
          paddle.spring = Math.min(235, paddle.spring + 185);
          effects.impact(impactX, impactY, ux, uy, state.overdrive ? 'gold' : 'cyan', { force: 82, trace: 32 + Math.abs(sweep) * 24 });
          emit('paddle');
        } else {
          const pierce = target && state.overdrive && !target.indestructible && target.hp === 1;
          if (pierce) {
            ball.x = clamp(ball.x - nx * separation * 2, left + r, right - r);
            ball.y = Math.max(top + r, ball.y - ny * separation * 2);
          } else if (!target && nx && ny) {
            setVelocity(ball, -vx, -vy);
          } else {
            const normalSpeed = vx * nx + vy * ny;
            setVelocity(ball, vx - 2 * normalSpeed * nx, vy - 2 * normalSpeed * ny);
            if (ball.vx * nx + ball.vy * ny < 0) setVelocity(ball, nx, ny);
          }
          ball.spin *= .58;
          if (target) {
            hitBrick(target, impactX, impactY, ux, uy, state.overdrive ? 2 : 1);
            if (!state.remaining || state.hitstopTicks) break;
          } else {
            effects.impact(impactX, impactY, ux, uy, 'cyan', { sparks: 6, force: 47, trace: 21 });
            emit('wall');
          }
        }
      }

      if (ball.y > height) { ball.active = false; state.ballCount--; }
    }

    function movePaddle(input) {
      paddle.px = paddle.x;
      const low = left + paddle.w / 2, high = right - paddle.w / 2;
      const pointing = Number.isFinite(input?.targetX);
      const target = pointing ? clamp(input.targetX, low, high) : paddle.x;
      const distance = target - paddle.x;
      const direction = clamp(input?.direction || 0, -1, 1);
      const desired = pointing ? clamp(distance * 28, -1100, 1100) : direction * paddleSpeed;
      const acceleration = (pointing ? 10600 : direction ? 6600 : 5600) * step;
      const velocity = paddle.vx + clamp(desired - paddle.vx, -acceleration, acceleration);
      const travel = velocity * step;
      paddle.x = clamp(pointing && (!distance || (distance * travel > 0 && Math.abs(travel) >= Math.abs(distance)))
        ? target : paddle.x + travel, low, high);
      paddle.vx = (paddle.x - paddle.px) / step;
    }

    function updatePresentation() {
      effects.update(step);
      paddle.previousTilt = paddle.tilt;
      paddle.previousRecoil = paddle.recoil;
      paddle.tilt += (clamp(paddle.vx / paddleSpeed, -1, 1) * .061 - paddle.tilt) * .22;
      paddle.spring -= (paddle.recoil * 465 + paddle.spring * 17) * step;
      paddle.recoil += paddle.spring * step;
      for (const ball of balls) ball.impact *= .76;
      for (const brick of state.bricks) {
        if (brick.flash) brick.flash--;
        if (state.reducedMotion) continue;
        brick.joltVX -= (brick.joltX * 520 + brick.joltVX * 21) * step;
        brick.joltVY -= (brick.joltY * 520 + brick.joltVY * 21) * step;
        brick.joltX += brick.joltVX * step;
        brick.joltY += brick.joltVY * step;
      }
    }

    function holdPositions() {
      paddle.px = paddle.x;
      for (const ball of balls) { ball.px = ball.x; ball.py = ball.y; }
      for (const capsule of capsules) { capsule.px = capsule.x; capsule.py = capsule.y; }
    }

    function update(dt = step, input) {
      if (state.phase !== 'play' || !Number.isFinite(dt) || dt < step) return;
      state.elapsed = ++ticks / 120;
      if (state.hitstopTicks || state.stageClearTicks) {
        holdPositions();
        updatePresentation();
        if (state.hitstopTicks) state.hitstopTicks--;
        else if (!--state.stageClearTicks) {
          if (state.level === levels.length - 1) { state.phase = 'victory'; emit('victory'); }
          else { loadLevel(state.level + 1); emit('level'); }
        }
        return;
      }
      if (state.wideTicks && !--state.wideTicks) resizePaddle(paddleWidth);
      if (state.slowTicks && !--state.slowTicks) retuneBalls();
      movePaddle(input);
      updatePresentation();
      if (!state.launched) {
        const ball = balls[0];
        ball.px = ball.x; ball.py = ball.y;
        ball.x = paddle.x;
        if (input?.launch) launch();
      }
      if (state.launched) {
        for (const ball of balls) {
          if (!state.remaining || state.hitstopTicks) break;
          if (ball.active) moveBall(ball);
        }
        if (!state.remaining) {
          state.stageClearTicks = 32;
          effects.sweep('emerald', state.stageClearTicks * step, true);
          holdPositions();
          return;
        }
        if (state.hitstopTicks) {
          holdPositions();
          return;
        }
        if (!state.ballCount) {
          state.lostBalls++;
          state.combo = state.heat = 0; state.multiplier = 1; state.overdrive = false;
          const missed = balls.find(ball => ball.y > height);
          effects.impact(missed?.x ?? paddle.x, height - 20, 0, 1, 'gold', { radius: 118, force: 275, sparks: 18 });
          dock();
          emit('lost');
        }
      }

      for (let i = 0; i < capsules.length; i++) {
        const capsule = capsules[i];
        if (!capsule.active) continue;
        capsule.px = capsule.x; capsule.py = capsule.y;
        capsule.age += step;
        capsule.swing = Math.sin(capsule.age * 7) * capsule.drift;
        capsule.x = clamp(capsule.x + capsule.swing * 54 * step, left + 25, right - 25);
        capsule.y += capsule.vy * step;
        capsule.vy = Math.min(215, capsule.vy + 32 * step);
        const edge = paddle.y - 9;
        if (capsule.py <= edge && capsule.y >= edge) {
          const t = (edge - capsule.py) / (capsule.y - capsule.py);
          const x = capsule.px + (capsule.x - capsule.px) * t;
          if (Math.abs(x - (paddle.px + (paddle.x - paddle.px) * t)) <= paddle.w / 2 + 25) catchCapsule(capsule);
        } else if (capsule.y - 9 > height) capsule.active = false;
      }
    }

    loadLevel(0);
    return {
      state, update,
      restart() {
        ticks = 0;
        state.elapsed = state.score = state.lostBalls = state.combo = state.heat = 0;
        state.multiplier = 1;
        state.overdrive = false;
        loadLevel(0);
      },
      setReducedMotion(value) {
        state.reducedMotion = Boolean(value);
        for (let i = 0; i < balls.length; i++) balls[i].trailCount = balls[i].trailTicks = 0;
        if (state.reducedMotion) {
          effects.reduce();
          for (const brick of state.bricks) {
            brick.joltX = brick.joltY = brick.joltVX = brick.joltVY = 0;
            if (!brick.hp) brick.flash = 0;
          }
        }
      }
    };
  }

  window.CasseBriques1984 = window.LartVeraCruz = {
    width, height, left, right, top, step, trailLength, launchX, launchY, maxMultiplier, brickFadeTicks, levels, createWorld
  };
})();
