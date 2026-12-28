(() => {
  'use strict';

  const irisColors = ['#8CF4E2', '#67CEFF', '#A59AFF', '#F39CD5', '#FFD08A', '#B2F5B5'];
  const gaze = [
    [0, 0, 0], [1.25, -.83, -.34], [2.85, .76, -.2], [4.4, .36, .68],
    [6.2, -.65, .48], [7.8, .8, -.54], [9.4, 0, 0], [10.6, 0, 0]
  ];

  function createEyePainter(context) {
    let width, height, cellWidth, cellHeight, cells = [];
    let lastX,lastY,lastOpen,lastSector;

    function resize(w, h) {
      width = w;
      height = h;
      const columns = Math.max(31, Math.min(67, Math.round(w / 7)));
      const rows = Math.max(12, Math.round(columns * .6 * h / w));
      cellWidth = w / columns;
      cellHeight = h / rows;
      context.font = `600 ${cellWidth / .62}px ui-monospace, monospace`;
      cells = [];
      lastX=lastY=lastOpen=lastSector=NaN;
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const x = ((column + .5) / columns - .5) / .465;
          const y = ((row + .5) / rows - .5) / .405 - x * .038;
          if (Math.abs(x) > 1.04) continue;
          const curve = Math.pow(Math.max(0, 1 - x * x), .7);
          const hash = ((row + 11) * 73 ^ (column + 19) * 117) % 101 / 101;
          cells.push({ x, y, curve, hash, px: (column + .5) * cellWidth, py: (row + .5) * cellHeight });
        }
      }
    }

    function paint(elapsed) {
      if (!width || !height) return;
      const time = elapsed % gaze[gaze.length - 1][0];
      const nextIndex = gaze.findIndex(([at]) => at > time);
      const [at, nextX, nextY] = gaze[nextIndex];
      const [, fromX, fromY] = gaze[nextIndex - 1];
      const amount = Math.max(0, 1 - (at - time) / .28);
      const ease = amount * amount * (3 - 2 * amount);
      const lookX = (fromX + (nextX - fromX) * ease) * .36;
      const lookY = (fromY + (nextY - fromY) * ease) * .36;
      const blink = (elapsed + .77) % 4.9;
      const open = blink < .28 ? 1 - .96 * Math.sin(blink * Math.PI / .28) ** 2 : 1;
      const sectorPhase=elapsed*.55;
      if(lookX===lastX&&lookY===lastY&&open===lastOpen&&sectorPhase===lastSector)return;
      const poseChanged=lookX!==lastX||lookY!==lastY||open!==lastOpen;
      lastX=lookX;lastY=lookY;lastOpen=open;lastSector=sectorPhase;
      const lidWidth = cellHeight / (height * .405) * .62;
      const irisHeight = .34 * width * .465 / (height * .405);

      let changed=poseChanged;
      for (const cell of cells) {
        const {x,y,curve,hash}=cell;
        if(!poseChanged){
          if(cell.angle!==undefined){
            const color=irisColors[Math.floor((cell.angle+sectorPhase)%irisColors.length)];
            changed ||= color!==cell.color;cell.color=color;
          }
          continue;
        }
        const lid = curve * open * (y < 0 ? .91 : .73);
        const edge = lid - Math.abs(y);
        cell.glyph=cell.angle=undefined;
        let glyph, color;
        if (Math.abs(edge) < lidWidth && (open > .18 || Math.abs(y) <= lidWidth * .86)) {
          glyph = Math.abs(x) < .2 ? (y < 0 ? '=' : '-') : x * y > 0 ? '/' : '\\';
          if (hash > .76 && open > .25) glyph = '+';
          color = y < 0 ? (x < .05 ? '#A2EFFF' : '#B7A7FF') : (x < -.25 ? '#77AFDB' : '#D796D6');
        } else if (edge > 0 && open > .22) {
          const ix = (x - lookX) / .34;
          const iy = (y - lookY) / irisHeight;
          const r = Math.hypot(ix, iy);
          if ((ix + .24) ** 2 + (iy + .28) ** 2 < .044 ||
              (ix - .25) ** 2 + (iy - .25) ** 2 < .012) {
            glyph = '*';
            color = '#F3FCFF';
          } else if (r < .38) {
            continue;
          } else if (r < 1) {
            const angle = Math.atan2(iy, ix) + Math.PI;
            cell.angle=angle/(Math.PI*2)*irisColors.length;
            const sector = Math.floor((cell.angle + sectorPhase) % irisColors.length);
            glyph = r > .85 ? 'o' : hash > .66 ? '@' : hash > .29 ? '#' : '%';
            color = irisColors[sector];
          } else {
            if (hash < .33) continue;
            glyph = hash > .83 ? '+' : hash > .61 ? ':' : '.';
            color = y < 0 ? '#758FC6' : '#788FBB';
          }
        } else if (open > .55 && Math.abs(x) < .88 && Math.abs(edge) < lidWidth * 2.2 && hash > .82) {
          glyph = '.';
          color = y < 0 ? '#647FAF' : '#806CA4';
        } else {
          continue;
        }
        cell.glyph=glyph;cell.color=color;
      }
      if(!changed)return;
      context.clearRect(0,0,width,height);
      for(const {glyph,color,px,py} of cells)if(glyph){context.fillStyle=color;context.fillText(glyph,px,py);}
    }

    return { resize, paint };
  }

  window.createTeamEye = (team, root) => {
    const eye = team?.querySelector('.footer-team-eye');
    const canvas = eye?.querySelector('canvas');
    const context = canvas?.getContext('2d');
    if (!context || !window.IntersectionObserver || !window.ResizeObserver || !window.createFrameClock) return null;

    const painter = createEyePainter(context);
    const clock = window.createFrameClock(), frames=window.museumFrames;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => preference.matches || root.classList.contains('motion-reduced');
    let elapsed = 0, frame = 0;
    let visible = false, suspended = false, sized = false, destroyed = false;

    function render() {
      if (!sized || !visible || !canDisplay()) return;
      painter.paint(reduced() ? 0 : elapsed);
      if (!eye.classList.contains('has-ascii-eye')) eye.classList.add('has-ascii-eye');
    }

    const canDisplay=()=>!destroyed&&!suspended&&!document.hidden&&!document.body.classList.contains('loading')&&
      !['modal-open','is-game-fullscreen','is-game-focused'].some(mode=>root.classList.contains(mode));
    const canPlay=()=>sized&&visible&&canDisplay()&&!reduced();

    function step(timestamp) {
      frame = 0;
      if (!canPlay()) return;
      elapsed += clock.step(timestamp);
      render();
      frame = frames.requestAnimationFrame(step);
    }

    function stop() {
      frames.cancelAnimationFrame(frame);
      frame = 0;
      clock.reset();
    }

    function sync() {
      if (canPlay()) {
        if (!frame) frame = frames.requestAnimationFrame(step);
      } else {
        stop();
        if (reduced()) render();
      }
    }

    const sizes = new ResizeObserver(([entry]) => {
      if (destroyed) return;
      const { width, height } = entry.contentRect;
      sized = width > 0 && height > 0;
      if (sized) {
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.ceil(width * ratio);
        canvas.height = Math.ceil(height * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        painter.resize(width, height);
        render();
      }
      sync();
    });
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    function hide() { suspended = true; stop(); }
    function show() { suspended = false; sync(); }
    const listeners = [
      [document, 'visibilitychange', sync], [preference, 'change', sync],
      [window, 'lart-motion-change', sync], [window, 'lart-entrance-complete', sync],
      [window, 'lart-dialog-change', sync], [window, 'lart-arcade-change', sync],
      [window, 'pagehide', hide], [window, 'pageshow', show]
    ];
    for (const [target, event, listener] of listeners) target.addEventListener(event, listener);
    sizes.observe(eye);
    intersection.observe(eye);

    return { destroy() {
      destroyed = true;
      stop();
      sizes.disconnect();
      intersection.disconnect();
      for (const [target, event, listener] of listeners) target.removeEventListener(event, listener);
      eye.classList.remove('has-ascii-eye');
    } };
  };
})();
