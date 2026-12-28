(() => {
  'use strict';
  const glyphs = ' .,:;+ox%#@';
  const palettes = {
    dark: [
      [[119,147,200],[170,213,255],[255,203,143]],
      [[104,166,164],[142,237,193],[239,227,150]],
      [[150,123,198],[199,179,251],[255,163,149]],
      [[131,138,184],[182,191,237],[255,218,154]]
    ],
    light: [
      [[94,114,150],[40,75,143],[152,69,40]],
      [[66,110,103],[16,99,75],[127,79,27]],
      [[111,86,149],[78,54,149],[154,63,70]],
      [[111,110,146],[65,71,130],[141,80,35]]
    ]
  };
  const mix = (a, b, weight) => a + (b - a) * weight;
  function createAsciiMorph(canvas, { makeFrames, palettes, aspect = 1.63 }) {
    const context = canvas?.getContext('2d');
    let width = 0, height = 0, ratio = 0, columns, rows;
    let forms, densities, tones, slots, arcFactors, positionsX, positionsY;
    const toneCounts=new Uint16Array(3);
    let progress = -1, palette = palettes[document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'];

    function resize(nextWidth, nextHeight) {
      const dpr = Math.min(window.devicePixelRatio || globalThis.devicePixelRatio || 1, 2);
      if (!context || width === nextWidth && height === nextHeight && ratio === dpr) return;
      width = nextWidth; height = nextHeight; ratio = dpr;
      canvas.width = Math.ceil(width * ratio);
      canvas.height = Math.ceil(height * ratio);
      const artWidth = Math.min(width * .96, height * (aspect - .02)), artHeight = artWidth / aspect;
      columns = Math.max(44, Math.min(96, Math.round(artWidth / 7.6)));
      rows = Math.round(columns * .41 * 1.63 / aspect);
      const cellWidth=artWidth/columns,cellHeight=artHeight/rows;
      const left=(width-artWidth+cellWidth)/2,top=(height-artHeight+cellHeight)/2;
      positionsX=Float64Array.from({length:columns},(_,i)=>left+i*cellWidth);
      positionsY=Float64Array.from({length:rows},(_,i)=>top+i*cellHeight);
      forms = makeFrames(columns, rows);
      arcFactors=Float64Array.from(forms[0],(_,i)=>(i*37)%31/30-.5);
      densities = new Float32Array(columns * rows);
      tones = new Uint8Array(columns * rows);
      slots=Array.from(toneCounts,()=>new Uint16Array(densities.length));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.textBaseline = 'middle';
      context.textAlign = 'center';
      context.font = `600 ${cellWidth * 1.43}px ui-monospace, monospace`;
      progress = -1;
    }

    function render(value) {
      if (!forms || value === progress) return false;
      progress = value;
      const last = forms.length - 1;
      const phase = Math.max(0, Math.min(1, value)) * last;
      const chapter = Math.min(last - 1, Math.floor(phase)), fraction = phase - chapter;
      const amount = fraction * fraction * (3 - 2 * fraction);
      const turn = Math.sin(Math.PI * amount);
      const start = forms[chapter], end = forms[chapter + 1];
      densities.fill(0);
      for (let i = 0; i < start.length; i++) {
        const a = start[i], b = end[i];
        const arc=arcFactors[i]*turn;
        const x = Math.max(0, Math.min(columns - 1, Math.round(mix(a.x, b.x, amount) + arc * columns * .10)));
        const y = Math.max(0, Math.min(rows - 1, Math.round(mix(a.y, b.y, amount) - arc * rows * .18)));
        const index = y * columns + x;
        const density = mix(a.density, b.density, amount);
        if (density >= densities[index]) {
          densities[index] = density;
          tones[index] = Math.round(mix(a.tone, b.tone, amount));
        }
      }

      toneCounts.fill(0);
      for(let index=0;index<densities.length;index++){
        if(densities[index]){const tone=tones[index];slots[tone][toneCounts[tone]++]=index;}
      }
      context.clearRect(0, 0, width, height);
      for (let tone = 0; tone < 3; tone++) {
        const from=palette[chapter][tone],to=palette[chapter+1][tone];
        context.fillStyle=`rgb(${Math.round(mix(from[0],to[0],amount))},${Math.round(mix(from[1],to[1],amount))},${Math.round(mix(from[2],to[2],amount))})`;
        for(let i=0;i<toneCounts[tone];i++){
          const index=slots[tone][i];
          const glyph = glyphs[Math.max(1, Math.round(densities[index] * (glyphs.length - 1)))];
          context.fillText(glyph,positionsX[index%columns],positionsY[Math.floor(index/columns)]);
        }
      }
      return true;
    }
    return {
      resize, render, ready: Boolean(context),
      setBackdrop(dark) {
        const next = dark ? palettes.dark : palettes.light;
        if (palette !== next) { palette = next; progress = -1; }
      }
    };
  }
  window.createAsciiMorph = createAsciiMorph;
  window.createAsciiStoryProgress = (entries, dock) => {
    const layout = dock.parentElement;
    const artwork = dock.querySelector?.('.archive-ascii,.disc-bay,.signature-canvas');
    let stops = [], readThrough = [], hold = .2;
    let fitHeight = '', dockHeight = '';

    function passageBounds(entry) {
      const parts = Array.from(entry.children ?? []).filter(part =>
        !part.classList.contains('timeline-marker') && part.getClientRects().length);
      if (!parts.length) return entry.getBoundingClientRect();
      const bounds = parts.map(part => part.getBoundingClientRect());
      const top = Math.min(...bounds.map(rect => rect.top));
      return {top,height:Math.max(...bounds.map(rect => rect.bottom)) - top};
    }
    function applyDockSize() {
      if (fitHeight) {
        layout.style.setProperty('--ascii-fit-height',fitHeight);
        layout.style.setProperty('--ascii-dock-height',dockHeight);
      } else {
        layout.style.removeProperty('--ascii-fit-height');
        layout.style.removeProperty('--ascii-dock-height');
      }
    }
    function sizeDock(sticky,available,passages) {
      if (!artwork || !layout) return;
      const height = sticky ? dock.offsetHeight : 0;
      const chrome = Math.max(0,height - artwork.offsetHeight);
      const minimum = Math.min(150,Math.round(dock.clientWidth * .4));
      const longest = Math.max(0,...passages.map(passage => passage.height));
      const fit = sticky ? Math.max(minimum,Math.floor(available - chrome - longest))+'px' : '';
      const outer = sticky ? height+'px' : '';
      if (fit === fitHeight && outer === dockHeight) return;
      fitHeight = fit;
      dockHeight = outer;
      window.museumFrames.write(applyDockSize);
    }
    return {
      measure(docked) {
        const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-height')) || 0;
        hold = docked ? .25 : .2;
        const sticky = docked && (!artwork || getComputedStyle(dock).position === 'sticky');
        const viewport = docked ? window.visualViewport : null;
        const offset = viewport?.offsetTop ?? 0;
        const gap = docked ? 10 : 0;
        const top = Math.max(header,offset) + gap;
        const available = offset + (viewport?.height ?? window.innerHeight) - top - gap;
        const readingHeight = Math.max(1,available - (sticky ? dock.offsetHeight : 0));
        const passages = entries.map(entry => docked ? passageBounds(entry) : entry.getBoundingClientRect());
        sizeDock(sticky,available,passages);
        stops = passages.map(bounds => window.scrollY + bounds.top - top -
          (docked ? Math.max(0,readingHeight - bounds.height) : readingHeight - bounds.height) * .5);
        readThrough = passages.map((bounds,index) => stops[index] + (docked ? Math.max(0,bounds.height - readingHeight) : 0));
      },
      position(index) { return stops[index]; },
      progress() {
        if (stops.length < 2 || window.scrollY <= stops[0]) return 0;
        const last = stops.length - 1;
        const next = stops.findIndex((stop, index) => index > 0 && window.scrollY <= stop);
        if (next < 0) return 1;
        const previous = stops[next - 1];
        const span = Math.max(1,stops[next] - previous);
        const end = previous + span * (1 - hold);
        const start = Math.min(end - 1,Math.max(previous + span * hold,readThrough[next - 1]));
        const phase = Math.max(0,Math.min(1,(window.scrollY - start) / (end - start)));
        return (next - 1 + phase) / last;
      },
      destroy() {
        if (!fitHeight) return;
        window.museumFrames.cancel(applyDockSize);
        fitHeight = '';
        applyDockSize();
      }
    };
  };
  window.createSignatureAscii = canvas => createAsciiMorph(canvas, {
    makeFrames: globalThis.createSignatureAsciiFrames, palettes
  });
})();
