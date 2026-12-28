(() => {
  'use strict';
  function createRenderer(canvas, atlas, trackRadii) {
    const context = canvas?.getContext('2d');
    if (!context) return null;
    const columns = 57, rows = 33;
    const glyphs = '.:-=+*#%@';
    const palettes = {
      light: {
        reflections:['#526b85','#286387','#3b6f77','#8b6021','#8d466f','#63538e'],
        trackInk:['#00677a','#926200','#186847'],
        laserInk:'#a33146',armInk:'#516782',rimInk:'#405261',hubInk:'#53667a'
      },
      dark: {
        reflections:['#9db7d2','#7dc6eb','#87c6c4','#dfbf78','#dca6cb','#b8afe2'],
        trackInk:['#91e5f2','#f2d38b','#96e3ba'],
        laserInk:'#f3a2ad',armInk:'#a1afcf',rimInk:'#b9cddd',hubInk:'#a7b9cf'
      }
    };
    const armAngle = 33 * Math.PI / 180;
    const armX = Math.cos(armAngle), armY = Math.sin(armAngle);
    const cells = [];
    const colors=[...new Set(Object.values(palettes).flatMap(palette=>Object.values(palette).flat()))];
    const symbols=[...new Set(glyphs+'@\\#=+:')];
    const colorRows = new Map(colors.map((ink, row) => [ink, row]));
    const symbolColumns = new Map(symbols.map((glyph, column) => [glyph, column]));
    const brush = atlas?.getContext('2d');
    let tile=0,stamp=0;
    let size = 0, ratio = 0;

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const x = (column + .5) / columns * 2 - 1;
        const y = (row + .5) / rows * 2 - 1;
        const radius = Math.hypot(x, y);
        const reach = x * armX + y * armY;
        const across = Math.abs(x * armY - y * armX);
        const track = trackRadii.findIndex(value => Math.abs(radius - value) < .023);
        const groove = Math.sin(radius * 145) * .9 + Math.sin(radius * 73) * .6;
        cells.push({x, y, radius, reach, across, track, groove, phase: Math.atan2(y, x) / (2 * Math.PI)});
      }
    }

    return {
      resize(width, dpr) {
        if (!width || (size === width && ratio === dpr)) return false;
        size = width; ratio = dpr;
        canvas.width = canvas.height = Math.ceil(size * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        const fontSize=size/columns*1.58;
        context.font = `600 ${fontSize}px ui-monospace, monospace`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        if(brush&&context.drawImage){
          tile=Math.ceil((fontSize+4)*ratio);stamp=tile/ratio;
          atlas.width=tile*symbols.length;atlas.height=tile*colors.length;
          brush.font=`600 ${fontSize*ratio}px ui-monospace, monospace`;
          brush.textAlign='center';brush.textBaseline='middle';
          colors.forEach((ink,row)=>{brush.fillStyle=ink;symbols.forEach((glyph,col)=>brush.fillText(glyph,(col+.5)*tile,(row+.5)*tile));});
        }
        return true;
      },
      draw(angle, reflectionAngle, active, pickup, dark) {
        if (!size) return;
        const {reflections,trackInk,laserInk,armInk,rimInk,hubInk} = dark ? palettes.dark : palettes.light;
        context.clearRect(0, 0, size, size);
        const turn = (angle + reflectionAngle) / 360;
        for (const {x, y, radius, reach, across, track, groove, phase} of cells) {
          let glyph, ink;
          if (Math.abs(reach - pickup) < .043 && across < .039) {
            glyph = '@'; ink = laserInk;
          } else if (reach > pickup && reach < 1.10 && across < .026) {
            glyph = '\\'; ink = armInk;
          } else if (radius > .98 || radius < .135) {
            continue;
          } else if (radius > .935) {
            glyph = '#'; ink = rimInk;
          } else if (radius < .31) {
            glyph = radius < .177 ? '@' : radius > .268 ? '#' : '=';
            ink = hubInk;
          } else if (track === active) {
            glyph = '+'; ink = trackInk[active];
          } else {
            const spectrum = ((phase - turn + radius * .18) % 1 + 1) % 1;
            const band = Math.floor(spectrum * reflections.length);
            const light = (1 + Math.cos(spectrum * 4 * Math.PI)) * .5;
            const density = Math.max(0, Math.min(glyphs.length - 1, Math.round(2 + groove + light * 5)));
            glyph = track < 0 ? glyphs[density] : ':';
            ink = reflections[band];
          }
          const px=(x+1)*size/2,py=(y+1)*size/2;
          if(tile)context.drawImage(atlas,symbolColumns.get(glyph)*tile,colorRows.get(ink)*tile,tile,tile,px-stamp/2,py-stamp/2,stamp,stamp);
          else{context.fillStyle=ink;context.fillText(glyph,px,py);}
        }
      }
    };
  }

  if (typeof document === 'undefined') {
    let renderer;
    globalThis.onmessage = ({ data }) => {
      if (data.canvas) {
        const atlas = new OffscreenCanvas(1, 1);
        renderer = createRenderer(data.canvas, atlas, data.trackRadii);
        if (!renderer) throw new Error('CD-ROM canvas unavailable');
        return;
      }
      const { width, ratio, angle, reflection, active, pickup, dark } = data;
      renderer.resize(width, ratio);
      renderer.draw(angle, reflection, active, pickup, dark);
      postMessage('painted');
    };
    return;
  }

  window.createDiscAscii = (initialCanvas, trackRadii, onPaint) => {
    if (!initialCanvas) return null;
    let canvas = initialCanvas, worker = null, renderer = null;
    let transferred = false, busy = false, pending = false, ready = false;
    let width = 0, ratio = 0, angle, reflection, active, pickup, dark;

    function painted() {
      if (ready) return;
      ready = true;
      onPaint();
    }
    function stopWorker() {
      worker?.terminate();
      worker = null;
      busy = false;
    }
    function useMainThread() {
      stopWorker();
      if (transferred) {
        const replacement = canvas.cloneNode(false);
        canvas.replaceWith(replacement);
        canvas = replacement;
        transferred = false;
      }
      renderer = createRenderer(canvas, document.createElement('canvas'), trackRadii);
      if (renderer) canvas.dataset.renderer = 'main';
    }
    function paintLocal() {
      if (!renderer || !width) return;
      renderer.resize(width, ratio);
      renderer.draw(angle, reflection, active, pickup, dark);
      painted();
    }
    function send() {
      if (!worker || busy || !pending) return;
      pending = false;
      busy = true;
      worker.postMessage({ width, ratio, angle, reflection, active, pickup, dark });
    }

    if (typeof window.Worker === 'function' && canvas.transferControlToOffscreen) {
      try {
        worker = new Worker(new URL('disc-ascii.js?v=3', document.baseURI));
        const display = canvas.transferControlToOffscreen();
        transferred = true;
        canvas.dataset.renderer = 'worker';
        worker.postMessage({ canvas: display, trackRadii }, [display]);
        worker.onmessage = () => {
          if (!worker) return;
          busy = false;
          painted();
          send();
        };
        worker.onerror = event => {
          event.preventDefault();
          if (!worker) return;
          useMainThread();
          paintLocal();
        };
      } catch { useMainThread(); }
    } else useMainThread();
    if (!worker && !renderer) return null;

    return {
      resize(nextWidth) {
        const nextRatio = Math.min(window.devicePixelRatio || 1, 2);
        if (!nextWidth || (width === nextWidth && ratio === nextRatio)) return false;
        width = nextWidth; ratio = nextRatio;
        return true;
      },
      draw(nextAngle, nextReflection, nextActive, nextPickup, nextDark = false) {
        if (!width) return;
        angle = nextAngle; reflection = nextReflection; active = nextActive; pickup = nextPickup; dark = nextDark;
        if (worker) { pending = true; send(); }
        else paintLocal();
      },
      destroy() { stopWorker(); renderer = null; }
    };
  };
})();
