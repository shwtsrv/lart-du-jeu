(() => {
  'use strict';
  const tr = value => window.lartHistory?.gameText?.(value) ?? value;
  const { width, height, cx, cy, radius, waves, trailLength, dashCooldown, telegraphTime, beamHalfWidth } = window.EclipseNeon;
  const TAU = Math.PI * 2;
  const cyan = '#7eeeff', gold = '#ffe584', white = '#f7f2ff', shield = '#ffb16f';
  const warningDash = [7, 6], solidLine = [];
  const lerp = (a, b, t) => a + (b - a) * t;

  function polygon(ctx, x, y, sides, size, angle, inner = size) {
    ctx.beginPath();
    const vertices = inner === size ? sides : sides * 2;
    for (let i = 0; i < vertices; i++) {
      const theta = angle + i * TAU / vertices;
      const r = i % 2 ? inner : size;
      const px = x + Math.cos(theta) * r, py = y + Math.sin(theta) * r;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
  }

  function arc(ctx, x, y, r, start = 0, end = TAU) {
    ctx.beginPath();
    ctx.arc(x, y, r, start, end);
  }

  function createRenderer(canvas) {
    const mono = window.getComputedStyle?.(canvas).getPropertyValue('--font-mono').trim() || 'monospace';
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    const background = document.createElement('canvas');
    background.width = width; background.height = height;
    const back = background.getContext('2d', { alpha: false });
    let viewWidth = width, cachedWave = -1, cachedWide = false, paints = 0;

    function buildFloor(index, wide) {
      const wave = waves[index];
      const glow = back.createRadialGradient(cx, cy - 30, 20, cx, cy, 435);
      glow.addColorStop(0, wave.floor); glow.addColorStop(.64, '#0c1428'); glow.addColorStop(1, '#080c18');
      back.fillStyle = glow; back.fillRect(0, 0, width, height);

      back.fillStyle = '#a7bdf129';
      for (let i = 0; i < 123; i++) back.fillRect(16 + (i * 131) % 928, 15 + (i * 73) % 510, i % 7 ? 1 : 2, 1);
      back.strokeStyle = '#7087d120'; back.lineWidth = 1;
      const offset = (width - (wide ? width : viewWidth)) / 2 + 12;
      back.strokeRect(offset + .5, 12.5, width - 2 * offset - 1, height - 25);
      back.strokeStyle = '#8295df22';
      for (let r = 82; r < radius; r += 24) {
        back.beginPath();
        back.ellipse(cx, cy, r, r * .88, 0, 0, TAU);
        back.stroke();
      }
      back.strokeStyle = '#8295df26';
      for (let i = 0; i < 8; i++) {
        const a = i * TAU / 8;
        const dx = Math.cos(a), dy = Math.sin(a);
        back.beginPath(); back.moveTo(cx + 62 * dx, cy + 62 * dy);
        back.lineTo(cx + radius * dx, cy + radius * dy); back.stroke();
      }
      back.strokeStyle = wave.neon; back.globalAlpha = .27;
      arc(back, cx, cy, radius); back.stroke();
      const octagon = radius / Math.cos(Math.PI / 8);
      polygon(back, cx, cy, 8, octagon, Math.PI / 8);
      back.lineWidth = 11; back.globalAlpha = .055; back.stroke();
      back.lineWidth = 5; back.globalAlpha = .12; back.stroke();
      back.lineWidth = 1.5; back.globalAlpha = .62; back.stroke();
      back.globalAlpha = 1;
      for (let i = 0; i < 64; i++) {
        const a = i * TAU / 64, dx = Math.cos(a), dy = Math.sin(a);
        back.strokeStyle = i % 8 ? '#92a5da3e' : wave.neon;
        back.lineWidth = 1;
        back.beginPath();
        back.moveTo(cx + dx * (radius - (i % 8 ? 8 : 14)), cy + dy * (radius - (i % 8 ? 8 : 14)));
        back.lineTo(cx + dx * (radius - 3), cy + dy * (radius - 3));
        back.stroke();
      }

      if (wide) {
        back.font = '12px ' + mono; back.fillStyle = wave.neon;
        back.fillText('ARCHIVE / 04', 38, 63);
        back.fillStyle = '#dce5fc'; back.font = '500 31px ' + mono;
        back.fillText('ÉCLIPSE', 36, 116); back.fillText('NÉON.', 36, 149);
        back.fillStyle = '#98a8cc'; back.font = '11px ' + mono;
        back.fillText(tr('ARÈNE INDÉ'), 38, 173);
        back.fillStyle = '#657ba367'; back.fillRect(38, 194, 132, 1);
        for (let i = 0; i < waves.length; i++) {
          back.fillStyle = i === index ? wave.neon : '#53648b';
          back.fillRect(38 + i * 27, 211, 19, 3);
        }
        back.fillStyle = '#99a9ce'; back.fillText(tr('HOMMAGE') + ' / ' + wave.year, 38, 451);
        back.fillStyle = wave.neon; back.fillText(wave.tribute, 38, 470);
        back.fillStyle = '#b0c2e4'; back.fillText(tr('SIGNAL / DÉFENSE'), 758, 62);
        drawOrb(back, 773, 102, wave.gold ? 'gold' : 'cyan', false);
        back.fillStyle = '#c6d4f0'; back.fillText(tr('À RÉFLÉCHIR'), 794, 106);
        drawOrb(back, 773, 136, 'hazard', false);
        back.fillStyle = '#c6d4f0'; back.fillText(tr('À ESQUIVER'), 794, 140);
        back.fillStyle = '#657ba367'; back.fillRect(758, 164, 163, 1);
        back.fillStyle = '#8294b9'; back.fillText(tr('SYSTÈME // 120 HZ'), 758, 470);
      }
      cachedWave = index; cachedWide = wide;
    }

    function drawOrb(context, x, y, kind, returned) {
      if (kind === 'hazard') {
        polygon(context, x, y, 8, 11, 0, 7.8);
        context.fillStyle = '#36192e'; context.fill();
        context.strokeStyle = '#ff6588'; context.lineWidth = 1.8; context.stroke();
        return;
      }
      const color = kind === 'gold' ? gold : cyan;
      context.strokeStyle = color;
      context.lineWidth = 1.1;
      arc(context, x, y, returned ? 15 : 13);
      context.globalAlpha = .32; context.stroke(); context.globalAlpha = 1;
      arc(context, x, y, 9);
      context.fillStyle = kind === 'gold' ? '#4a3929' : '#173554'; context.fill(); context.stroke();
      polygon(context, x, y, 4, 6, 0);
      context.fillStyle = white; context.fill();
    }

    function drawBoss(state, wave) {
      const boss = state.boss;
      ctx.fillStyle = '#080c1d'; arc(ctx, cx, cy, 59); ctx.fill();
      ctx.strokeStyle = '#52678b'; ctx.lineWidth = 3;
      arc(ctx, cx, cy, 55); ctx.stroke();
      ctx.strokeStyle = wave.neon; ctx.lineWidth = 3.5;
      if (boss.hp) {
        arc(ctx, cx, cy, 55, -Math.PI / 2, -Math.PI / 2 + TAU * boss.hp / boss.maxHp);
        ctx.stroke();
      }
      const angle = state.reducedMotion ? .1 : state.waveTime * .72;
      ctx.strokeStyle = wave.accent; ctx.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const a = angle + i * TAU / 3;
        arc(ctx, cx, cy, 46, a, a + .78); ctx.stroke();
      }
      if (boss.repulsor) {
        ctx.strokeStyle = shield; ctx.lineWidth = 2;
        ctx.setLineDash(warningDash);
        arc(ctx, cx, cy, 61); ctx.stroke();
        ctx.setLineDash(solidLine);
      }
      ctx.save();
      ctx.translate(cx, cy);
      if (state.wave === 2) {
        ctx.beginPath();
        ctx.moveTo(-23, -30); ctx.lineTo(11, -40); ctx.lineTo(26, -19);
        ctx.lineTo(21, 28); ctx.lineTo(-7, 39); ctx.lineTo(-22, 18); ctx.closePath();
        ctx.fillStyle = '#302044'; ctx.fill();
        ctx.strokeStyle = wave.neon; ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(11, -40); ctx.lineTo(3, 25); ctx.lineTo(-7, 39); ctx.lineTo(21, 28);
        ctx.lineTo(26, -19); ctx.closePath(); ctx.fillStyle = '#a16a41'; ctx.fill();
        ctx.strokeStyle = '#ffeab0'; ctx.beginPath(); ctx.moveTo(8, -28); ctx.lineTo(-2, 21); ctx.stroke();
      } else {
        const sides = state.wave === 1 ? 6 : 4;
        polygon(ctx, 0, 0, sides, 36, Math.PI / 2);
        ctx.fillStyle = wave.floor; ctx.fill(); ctx.strokeStyle = wave.neon; ctx.stroke();
        polygon(ctx, 0, 0, sides, 23, Math.PI / 2);
        ctx.fillStyle = '#0a172b'; ctx.fill(); ctx.stroke();
      }
      polygon(ctx, 0, 0, 4, boss.hp ? 10 : 4, 0);
      ctx.fillStyle = boss.flash && !state.reducedMotion ? white : boss.hp ? wave.neon : '#465270';
      ctx.fill();
      ctx.restore();
    }

    function drawBeams(beam, wave, overdrive) {
      const active = beam.mode === 'active';
      ctx.beginPath();
      ctx.moveTo(cx + beam.dx * 48, cy + beam.dy * 48);
      ctx.lineTo(cx + beam.dx * radius, cy + beam.dy * radius);
      if (wave.beamRays === 2) {
        ctx.moveTo(cx - beam.dx * 48, cy - beam.dy * 48);
        ctx.lineTo(cx - beam.dx * radius, cy - beam.dy * radius);
      }
      ctx.strokeStyle = overdrive ? '#ed6cae' : wave.accent;
      ctx.lineWidth = 2 * beamHalfWidth;
      ctx.globalAlpha = active ? .72 : .24; ctx.stroke(); ctx.globalAlpha = 1;
      if (!active) ctx.setLineDash(warningDash);
      ctx.strokeStyle = active ? white : '#e6b9ff';
      ctx.lineWidth = active ? 6 : 2 + beam.age / telegraphTime;
      ctx.stroke();
      if (!active) ctx.setLineDash(solidLine);
    }

    function duelist(x, y, angle, alpha, afterimage) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = afterimage ? '#4969e9' : '#aa49e9';
      ctx.beginPath(); ctx.moveTo(-2, -6); ctx.lineTo(-23, -9); ctx.lineTo(-34, -1);
      ctx.lineTo(-19, 3); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = afterimage ? '#72bdf8' : '#dceaff';
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(4, -9); ctx.lineTo(-8, -7);
      ctx.lineTo(-10, 5); ctx.lineTo(3, 10); ctx.closePath(); ctx.fill();
      if (!afterimage) {
        ctx.fillStyle = '#192f63'; ctx.fillRect(0, -4, 8, 7);
        ctx.fillStyle = cyan; ctx.fillRect(6, -2, 5, 4);
        ctx.beginPath(); ctx.moveTo(-5, 10); ctx.lineTo(24, 13); ctx.lineTo(16, 17); ctx.lineTo(-5, 13);
        ctx.closePath(); ctx.fillStyle = '#fff1c8'; ctx.fill();
      }
      ctx.restore();
    }

    function resize(cssWidth, cssHeight) {
      const ratio = cssWidth > 0 && cssHeight > 0 ? cssWidth / cssHeight : width / height;
      viewWidth = Math.max(560, Math.min(width, height * ratio));
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(cssWidth * scale)), h = Math.max(1, Math.round(cssHeight * scale));
      if (canvas.width === w && canvas.height === h) return false;
      canvas.width = w; canvas.height = h;
      return true;
    }

    function draw(state, alpha = 1) {
      const wave = waves[state.wave], wide = viewWidth > 900;
      if (cachedWave !== state.wave || cachedWide !== wide) buildFloor(state.wave, wide);
      paints++;
      const sx = canvas.width / viewWidth, sy = canvas.height / height;
      ctx.setTransform(sx, 0, 0, sy, (viewWidth - width) * sx / 2, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(background, 0, 0);
      if (!state.reducedMotion || state.boss.overdrive) {
        ctx.strokeStyle = state.boss.overdrive ? shield : wave.neon; ctx.lineWidth = 1;
        ctx.globalAlpha = state.boss.overdrive ? .58 : .12 + .08 * Math.sin(state.waveTime * 2.3);
        polygon(ctx, cx, cy, 8, radius / Math.cos(Math.PI / 8) + 4, Math.PI / 8);
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      if (state.beam.mode !== 'off') drawBeams(state.beam, wave, state.boss.overdrive);
      drawBoss(state, wave);
      for (const orb of state.projectiles) {
        if (!orb.active) continue;
        const x = lerp(orb.px, orb.x, alpha), y = lerp(orb.py, orb.y, alpha);
        if (orb.returned && !state.reducedMotion) {
          ctx.strokeStyle = orb.kind === 'gold' ? gold : cyan; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - orb.vx * .038, y - orb.vy * .038); ctx.stroke();
        }
        drawOrb(ctx, x, y, orb.kind, orb.returned);
      }
      for (const drone of state.drones) {
        if (!drone.active) continue;
        ctx.save();
        ctx.translate(lerp(drone.px, drone.x, alpha), lerp(drone.py, drone.y, alpha));
        ctx.rotate(Math.atan2(drone.y - drone.py, drone.x - drone.px));
        ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-11, -12); ctx.lineTo(-5, 0);
        ctx.lineTo(-11, 12); ctx.closePath();
        ctx.fillStyle = '#5b3627'; ctx.fill(); ctx.strokeStyle = '#ffc66b'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#fff1be'; ctx.fillRect(-2, -2, 5, 4); ctx.restore();
      }
      for (const ring of state.pulses) {
        if (!ring.life) continue;
        const fraction = ring.life / ring.maxLife;
        ctx.strokeStyle = ring.color; ctx.lineWidth = 2; ctx.globalAlpha = fraction * .75;
        arc(ctx, ring.x, ring.y, state.reducedMotion ? ring.reach : lerp(14, ring.reach, 1 - fraction)); ctx.stroke();
      }
      for (const spark of state.particles) {
        if (!spark.life) continue;
        ctx.globalAlpha = spark.life / spark.maxLife;
        ctx.fillStyle = spark.color; ctx.fillRect(spark.x, spark.y, spark.size, spark.size);
      }
      ctx.globalAlpha = 1;

      const player = state.player;
      const facing = Math.atan2(player.dy, player.dx);
      if (!state.reducedMotion && player.trailLife) {
        for (let i = player.trailCount; i > 0; i--) {
          const slot = (player.trailIndex - i + trailLength) % trailLength;
          duelist(player.trailX[slot], player.trailY[slot], facing,
            (trailLength + 1 - i) * .045 * player.trailLife / .13, true);
        }
      }
      const x = lerp(player.px, player.x, alpha), y = lerp(player.py, player.y, alpha);
      if (player.grace || player.hitProtection) {
        ctx.strokeStyle = player.grace ? cyan : '#ff9aae'; ctx.lineWidth = 1.4;
        arc(ctx, x, y, player.dashRemaining ? 24 : 20); ctx.stroke();
      }
      const blinking = player.hitProtection && !state.reducedMotion && Math.floor(player.hitProtection * 8) % 2;
      duelist(x, y, facing, blinking ? .54 : 1, false);
      if (state.phase === 'play') {
        ctx.fillStyle = '#142540'; ctx.fillRect(x - 14, y + 25, 28, 3);
        ctx.fillStyle = player.cooldown ? '#7086cb' : cyan;
        ctx.fillRect(x - 14, y + 25, 28 * (1 - player.cooldown / dashCooldown), 3);
      } else if (state.phase === 'transition') {
        ctx.textAlign = 'center'; ctx.fillStyle = wave.neon; ctx.font = '500 16px ' + mono;
        ctx.fillText(tr('NOYAU BRISÉ'), cx, cy + 97); ctx.textAlign = 'left';
      }
    }

    return { draw, resize, setLanguage() { cachedWave = -1; }, get viewWidth() { return viewWidth; }, get paints() { return paints; } };
  }

  function createConfetti(canvas, isReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const ctx = canvas.getContext('2d');
    const colors = [cyan, gold, '#caa6ff', '#ff86b4', '#84e2d3'];
    const duration = 3.55, frames=window.museumFrames??window;
    const pieces = Array.from({ length: 90 }, (_, i) => ({
      x: 0, y: 0, vx: 0, vy: 0, angle: 0, spin: Math.sin(i * 7) * 5, color: colors[i % colors.length]
    }));
    let frameId = null, started = null, previous = null, count = 0;
    let w = 1, h = 1, scale = 1;

    function paint(opacity = 1) {
      if (!ctx) return;
      ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = opacity;
      for (let i = 0; i < count; i++) {
        const p = pieces[i];
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
        ctx.fillStyle = p.color; ctx.fillRect(-2, -5, 4, 10); ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function resize(cssWidth, cssHeight) {
      if (cssWidth === undefined) {
        const bounds = canvas.getBoundingClientRect();
        cssWidth = bounds.width; cssHeight = bounds.height;
      }
      w = Math.max(1, cssWidth); h = Math.max(1, cssHeight);
      scale = Math.min(window.devicePixelRatio || 1, 2);
      if (!count) return;
      const desiredWidth = Math.round(w * scale), desiredHeight = Math.round(h * scale);
      if (canvas.width !== desiredWidth || canvas.height !== desiredHeight) {
        canvas.width = desiredWidth; canvas.height = desiredHeight;
      }
    }

    function stop() {
      if (frameId !== null) frames.cancelAnimationFrame(frameId);
      if (count) { canvas.width = canvas.height = 1; }
      count = 0;
      frameId = started = previous = null;
    }

    function tick(timestamp) {
      frameId = null;
      if (started === null) started = timestamp;
      const elapsed = (timestamp - started) * .001;
      if (elapsed >= duration || document.hidden || isReduced()) { stop(); return; }
      const dt = previous === null ? 0 : Math.max(0, Math.min(.05, (timestamp - previous) * .001));
      previous = timestamp;
      for (let i = 0; i < count; i++) {
        const p = pieces[i];
        p.x += p.vx * dt; p.y += (p.vy + 72.5 * dt) * dt; p.vy += 145 * dt; p.angle += p.spin * dt;
      }
      paint(Math.min(1, (duration - elapsed) / .8));
      frameId = frames.requestAnimationFrame(tick);
    }

    function burst(cssWidth, cssHeight) {
      stop();
      if (!ctx || document.hidden) return;
      const still = isReduced();
      count = still ? 34 : pieces.length;
      resize(cssWidth, cssHeight);
      for (let i = 0; i < count; i++) {
        const p = pieces[i], side = i % 2 ? -1 : 1;
        p.x = still ? (i * 137.7) % w : w * (.5 + side * .18);
        p.y = still ? (i * 73.3) % h : h * .52;
        p.vx = side * (25 + (i * 43) % 185);
        p.vy = -85 - (i * 37) % 265;
        p.angle = i * .7;
      }
      paint();
      if (!still) frameId = frames.requestAnimationFrame(tick);
    }

    return {
      burst, stop, resize(cssWidth, cssHeight) { if (count) { resize(cssWidth, cssHeight); paint(); } },
      get active() { return frameId !== null; }
    };
  }

  Object.assign(window.EclipseNeon, { createRenderer, createConfetti });
})();
