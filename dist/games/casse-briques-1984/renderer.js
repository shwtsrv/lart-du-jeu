(() => {
  'use strict';
  const tr = value => window.lartHistory?.gameText?.(value) ?? value;
  const { width, height, left, right, top, levels, trailLength, launchX, launchY, maxMultiplier, brickFadeTicks } = window.LartVeraCruz;
  const colors = {
    cyan: ['#257990', '#61e7f8', '#113849', '#baf5ff'],
    gold: ['#a67430', '#ffcf73', '#55381f', '#ffebba'],
    crackedGold: ['#7f542f', '#e5a855', '#432a1b', '#fff0bd'],
    magenta: ['#963964', '#fa92bc', '#4c1e3e', '#ffd0e2'],
    cracked: ['#64304e', '#d47aa2', '#3a1d35', '#ffd0e2'],
    emerald: ['#237f68', '#73f4bb', '#113d38', '#d1ffe0'],
    silver: ['#57677c', '#a8bed4', '#293449', '#e4f4ff']
  };
  const sprite = { cyan: 0, gold: 1, magenta: 2, cracked: 3, emerald: 4, silver: 5, crackedGold: 6 };
  const capsules = { wide: ['LARGE', '#77e5fc'], multi: ['MULTI', '#ffcf73'], slow: ['AIMANT', '#a8ffd2'] };
  const spark = { cyan: '#79effc', gold: '#ffd486', magenta: '#fda1c4', emerald: '#8dffd1', silver: '#e4f4ff',
    wide: '#77e5fc', multi: '#ffcf73', slow: '#a8ffd2' };
  const marks = [[20, 20, 1, 1], [940, 20, -1, 1], [20, 520, 1, -1], [940, 520, -1, -1]];
  const lerp = (from, to, alpha) => from + (to - from) * alpha;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const snap = progress => 1 + 2.45 * (progress - 1) ** 3 + 1.45 * (progress - 1) ** 2;

  function buffer(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    return canvas;
  }

  function createRenderer(canvas) {
    const font = window.getComputedStyle?.(canvas).getPropertyValue('--font-mono').trim() || 'monospace';
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    const background = buffer(width, height);
    const back = background.getContext('2d', { alpha: false });
    const atlas = buffer(56 * Object.keys(sprite).length, 22);
    const art = atlas.getContext('2d');
    const comboStamp = buffer(1, 1);
    const comboBrush = comboStamp.getContext('2d');
    let comboKey = '';
    let cachedLevel = -1, paints = 0;

    function buildSprites() {
      for (const type of Object.keys(sprite)) {
        const x = sprite[type] * 56;
        const [fill, edge, dark, light] = colors[type];
        art.fillStyle = dark; art.fillRect(x, 0, 56, 22);
        art.fillStyle = fill; art.fillRect(x + 2, 2, 52, 17);
        art.fillStyle = edge; art.fillRect(x, 0, 55, 2); art.fillRect(x, 2, 2, 18);
        art.fillStyle = light; art.fillRect(x + 2, 2, 10, 1);
        art.fillStyle = dark; art.fillRect(x + 8, 15, 37, 1);
        art.fillRect(x + 44, 12, 1, 4); art.fillRect(x + 44, 12, 5, 1);
        if (type === 'cracked' || type === 'crackedGold') {
          art.fillStyle = dark;
          for (let i = 0; i < 6; i++) art.fillRect(x + 34 - i * 2 + (i === 3 ? 4 : 0), 1 + i * 3, 3, 4);
          art.fillStyle = light; art.fillRect(x + 32, 9, 2, 3); art.fillRect(x + 27, 15, 3, 1);
        }
        if (type === 'emerald') {
          art.fillStyle = '#124939';
          art.fillRect(x + 19, 3, 18, 15);
          art.fillStyle = light;
          for (let i = -4; i <= 4; i++) art.fillRect(x + 27 - (4 - Math.abs(i)), 10 + i, 3 + 2 * (4 - Math.abs(i)), 1);
          art.fillStyle = '#2b9f7a'; art.fillRect(x + 27, 9, 3, 3);
        }
        if (type === 'silver') {
          for (let y = 3; y < 18; y++) {
            art.fillStyle = y % 2 ? '#bdcde45c' : '#d6e7ff94';
            art.fillRect(x + 36 - y, y, 11, 1);
            art.fillStyle = '#c6d5e650'; art.fillRect(x + 44 - y, y, 2, 1);
          }
        }
      }
    }

    function buildGlow(size, inner, middle, outer) {
      const texture = buffer(size, size);
      const glow = texture.getContext('2d');
      const center = size / 2;
      const wash = glow.createRadialGradient(center, center, 0, center, center, center);
      wash.addColorStop(0, inner); wash.addColorStop(.37, middle); wash.addColorStop(1, outer);
      glow.fillStyle = wash; glow.fillRect(0, 0, size, size);
      return texture;
    }

    function buildBall(hot) {
      const ball = buffer(40, 40);
      const glow = ball.getContext('2d');
      glow.drawImage(hot ? amberGlow : cyanGlow, 0, 0, 40, 40);
      glow.fillStyle = hot ? '#ff9d43' : '#9af2ff';
      glow.fillRect(14, 16, 12, 8); glow.fillRect(16, 14, 8, 12);
      glow.fillStyle = hot ? '#ffbd63' : '#ffe09a';
      glow.fillRect(15, 17, 10, 6); glow.fillRect(17, 15, 6, 10);
      glow.fillStyle = '#fff8df'; glow.fillRect(17, 16, 6, 7); glow.fillRect(16, 18, 8, 4);
      glow.fillStyle = '#fff'; glow.fillRect(17, 16, 3, 3);
      return ball;
    }

    function buildBackground(index) {
      back.fillStyle = '#090d16'; back.fillRect(0, 0, width, height);
      const glow = back.createRadialGradient(480, 192, 30, 480, 220, 535);
      glow.addColorStop(0, '#15283e'); glow.addColorStop(.52, '#101d2d'); glow.addColorStop(1, '#090d16');
      back.fillStyle = glow; back.fillRect(20, 20, 920, 500);

      back.fillStyle = '#6390b012';
      for (let x = 40; x < 940; x += 24) back.fillRect(x, 24, 1, 492);
      for (let y = 36; y < 520; y += 24) back.fillRect(24, y, 912, 1);
      back.fillStyle = '#0003';
      for (let y = 22; y < 520; y += 4) back.fillRect(20, y, 920, 1);

      back.lineWidth = 1;
      back.strokeStyle = '#6eadd027';
      if (index === 0) {
        back.strokeRect(146.5, 98.5, 667, 162);
        back.strokeRect(153.5, 104.5, 653, 150);
        for (let x = 336; x <= 624; x += 288) {
          back.beginPath(); back.arc(x, 179, 29, 0, Math.PI * 2); back.stroke();
          back.strokeRect(x - 6.5, 172.5, 13, 13);
        }
      } else if (index === 1) {
        back.strokeRect(221.5, 79.5, 517, 160);
        back.strokeRect(146.5, 280.5, 667, 38);
        back.strokeRect(375.5, 243.5, 209, 34);
      } else {
        back.fillStyle = '#aac8e213'; back.fillRect(479, 73, 2, 296);
        back.strokeRect(286.5, 382.5, 67, 33);
        back.strokeRect(606.5, 382.5, 67, 33);
      }

      back.strokeStyle = '#34546e'; back.strokeRect(20.5, 20.5, 919, 499);
      back.strokeStyle = '#263a50'; back.strokeRect(27.5, 27.5, 904, 484);
      for (const [x, y, dx, dy] of marks) {
        back.fillStyle = '#9fc4d7';
        back.fillRect(x + (dx < 0 ? -18 : 0), y, 18, 2);
        back.fillRect(x, y + (dy < 0 ? -18 : 0), 2, 18);
        back.fillStyle = '#edbe74'; back.fillRect(x + dx * 8, y + dy * 8, 3, 3);
      }

      back.textAlign = 'left'; back.font = '12px ' + font; back.fillStyle = '#8fb2c9';
      back.fillText(tr('ATELIER / CARTE') + ' 0' + (index + 1), 44, 53);
      back.textAlign = 'right'; back.fillStyle = '#769ab5';
      back.fillText(levels[index].watermark, 916, 53);
      back.textAlign = 'center'; back.font = '500 36px ' + font; back.fillStyle = '#8eb8dc20';
      back.fillText(levels[index].watermark, 480, index === 2 ? 452 : 405);
      back.font = '10px ' + font; back.fillStyle = '#66829a';
      back.fillText(tr('· L I G N E D E J E U ·'), 480, 534);
      back.fillStyle = '#56839c7a';
      for (let x = 42; x < 920; x += 16) back.fillRect(x, 521, 6, 1);
      cachedLevel = index;
    }

    function drawPaddle(state, alpha) {
      const { paddle, reducedMotion } = state;
      const wide = state.wideTicks > 0, slow = state.slowTicks > 0;
      const w = paddle.w, x = -w / 2, y = 0;
      const recoil = reducedMotion ? 0 : lerp(paddle.previousRecoil, paddle.recoil, alpha);
      ctx.save();
      ctx.translate(lerp(paddle.px, paddle.x, alpha), paddle.y + recoil);
      if (!reducedMotion) {
        ctx.rotate(lerp(paddle.previousTilt, paddle.tilt, alpha));
        ctx.scale(1, 1 - clamp(recoil * .018, 0, .18));
      }
      ctx.fillStyle = '#54d8f52b'; ctx.fillRect(x - 4, y + 3, 13, 10); ctx.fillRect(x + w - 9, y + 3, 13, 10);
      ctx.fillStyle = '#34475d'; ctx.fillRect(x, y + 3, w, 8); ctx.fillRect(x + 4, y, w - 8, 14);
      ctx.fillStyle = '#acc7d9'; ctx.fillRect(x + 5, y, w - 10, 3);
      ctx.fillStyle = '#617e93'; ctx.fillRect(x + 11, y + 4, w - 22, 5);
      ctx.fillStyle = '#202d42'; ctx.fillRect(x + 9, y + 10, w - 18, 3);
      ctx.fillStyle = wide ? '#ffcf73' : '#72e9ff';
      ctx.fillRect(x, y + 4, 9, 6); ctx.fillRect(x + w - 9, y + 4, 9, 6);
      ctx.fillStyle = '#f1fbff'; ctx.fillRect(x + 2, y + 4, 4, 2); ctx.fillRect(x + w - 6, y + 4, 4, 2);
      ctx.fillStyle = slow ? '#a8ffd2' : '#ffcf73'; ctx.fillRect(x + w / 2 - 3, y + 5, 6, 3);
      if (wide || slow) {
        ctx.font = '500 10px ' + font; ctx.textAlign = 'center';
        ctx.fillText(tr(wide && slow ? 'LARGE / AIMANT' : wide ? 'LARGE' : 'AIMANT'), x + w / 2, y + 32);
      }
      const pickup = state.fx.pickup;
      if (pickup.life > 0) {
        const remaining = pickup.life / pickup.maxLife;
        const offset = clamp(pickup.offset, x + 4, -x - 4);
        const reach = reducedMotion ? w / 2 : 8 + w * (1 - remaining ** 2);
        const start = Math.max(x, offset - reach), end = Math.min(-x, offset + reach);
        ctx.fillStyle = spark[pickup.color]; ctx.globalAlpha = remaining * .88;
        ctx.fillRect(start, y - 2, end - start, 3);
        if (!reducedMotion) {
          ctx.fillRect(start, y - 5, 4, 8); ctx.fillRect(end - 4, y - 5, 4, 8);
          ctx.globalAlpha *= .44;
          ctx.fillRect(start, y + 11, end - start, 2);
        }
      }
      ctx.restore();
    }

    function resize(cssWidth) {
      const density = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(16, Math.round(cssWidth * density));
      const h = Math.round(w * height / width);
      if (canvas.width === w && canvas.height === h) return false;
      canvas.width = w; canvas.height = h;
      return true;
    }

    buildSprites();
    const cyanGlow = buildGlow(64, '#a6faffab', '#51d9ff5e', '#46ccff00');
    const amberGlow = buildGlow(64, '#ffe69ac4', '#ff9c385e', '#ff9c3800');
    const greenGlow = buildGlow(64, '#b0ffd9a1', '#4cff9d61', '#4cff9d00');
    const ballSprite = buildBall(false), hotBallSprite = buildBall(true);

    function drawSpools(state, alpha) {
      if (state.level !== 0) return;
      for (const spool of state.fx.spools) {
        ctx.save();
        ctx.translate(spool.x, spool.y);
        ctx.rotate(lerp(spool.previous, spool.angle, alpha));
        ctx.strokeStyle = spool.flash ? '#b0f5ffd0' : '#659cbc80';
        ctx.fillStyle = spool.flash ? '#90edffd0' : '#63c6e18a';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, 0, 23, 0, Math.PI * 2); ctx.stroke();
        for (let i = 0; i < 6; i++) {
          ctx.fillRect(10, -2, 12, 4);
          ctx.fillRect(26, -1, 4, 2);
          ctx.rotate(Math.PI / 3);
        }
        ctx.restore();
      }
    }

    function drawWaves(state) {
      ctx.save();
      for (const ring of state.fx.waves) {
        if (ring.life <= 0) continue;
        const remaining = ring.life / ring.maxLife;
        const radius = ring.radius * (state.reducedMotion ? .46 : 1 - remaining ** 2) + 4;
        const wash = ring.color === 'gold' ? amberGlow : ring.color === 'emerald' ? greenGlow : cyanGlow;
        ctx.globalAlpha = remaining * .44;
        ctx.drawImage(wash, ring.x - radius, ring.y - radius, radius * 2, radius * 2);
        if (state.reducedMotion) continue;
        ctx.globalAlpha = remaining * .64;
        ctx.lineWidth = 1 + remaining;
        ctx.strokeStyle = spark[ring.color];
        const cut = radius * .38, { x, y } = ring;
        ctx.beginPath();
        ctx.moveTo(x - cut, y - radius); ctx.lineTo(x + cut, y - radius);
        ctx.lineTo(x + radius, y - cut); ctx.lineTo(x + radius, y + cut);
        ctx.lineTo(x + cut, y + radius); ctx.lineTo(x - cut, y + radius);
        ctx.lineTo(x - radius, y + cut); ctx.lineTo(x - radius, y - cut);
        ctx.closePath(); ctx.stroke();
      }
      ctx.restore();
    }

    function drawScan(scan) {
      if (scan.life <= 0) return;
      const progress = 1 - scan.life / scan.maxLife;
      const y = Math.round(lerp(top, height - top, scan.upward ? 1 - progress : progress));
      const intensity = Math.sin(progress * Math.PI);
      ctx.fillStyle = spark[scan.color]; ctx.globalAlpha = intensity * .14;
      ctx.fillRect(left, y - 5, right - left, 10);
      ctx.globalAlpha = intensity * .42;
      ctx.fillRect(left, y, right - left, 2);
      ctx.globalAlpha = intensity * .9;
      ctx.fillRect(left - 7, y - 4, 14, 9); ctx.fillRect(right - 7, y - 4, 14, 9);
      ctx.globalAlpha = 1;
    }

    function drawTraces(state) {
      for (const trace of state.fx.traces) {
        if (trace.life <= 0) continue;
        const remaining = trace.life / trace.maxLife;
        const reach = trace.span * (state.reducedMotion ? .55 : 1 - .72 * remaining ** 3);
        ctx.save(); ctx.translate(trace.x, trace.y); ctx.rotate(trace.angle);
        ctx.fillStyle = spark[trace.color]; ctx.globalAlpha = remaining * .82;
        ctx.fillRect(-reach, -2, 2 * reach, 3);
        if (!state.reducedMotion) {
          const rise = 3 + 12 * (1 - remaining);
          ctx.fillRect(-reach - 4, -rise, 7, 3); ctx.fillRect(reach - 3, -rise, 7, 3);
          ctx.globalAlpha = remaining ** 2;
          ctx.fillStyle = '#f1fbff'; ctx.fillRect(-5, -4, 10, 4);
        }
        ctx.restore();
      }
    }

    function paintCombo(brush, text, x, y, size, alpha, overdrive) {
      brush.textAlign = 'center'; brush.textBaseline = 'middle'; brush.font = '700 ' + size + 'px ' + font;
      brush.fillStyle = overdrive ? '#ffbe64' : '#79ddf7';
      brush.globalAlpha = alpha;
      brush.shadowColor = brush.fillStyle; brush.shadowBlur = overdrive ? 27 : 12;
      brush.fillText(text, x, y);
    }

    function drawCombo(state) {
      if (state.combo < 2) return;
      const pulse = state.reducedMotion ? 0 : state.fx.hudPulse;
      const size = (state.level === 2 ? 72 : 100) * (1 + pulse * .075);
      const y = [350, 367, 395][state.level];
      const text = state.combo > maxMultiplier ? 'MAX' : '×' + state.multiplier;
      const alpha = .065 + state.heat * .09 + pulse * .065;
      ctx.save();
      if (pulse || !comboBrush) {
        paintCombo(ctx, text, width / 2, y, size, alpha, state.overdrive);
      } else {
        const sx = canvas.width / width, sy = canvas.height / height;
        const key = `${canvas.width}/${canvas.height}/${size}/${text}/${alpha}/${state.overdrive}`;
        if (key !== comboKey) {
          comboStamp.width = Math.ceil(size * 2 * sx) + 96;
          comboStamp.height = Math.ceil(size * 1.5 * sy) + 96;
          comboBrush.setTransform(sx, 0, 0, sy, comboStamp.width / 2, comboStamp.height / 2);
          paintCombo(comboBrush, text, 0, 0, size, alpha, state.overdrive);
          comboKey = key;
        }
        const w = comboStamp.width / sx, h = comboStamp.height / sy;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(comboStamp, (width - w) / 2, y - h / 2, w, h);
      }
      ctx.restore();
    }

    function drawBrickFragments(brick) {
      const remaining = brick.flash / brickFadeTicks;
      const gap = Math.round((1 - remaining ** 2) * 14);
      const x = Math.round(brick.x + brick.joltX), y = Math.round(brick.y + brick.joltY);
      const source = sprite[brick.type] * 56;
      const strip = Math.ceil(brick.h * remaining / 2);
      ctx.globalAlpha = remaining;
      ctx.drawImage(atlas, source, 0, 56, 11, x - gap, y - gap, brick.w, strip);
      ctx.drawImage(atlas, source, 11, 56, 11, x + gap, y + brick.h - strip + gap, brick.w, strip);
      ctx.fillStyle = spark[brick.type]; ctx.globalAlpha = remaining ** 3;
      ctx.fillRect(x, y + brick.h / 2 - 1, brick.w, 2);
      ctx.globalAlpha = 1;
    }

    function drawBricks(state, animateIntro) {
      for (const brick of state.bricks) {
        if (!brick.hp) {
          if (brick.flash && !state.reducedMotion) drawBrickFragments(brick);
          continue;
        }
        const drop = animateIntro && !state.reducedMotion ? clamp((state.fx.age - brick.introDelay) / .19, 0, 1) : 1;
        if (drop < 1) {
          ctx.strokeStyle = '#57798e60';
          ctx.strokeRect(brick.x + .5, brick.y + .5, brick.w - 1, brick.h - 1);
          if (!drop) continue;
        }
        const x = Math.round(brick.x + brick.joltX);
        const y = Math.round(brick.y + brick.joltY - (1 - snap(drop)) * 31);
        const tile = brick.hp === 1 && brick.maxHp > 1 ? (brick.type === 'gold' ? 'crackedGold' : 'cracked') : brick.type;
        ctx.globalAlpha = Math.min(1, drop * 2);
        ctx.drawImage(atlas, sprite[tile] * 56, 0, 56, 22, x, y, brick.w, brick.h);
        if (brick.flash && !state.reducedMotion) {
          ctx.globalAlpha = .55 * brick.flash / 4;
          ctx.fillStyle = '#d9faff'; ctx.fillRect(x, y, brick.w, brick.h);
        }
        ctx.globalAlpha = 1;
      }
    }

    function drawCapsules(state, alpha) {
      for (const capsule of state.capsules) {
        if (!capsule.active) continue;
        ctx.save();
        ctx.translate(lerp(capsule.px, capsule.x, alpha), lerp(capsule.py, capsule.y, alpha));
        const design = capsules[capsule.type];
        if (!state.reducedMotion) {
          const pulse = .5 + .5 * Math.cos(capsule.age * 11);
          const glow = capsule.type === 'slow' ? greenGlow : capsule.type === 'multi' ? amberGlow : cyanGlow;
          const r = 37 + 6 * pulse;
          ctx.globalAlpha = .38 + pulse * .24;
          ctx.drawImage(glow, -r, -r, r * 2, r * 2);
          ctx.fillStyle = design[1];
          for (let i = 1; i <= 3; i++) {
            ctx.globalAlpha = .58 - i * .12;
            ctx.fillRect(-capsule.swing * i * 4 - 2, -12 - i * 7, 4, 4);
          }
          ctx.rotate(capsule.swing * .32);
        }
        ctx.fillStyle = design[1]; ctx.globalAlpha = .18;
        ctx.fillRect(-29, -12, 58, 24);
        ctx.globalAlpha = 1; ctx.fillRect(-25, -8, 50, 16);
        ctx.fillStyle = '#101c2a'; ctx.fillRect(-20, -6, 40, 12);
        ctx.fillStyle = design[1]; ctx.textAlign = 'center'; ctx.font = '500 10px ' + font;
        ctx.fillText(tr(design[0]), 0, 3.5);
        ctx.restore();
      }
    }

    function drawAim(state, alpha, active) {
      if (state.launched) return;
      const x = lerp(state.paddle.px, state.paddle.x, alpha), y = state.balls[0].y;
      const charge = active && !state.reducedMotion ? .5 + .5 * Math.sin(state.fx.age * 13) : 0;
      if (charge) {
        ctx.globalAlpha = .18 + charge * .38;
        const r = 13 + charge * 9;
        ctx.strokeStyle = '#8bf5ff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x, y, r, -.85, 3.35); ctx.stroke();
      }
      ctx.fillStyle = '#cbf5ff';
      for (let i = 1; i <= 10; i++) {
        ctx.globalAlpha = .78 - i * .055;
        ctx.fillRect(Math.round(x + i * 10 * launchX), Math.round(y + i * 10 * launchY), 3, 3);
      }
      ctx.globalAlpha = 1;
    }

    function drawParticles(state, alpha) {
      for (const p of state.particles) {
        if (p.life <= 0) continue;
        ctx.globalAlpha = p.life / p.maxLife;
        const x = lerp(p.px, p.x, alpha), y = lerp(p.py, p.y, alpha);
        ctx.fillStyle = spark[p.color];
        if (p.shard) {
          ctx.save(); ctx.translate(x, y); ctx.rotate(lerp(p.previousAngle, p.angle, alpha));
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.fillStyle = colors[p.color][0];
          ctx.fillRect(-p.size / 2 + 1, -p.size / 2 + 2, p.size - 1, p.size - 2);
          ctx.restore();
        } else {
          ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = p.size * .65;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx * .014, y - p.vy * .014); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    function drawPopups(state) {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const label of state.fx.popups) {
        if (label.life <= 0) continue;
        const age = label.maxLife - label.life;
        const y = state.reducedMotion ? label.targetY : lerp(label.y, label.targetY, -Math.expm1(-age * 9));
        const scale = state.reducedMotion ? 1 : .65 + .35 * snap(Math.min(1, age / .18));
        ctx.save(); ctx.translate(label.x, y); ctx.scale(scale, scale);
        ctx.font = '700 ' + (label.text === 'OVERDRIVE!' ? 26 : 21) + 'px ' + font;
        ctx.globalAlpha = Math.min(1, label.life * 2.8);
        ctx.shadowColor = '#071221'; ctx.shadowBlur = 5;
        ctx.fillStyle = '#071221'; ctx.fillText(label.text, 1, 2);
        ctx.fillStyle = spark[label.color]; ctx.fillText(label.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }

    function drawTrail(ball, state, x, y) {
      const velocity = Math.hypot(ball.vx, ball.vy);
      const count = Math.min(ball.trailCount, 7 + Math.round(state.heat * 8 + clamp((velocity - 340) / 24, 0, 5)));
      ctx.save(); ctx.lineCap = 'round';
      for (let layer = 0; layer < 2; layer++) {
        ctx.strokeStyle = state.overdrive ? (layer ? '#ffe396' : '#ff9638') : (layer ? '#bbfaff' : state.heat > .5 ? '#59f8dc' : '#37cfff');
        let previousX = x, previousY = y;
        for (let i = 1; i <= count; i++) {
          const slot = (ball.trailIndex - i + trailLength) % trailLength;
          const fade = 1 - (i - 1) / count;
          ctx.globalAlpha = fade ** 2 * (layer ? .6 : .19 + state.heat * .18);
          ctx.lineWidth = layer ? 1 + 5 * fade : 3 + (10 + state.heat * 5) * fade;
          ctx.beginPath(); ctx.moveTo(previousX, previousY);
          ctx.lineTo(ball.trailX[slot], ball.trailY[slot]); ctx.stroke();
          previousX = ball.trailX[slot]; previousY = ball.trailY[slot];
        }
      }
      ctx.restore();
    }

    function drawBalls(state, alpha, active) {
      for (const ball of state.balls) {
        if (!ball.active) continue;
        const x = state.launched ? lerp(ball.px, ball.x, alpha) : lerp(state.paddle.px, state.paddle.x, alpha);
        const y = lerp(ball.py, ball.y, alpha);
        if (state.launched && !state.reducedMotion && ball.trailCount) drawTrail(ball, state, x, y);
        ctx.save();
        const jitter = active && !state.launched && !state.reducedMotion ? Math.sin(state.fx.age * 52) * .9 : 0;
        ctx.translate(x + jitter, y);
        if (!state.reducedMotion && state.launched) {
          const squashed = ball.impact > .036;
          const stretch = squashed ? 1 - ball.impact : 1 + Math.hypot(ball.vx, ball.vy) / 3600;
          ctx.rotate(squashed ? ball.impactAngle : Math.atan2(ball.vy, ball.vx));
          ctx.scale(stretch, 1 / stretch);
        }
        ctx.drawImage(state.overdrive ? hotBallSprite : ballSprite, -20, -20);
        ctx.restore();
      }
    }

    function draw(state, alpha = 1, active = false) {
      if (cachedLevel !== state.level) buildBackground(state.level);
      paints++;
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#090d16'; ctx.fillRect(0, 0, width, height);
      ctx.save();
      const camera = state.fx.camera;
      if (!state.reducedMotion) ctx.translate(lerp(camera.px, camera.x, alpha), lerp(camera.py, camera.y, alpha));
      ctx.drawImage(background, 0, 0);
      drawScan(state.fx.scan);
      drawWaves(state);
      drawSpools(state, alpha);
      drawCombo(state);
      drawBricks(state, active);
      drawCapsules(state, alpha);
      drawAim(state, alpha, active);
      drawParticles(state, alpha);
      drawTraces(state);
      drawPaddle(state, alpha);
      drawBalls(state, alpha, active);
      drawPopups(state);
      ctx.restore();
    }

    return { resize, draw, setLanguage() { cachedLevel = -1; }, get paints() { return paints; } };
  }
  window.LartVeraCruz.createRenderer = createRenderer;
})();
