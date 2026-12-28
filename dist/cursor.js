(() => {
  'use strict';
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const approach = (value, target, blend, tolerance = .06) =>
    Math.abs(target-value) < tolerance ? target : value+(target-value)*blend;
  const translate = (x, y) => `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
  const editable = 'textarea,input:not([type]),input:is([type=text],[type=search],[type=email],[type=url],[type=tel],[type=password],[type=number]),[contenteditable]:not([contenteditable=false]),[role=textbox]';
  const interactive = 'a[href],button,input,select,summary,[role=button],[role=tab],[data-cursor=pointer]';
  const text = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,figcaption,td,th,dt,dd,em,strong,small,label,legend,.mono,.hero-editorial span';
  const labels = new Map([['view','VIEW'],['explore','EXPLORE'],['read','READ'],['drag','DRAG']]);

  function createPageEffects(artifacts) {
    const preview = document.querySelector('.floating-preview');
    const image = preview?.querySelector('img'), caption = preview?.querySelector('span');
    const records = new Map();
    let magnet = null, tilt = null, row = null, item = null;
    let previewX = 0, previewY = 0, previewAngle = 0, previewOpacity = 0, previewDirty = false;

    function select(element, previous, type, measure) {
      if (previous?.element !== element && previous) previous.tx = previous.ty = 0;
      if (!element) return null;
      let record = records.get(element);
      if (!record) {
        const target = type === 'magnet' ? element : element.querySelector('.image-distort');
        if (!target) return null;
        record = {element,target,type,x:0,y:0,tx:0,ty:0,bounds:null,original:element.style.translate};
        records.set(element, record);
      }
      if (!record.bounds || measure || record !== previous) {
        const {left,top,width,height} = element.getBoundingClientRect();
        record.bounds = {left:left-(type === 'magnet' ? record.x : 0),top:top-(type === 'magnet' ? record.y : 0),width,height};
      }
      return record;
    }

    function read(hit, x, y, measure) {
      magnet = select(hit?.closest('.magnetic,.era-nav a,.header-tools button'), magnet, 'magnet', measure);
      tilt = select(hit?.closest('.tilt-card'), tilt, 'tilt', measure);
      if (magnet) {
        const b = magnet.bounds;
        magnet.tx = clamp((x-b.left-b.width/2)*.14,-10,10);
        magnet.ty = clamp((y-b.top-b.height/2)*.17,-8,8);
      }
      if (tilt) {
        const b = tilt.bounds;
        const u = clamp((x-b.left)/Math.max(1,b.width),0,1), v = clamp((y-b.top)/Math.max(1,b.height),0,1);
        tilt.tx = (.5-v)*3; tilt.ty = (u-.5)*4;
        tilt.glareX = `${u*100}%`; tilt.glareY = `${v*100}%`;
      }
      const next = preview && hit?.closest('.ledger-row');
      if (row !== next) {
        row = next; item = row ? artifacts[row.dataset.preview] : null;
        previewDirty = true;
      }
    }

    function restore(record) {
      if (record.type === 'magnet') record.element.style.translate = record.original || '';
      else {
        record.target.style.removeProperty('--cursor-tilt-x');
        record.target.style.removeProperty('--cursor-tilt-y');
        record.element.style.removeProperty('--glare-x');
        record.element.style.removeProperty('--glare-y');
      }
    }

    function write(x, y, movementX, blend) {
      let moving = false;
      for (const [element, record] of records) {
        const nextX = approach(record.x, record.tx, blend), nextY = approach(record.y, record.ty, blend);
        if (nextX !== record.x || nextY !== record.y) {
          record.x = nextX; record.y = nextY;
          if (record.type === 'magnet') element.style.translate = `${nextX.toFixed(2)}px ${nextY.toFixed(2)}px`;
          else {
            record.target.style.setProperty('--cursor-tilt-x',`${nextX.toFixed(2)}deg`);
            record.target.style.setProperty('--cursor-tilt-y',`${nextY.toFixed(2)}deg`);
          }
        }
        if (record === tilt && record.glareX !== record.lastGlareX) {
          element.style.setProperty('--glare-x',record.glareX); record.lastGlareX = record.glareX;
        }
        if (record === tilt && record.glareY !== record.lastGlareY) {
          element.style.setProperty('--glare-y',record.glareY); record.lastGlareY = record.glareY;
        }
        moving ||= nextX !== record.tx || nextY !== record.ty;
        if (record !== magnet && record !== tilt && !nextX && !nextY) {
          restore(record); records.delete(element);
        }
      }
      if (!preview) return moving;
      if (previewDirty && item?.image && image && caption) {
        image.src = 'assets/'+item.image; caption.textContent = item.studio+' // '+item.year;
      }
      previewDirty = false;
      if (item?.image || previewOpacity) {
        const targetX = clamp(x+90,180,Math.max(180,innerWidth-180));
        const targetY = clamp(y-95,150,Math.max(150,innerHeight-130));
        const angle = item?.image ? clamp(movementX*.0026,-6,6) : 0;
        previewX = previewOpacity ? approach(previewX,targetX,blend) : targetX;
        previewY = previewOpacity ? approach(previewY,targetY,blend) : targetY;
        previewAngle = approach(previewAngle,angle,blend);
        const opacity = item?.image ? 1 : 0;
        previewOpacity = approach(previewOpacity,opacity,blend,.01);
        preview.style.transform = `${translate(previewX,previewY)} translate(-50%,-50%) rotate(${previewAngle.toFixed(2)}deg)`;
        preview.style.opacity = String(previewOpacity);
        moving ||= previewOpacity !== opacity || previewX !== targetX || previewY !== targetY || previewAngle !== angle;
      }
      return moving;
    }

    function clear() {
      for (const record of records.values()) restore(record);
      records.clear(); magnet = tilt = row = item = null;
      previewOpacity = previewAngle = 0; previewDirty = false;
      if (preview) preview.style.opacity = '0';
    }
    return {read,write,clear};
  }

  window.createMuseumCursor = ({isReduced,pointerQuery,motionQuery,isDialogOpen,artifacts = {}}) => {
    const root = document.documentElement;
    const surface=document.querySelector('.cursor-effects');
    const frames=window.museumFrames,clock=globalThis.createFrameClock();
    const {blend:responseBlend,response}=globalThis.museumMotion;
    const dot = document.querySelector('.cursor-dot'), ring = document.querySelector('.cursor-ring');
    const ringLabel = ring?.querySelector('.cursor-label');
    const resolveSurface = window.createCursorSurface?.();
    if (!surface || !dot || !ring || !ringLabel || !resolveSurface) return {destroy(){}};

    const fog = window.createCursorFog?.(document.querySelector('#cursor-fog'));
    const effects = createPageEffects(artifacts);
    const scrolls = new WeakMap();
    let queued = false, inside = false, visible = false, destroyed = false, suspended = false;
    let x = 0, y = 0, ringX = 0, ringY = 0, drawnX = NaN, drawnY = NaN, moved = false;
    let strength = 0, scale = 1, pressed = null, previousTransform = '', previousMotion = '';
    let dirty = true, measure = true, resize = true, blocked = false, varied = false;
    let theme = 'light', mode = 'idle', label = '', lastScroll = -Infinity, direction = 0, velocity = 0;
    let scrollYBefore = window.scrollY || 0;
    const allowed = () => !destroyed && !suspended && !document.hidden && !isReduced() && !motionQuery.matches &&
      pointerQuery.matches && !document.body.classList.contains('loading') && !root.classList.contains('is-game-fullscreen') &&
      !root.classList.contains('is-game-focused') && !root.classList.contains('is-exhibition-menu-open');

    function data(key, value) {
      if (surface.dataset[key] === value) return;
      if (value) surface.dataset[key] = value;
      else delete surface.dataset[key];
    }

    function conceal() {
      if (visible) root.classList.remove('custom-cursor');
      visible = false;
      fog?.clear(); effects.clear();
    }

    function leave() {
      frames.cancel(readFrame);frames.cancel(draw);queued=false;
      inside = moved = false; dirty = measure = true;
      pressed=null;clock.reset();
      lastScroll = -Infinity; velocity = strength = direction = 0;
      data('cursorScroll',''); data('cursorPressed','');
      conceal();
    }

    function sample() {
      const stack = document.elementsFromPoint(x,y);
      const hit = stack[0];
      blocked = !hit || Boolean(hit.closest('[data-state="playing"] canvas,iframe'));
      if (blocked) return;
      ({theme,varied} = resolveSurface(stack,x,y,measure));
      const target = isDialogOpen() && !hit.closest('.exhibition-dialog') ? null : hit;
      const edit = target?.closest(editable);
      const action = target?.closest(interactive);
      const custom = target?.closest('[data-cursor-label],[data-cursor]');
      const customApplies = custom && (!action || action.contains(custom));
      label = !edit && customApplies ? (custom.dataset.cursorLabel?.trim() || labels.get(custom.dataset.cursor) || '').slice(0,26) : '';
      mode = edit ? 'text' : label ? 'label' : action ? 'hover' : target?.closest(text) ? 'text' : 'idle';
      effects.read(target,x,y,measure);
      measure = false;
    }

    function readFrame() {
      if(inside&&allowed()&&dirty){sample();dirty=false;}
      frames.write(draw);
    }
    function draw(now) {
      queued = false;
      if (!inside || !allowed()) { leave(); return; }
      const scrollAge = now-lastScroll, scrolling = scrollAge < 150;
      if (blocked) {
        pressed=null;clock.reset();moved=false;
        data('cursorPressed',''); conceal(); return;
      }

      const dt=clock.step(now);
      const blend=responseBlend(response.pointer,dt),ease=responseBlend(response.control,dt);
      if (resize) {
        fog?.resize(innerWidth,innerHeight,window.devicePixelRatio || 1);
        resize = false;
      }
      const first = !visible, movementX = first || !dt ? 0 : (x-drawnX)/dt;
      ringX = first ? x : approach(ringX,x,blend);
      ringY = first ? y : approach(ringY,y,blend);
      strength = scrolling ? approach(strength,velocity,ease,.012) : 0;
      const fade = clamp((150-scrollAge)/115,0,1);
      const stretch = strength*fade*fade*(3-2*fade);
      const targetScale = (mode === 'hover' ? 1.3 : mode === 'label' ? 1.17 : 1) * (pressed === null ? 1 : .84);
      scale = first ? targetScale : approach(scale,targetScale,ease,.01);
      data('cursorSurface',theme); data('cursorMode',mode);
      data('cursorDetail',varied ? 'mixed' : ''); data('cursorPressed',pressed === null ? '' : 'true');
      data('cursorScroll',stretch > .025 ? (direction > 0 ? 'down' : 'up') : '');
      if (ringLabel.textContent !== label) ringLabel.textContent = label;
      if (x !== drawnX || y !== drawnY) { dot.style.transform = translate(x,y); drawnX = x; drawnY = y; }
      const transform=translate(ringX,ringY);
      if(transform!==previousTransform){ring.style.transform=transform;previousTransform=transform;}
      const motion=scale+' '+stretch;
      if(motion!==previousMotion){
        ring.style.setProperty('--cursor-scale-x',(scale*(1-.14*stretch)).toFixed(3));
        ring.style.setProperty('--cursor-scale-y',(scale*(1+.45*stretch)).toFixed(3));
        ring.style.setProperty('--cursor-scroll-strength',stretch.toFixed(3));previousMotion=motion;
      }
      if (label) {
        const half = Math.min(94,label.length*3.4+12);
        ring.style.setProperty('--cursor-label-x',`${clamp(ringX,half,Math.max(half,innerWidth-half))-ringX}px`);
        ring.style.setProperty('--cursor-label-y',ringY > innerHeight-62 ? '-46px' : '27px');
      }
      if (first) { root.classList.add('custom-cursor'); visible = true; }
      const mist = mode === 'idle' && !isDialogOpen() && !scrolling;
      if (!mist) fog?.breakTrail();
      else if (moved) fog?.track(x,y,now,theme);
      moved = false;
      const mistMoving = fog?.paint(dt*(mist ? 1 : 2.2));
      const effectsMoving = effects.write(x,y,movementX,ease);
      if (ringX !== x || ringY !== y || scale !== targetScale || strength || scrolling || mistMoving || effectsMoving) queue();
      else clock.reset(now);
    }

    function queue() { if (!queued && inside && !destroyed) {queued=true;frames.read(readFrame);} }
    function move(event) {
      if (event.pointerType === 'touch' || !allowed()) { leave(); return; }
      if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      x = event.clientX; y = event.clientY;
      inside = moved = dirty = true; queue();
    }
    function press(event) {
      if (event.button !== 0 || event.pointerType === 'touch' || !allowed()) return;
      pressed = event.pointerId; move(event);
    }
    function release(event) { if (pressed === event.pointerId) { pressed = null; queue(); } }
    function refresh() { dirty = measure = true; queue(); }
    function scroll(event) {
      const now = performance.now(), target = event.target;
      const nested = target && target !== document && target !== window && target !== root && target!==document.scrollingElement;
      const position = nested ? target.scrollTop : window.scrollY || 0;
      const before = nested ? scrolls.get(target) ?? 0 : scrollYBefore;
      if (nested) scrolls.set(target,position);
      else scrollYBefore = position;
      const delta = position-before;
      if (inside && Math.abs(delta) > .05) {
        velocity = clamp(Math.abs(delta)/Math.max(1,Math.min(50,now-lastScroll))*.45,.16,1);
        direction = Math.sign(delta); lastScroll = now;
      }
      if(delta!==0||nested)refresh();
    }
    function themeChange() { fog?.clear(); refresh(); }
    function modal() { fog?.clear(); effects.clear(); refresh(); }
    function onResize() { resize = true; refresh(); }
    function pagehide() { suspended = true; leave(); }
    function pageshow() { suspended = false; scrollYBefore = window.scrollY || 0; onResize(); }
    const modes = typeof MutationObserver === 'function' ? new MutationObserver(() => { if (!allowed()) leave(); }) : null;
    modes?.observe(root,{attributes:true,attributeFilter:['class']});
    const listeners = [
      [window,'pointermove',move],[root,'pointerenter',move],[root,'pointerleave',leave],[document,'pointerleave',leave],
      [window,'pointerdown',press],[window,'pointerup',release],[window,'pointercancel',leave],
      [document,'scroll',scroll],[window,'resize',onResize],[window,'blur',leave],[document,'visibilitychange',leave],
      [window,'pagehide',pagehide],[window,'pageshow',pageshow],[window,'lart-theme-change',themeChange],
      [window,'lart-lang-change',refresh],[window,'lart-motion-change',leave],[window,'lart-dialog-change',modal],
      [window,'lart-arcade-change',leave],
      [pointerQuery,'change',leave],[motionQuery,'change',leave]
    ];
    listeners.forEach(([target,type,listener]) => target.addEventListener(type,listener,{passive:true,capture:type === 'scroll'}));
    return {destroy(){
      if (destroyed) return;
      leave(); destroyed = true; modes?.disconnect(); fog?.destroy();
      listeners.forEach(([target,type,listener]) => target.removeEventListener(type,listener,{capture:type === 'scroll'}));
    }};
  };
})();
