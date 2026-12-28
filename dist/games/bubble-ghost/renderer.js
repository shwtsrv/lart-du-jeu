(() => {
  'use strict';
  const tr = value => window.lartHistory?.gameText?.(value) ?? value;
  const { width, height, levels, candleBreathTime, circleRect, gateAt, currentAt } = window.BubbleGhost;
  const palette = { night: '#101f2c', stone: '#263947', edge: '#627a86', mist: '#b5e7e3', pearl: '#f5f4e8', lilac: '#b7bcff', rose: '#e9abc9', amber: '#ffc98a' };
  function createRenderer(canvas) {
    const mono = window.getComputedStyle?.(canvas).getPropertyValue('--font-mono').trim() || 'monospace';
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    const background = document.createElement('canvas');
    background.width = width;
    background.height = height;
    const back = background.getContext('2d', { alpha: false });
    let cachedLevel = -1;
    let scale = 1;
    let paints = 0;
    const portalGlows = [
      gradient(ctx.createRadialGradient(0, 0, 8, 0, 0, 66), '#7bfbd247', '#7bfbd200'),
      gradient(ctx.createRadialGradient(0, 0, 8, 0, 0, 66), '#ffc98a20', '#ffc98a00')
    ];
    const candleGlow = gradient(ctx.createRadialGradient(0, -15, 3, 0, -15, 77), '#ffce7e32', '#ffce7e00');
    const ghostGlow = gradient(ctx.createRadialGradient(0, 0, 7, 0, 0, 37), '#c5eaf021', '#c5eaf000');
    const ghostBody = gradient(ctx.createLinearGradient(-18, -18, 18, 20), '#fffcef', '#bddee4');
    const bubbleHalo = gradient(ctx.createRadialGradient(0, 0, 10, 0, 0, 27), '#b5e7e31c', '#b5e7e300');
    const bubbleFill = gradient(ctx.createRadialGradient(-5, -6, 1, 0, 0, 14), '#efffff26', '#ddb8e742');
    bubbleFill.addColorStop(.65, '#b1c6f00d');
    const bubbleRim = gradient(ctx.createLinearGradient(-13, -13, 13, 13), '#c3f4e5', '#9ddfe2');
    bubbleRim.addColorStop(.25, '#c5c2ff'); bubbleRim.addColorStop(.5, '#f3bcdc'); bubbleRim.addColorStop(.75, '#ffe3ab');
    const heatGradients = new Map();

    function gradient(ramp, start, end) {
      ramp.addColorStop(0, start); ramp.addColorStop(1, end);
      return ramp;
    }

    function rounded(context, x, y, w, h, radius = 8) {
      context.beginPath();
      context.roundRect(x, y, w, h, radius);
    }
    function wall(context, rect, moving = false) {
      const { x, y, w, h } = rect;
      context.fillStyle = moving ? '#3c4d5d' : palette.stone;
      context.fillRect(x, y, w, h);
      context.strokeStyle = moving ? palette.lilac : palette.edge;
      context.globalAlpha = moving ? .9 : .5;
      context.lineWidth = 1;
      context.strokeRect(x + .5, y + .5, w - 1, h - 1);
      context.beginPath();
      for (let row = y + 22; row < y + h; row += 24) {
        context.moveTo(x, row + .5); context.lineTo(x + w, row + .5);
      }
      for (let row = y; row < y + h; row += 24) {
        for (let col = x + (Math.floor((row - y) / 24) % 2 ? 17 : 43); col < x + w; col += 62) {
          context.moveTo(col + .5, row); context.lineTo(col + .5, Math.min(row + 24, y + h));
        }
      }
      context.stroke();
      context.globalAlpha = 1;
    }
    function buildBackground(index) {
      const level = levels[index];
      const wash = back.createLinearGradient(0, 0, width, height);
      wash.addColorStop(0, '#182e3d'); wash.addColorStop(.6, palette.night); wash.addColorStop(1, '#172937');
      back.fillStyle = wash;
      back.fillRect(0, 0, width, height);
      back.strokeStyle = '#8aa6b713';
      back.lineWidth = 1;
      for (let x = 95; x < 950; x += 160) {
        back.beginPath();
        back.moveTo(x - 45, 490); back.lineTo(x - 45, 175);
        back.bezierCurveTo(x - 45, 105, x + 45, 105, x + 45, 175);
        back.lineTo(x + 45, 490); back.stroke();
      }
      for (let i = 0; i < 65; i++) {
        back.fillStyle = i % 3 ? '#b5e7e318' : '#b7bcff30';
        back.fillRect(52 + (i * 137) % 850, 60 + (i * 73) % 410, 1, 1);
      }
      level.walls.forEach(rect => wall(back, rect));
      level.spikes.forEach(points => {
        back.beginPath(); back.moveTo(points[0], points[1]); back.lineTo(points[2], points[3]); back.lineTo(points[4], points[5]); back.closePath();
        back.fillStyle = '#b69bb4'; back.fill(); back.strokeStyle = '#e9c1da'; back.stroke();
      });
      back.fillStyle = '#b6ced8';
      back.font = '400 10px ' + mono;
      back.textAlign = 'left';
      back.fillText(`${tr('CHAMBRE')} 0${index + 1}`, 58, 75);
      back.globalAlpha = .65;
      back.fillText(tr(level.name).toUpperCase(), 58, 92);
      back.globalAlpha = 1;
      cachedLevel = index;
    }
    function drawPortal(exit, time, reduced, guarded) {
      ctx.save();
      ctx.translate(exit.x, exit.y);
      const pulse = reduced ? 1 : .85 + Math.sin(time * 2) * .15;
      ctx.fillStyle = portalGlows[Number(guarded)]; ctx.fillRect(-68, -78, 136, 156);
      ctx.fillStyle = '#91cdc210';
      rounded(ctx, -23, -48, 46, 96, 23); ctx.fill();
      ctx.strokeStyle = palette.mist; ctx.lineWidth = 1.5; ctx.globalAlpha = pulse;
      rounded(ctx, -23, -48, 46, 96, 23); ctx.stroke();
      ctx.strokeStyle = guarded ? palette.amber : '#7bfbd2';
      ctx.globalAlpha = pulse * (guarded ? .55 : .85);
      rounded(ctx, -29, -54, 58, 108, 29); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = palette.mist;
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(9, 0); ctx.moveTo(3, -6); ctx.lineTo(9, 0); ctx.lineTo(3, 6); ctx.stroke();
      ctx.fillStyle = palette.mist; ctx.textAlign = 'center'; ctx.font = '400 10px ' + mono; ctx.fillText(tr('SORTIE'), 0, -67);
      ctx.restore();
    }
    function drawHeat(candle, time, reduced, pressure) {
      const { w, h } = candle.heat;
      ctx.save(); ctx.translate(0, candle.flameY - candle.y);
      let heat = heatGradients.get(h);
      if (!heat) {
        heat = gradient(ctx.createLinearGradient(0, -h, 0, 0), '#ffbd7630', '#f87d5566');
        heatGradients.set(h, heat);
      }
      ctx.fillStyle = heat;
      ctx.fillRect(-w / 2, -h, w, h);
      ctx.strokeStyle = '#ffc48ec9'; ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]); ctx.strokeRect(-w / 2, -h, w, h); ctx.setLineDash([]);
      const plume = h * (1 - .42 * pressure);
      const sway = reduced ? 0 : Math.sin(time * 7 + candle.x) * 3;
      ctx.strokeStyle = '#ffd1a180'; ctx.lineWidth = 1.2;
      for (let i = -1; i <= 1; i += 2) {
        const x = i * 4;
        ctx.beginPath(); ctx.moveTo(x, 0);
        ctx.bezierCurveTo(x - 9 + sway, -plume * .3, x + 9 + sway, -plume * .64, x + sway, -plume);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffe3a6';
      const count = reduced ? 3 : 7;
      for (let i = 0; i < count; i++) {
        const rise = ((reduced ? 0 : time * .8) + (i + 1) / (count + 1)) % 1;
        const x = (i * 11 % 19) - 9 + (reduced ? 0 : Math.sin(time * 5 + i) * 2);
        ctx.globalAlpha = (1 - rise) * .8 + .15;
        ctx.fillRect(x, -rise * plume, 2, 2);
      }
      ctx.restore();
    }
    function drawCandle(candle, time, reduced) {
      const { x, y, h } = candle;
      ctx.save(); ctx.translate(x, y);
      if (candle.lit) {
        const pressure = Math.min(1, candle.breath / candleBreathTime);
        const flicker = reduced ? 1 : 1 + (.08 + pressure * .12) * Math.sin(time * 9 + x) + .04 * Math.cos(time * 17);
        ctx.fillStyle = candleGlow; ctx.fillRect(-80, -95, 160, 160);
        drawHeat(candle, time, reduced, pressure);
        ctx.save(); ctx.translate(0, -5); ctx.rotate(candle.bend * pressure * .7);
        ctx.scale(flicker, flicker * (1 - pressure * .27));
        ctx.beginPath(); ctx.moveTo(0, -30); ctx.bezierCurveTo(2, -18, 15, -10, 7, -2); ctx.bezierCurveTo(-8, 5, -12, -9, 0, -30);
        ctx.fillStyle = '#f5a478'; ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, -8, 4, 8, 0, 0, Math.PI * 2); ctx.fillStyle = '#fff0b9'; ctx.fill(); ctx.restore();
      } else {
        const drift = reduced ? 0 : Math.sin(time * 3 + x) * 3;
        ctx.strokeStyle = '#c0d8e0a8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -7); ctx.bezierCurveTo(-13, -18, 13, -21, drift, -32); ctx.stroke();
        ctx.strokeStyle = '#a4c5d063'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(drift, -32); ctx.quadraticCurveTo(-9 + drift, -38, -3 + drift, -43); ctx.stroke();
        ctx.fillStyle = '#b6d8df'; ctx.textAlign = 'left'; ctx.font = '400 10px ' + mono;
        ctx.fillText(tr('ÉTEINTE'), 15, -22);
      }
      ctx.fillStyle = '#e4d5ad'; rounded(ctx, -9, 0, 18, h, 3); ctx.fill();
      ctx.fillStyle = '#a7977c'; ctx.fillRect(5, 4, 3, h - 7);
      ctx.strokeStyle = '#a9b7b6'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -1); ctx.lineTo(0, -7); ctx.stroke();
      ctx.fillStyle = '#7a9197'; ctx.fillRect(-17, h - 1, 34, 5); ctx.restore();
    }
    function drawCurrent(current, time, reduced, bubble) {
      const flow = currentAt(current, time);
      const active = bubble && circleRect(bubble, flow);
      ctx.save();
      rounded(ctx, flow.x, flow.y, flow.w, flow.h);
      ctx.fillStyle = active ? '#77dddf24' : '#77dddf0b'; ctx.fill();
      ctx.strokeStyle = active ? '#a8ebef8c' : '#a8d7e536'; ctx.lineWidth = 1;
      ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#b7ebef'; ctx.lineWidth = active ? 1.7 : 1.25;
      const angle = Math.atan2(flow.ay, flow.ax);
      const dx = Math.cos(angle), dy = Math.sin(angle);
      for (let i = 0; i < 10; i++) {
        const progress = reduced ? .5 : (time * .85 + i * .137) % 1;
        const travel = (progress - .5) * 25;
        const x = flow.x + 26 + (i % 5) * (flow.w - 52) / 4 + dx * travel;
        const y = flow.y + 28 + Math.floor(i / 5) * (flow.h - 56) + (i % 3 - 1) * 6 + dy * travel;
        ctx.globalAlpha = (active ? .65 : .32) * (1 - .65 * Math.abs(2 * progress - 1));
        ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
        ctx.beginPath(); ctx.moveTo(-17, 0); ctx.quadraticCurveTo(-2, -4, 14, 0); ctx.moveTo(8, -4); ctx.lineTo(14, 0); ctx.lineTo(8, 4); ctx.stroke(); ctx.restore();
      }
      ctx.restore();
    }
    function drawBubble(x, y, time, reduced) {
      ctx.save(); ctx.translate(x, y);
      const wobble = reduced ? 1 : 1 + Math.sin(time * 3) * .025;
      ctx.scale(wobble, 2 - wobble);
      ctx.fillStyle = bubbleHalo; ctx.beginPath(); ctx.arc(0, 0, 27, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fillStyle = bubbleFill; ctx.fill();
      ctx.strokeStyle = bubbleRim; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = '#fffdf5'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-1, -1, 8.5, Math.PI * 1.05, Math.PI * 1.52); ctx.stroke();
      ctx.fillStyle = '#ffffffd0'; ctx.beginPath(); ctx.ellipse(-5, -7, 2.6, 1.4, -.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d4c8ffb0'; ctx.beginPath(); ctx.arc(6, 7, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    function drawGhost(x, y, ghost, time, blowing, reduced) {
      ctx.save(); ctx.translate(x, y + (reduced ? 0 : Math.sin(time * 3) * 1.5));
      const { aimX, aimY } = ghost;
      ctx.fillStyle = ghostGlow; ctx.fillRect(-40, -40, 80, 80);
      ctx.beginPath(); ctx.moveTo(-18, 17); ctx.lineTo(-18, -3);
      ctx.bezierCurveTo(-18, -29, 18, -29, 18, -3); ctx.lineTo(18, 17);
      ctx.quadraticCurveTo(12, 10, 7, 18); ctx.quadraticCurveTo(0, 10, -6, 18); ctx.quadraticCurveTo(-12, 11, -18, 17);
      ctx.fillStyle = ghostBody; ctx.fill(); ctx.strokeStyle = '#e9fff8'; ctx.lineWidth = 1; ctx.stroke();
      ctx.translate(aimX * 3, aimY * 2);
      ctx.fillStyle = '#264052';
      for (const eye of [-6, 6]) { ctx.beginPath(); ctx.ellipse(eye, -4, 2.4, 3.7, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#f1aaa7a0';
      for (const cheek of [-11, 11]) { ctx.beginPath(); ctx.ellipse(cheek, 2, 3.3, 1.8, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = '#264052'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (blowing) ctx.ellipse(aimX * 3, 5 + aimY * 2, 3, 3.5, 0, 0, Math.PI * 2);
      else { ctx.moveTo(-3, 4); ctx.quadraticCurveTo(0, 8, 3, 4); }
      ctx.stroke(); ctx.restore();
    }
    function drawGust(x, y, ghost, time, reduced) {
      const { aimX, aimY } = ghost;
      const bob = reduced ? 0 : Math.sin(time * 3) * 1.5;
      ctx.save();
      ctx.translate(x + aimX * 30, y + aimY * 30 + 4 + bob);
      ctx.rotate(Math.atan2(aimY, aimX));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let lane = -1; lane <= 1; lane++) {
        const middle = lane === 0;
        const phase = reduced ? .27 + (lane + 1) * .1 : (time * 2.6 + (lane + 1) * .337) % 1;
        const start = 1 + phase * 50;
        const end = start + (middle ? 37 : 28) + phase * 9;
        const y = lane * (12 + phase * 9);
        const curl = lane < 0 ? -1 : 1;
        ctx.globalAlpha = (middle ? .91 : .73) * (reduced ? 1 : Math.sin(Math.PI * phase));
        ctx.strokeStyle = middle ? '#e4faff' : lane < 0 ? '#9bdeee' : '#b6c9ff';
        ctx.lineWidth = middle ? 2.9 : 2.2;
        ctx.beginPath();
        ctx.moveTo(start, y + curl * 3);
        ctx.bezierCurveTo(start + 10, y - curl * 3, end - 14, y + curl * 4, end, y);
        ctx.bezierCurveTo(end + 16, y - curl * 3, end + 12, y - curl * 18, end + 1, y - curl * 14);
        ctx.quadraticCurveTo(end - 4, y - curl * 12, end - 2, y - curl * 7);
        ctx.stroke();
      }
      ctx.restore();
    }
    function drawCandleTarget(x, y, candle, blowing) {
      const dx = candle.x - x, dy = candle.wickY - y;
      const distance = Math.hypot(dx, dy);
      ctx.save();
      ctx.strokeStyle = '#a6e6e2';
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = blowing ? .85 : .55;
      ctx.beginPath();
      ctx.arc(candle.x, candle.wickY, 17, 0, Math.PI * 2);
      ctx.stroke();
      if (!blowing && distance > 40) {
        ctx.setLineDash([2, 5]);
        ctx.beginPath();
        ctx.moveTo(x + dx * 23 / distance, y + dy * 23 / distance);
        ctx.lineTo(candle.x - dx * 17 / distance, candle.wickY - dy * 17 / distance);
        ctx.stroke();
      }
      ctx.restore();
    }
    function resize() {
      const cssWidth = canvas.clientWidth || canvas.getBoundingClientRect().width;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const desiredWidth = Math.max(1, Math.round(cssWidth * ratio));
      const desiredHeight = Math.round(desiredWidth * height / width);
      if (canvas.width !== desiredWidth || canvas.height !== desiredHeight) {
        canvas.width = desiredWidth; canvas.height = desiredHeight;
      }
      scale = canvas.width / width;
    }
    function draw(state, alpha = 1) {
      if (cachedLevel !== state.level) buildBackground(state.level);
      paints++;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(background, 0, 0);
      const level = levels[state.level];
      const time = state.time;
      const bubble = state.phase === 'popped' ? null : state.bubble;
      level.currents.forEach(current => drawCurrent(current, time, state.reducedMotion, bubble));
      drawPortal(level.exit, time, state.reducedMotion, state.candles.some(candle => candle.lit));
      const gate = gateAt(level, time);
      if (gate) {
        wall(ctx, gate, true);
        ctx.fillStyle = palette.lilac; ctx.font = '400 9px ' + mono; ctx.textAlign = 'center'; ctx.fillText('↕', gate.x + gate.w / 2, gate.y + 27);
      }
      state.candles.forEach(candle => drawCandle(candle, time, state.reducedMotion));
      for (const particle of state.particles) {
        if (particle.life <= 0) continue;
        ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife) * .7;
        ctx.strokeStyle = particle.kind === 'pop' ? palette.rose : particle.kind === 'smoke' ? '#cad2d7' : particle.kind === 'win' ? palette.lilac : palette.mist;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(particle.x, particle.y); ctx.lineTo(particle.x - particle.vx * .025, particle.y - particle.vy * .025); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const lerp = (previous, value) => previous + (value - previous) * alpha;
      const ghostX = lerp(state.ghost.px, state.ghost.x), ghostY = lerp(state.ghost.py, state.ghost.y);
      if (state.phase === 'play' && state.candleTarget) drawCandleTarget(ghostX, ghostY, state.candleTarget, state.blowing);
      if (state.blowing) drawGust(ghostX, ghostY, state.ghost, time, state.reducedMotion);
      if (bubble) drawBubble(lerp(bubble.px, bubble.x), lerp(bubble.py, bubble.y), time, state.reducedMotion);
      drawGhost(ghostX, ghostY, state.ghost, time, state.blowing, state.reducedMotion);
      if (state.phase === 'popped' || state.phase === 'transition') {
        ctx.textAlign = 'center'; ctx.font = '400 14px ' + mono; ctx.fillStyle = palette.pearl;
        ctx.fillText(tr(state.phase === 'popped' ? 'Tout doucement… on recommence.' : 'Une pièce de plus. Un souffle de plus.'), width / 2, 470);
      }
    }
    resize();
    return { draw, resize, setLanguage() { cachedLevel = -1; }, get paints() { return paints; } };
  }
  window.BubbleGhost.createRenderer = createRenderer;
})();
