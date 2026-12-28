(() => {
  'use strict';
  const tr = value => window.lartHistory?.gameText?.(value) ?? value;
  const { width, height, paletteStage, hazardX, PHYSICS_CONFIG } = window.FrenchTouchRunner;
  const lerp = (a,b,t) => a+(b-a)*t;
  const schemes = [
    { sky: '#30264f', horizon: '#c78689', far: '#65547a', mid: '#453c67', near: '#2d304e', roof: '#303854', edge: '#bca6d7', cloth: '#f7e8be', scarf: '#f4a567', magic: '#9fe6d3', moon: '#fff0c9', ink: '#f9ecd7' },
    { sky: '#182332', horizon: '#a28c85', far: '#6c6972', mid: '#414c5b', near: '#283646', roof: '#273443', edge: '#c6ac7c', cloth: '#f5f0e2', scarf: '#ce5260', magic: '#dfc28b', moon: '#fbf1d9', ink: '#faf2dc' },
    { sky: '#0d1434', horizon: '#543273', far: '#383867', mid: '#253451', near: '#19283e', roof: '#17263b', edge: '#7ce4db', cloth: '#c2fff1', scarf: '#f57fcf', magic: '#bca5ff', moon: '#d9f7ff', ink: '#e3fcf8' }
  ];
  const rgb = schemes.map(scheme => Object.fromEntries(Object.entries(scheme).map(([key, hex]) => [key, [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16))])));
  function paletteFor(score) {
    const stage = paletteStage(score);
    if (stage.blend === 0) return schemes[stage.from];
    if (stage.blend === 1) return schemes[stage.to];
    const t = stage.blend * stage.blend * (3 - 2 * stage.blend);
    return Object.fromEntries(Object.keys(schemes[0]).map(key => [key, '#' + rgb[stage.from][key].map((value, index) => Math.round(value + (rgb[stage.to][key][index] - value) * t).toString(16).padStart(2, '0')).join('')]));
  }
  function createRenderer(canvas) {
    const mono = window.getComputedStyle?.(canvas).getPropertyValue('--font-mono').trim() || 'monospace';
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    let scale = 1, paints = 0, colorKey = -1, colors = paletteFor(0);
    const tileWidth = 1600;
    const tileLeft = -12, tileTop = 152;
    const parallax = [.12, .3, .55], layerColors = ['far', 'mid', 'near'];
    const lumGlow = glowGradient(0, 0, 22, '#ffd984', '40');
    const artifactGlow = glowGradient(0, 0, 36, '#ffd984', '60');
    const layers = [0, 1, 2].map(index => {
      const outline = new Path2D(), windows = new Path2D(), details = new Path2D();
      let x = -10;
      for (let i = 0; x < tileWidth + 20; i++) {
        const w = 65 + (i * 41 + index * 23) % 75;
        const top = 240 + index * 28 + (i * 59 + index * 31) % (95 - index * 15);
        const roof = 16 + (i * 13) % 20;
        outline.moveTo(x, height); outline.lineTo(x, top + roof); outline.lineTo(x + w * .18, top); outline.lineTo(x + w * .82, top); outline.lineTo(x + w, top + roof); outline.lineTo(x + w, height); outline.closePath();
        outline.rect(x + w * .7, top - 14, 7, 22);
        for (let row = top + roof + 18; row < height; row += 27) {
          for (let col = x + 12; col < x + w - 10; col += 19) {
            if ((Math.floor(col + row) + i) % 4 === 0) windows.rect(col, row, 5, 8);
          }
        }
        details.moveTo(x, top + roof + 3); details.lineTo(x + w, top + roof + 3);
        x += w + 3;
      }
      return { outline, windows, details, right: x, tile: null, brush: null, scale: 0, colors: null };
    });
    const tower = new Path2D();
    tower.moveTo(655, 175); tower.lineTo(615, 365); tower.lineTo(634, 365); tower.quadraticCurveTo(655, 304, 676, 365); tower.lineTo(695, 365); tower.closePath();
    const towerLines = new Path2D();
    towerLines.moveTo(628, 304); towerLines.lineTo(682, 304); towerLines.moveTo(638, 268); towerLines.lineTo(672, 268);
    towerLines.moveTo(655, 175); towerLines.lineTo(655, 156); towerLines.moveTo(629, 316); towerLines.lineTo(675, 285); towerLines.moveTo(638, 277); towerLines.lineTo(681, 320);

    function resize() {
      const cssWidth = canvas.clientWidth || canvas.getBoundingClientRect().width;
      const desiredWidth = Math.max(1, Math.round(cssWidth * Math.min(window.devicePixelRatio || 1, 2)));
      const desiredHeight = Math.round(desiredWidth * height / width);
      if (canvas.width !== desiredWidth || canvas.height !== desiredHeight) { canvas.width = desiredWidth; canvas.height = desiredHeight; }
      scale = canvas.width / width;
    }
    function glowGradient(x, y, radius, color, opacity) {
      const gradient = ctx.createRadialGradient(x, y, 1, x, y, radius);
      gradient.addColorStop(0, color + opacity); gradient.addColorStop(1, color + '00');
      return gradient;
    }
    function glow(x, y, radius, color, opacity) {
      ctx.fillStyle = glowGradient(x, y, radius, color, opacity);
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    function drawSkyline(brush, index) {
      const layer = layers[index];
      brush.fillStyle = colors[layerColors[index]];
      brush.fill(layer.outline);
      if (index === 0) {
        brush.fill(tower); brush.lineWidth = 2; brush.strokeStyle = colors.far; brush.stroke(towerLines);
        brush.fillRect(260, 245, 35, 100); brush.fillRect(325, 245, 35, 100); brush.fillRect(290, 275, 40, 70);
      }
      brush.globalAlpha = index === 2 ? .4 : .25; brush.fillStyle = colors.moon; brush.fill(layer.windows);
      brush.globalAlpha = .25; brush.strokeStyle = colors.edge; brush.lineWidth = 1; brush.stroke(layer.details);
      brush.globalAlpha = 1;
    }
    function skylineTile(index) {
      const layer = layers[index];
      if (!layer.tile) {
        layer.tile = document.createElement('canvas');
        layer.brush = layer.tile.getContext('2d');
      }
      if (!layer.brush) return null;
      if (layer.scale !== scale || layer.colors !== colors) {
        const { tile, brush } = layer;
        tile.width = Math.ceil((layer.right - tileLeft) * scale);
        tile.height = Math.ceil((height - tileTop) * scale);
        brush.setTransform(scale, 0, 0, scale, -tileLeft * scale, -tileTop * scale);
        drawSkyline(brush, index);
        layer.scale = scale;
        layer.colors = colors;
      }
      return layer.tile;
    }
    function drawSkylineTile(index, shift, tile) {
      if (tile) {
        ctx.drawImage(tile, shift + tileLeft, tileTop, tile.width / scale, tile.height / scale);
      } else {
        ctx.save(); ctx.translate(shift, 0);
        drawSkyline(ctx, index);
        ctx.restore();
      }
    }
    function background(camera, time, reduced) {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, colors.sky); sky.addColorStop(1, colors.horizon);
      ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = colors.moon;
      for (let i = 0; i < 48; i++) {
        ctx.globalAlpha = .25 + (reduced ? .25 : (1 + Math.sin(i * 7 + time * .7)) * .2);
        const x = (i * 173 + 37) % 950, y = 24 + (i * 73) % 205;
        ctx.fillRect(x, y, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
      }
      ctx.globalAlpha = 1;
      glow(788, 88, 78, colors.moon, '22');
      ctx.save(); ctx.translate(788, 88); ctx.rotate(-.2);
      ctx.beginPath(); ctx.moveTo(12, -33); ctx.bezierCurveTo(-34, -35, -38, 29, 12, 33); ctx.bezierCurveTo(-14, 15, -14, -14, 12, -33); ctx.fillStyle = colors.moon; ctx.fill(); ctx.restore();
      const stableColors = schemes.includes(colors);
      for (let index = 0; index < layers.length; index++) {
        const factor = reduced ? 0 : parallax[index];
        const offset = ((camera * factor) % tileWidth + tileWidth) % tileWidth;
        const tile = stableColors ? skylineTile(index) : null;
        drawSkylineTile(index, -offset, tile);
        if (tileWidth - offset + tileLeft < width) drawSkylineTile(index, tileWidth - offset, tile);
      }
    }
    function roof(platform, camera, time, reduced) {
      const jitter=platform.kind==='crumble'&&platform.countdown>0&&!reduced?Math.sin(time*88)*2:0;
      const x = platform.x-camera+jitter, y=platform.y+(platform.fallY||0), {w}=platform;
      if (x > width+180 || x+w < -150 || y > height+325) return;
      if(platform.kind==='awning') {
        const bow=platform.compression||0;
        ctx.save();ctx.translate(x,y);
        ctx.strokeStyle=colors.edge;ctx.globalAlpha=.6;ctx.lineWidth=2;
        ctx.beginPath();ctx.moveTo(4,2);ctx.lineTo(14,34);ctx.moveTo(w-4,2);ctx.lineTo(w-14,34);ctx.stroke();
        ctx.globalAlpha=1;ctx.fillStyle=colors.scarf;ctx.strokeStyle=colors.cloth;
        ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(w*.5,bow*1.5,w,0);
        ctx.lineTo(w-3,12);ctx.quadraticCurveTo(w*.5,16+bow*1.5,3,12);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.globalAlpha=.68;ctx.lineWidth=2;
        for(let i=1;i<7;i++){
          const u=i/7, sag=3*bow*u*(1-u);
          ctx.beginPath();ctx.moveTo(w*u-3,sag+1);ctx.lineTo(w*u+2,sag+12);ctx.stroke();
        }
        ctx.restore();return;
      }
      if(platform.kind==='crumble') {
        ctx.fillStyle=colors.roof;ctx.fillRect(x,y,w,23);
        ctx.fillStyle=colors.edge;ctx.fillRect(x,y,w,3);ctx.strokeStyle=colors.edge;ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(x+w*.25,y+2);ctx.lineTo(x+w*.34,y+13);ctx.lineTo(x+w*.24,y+23);
        ctx.moveTo(x+w*.72,y+2);ctx.lineTo(x+w*.59,y+14);ctx.lineTo(x+w*.66,y+22);ctx.stroke();return;
      }
      if (platform.kind === 'floating') {
        glow(x + w / 2, y, w * .8, colors.magic, '18');
        ctx.fillStyle = colors.roof; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + w / 2, y + 55, x + w, y); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = colors.magic; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x + w / 2, y, w / 2, 5, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = colors.magic; ctx.globalAlpha = .5;
        for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(x + 16 + i * 22, y + 11, 3, 6, -.4 + i * .2, 0, Math.PI * 2); ctx.fill(); }
        ctx.globalAlpha = 1; return;
      }
      const drop=platform.drop||0, endY=y+drop, bottom=height+390;
      const startX=x+w*PHYSICS_CONFIG.course.slopeStart, endX=x+w*PHYSICS_CONFIG.course.slopeEnd;
      function edge(offset=0) {
        ctx.moveTo(x,y+offset);ctx.lineTo(startX,y+offset);ctx.lineTo(endX,endY+offset);ctx.lineTo(x+w,endY+offset);
      }
      ctx.fillStyle=colors.roof;ctx.beginPath();edge();ctx.lineTo(x+w,bottom);ctx.lineTo(x,bottom);ctx.closePath();ctx.fill();
      ctx.strokeStyle=colors.edge;ctx.lineWidth=3;ctx.beginPath();edge(1);ctx.stroke();
      ctx.globalAlpha=.3;ctx.lineWidth=2;ctx.beginPath();edge(9);ctx.stroke();ctx.globalAlpha=1;
      ctx.save();ctx.beginPath();edge(12);ctx.lineTo(x+w,bottom);ctx.lineTo(x,bottom);ctx.closePath();ctx.clip();
      ctx.strokeStyle = colors.edge; ctx.lineWidth = .7; ctx.globalAlpha = .18;
      ctx.beginPath();
      for (let row = y + 30; row < height+130; row += 28) {
        ctx.moveTo(x, row); ctx.lineTo(x + w, row);
        for (let col = x + (Math.floor(row / 28) % 2 ? 15 : 42); col < x + w; col += 70) { ctx.moveTo(col, row - 28); ctx.lineTo(col, row); }
      }
      ctx.stroke(); ctx.globalAlpha = .45; ctx.fillStyle = colors.moon;
      for (let col=x+35;col<x+w-20;col+=92) {
        const windowY=y+48+drop*Math.max(0,Math.min(1,(col-startX)/Math.max(1,endX-startX)));
        ctx.fillRect(col,windowY,15,25);ctx.fillRect(col+19,windowY,8,25);
      }
      ctx.restore();
    }
    function drawHazard(hazard, camera, time) {
      if(hazard.broken)return;
      const x = hazardX(hazard, time) - camera;
      if (x < -150 || x > width + 180) return;
      ctx.save(); ctx.translate(x, hazard.y);
      if(hazard.kind==='pot') {
        ctx.fillStyle=colors.mid;ctx.strokeStyle=colors.scarf;ctx.lineWidth=1.5;
        ctx.beginPath();ctx.moveTo(5,-36);ctx.lineTo(23,-36);ctx.lineTo(26,-6);ctx.lineTo(22,0);
        ctx.lineTo(6,0);ctx.lineTo(2,-6);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle=colors.scarf;ctx.fillRect(0,-39,28,6);ctx.fillRect(7,-22,14,2);
        ctx.strokeStyle=colors.edge;ctx.beginPath();ctx.moveTo(17,-32);ctx.lineTo(12,-21);ctx.lineTo(17,-12);ctx.stroke();
      } else if (hazard.kind === 'chimney') {
        ctx.fillStyle = colors.mid; ctx.fillRect(0, -40, 28, 40);
        ctx.fillStyle = colors.edge; ctx.fillRect(-4, -43, 36, 7);
        ctx.strokeStyle = colors.edge; ctx.globalAlpha = .55; ctx.lineWidth = 1;
        ctx.strokeRect(.5, -34.5, 27, 34); ctx.beginPath(); ctx.moveTo(0, -21); ctx.lineTo(28, -21); ctx.moveTo(14, -34); ctx.lineTo(14, -21); ctx.stroke();
      } else if (hazard.kind === 'spikes') {
        ctx.fillStyle = colors.scarf; ctx.strokeStyle = colors.ink; ctx.lineWidth = .6;
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(i * 15, 0); ctx.lineTo(i * 15 + 7, -24); ctx.lineTo(i * 15 + 15, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      } else {
        glow(14, -20, 36, colors.scarf, '45');
        ctx.fillStyle = colors.near; ctx.beginPath(); ctx.arc(14, -20, 13, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = colors.scarf; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = colors.ink; ctx.fillRect(6, -22, 16, 3);
        ctx.strokeStyle = colors.edge; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(1, -20); ctx.lineTo(-8, -24); ctx.moveTo(27, -20); ctx.lineTo(36, -24); ctx.stroke();
      }
      ctx.restore();
    }
    function drawItem(item, camera, time, reduced) {
      if (item.collected) return;
      const x = item.x - camera;
      if (x < -150 || x > width + 180) return;
      const y = item.y + (item.kind==='lum'||reduced ? 0 : Math.sin(time*3+item.x*.01)*2);
      ctx.save(); ctx.translate(x, y);
      const radius = item.kind === 'lum' ? 22 : 36;
      ctx.fillStyle = item.kind === 'lum' ? lumGlow : artifactGlow;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      if (item.kind === 'lum') {
        ctx.fillStyle = '#ffd86f'; ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 7.5, .2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff5c6'; ctx.beginPath(); ctx.arc(-1, -2, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffe5a9'; ctx.globalAlpha = .55; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-7, 0); ctx.moveTo(7, 0); ctx.lineTo(10, 0); ctx.stroke();
      } else {
        ctx.rotate(reduced ? -.08 : Math.sin(time * 1.5) * .12);
        ctx.fillStyle = '#eac67c'; ctx.strokeStyle = '#fff0bc'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(-11, -13, 22, 26, 3); ctx.fill(); ctx.stroke();
        ctx.fillStyle = colors.near;
        if (item.variant === 0) { ctx.fillRect(-7, -9, 14, 9); ctx.fillRect(-6, 4, 12, 7); }
        else if (item.variant === 1) { ctx.fillRect(-7, -5, 14, 10); ctx.fillStyle = '#ffeac1'; ctx.beginPath(); ctx.arc(-4, 0, 2, 0, 7); ctx.arc(4, 0, 2, 0, 7); ctx.fill(); }
        else { ctx.fillRect(-7, -9, 14, 12); ctx.fillRect(-8, 7, 16, 3); }
        ctx.strokeStyle = '#fff1bc'; ctx.beginPath(); ctx.moveTo(0, -23); ctx.lineTo(0, -18); ctx.moveTo(0, 18); ctx.lineTo(0, 23); ctx.moveTo(-21, 0); ctx.lineTo(-16, 0); ctx.moveTo(16, 0); ctx.lineTo(21, 0); ctx.stroke();
      }
      ctx.restore();
    }
    function drawWind(zone,camera,time,reduced) {
      const x=zone.x-camera;
      if(x>width+170||x+zone.w<-150)return;
      ctx.save();ctx.strokeStyle=colors.magic;ctx.lineWidth=1.4;
      for(let i=0;i<7;i++) {
        const progress=(i/7+(reduced?0:time*.56))%1;
        const y=zone.y+(1-progress)*zone.h;
        const mid=x+zone.w*(.48+.18*Math.sin(progress*8+i*.73)),w=zone.w*(.16+.18*progress);
        ctx.globalAlpha=(.18+.43*Math.sin(progress*Math.PI))*(reduced?.65:1);
        ctx.beginPath();ctx.moveTo(mid-w,y+10);ctx.bezierCurveTo(mid-w*1.6,y-9,mid+w*1.3,y-12,mid+w,y-25);ctx.stroke();
      }
      ctx.restore();
    }
    function drawHook(hook,camera,time,reduced) {
      const x=hook.x-camera,y=hook.y;
      if(x>width+170||x<-150)return;
      ctx.save();ctx.globalAlpha=hook.used?.48:1;
      glow(x,y,35,colors.magic,'52');ctx.translate(x,y);
      ctx.rotate(reduced?0:time*.7);ctx.strokeStyle=colors.magic;ctx.lineWidth=2.6;
      ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);ctx.stroke();
      ctx.strokeStyle=colors.cloth;ctx.lineWidth=1;
      for(let i=0;i<4;i++){
        ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(0,-22);ctx.stroke();ctx.rotate(Math.PI/2);
      }
      ctx.restore();
    }
    function drawPlayer(state, camera, alpha) {
      const p = state.player;
      const x=lerp(p.px,p.x,alpha)-camera,y=lerp(p.py,p.y,alpha);
      ctx.save(); ctx.translate(x, y);
      ctx.save();ctx.lineCap='round';ctx.strokeStyle=colors.scarf;
      for(let i=1;i<p.scarf.length;i++) {
        const a=p.scarf[i-1],b=p.scarf[i];
        ctx.lineWidth=7-i*.75;
        ctx.beginPath();ctx.moveTo(a.x-p.x,a.y-p.y);ctx.lineTo(b.x-p.x,b.y-p.y);ctx.stroke();
      }
      if(p.swing){
        ctx.strokeStyle=colors.magic;ctx.lineWidth=2;ctx.globalAlpha=.78;
        ctx.beginPath();ctx.moveTo(p.limbs[3].x,p.limbs[3].y);
        ctx.lineTo(p.swing.hook.x-camera-x,p.swing.hook.y-y);ctx.stroke();
      }
      ctx.restore();
      ctx.scale(p.scaleX,p.scaleY);
      if (p.gliding) {
        glow(0, -55, 35, colors.magic, '40');
        ctx.strokeStyle = colors.magic; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(0, -56, 29, 5, 0, 0, Math.PI * 2); ctx.stroke();
        const rotation = state.reducedMotion ? .7 : state.time * 28;
        ctx.strokeStyle = colors.cloth; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(Math.cos(rotation) * -28, -56 + Math.sin(rotation) * -4); ctx.lineTo(Math.cos(rotation) * 28, -56 + Math.sin(rotation) * 4); ctx.stroke();
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, -45); ctx.stroke();
      }
      ctx.save(); ctx.rotate(p.diving?.22:p.grounded?.07:p.kick>0?-.22:-.07);
      ctx.fillStyle = colors.cloth; ctx.beginPath(); ctx.roundRect(-9, -31, 19, 24, 5); ctx.fill();
      ctx.fillStyle = colors.edge; ctx.fillRect(-9, -13, 19, 4);
      ctx.fillStyle = colors.cloth;
      for(let i=0;i<p.limbs.length;i++) {
        const limb=p.limbs[i];ctx.beginPath();
        if(i<2)ctx.ellipse(limb.x,limb.y,8,4.5,-.15,0,Math.PI*2);
        else ctx.arc(limb.x,limb.y,4.5,0,Math.PI*2);
        ctx.fill();
      }
      ctx.beginPath(); ctx.arc(1, -39, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ecc7ad'; ctx.beginPath(); ctx.ellipse(5, -37, 8, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = colors.cloth; ctx.beginPath(); ctx.moveTo(-11, -35); ctx.quadraticCurveTo(-10, -56, 6, -51); ctx.lineTo(17, -39); ctx.lineTo(3, -43); ctx.closePath(); ctx.fill();
      ctx.fillStyle = colors.near; ctx.fillRect(7, -39, 4, 2);
      ctx.fillStyle = colors.scarf; ctx.fillRect(-7, -30, 17, 5);
      ctx.restore(); ctx.restore();
    }
    function draw(state, alpha = 1) {
      paints++;
      const key = Math.round(state.visualScore * 2) / 2;
      if (key !== colorKey) { colorKey = key; colors = paletteFor(key); }
      const camera=lerp(state.previousCamera,state.camera,alpha);
      const cameraY=lerp(state.previousCameraY,state.cameraY,alpha);
      const zoom=state.reducedMotion?1:lerp(state.previousZoom,state.zoom,alpha);
      const shake=state.reducedMotion?0:lerp(state.previousShakeY,state.shakeY,alpha);
      ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.globalAlpha = 1;
      background(camera, state.time, state.reducedMotion);
      ctx.save();ctx.translate(width*.37*(1-zoom),height*.63*(1-zoom)-cameraY*zoom+shake);ctx.scale(zoom,zoom);
      state.winds.forEach(zone=>drawWind(zone,camera,state.time,state.reducedMotion));
      state.platforms.forEach(platform => roof(platform, camera, state.time, state.reducedMotion));
      state.hooks.forEach(hook=>drawHook(hook,camera,state.time,state.reducedMotion));
      state.collectibles.forEach(item => drawItem(item, camera, state.time, state.reducedMotion));
      state.hazards.forEach(hazard => drawHazard(hazard, camera, state.time));
      for (const mote of state.particles) {
        if (mote.life <= 0) continue;
        ctx.globalAlpha = Math.max(0, mote.life / mote.maxLife);
        ctx.fillStyle = ['impact','slam','debris'].includes(mote.kind) ? colors.scarf :
          ['trail','jump','spark'].includes(mote.kind) ? colors.magic : '#ffdc8c';
        if (mote.kind.startsWith('+')) { ctx.font = '500 11px ' + mono; ctx.textAlign = 'center'; ctx.fillText(mote.kind, mote.x - camera, mote.y); }
        else if(mote.kind==='debris') {
          ctx.save();ctx.translate(mote.x-camera,mote.y);ctx.rotate(mote.angle);
          ctx.fillRect(-mote.size*.5,-mote.size*.3,mote.size,mote.size*.6);ctx.restore();
        } else {
          ctx.beginPath();ctx.ellipse(mote.x-camera,mote.y,mote.size*(mote.kind==='trail'?1+state.flow*1.5:1),mote.size,0,0,Math.PI*2);ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      drawPlayer(state, camera, alpha);
      ctx.restore();
      ctx.fillStyle = colors.ink; ctx.globalAlpha = .65; ctx.font = '400 10px ' + mono; ctx.textAlign = 'left';
      ctx.fillText(tr('PARIS / L’IMAGINATION EN MOUVEMENT'), 28, 32);
      ctx.textAlign = 'right'; ctx.fillText('LUM +10   /   ARTEFACT +50', 932, 32); ctx.globalAlpha = 1;
    }
    resize();
    return { resize, draw, get paints() { return paints; } };
  }
  window.FrenchTouchRunner.createRenderer = createRenderer;
  window.FrenchTouchRunner.paletteFor = score => ({ ...paletteFor(score) });
})();
