(() => {
  'use strict';
  const cabinetSelector='#vera-cruz-game,#bubble-ghost-game,#french-touch-runner-game,#quiz-arcade-game';
  const tr=value=>window.lartHistory?.translate?.(value)??value;
  const gameText=value=>window.lartHistory?.gameText?.(value)??value;

  function createArcadeFullscreen(root, closeLauncher) {
    const controls = new Map();
    const records = new Map();
    const toggleSelector = '[data-game-fullscreen-toggle]';
    for (const [id, prefix, game] of [
      ['vera-cruz-game', 'vc', 'LartVeraCruz'],
      ['bubble-ghost-game', 'bg', 'BubbleGhost'],
      ['french-touch-runner-game', 'ftr', 'FrenchTouchRunner'],
      ['quiz-arcade-game', 'qa', 'EclipseNeon']
    ]) {
      const cabinet = document.querySelector('#' + id);
      const canvas = cabinet?.querySelector('canvas[tabindex]');
      const frame = cabinet?.closest('[data-playable-frame]');
      if (!canvas || !frame) continue;
      const start = cabinet.querySelector('[data-' + prefix + '-start]');
      const pause = cabinet.querySelector('[data-' + prefix + '-pause]');
      const toggle = cabinet.querySelector(toggleSelector);
      const record = { cabinet, canvas, frame, start, pause, toggle, game, state: cabinet.dataset.state };
      records.set(cabinet, record);
      for (const [node, action] of [
        [start, 'play'], [cabinet.querySelector('[data-' + prefix + '-restart]'), 'play'],
        [pause, 'pause'], [toggle, 'toggle'], [cabinet.querySelector('[data-game-sound-toggle]'), 'sound']
      ]) if (node) controls.set(node, { record, action });
    }

    let active = null, requested = null, nativeOwner = null, leavingNative = false, orientationLock = null;
    let blurUntil = 0, restoreAfterNative = null, destroyed = false;
    const nativeElement = () => document.fullscreenElement || document.webkitFullscreenElement;
    const now = () => window.performance?.now() ?? Date.now();
    const dialogOpen = () => root.classList.contains('modal-open') || document.querySelector('.exhibition-dialog:not([hidden])');
    const restoreScroll = position => window.scrollTo?.({ ...position, behavior: 'instant' });

    function unlockOrientation(orientation) {
      try { orientation.unlock?.(); } catch {}
    }

    function lockLandscape(session) {
      const orientation = window.screen?.orientation;
      if (!session?.touch || session.triedOrientation || !orientation?.lock) return;
      session.triedOrientation = true;
      const lock = { session, orientation };
      orientationLock = lock;
      const failed = () => { if (orientationLock === lock) orientationLock = null; };
      try {
        Promise.resolve(orientation.lock('landscape')).then(() => {
          if (!orientationLock) unlockOrientation(orientation);
        }, failed);
      } catch { failed(); }
    }

    function setToggle(record, expanded) {
      if (!record.toggle) return;
      record.toggle.setAttribute('aria-pressed', String(expanded));
      record.toggle.textContent = gameText(expanded ? 'Quitter le plein écran (Échap)' : 'Plein écran');
    }
    function syncToggleLabels() {
      for (const record of records.values()) setToggle(record, active?.record === record);
    }

    function enablePause() {
      if (active?.record.pause?.disabled) {
        active.restoreDisabled = true;
        active.record.pause.disabled = false;
      }
    }

    function exitNative() {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (!nativeOwner || nativeElement() !== nativeOwner || leavingNative || typeof exit !== 'function') return;
      leavingNative = true;
      try {
        Promise.resolve(exit.call(document)).then(nativeChanged, () => { leavingNative = false; });
      } catch {
        leavingNative = false;
      }
    }

    function nativeChanged() {
      const element = nativeElement();
      if (requested && element === requested.element) {
        requested = null;
        nativeOwner = element;
        if (!active || (element !== root && element !== active.record.cabinet)) exitNative();
        else {
          blurUntil = now() + 300;
          const { cabinet, canvas } = active.record;
          lockLandscape(active);
          if (cabinet.dataset.state === 'playing' && document.activeElement !== canvas) canvas.focus({ preventScroll: true });
          restoreScroll(active.scroll);
        }
      } else if (!element && nativeOwner) {
        nativeOwner = null;
        blurUntil = 0;
        if (!leavingNative) exit({ focus: true });
        else if (!active && restoreAfterNative) {
          restoreScroll(restoreAfterNative.scroll);
          restoreAfterNative.focus?.focus({ preventScroll: true });
        }
        leavingNative = false;
        restoreAfterNative = null;
      }
    }

    function requestNative(cabinet) {
      const cabinetRequest = cabinet.requestFullscreen || cabinet.webkitRequestFullscreen;
      const element = active.touch && typeof cabinetRequest === 'function' ? cabinet : root;
      const request = element === cabinet ? cabinetRequest : root.requestFullscreen || root.webkitRequestFullscreen;
      if (nativeElement() || (requested && now() < blurUntil)) return;
      const session = active;
      if (typeof request !== 'function') { lockLandscape(session); return; }
      const attempt = { element };
      requested = attempt;
      blurUntil = now() + 300;
      const failed = () => {
        if (requested !== attempt) return;
        requested = null;
        blurUntil = 0;
        if (active === session) lockLandscape(session);
      };
      try {
        const result = request.call(element);
        if (result) Promise.resolve(result).then(() => {
          nativeChanged();
          if (requested === attempt) requested = null;
        }, failed);
      } catch {
        failed();
      }
    }

    function enter(record, gesture = false, touchGesture = false) {
      if (destroyed || document.hidden || dialogOpen()) return;
      if (active?.record !== record) {
        closeLauncher();
        if (active) exit({ keepNative: true });
        const { frame, cabinet, canvas } = record;
        const minHeight = frame.style.minHeight || '';
        const scroll = { left: window.scrollX || 0, top: window.scrollY || 0 };
        const hadLenisPrevent = cabinet.getAttribute('data-lenis-prevent') !== null;
        frame.style.minHeight = frame.offsetHeight + 'px';
        const touch = touchGesture || window.matchMedia?.('(hover: none) and (pointer: coarse)').matches;
        active = { record, minHeight, scroll, hadLenisPrevent, touch, restoreDisabled: false };
        root.classList.add('is-game-fullscreen');
        frame.classList.add('is-frame-fullscreen');
        cabinet.classList.add('is-cabinet-fullscreen');
        if (touch) cabinet.classList.add('is-touch-cabinet');
        cabinet.dataset.fullscreen = 'true';
        window.dispatchEvent(new Event('lart-arcade-change'));
        if (!hadLenisPrevent) cabinet.setAttribute('data-lenis-prevent', '');
        setToggle(record, true);
        enablePause();
        if (cabinet.dataset.state === 'playing' && document.activeElement !== canvas) canvas.focus({ preventScroll: true });
        if (window.scrollY !== scroll.top || (window.scrollX || 0) !== scroll.left) restoreScroll(scroll);
      }
      if (gesture) requestNative(record.cabinet);
    }

    function exit({ focus = false, keepNative = false } = {}) {
      if (!active) return false;
      const { record, minHeight, scroll, hadLenisPrevent, restoreDisabled } = active;
      const { cabinet, frame, canvas } = record;
      if (orientationLock?.session === active) {
        const { orientation } = orientationLock;
        orientationLock = null;
        unlockOrientation(orientation);
      }
      active = null;
      root.classList.remove('is-game-fullscreen');
      frame.classList.remove('is-frame-fullscreen');
      cabinet.classList.remove('is-cabinet-fullscreen');
      cabinet.classList.remove('is-touch-cabinet');
      delete cabinet.dataset.fullscreen;
      window.dispatchEvent(new Event('lart-arcade-change'));
      if (!hadLenisPrevent) cabinet.removeAttribute('data-lenis-prevent');
      frame.style.minHeight = minHeight;
      setToggle(record, false);
      const wasPlaying = cabinet.dataset.state === 'playing';
      window[record.game]?.game?.pause?.();
      if (document.activeElement === canvas) canvas.blur();
      if (restoreDisabled && cabinet.dataset.state !== 'playing') record.pause.disabled = true;
      record.state = cabinet.dataset.state;
      const focusTarget = focus ? (wasPlaying ? record.start : record.toggle) : null;
      focusTarget?.focus({ preventScroll: true });
      restoreScroll(scroll);
      if (!keepNative || (nativeOwner || requested?.element) !== root) {
        if (requested || nativeOwner) restoreAfterNative = { scroll, focus: focusTarget };
        nativeChanged();
        exitNative();
      }
      return true;
    }

    function sync() {
      for (const record of records.values()) {
        const next = record.cabinet.dataset.state;
        const previous = record.state;
        record.state = next;
        if (next === 'playing' && previous !== 'playing') enter(record);
        if (next === 'idle' && previous !== 'idle' && active?.record === record &&
            !record.cabinet.contains(document.activeElement)) record.start?.focus({ preventScroll: true });
      }
      enablePause();
    }

    function controlAt(target) {
      for (let node = target; node; node = node.parentElement) {
        const control = controls.get(node);
        if (control) return { node, ...control };
      }
    }
    function click(event) {
      const hit = controlAt(event.target);
      if (!hit || hit.node.disabled) return;
      const { record, action } = hit;
      if (active?.record === record && (action === 'pause' || action === 'toggle')) {
        exit({ focus: true });
        event.stopPropagation();
      } else if (action === 'play' || action === 'toggle') {
        enter(record, true, event.pointerType === 'touch');
      }
    }
    function keepCanvasFocus(event) {
      if (event.button !== 0 || !active || document.activeElement !== active.record.canvas) return;
      if (controlAt(event.target)?.record === active.record) event.preventDefault();
    }
    function touchPause(event) {
      if (!active || event.button !== 0 || event.pointerType === 'mouse') return;
      const hit = controlAt(event.target);
      if (hit?.record === active.record && hit.action === 'pause') exit({ focus: true });
    }
    function trapTab(event) {
      if (!active || event.key !== 'Tab') return;
      const nodes = [...active.record.cabinet.querySelectorAll('button:not([disabled]), canvas[tabindex]')]
        .filter(node => node.getClientRects().length);
      if (!nodes.length) return;
      const current = document.activeElement;
      if (!nodes.includes(current) || current === (event.shiftKey ? nodes[0] : nodes.at(-1))) {
        event.preventDefault();
        (event.shiftKey ? nodes.at(-1) : nodes[0]).focus({ preventScroll: true });
      }
    }
    function onVisibility() { if (document.hidden) exit(); }
    function onDialog() { if (dialogOpen()) exit(); }
    function onPageHide() { exit(); }

    const listeners = records.size ? [
      [document, 'click', click, true], [document, 'mousedown', keepCanvasFocus, true],
      [document, 'pointerup', touchPause, true], [document, 'keydown', trapTab, true],
      [document, 'fullscreenchange', nativeChanged], [document, 'webkitfullscreenchange', nativeChanged],
      [document, 'visibilitychange', onVisibility], [window, 'pagehide', onPageHide],
      [window, 'lart-dialog-change', onDialog], [window, 'lart-lang-change', syncToggleLabels]
    ] : [];
    for (const [target, type, fn, capture] of listeners) target.addEventListener(type, fn, capture);
    syncToggleLabels();
    return {
      sync, exit,
      canvasBounds(canvas) {
        const rect = canvas.getBoundingClientRect();
        if (!active?.touch || active.record.canvas !== canvas || window.innerWidth > window.innerHeight) return rect;
        return { left: rect.top, top: -rect.right, width: rect.height, height: rect.width, sideways: true };
      },
      ignoresWindowBlur(cabinet = active?.record.cabinet) {
        return Boolean(active && cabinet === active.record.cabinet && now() < blurUntil);
      },
      destroy() {
        destroyed = true;
        exit();
        for (const [target, type, fn, capture] of listeners) target.removeEventListener(type, fn, capture);
      }
    };
  }

  function createHeroTelemetry(root){
    const hero=document.querySelector('#entrance'),field=hero?.querySelector('.hero-ascii');
    const frames=window.museumFrames;
    const telemetry=hero?.querySelector('[data-ascii-telemetry]');
    if(!telemetry||!field||!frames||!window.createFrameGeometry)return {destroy(){}};
    const pointer=window.matchMedia('(hover: hover) and (pointer: fine)');
    const fieldGeometry=window.createFrameGeometry(field);
    const point=new Float32Array(2);
    let visible=false,suspended=false,destroyed=false;
    const allowed=()=>!destroyed&&!suspended&&visible&&!document.hidden&&pointer.matches&&root.classList.contains('ready')&&
      !['motion-reduced','modal-open','is-game-fullscreen','is-game-focused','is-exhibition-menu-open'].some(mode=>root.classList.contains(mode));
    function reset(){
      frames.cancel(draw);fieldGeometry.setActive(false);
      telemetry.textContent=tr(root.classList.contains('motion-reduced')?'FIELD // STILL STUDY':'FIELD // AWAITING INPUT');
    }
    function draw(){
      if(!allowed()){reset();return;}
      const [left,top,width,height]=fieldGeometry.bounds;
      if(!width||!height)return;
      const x=(point[0]-left)/width,y=(point[1]-top)/height;
      const over=x>=0&&x<=1&&y>=0&&y<=1;
      const text=over?tr('FIELD X ')+String(Math.round(x*100)).padStart(3,'0')+' / Y '+String(Math.round(y*100)).padStart(3,'0'):tr('FIELD // AWAITING INPUT');
      if(telemetry.textContent!==text)telemetry.textContent=text;
    }
    function move(event){
      if(event.pointerType==='touch'||!allowed())return;
      point[0]=event.clientX;point[1]=event.clientY;
      fieldGeometry.setActive(true);frames.write(draw);
    }
    function sync(){if(!allowed())reset();}
    function hide(){suspended=true;reset();}
    function show(){suspended=false;sync();}
    fieldGeometry.setActive(false);
    const intersection=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync();});
    intersection.observe(hero);
    const listeners=[
      [hero,'pointermove',move],[hero,'pointerleave',reset],[hero,'pointercancel',reset],
      [window,'blur',reset],[window,'pagehide',hide],[window,'pageshow',show],
      [window,'lart-motion-change',sync],[window,'lart-dialog-change',reset],[window,'lart-lang-change',reset],
      [window,'lart-arcade-change',sync],[window,'lart-menu-change',sync],
      [document,'visibilitychange',sync],[pointer,'change',sync]
    ];
    listeners.forEach(([target,type,listener])=>target.addEventListener(type,listener,{passive:true}));
    sync();
    return {destroy(){
      destroyed=true;reset();intersection.disconnect();fieldGeometry.destroy();
      listeners.forEach(([target,type,listener])=>target.removeEventListener(type,listener));
    }};
  }

  const discTrackRadii = [.78, .62, .45];

  function createCdRomDrive(root) {
    const section = document.querySelector('#cd-rom');
    const reader = section?.querySelector('[data-disc-drive]');
    const frames = window.museumFrames;
    if (!reader || !frames || !window.createFrameGeometry || !window.createFrameClock) return { destroy() {} };
    const bay = reader.querySelector('[data-disc-bay]');
    const assembly = reader.querySelector('[data-disc-assembly]');
    const artwork = window.createDiscAscii?.(reader.querySelector('[data-disc-ascii]'), discTrackRadii,
      () => assembly.classList.add('has-ascii'));
    const telemetry = reader.querySelector('[data-disc-telemetry]');
    const buttons = [...reader.querySelectorAll('[data-disc-track]')];
    const cards = [...section.querySelectorAll('[data-disc-card]')];
    const clock = window.createFrameClock();
    const geometry = window.createFrameGeometry(bay);
    const pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const dock = section.querySelector('.disc-object');
    const scrollTracks = dock && window.createAsciiStoryProgress?.(cards, dock);
    const docked = () => scrollTracks && window.innerWidth <= 760;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const settle = (current, target, ease) => Math.abs(current - target) < .02 ? target : current + (target - current) * ease;
    const hasDialog = () => Boolean(document.querySelector('.exhibition-dialog:not([hidden])'));
    let active = 0, frame = 0, angle = -16, seek = 0, nextTelemetry = 0;
    let pickup = discTrackRadii[active];
    let inSection = false, inBay = false, dialogOpen = hasDialog(), suspended = false, running = false, destroyed = false;
    let pointerOver = false, pointX = 0, pointY = 0;
    let tiltX = 0, tiltY = 0, reflection = 0, targetX = 0, targetY = 0, targetReflection = 0;

    function renderTelemetry() {
      const mode = seek > 0 ? tr('SEEKING') : '4X CAV';
      const value = `${mode} // 600 RPM · TRK 0${active + 1}`;
      if (telemetry.textContent !== value) telemetry.textContent = value;
    }
    function paint() { artwork?.draw(angle, reflection, active, pickup, root.dataset.theme === 'dark'); }
    function resize(width) {
      if (!artwork?.resize(width)) return;
      paint();
    }
    function renderTrack() {
      reader.dataset.discActive = String(active);
      for (const button of buttons) button.setAttribute('aria-pressed', String(Number(button.dataset.discTrack) === active));
      for (const card of cards) card.classList.toggle('is-disc-selected', Number(card.dataset.discCard) === active);
    }
    function select(index, explicit = false) {
      if (index === active && (!explicit || !running || seek > 0)) return;
      active = index;
      renderTrack();
      if (running) seek = .55;
      else {
        pickup = discTrackRadii[active];
        paint();
      }
      renderTelemetry();
    }
    function applyInput() {
      if (!running || !pointerOver) return;
      const [left, top, width, height] = geometry.bounds;
      if (!width || !height) return;
      const x = clamp(2 * (pointX - left) / width - 1, -1, 1);
      const y = clamp(2 * (pointY - top) / height - 1, -1, 1);
      targetX = -y * 9;
      targetY = x * 9;
      targetReflection = x * 65 + y * 28;
    }
    function move(event) {
      if (!running || !pointer.matches || event.pointerType === 'touch') return;
      if (!pointerOver) geometry.setActive(true);
      pointerOver = true;
      pointX = event.clientX;
      pointY = event.clientY;
      frames.write(applyInput);
    }
    function leave() {
      pointerOver = false;
      targetX = targetY = targetReflection = 0;
      geometry.setActive(false);
    }
    const canFollowScroll = () => docked() && inBay && !destroyed && !suspended && !dialogOpen && !document.hidden &&
      !['is-game-fullscreen','is-game-focused','is-exhibition-menu-open'].some(mode=>root.classList.contains(mode));
    function updateScrollTrack() {
      if (canFollowScroll()) select(Math.round(scrollTracks.progress() * (cards.length - 1)));
    }
    function scroll() {
      if (canFollowScroll()) frames.write(updateScrollTrack);
      else frames.cancel(updateScrollTrack);
    }
    function measureTracks() {
      if (!docked() || destroyed) return;
      scrollTracks.measure(true);
      scroll();
    }
    function queueTrackMeasurement() {
      if (docked()) frames.read(measureTracks);
    }
    function chooseTrack(index) {
      if (docked()) {
        scrollTracks.measure(true);
        const position = scrollTracks.position(index);
        if (Number.isFinite(position)) window.scrollTo({top:position, behavior:'instant'});
      }
      select(index,true);
    }
    function allowed() {
      return Boolean(artwork) && !destroyed && !suspended && inSection && inBay && !document.hidden && !dialogOpen &&
        !reduced.matches && !root.classList.contains('motion-reduced') &&
        !root.classList.contains('modal-open') && !root.classList.contains('is-game-fullscreen') && !root.classList.contains('is-game-focused') &&
        !root.classList.contains('is-exhibition-menu-open');
    }
    function step(timestamp) {
      frame = 0;
      if (!allowed()) { sync(); return; }
      const dt = clock.step(timestamp);
      if (dt > 0) {
        angle = (angle + 36 * dt) % 360;
        const ease = window.museumMotion.blend(window.museumMotion.response.tilt, dt);
        const x = settle(tiltX, targetX, ease), y = settle(tiltY, targetY, ease);
        if (x !== tiltX) assembly.style.setProperty('--disc-tilt-x', x.toFixed(2) + 'deg');
        if (y !== tiltY) assembly.style.setProperty('--disc-tilt-y', y.toFixed(2) + 'deg');
        tiltX = x; tiltY = y;
        reflection = settle(reflection, targetReflection, ease);
        pickup += (discTrackRadii[active] - pickup) * ease;
        seek = Math.max(0, seek - dt);
      }
      paint();
      if (timestamp >= nextTelemetry) {
        renderTelemetry();
        nextTelemetry = timestamp + 120;
      }
      frame = frames.requestAnimationFrame(step);
    }
    function stop() {
      running = false;
      delete reader.dataset.discRunning;
      if (frame) frames.cancelAnimationFrame(frame);
      frame = 0;
      frames.cancel(applyInput);
      leave();
      seek = tiltX = tiltY = reflection = 0;
      pickup = discTrackRadii[active];
      assembly.style.removeProperty('--disc-tilt-x');
      assembly.style.removeProperty('--disc-tilt-y');
      paint();
      renderTelemetry();
    }
    function sync() {
      scroll();
      const run = allowed();
      if (run === running) return;
      if (!run) { stop(); return; }
      running = true;
      reader.dataset.discRunning = 'true';
      nextTelemetry = 0;
      clock.reset();
      frame = frames.requestAnimationFrame(step);
    }
    function dialog() { dialogOpen = hasDialog(); sync(); }
    function hide() { suspended = true; sync(); }
    function show() { suspended = false; dialog(); }
    function pointerChanged() { if (!pointer.matches) leave(); }
    function resizeArtwork() { resize(assembly.clientWidth); }
    const sizes = artwork && typeof ResizeObserver === 'function' ?
      new ResizeObserver(([entry]) => resize(entry.contentRect.width)) : null;
    sizes?.observe(assembly);
    const layoutSizes = scrollTracks && typeof ResizeObserver === 'function' ? new ResizeObserver(queueTrackMeasurement) : null;
    layoutSizes?.observe(dock);
    layoutSizes?.observe(section.querySelector('.disc-files'));
    layoutSizes?.observe(document.body);
    if (artwork && !sizes) resizeArtwork();
    geometry.setActive(false);
    const intersection = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target === section) inSection = entry.isIntersecting;
        if (entry.target === bay) inBay = entry.isIntersecting;
      }
      sync();
      if (inBay) queueTrackMeasurement();
    });
    intersection.observe(section);
    intersection.observe(bay);
    const listeners = [
      [bay, 'pointermove', move], [bay, 'pointerleave', leave], [bay, 'pointercancel', leave],
      [window, 'scroll', scroll], [window, 'blur', leave], [window, 'pagehide', hide], [window, 'pageshow', show],
      [window, 'lart-motion-change', sync], [window, 'lart-dialog-change', dialog], [window, 'lart-lang-change', renderTelemetry],
      [window, 'lart-arcade-change', sync], [window, 'lart-menu-change', sync],
      [document, 'visibilitychange', sync], [pointer, 'change', pointerChanged], [reduced, 'change', sync]
    ];
    if (scrollTracks) {
      listeners.push([window,'resize',queueTrackMeasurement],[window,'lart-entrance-complete',queueTrackMeasurement],
        [window,'lart-lang-change',queueTrackMeasurement]);
      if(window.visualViewport)listeners.push([window.visualViewport,'resize',queueTrackMeasurement]);
      window.ScrollTrigger?.addEventListener('refresh',queueTrackMeasurement);
    }
    if (artwork) listeners.push([window, 'resize', resizeArtwork], [window, 'lart-theme-change', paint]);
    for (const node of [...buttons, ...cards]) {
      const index = Number(node.dataset.discTrack ?? node.dataset.discCard);
      listeners.push([node, 'pointerenter', event => { if (!docked() && event.pointerType !== 'touch') select(index); }],
        [node, 'focusin', () => { if (!docked()) select(index); }],
        [node, 'click', () => buttons.includes(node) ? chooseTrack(index) : select(index,true)]);
    }
    for (const [target, type, listener] of listeners) target.addEventListener(type, listener, { passive: true });
    renderTrack();
    renderTelemetry();
    return { destroy() {
      destroyed = true;
      stop();
      artwork?.destroy();
      intersection.disconnect();
      sizes?.disconnect();
      layoutSizes?.disconnect();
      scrollTracks?.destroy();
      frames.cancel(measureTracks);frames.cancel(updateScrollTrack);
      window.ScrollTrigger?.removeEventListener('refresh',queueTrackMeasurement);
      geometry.destroy();
      for (const [target, type, listener] of listeners) target.removeEventListener(type, listener);
    } };
  }

  function createGalleryFocus(root, arcade){
    const cabinets=[...document.querySelectorAll(cabinetSelector)];
    if(!cabinets.length)return {release(){},destroy(){}};
    const paragraphs=[...document.querySelectorAll('main p')].filter(element=>!element.closest(cabinetSelector));
    const records=new Map(cabinets.map(element=>[element,{element,frame:element.closest('[data-playable-frame]'),visible:null}]));
    let active=null,dismissed=null,suspended=false,destroyed=false;
    paragraphs.forEach(element=>element.classList.add('gallery-editorial'));

    function setActive(next){
      if(next===active)return;
      active?.element.classList.remove('is-cabinet-focused');
      active?.frame?.classList.remove('is-frame-focused');
      active=next;
      root.classList.toggle('is-game-focused',Boolean(active));
      window.dispatchEvent(new Event('lart-arcade-change'));
      active?.element.classList.add('is-cabinet-focused');
      active?.frame?.classList.add('is-frame-focused');
    }
    function focusedCabinet(){return document.activeElement?.closest?.(cabinetSelector);}
    function release(){dismissed=focusedCabinet();setActive(null);}
    function isPlaying(element){
      if(element.id==='quiz-arcade-game')return ['question','feedback'].includes(element.dataset.phase)&&element.dataset.paused!=='true';
      return element.dataset.state==='playing';
    }
    function sync(){
      if(destroyed)return;
      const element=focusedCabinet(),record=records.get(element);
      if(!record||element===dismissed||suspended||document.hidden||root.classList.contains('modal-open')||!isPlaying(element)){setActive(null);return;}
      if(record.visible===null){
        const bounds=element.getBoundingClientRect();
        record.visible=bounds.height>0&&Math.min(bounds.bottom,window.innerHeight)-Math.max(bounds.top,0)>Math.min(bounds.height,window.innerHeight)*.1;
      }
      setActive(record.visible?record:null);
    }
    function engage(event){
      if(!event.target.closest?.(cabinetSelector))return;
      dismissed=null;suspended=false;
      queueMicrotask(sync);
    }
    function leave(event){if(active&&!active.element.contains(event.relatedTarget))setActive(null);}
    function blur(){suspended=true;release();}
    function visibility(){if(document.hidden)blur();}
    const intersection=new IntersectionObserver(entries=>{
      for(const entry of entries){
        const record=records.get(entry.target);
        record.visible=entry.isIntersecting&&entry.intersectionRatio>=.1;
        if(!record.visible&&active===record)release();
      }
      sync();
    },{threshold:[0,.1]});
    const mutations=new MutationObserver(()=>{arcade.sync();sync();});
    for(const element of cabinets){
      intersection.observe(element);
      mutations.observe(element,{attributes:true,attributeFilter:['data-state','data-phase','data-paused']});
    }
    const listeners=[
      [document,'focusin',engage],[document,'focusout',leave],[document,'pointerdown',engage],
      [window,'blur',()=>{if(!arcade.ignoresWindowBlur())blur();}],[window,'pagehide',blur],[document,'visibilitychange',visibility],
      [window,'lart-dialog-change',release]
    ];
    listeners.forEach(([target,type,listener])=>target.addEventListener(type,listener));
    return {release,destroy(){
      destroyed=true;setActive(null);intersection.disconnect();mutations.disconnect();
      paragraphs.forEach(element=>element.classList.remove('gallery-editorial'));
      listeners.forEach(([target,type,listener])=>target.removeEventListener(type,listener));
    }};
  }

  function createRoomTelemetry(root,main){
    const badge=document.querySelector('.room-badge'),tick=document.querySelector('.header-progress-tick');
    const track=document.querySelector('.header-progress-track');
    if(!badge||!tick||!track)return {destroy(){}};
    const number=badge.querySelector('[data-room-number]'),name=badge.querySelector('[data-room-name]');
    const frames=window.museumFrames;
    const rooms=[['entrance','00','Prologue'],['pioneers','01','Pioneers'],['auteurs','02','Auteurs'],['worlds','03','Worlds'],['renaissance','04','Renaissance'],['colophon','05','Colophon']]
      .map(([id,index,label])=>({element:document.getElementById(id),index,label,top:0})).filter(room=>room.element);
    let dirty=true,destroyed=false,current=null,animation=null,maximum=1,travel=0;
    function draw(){
      if(destroyed||document.hidden)return;
      const position=window.scrollY,progress=Math.max(0,Math.min(1,position/maximum));
      tick.style.transform='translate3d('+(progress*travel).toFixed(2)+'px,0,0)';
      let room=rooms[0];
      for(const candidate of rooms)if(candidate.top<=position+window.innerHeight*.5)room=candidate;
      if(!room||room===current)return;
      current=room;number.textContent=room.index;name.textContent=tr(room.label);
      badge.setAttribute('aria-label',tr('Current room: ')+tr(room.label));
      animation?.cancel();
      if(!root.classList.contains('motion-reduced'))animation=badge.animate?.([{opacity:.35,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],{duration:280,easing:'cubic-bezier(.16,1,.3,1)'});
    }
    function measure(){
      if(destroyed||document.hidden)return;
      maximum=Math.max(1,root.scrollHeight-window.innerHeight);
      travel=Math.max(0,track.clientWidth-tick.offsetWidth);
      for(const room of rooms)room.top=room.element.getBoundingClientRect().top+window.scrollY;
      dirty=false;frames.write(draw);
    }
    function queue(){if(destroyed||document.hidden)return;if(dirty)frames.read(measure);else frames.write(draw);}
    function invalidate(){dirty=true;queue();}
    function motion(){animation?.cancel();invalidate();}
    function language(){
      if(!current)return;
      name.textContent=tr(current.label);
      badge.setAttribute('aria-label',tr('Current room: ')+tr(current.label));
      invalidate();
    }
    function stop(){frames.cancel(measure);frames.cancel(draw);animation?.cancel();}
    function visibility(){if(document.hidden)stop();else invalidate();}
    const sizes=new ResizeObserver(invalidate);
    sizes.observe(main);sizes.observe(track);
    const listeners=[[window,'scroll',queue],[window,'resize',invalidate],[window,'pagehide',stop],[window,'pageshow',invalidate],[window,'lart-entrance-complete',invalidate],[window,'lart-motion-change',motion],[window,'lart-lang-change',language],[document,'visibilitychange',visibility]];
    listeners.forEach(([target,type,listener])=>target.addEventListener(type,listener,{passive:true}));
    window.ScrollTrigger?.addEventListener('refresh',invalidate);
    document.fonts.ready.then(invalidate);
    queue();
    return {destroy(){
      destroyed=true;stop();sizes.disconnect();
      window.ScrollTrigger?.removeEventListener('refresh',invalidate);
      listeners.forEach(([target,type,listener])=>target.removeEventListener(type,listener));
    }};
  }

  function createExhibitionMenu(root, toggle, closeLauncher) {
    const panel = document.querySelector('#exhibition-menu');
    const closeButton = panel?.querySelector('[data-exhibition-menu-close]');
    if (!toggle || !panel?.showModal || !closeButton) return { close() { return false; }, destroy() {} };
    const preference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const collapsed={clipPath:'ellipse(132% 0% at 50% 0%)'};
    const expanded={clipPath:'ellipse(132% 117% at 50% 0%)'};
    const canAnimate=()=>typeof panel.animate==='function'&&!document.hidden&&!preference?.matches&&!root.classList.contains('motion-reduced');
    let motion=null,finishMotion=null,timer=0,closing=false;

    function sync(open) {
      toggle.setAttribute('aria-expanded', String(open));
      root.classList.toggle('is-exhibition-menu-open', open);
      window.dispatchEvent(new Event('lart-menu-change'));
    }
    function stopMotion() {
      if(timer)clearTimeout(timer);
      timer=0;finishMotion=null;
      motion?.cancel();motion=null;
    }
    function animateMenu(from,to,duration,easing,complete) {
      const animation=panel.animate([from,to],{duration,easing,fill:'both'});
      motion=animation;
      const finish=()=>{if(motion===animation)complete();};
      finishMotion=finish;
      animation.finished.then(finish,()=>{});
      timer=setTimeout(finish,duration+200);
    }

    function open() {
      if (panel.open || toggle.closest('[inert]') || root.classList.contains('modal-open') ||
          root.classList.contains('is-game-fullscreen')) return;
      closeLauncher();
      panel.showModal();
      panel.scrollTop = 0;
      sync(true);
      if(canAnimate())animateMenu(collapsed,expanded,500,'cubic-bezier(.23, .72, .26, 1)',stopMotion);
    }

    function finishClose(callback) {
      panel.close();
      closing=false;panel.classList.remove('is-closing');
      stopMotion();
      sync(false);
      callback?.();
    }
    function close(callback) {
      if (!panel.open) return false;
      if (closing) return true;
      closeLauncher();
      if(!canAnimate())finishClose(callback);
      else {
        const clipPath=getComputedStyle(panel).clipPath;
        const from=clipPath==='none'?expanded:{clipPath};
        stopMotion();
        closing=true;panel.classList.add('is-closing');
        animateMenu(from,collapsed,390,'cubic-bezier(.55, .04, .74, .47)',()=>finishClose(callback));
      }
      return true;
    }

    function interrupt() {
      if(!panel.open)return;
      closeLauncher();
      finishClose();
    }
    const settle=()=>{if(!canAnimate())finishMotion?.();};
    const dismiss=()=>close(()=>toggle.focus({preventScroll:true}));

    function cancel(event) {
      event.preventDefault();
      if (!closeLauncher(true)) dismiss();
    }

    const listeners = [
      [toggle, 'click', open], [closeButton, 'click', dismiss], [panel, 'cancel', cancel],
      [window, 'pagehide', interrupt], [window, 'lart-dialog-change', interrupt], [window, 'lart-arcade-change', interrupt],
      [window,'lart-motion-change',settle], [document,'visibilitychange',settle]
    ];
    for (const [target, type, handler] of listeners) target.addEventListener(type, handler);
    return { close, destroy() {
      interrupt();
      for (const [target, type, handler] of listeners) target.removeEventListener(type, handler);
    } };
  }

  function createArcadeLauncher() {
    const menu = document.querySelector('[data-arcade-launcher-menu]');
    const buttons = [...document.querySelectorAll('[data-arcade-launcher-toggle]')];
    if (!menu || !buttons.length) return { close() { return false; }, destroy() {} };
    const home = menu.parentElement;
    let opener = null;

    function close(restoreFocus = false) {
      if (!opener) return false;
      const button = opener;
      opener = null;
      menu.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      if (restoreFocus) button.focus({ preventScroll: true });
      return true;
    }

    function toggle(event) {
      const button = event.currentTarget;
      if (button === opener) { close(); return; }
      close();
      const drawer = button.closest('.exhibition-menu');
      if (drawer) button.after(menu);
      else if (menu.parentElement !== home) home.append(menu);
      opener = button;
      menu.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      menu.querySelector('a[href]')?.focus({ preventScroll: !drawer });
    }

    function dismissOutside(event) {
      if (opener && !menu.contains(event.target) && !buttons.some(button => button.contains(event.target))) close();
    }

    function select(event) {
      if (!opener || !event.target.closest('a[href]')) return;
      close(true);
    }

    const dismiss = () => close();
    const listeners = [
      ...buttons.map(button => [button, 'click', toggle]),
      [menu, 'click', select],
      [document, 'pointerdown', dismissOutside, true],
      [document, 'focusin', dismissOutside],
      [window, 'resize', dismiss],
      [window, 'pagehide', dismiss],
      [window, 'lart-dialog-change', dismiss]
    ];
    for (const [target, type, listener, capture] of listeners) target.addEventListener(type, listener, capture);
    return { close, destroy() {
      close();
      if (menu.parentElement !== home) home.append(menu);
      for (const [target, type, listener, capture] of listeners) target.removeEventListener(type, listener, capture);
    } };
  }

  function createGalleryDock() {
    const dock = document.querySelector('[data-gallery-dots]');
    const gallery = window.lartGallery;
    if (!dock || !gallery) return { destroy() {} };
    const dots = [...dock.querySelectorAll('[data-gallery-dot]')];
    let current = dock.querySelector('[aria-current]');
    function sync() {
      const next = dots[gallery.index];
      if (!next || next === current) return;
      current?.removeAttribute('aria-current');
      current = next;
      current.setAttribute('aria-current', 'true');
    }
    function navigate(event) {
      const dot = event.target.closest('[data-gallery-dot]');
      if (dot && dock.contains(dot)) gallery.goTo(Number(dot.dataset.galleryDot));
    }
    dock.addEventListener('click', navigate);
    window.addEventListener('lart-gallery-change', sync);
    sync();
    return { destroy() {
      dock.removeEventListener('click', navigate);
      window.removeEventListener('lart-gallery-change', sync);
    } };
  }

  function createLanguage(root) {
    const french=window.lartHistory?.i18n?.fr;
    const buttons=[...document.querySelectorAll('[data-lang-toggle]')];
    if(!french||!buttons.length)return {destroy(){}};
    const skip=cabinetSelector+',script,style,noscript,pre,.sound-toggle,.room-badge,.loader-log,.ascii-telemetry,'+
      '.chronicle-year,.chronicle-kicker,.chronicle-copy,.chronicle-studios,.chronicle-context,.chronicle-addition,.chronicle-graph-label,.chronicle-instruction,.chronicle-live,#chart-title,#chronicle-story-title,'+
      '.signature-number,.signature-copy,.signature-principle p,.signature-work,.signature-form-name,.signature-instruction,.signature-live,.signature-morph,#signature-story-title,[data-static-headline],'+
      '.dialog-catalog,.dialog-deck,.dialog-copy,.dialog-details,.dialog-credit,#artifact-title,#image-credit-list';
    const split='main h2,main h3,main h4,main .quote-text,main .ledger-title,.sources-dialog h2,.sources-dialog h3';
    const rich=new Map();
    for(const [selector,html] of Object.entries(french.rich||{})){
      for(const element of document.querySelectorAll(selector))rich.set(element,html);
    }
    const prepared=[...new Set([...document.querySelectorAll(split+',main p.reveal'),...rich.keys()])]
      .filter(element=>!element.closest(skip));
    const blocks=new Set(prepared);
    const words=french.text||{};
    function translated(value, dictionary=words) {
      const key=value.trim().replace(/\s+/g,' ');
      return Object.hasOwn(dictionary,key)?value.replace(/\S(?:[\s\S]*\S)?/,()=>dictionary[key]):value;
    }
    function scan(element,visit,exclude) {
      for(const node of element.childNodes){
        if(node.nodeType===3)visit(node);
        else if(node.nodeType===1&&!exclude?.(node))scan(node,visit,exclude);
      }
    }
    const restoreLayout=window.lartLanguageLayout?.();
    const contents=prepared.map(element=>{
      const original=element.innerHTML;
      let localized=rich.get(element);
      if(localized===undefined){
        const copy=element.cloneNode(true);
        scan(copy,node=>{node.nodeValue=translated(node.nodeValue);});
        localized=copy.innerHTML;
      }
      return {element,original,localized,heading:element.matches(split)};
    }).filter(({original,localized})=>original!==localized);
    const nodes=[];
    scan(root,node=>{
      const original=node.nodeValue,localized=translated(original);
      if(original!==localized)nodes.push({node,original,localized});
    },element=>blocks.has(element)||element.matches(skip));
    const attributes=[];
    for(const element of document.querySelectorAll('[aria-label],[title],[alt],meta[name="description"]')){
      if(element.closest(skip))continue;
      for(const name of ['aria-label','title','alt','content']){
        const original=element.getAttribute(name);
        if(original===null)continue;
        const localized=translated(original);
        if(original!==localized)attributes.push({element,name,original,localized});
      }
    }
    const cabinetWords=window.lartHistory?.i18n?.en?.games||{};
    const cabinets=[...document.querySelectorAll(cabinetSelector)];
    const cabinetNodes=[],cabinetLabels=[];
    for(const cabinet of cabinets){
      scan(cabinet,node=>{
        const original=node.nodeValue,localized=translated(original,cabinetWords);
        if(original!==localized)cabinetNodes.push({node,original,localized});
      },element=>element.matches('[lang],[data-game-sound-toggle],[data-game-fullscreen-toggle]'));
      for(const element of [cabinet,...cabinet.querySelectorAll('[aria-label]')]){
        if(element.matches('[data-game-sound-toggle]'))continue;
        const original=element.getAttribute('aria-label');
        if(original===null)continue;
        const localized=translated(original,cabinetWords);
        if(original!==localized)cabinetLabels.push({element,original,localized});
      }
    }
    function syncCabinetCopy(){
      const field=lang==='en'?'localized':'original';
      for(const cabinet of cabinets)cabinet.lang=lang;
      for(const binding of cabinetNodes)if(binding.node.isConnected)binding.node.nodeValue=binding[field];
      for(const binding of cabinetLabels)binding.element.setAttribute('aria-label',binding[field]);
    }
    const storageKey='lart-lang';
    let lang='en',saved;
    try{saved=window.localStorage.getItem(storageKey);}catch{}
    const options=buttons.map(button=>[button,[...button.querySelectorAll('[data-lang-code]')]]);
    function render(next,finish){
      const field=next==='fr'?'localized':'original';
      lang=next;
      root.lang=root.dataset.lang=next;
      for(const binding of nodes)binding.node.nodeValue=binding[field];
      for(const binding of contents){
        const {element,heading}=binding;
        if(heading&&window.lartHeadlines)window.lartHeadlines.setContent(element,binding[field],{animate:false});
        else element.innerHTML=binding[field];
      }
      for(const binding of attributes)binding.element.setAttribute(binding.name,binding[field]);
      syncCabinetCopy();
      syncButtons();
      finish?.();
      window.dispatchEvent(new CustomEvent('lart-lang-change',{detail:{lang}}));
    }
    function syncButtons(){
      for(const [button,segments] of options){
        button.setAttribute('aria-pressed',String(lang==='fr'));
        button.setAttribute('aria-label',lang==='fr'?'Afficher le site en anglais':'Passer le site en français');
        for(const option of segments)option.classList.toggle('is-active',option.dataset.langCode===lang);
      }
    }
    function toggle(){
      const next=lang==='en'?'fr':'en';
      try{window.localStorage.setItem(storageKey,next);}catch{}
      render(next,window.lartLanguageLayout?.());
    }
    if(saved==='fr')render('fr',restoreLayout);
    else {root.lang=root.dataset.lang='en';syncCabinetCopy();syncButtons();restoreLayout?.();}
    for(const button of buttons)button.addEventListener('click',toggle);
    return {destroy(){for(const button of buttons)button.removeEventListener('click',toggle);}};
  }

  function createTeamSigning(team, root) {
    const frames = window.museumFrames;
    const ledger = team?.querySelector('.footer-team-ledger');
    const grid = ledger?.querySelector('.footer-team-grid');
    if (!grid || !frames || !window.createFrameClock) return null;

    const signatures = [...grid.querySelectorAll('.footer-team-member')].map(row => ({
      row,
      paths: [...row.querySelectorAll('.team-signature > path')]
    }));
    if (!signatures.length || signatures.some(({ paths }) => !paths.length ||
        paths.some(path => typeof path.getTotalLength !== 'function'))) return null;

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => preference.matches || root.classList.contains('motion-reduced');
    const clamp = value => Math.max(0, Math.min(1, value));
    const clock = window.createFrameClock();
    const signingSeconds = 3.8;
    const viewport = window.visualViewport;
    let dirty = true, destroyed = false, ledgerTop = 0, ledgerHeight = 0;
    let written = 0, inkAtFullVisibility = 0, signingFrame = 0, strokes;
    let visible=false;
    const allowed=()=>!destroyed&&visible&&!document.hidden&&!reduced()&&
      !['modal-open','is-game-fullscreen','is-game-focused'].some(mode=>root.classList.contains(mode));

    function measure() {
      const bounds = ledger.getBoundingClientRect();
      ledgerTop = window.scrollY + bounds.top;
      ledgerHeight = bounds.height;

      strokes ??= signatures.map(({ paths }) => {
        const lengths = paths.map(path => Math.max(12, path.getTotalLength()));
        const total = lengths.reduce((sum, length) => sum + length, 0);
        let position = 0;
        return paths.map((path, index) => {
          const start = position / total;
          position += lengths[index];
          return { path, start, span: position / total - start, progress: 0 };
        });
      });
      dirty = false;
      frames.write(draw);
    }

    function nextSigningFrame() {
      signingFrame = 0;
      if (dirty) queue();
      else draw();
    }

    function pauseSigning() {
      if (signingFrame) frames.cancelAnimationFrame(signingFrame);
      signingFrame = 0;
      clock.reset();
    }

    function draw() {
      if (!allowed()) return;
      const viewportHeight = viewport?.height ?? window.innerHeight;
      if (ledgerHeight > viewportHeight + 1) {
        pauseSigning();
        team.classList.remove('has-scroll-signatures');
        return;
      }
      const viewTop = window.scrollY + (viewport?.offsetTop ?? 0);
      const viewBottom = viewTop + viewportHeight;
      const clipped = Math.max(viewTop - ledgerTop, ledgerTop + ledgerHeight - viewBottom);
      if (clipped <= 1) {
        if (written < 1 && !document.body.classList.contains('loading')) {
          written = clamp(written + clock.step(performance.now()) / signingSeconds);
          if (written < 1 && !signingFrame) signingFrame = frames.requestAnimationFrame(nextSigningFrame);
        } else pauseSigning();
        inkAtFullVisibility = written;
      } else {
        pauseSigning();
        const rewind = (clipped - 1) / Math.max(1, ledgerHeight - 1);
        written = Math.min(written, clamp(inkAtFullVisibility - rewind));
      }

      signatures.forEach((signature, index) => {
        const rowProgress = clamp(written * signatures.length - index);
        if (signature.progress === rowProgress) return;
        signature.progress = rowProgress;
        signature.row.classList.toggle('is-signing', rowProgress > 0 && rowProgress < 1);

        for (const stroke of strokes[index]) {
          const ink = rowProgress === 1 ? 1 : clamp((rowProgress - stroke.start) / stroke.span);
          if (ink === stroke.progress) continue;
          if ((ink > 0) !== (stroke.progress > 0)) stroke.path.classList.toggle('is-inked', ink > 0);
          stroke.path.style.setProperty('--team-ink-offset', String(1 - ink));
          stroke.progress = ink;
        }
      });
      if (!team.classList.contains('has-scroll-signatures')) team.classList.add('has-scroll-signatures');
    }

    function queue() {
      if (!allowed()) return;
      if (dirty) frames.read(measure);
      else frames.write(draw);
    }
    function invalidate() {
      dirty = true;
      queue();
    }
    function stop() {
      pauseSigning();
      frames.cancel(measure);
      frames.cancel(draw);
    }
    function syncMotion() {
      if (reduced()) {
        stop();
        team.classList.remove('has-scroll-signatures');
      } else invalidate();
    }
    function visibility() {
      if (!allowed()) stop();
      else invalidate();
    }
    const intersection=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if(!visible)written=inkAtFullVisibility=0;
      visibility();
    });
    intersection.observe(ledger);

    const sizeObserver = window.ResizeObserver ? new ResizeObserver(invalidate) : null;
    sizeObserver?.observe(document.body);
    sizeObserver?.observe(ledger);
    const listeners = [
      [window, 'scroll', queue], [window, 'resize', invalidate],
      [viewport, 'scroll', queue], [viewport, 'resize', queue],
      [window, 'lart-entrance-complete', invalidate], [window, 'lart-lang-change', invalidate],
      [window, 'lart-motion-change', syncMotion], [preference, 'change', syncMotion],
      [window, 'lart-dialog-change', visibility], [window, 'lart-arcade-change', visibility],
      [window, 'pagehide', stop], [window, 'pageshow', invalidate],
      [document, 'visibilitychange', visibility]
    ];
    for (const [target, event, listener] of listeners) target?.addEventListener(event, listener, { passive: true });
    window.ScrollTrigger?.addEventListener('refresh', invalidate);
    document.fonts?.ready.then(invalidate);
    queue();

    return { destroy() {
      destroyed = true;
      stop();
      sizeObserver?.disconnect();intersection.disconnect();
      for (const [target, event, listener] of listeners) target?.removeEventListener(event, listener);
      window.ScrollTrigger?.removeEventListener('refresh', invalidate);
      team.classList.remove('has-scroll-signatures');
      for (const { row, paths } of signatures) {
        row.classList.remove('is-signing');
        for (const path of paths) {
          path.classList.remove('is-inked');
          path.style.removeProperty('--team-ink-offset');
        }
      }
    } };
  }

  window.createExhibitionUI = () => {
    const root=document.documentElement;
    const intro=document.querySelector('.preloader');
    const skipLink=document.querySelector('.skip-link');
    const main=document.querySelector('main');
    const menuToggle=document.querySelector('[data-exhibition-menu-toggle]');
    const backgrounds=[main,document.querySelector('.site-header')].filter(Boolean);
    const priorInert=backgrounds.map(element=>Boolean(element.inert));
    const launcher=createArcadeLauncher(),menu=createExhibitionMenu(root,menuToggle,launcher.close),galleryDock=createGalleryDock();
    const arcade=createArcadeFullscreen(root,launcher.close);
    const galleryFocus=createGalleryFocus(root,arcade),telemetry=createRoomTelemetry(root,main),heroTelemetry=createHeroTelemetry(root);
    const cdRomDrive=createCdRomDrive(root),language=createLanguage(root);
    const team=document.querySelector('.footer-team'),signing=createTeamSigning(team,root);
    const eye=window.createTeamEye?.(team,root);
    const teamObserver=team&&window.IntersectionObserver?new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting)return;
      team.classList.add('is-in-view');
      teamObserver.disconnect();
    },{threshold:.12}):null;
    teamObserver?.observe(team);
    let locked=Boolean(intro?.isConnected&&document.body.classList.contains('loading'));
    if(locked)for(const element of backgrounds)element.inert=true;

    function releaseBackground(){
      if(!locked)return;
      for(let i=0;i<backgrounds.length;i++)backgrounds[i].inert=priorInert[i];
      locked=false;
    }
    function skipOpening(){
      if(!intro?.isConnected)return;
      if(typeof window.lartRevealEntrance==='function')window.lartRevealEntrance();
      else{
        root.classList.remove('entrance-pending');root.classList.add('ready');
        document.body.classList.remove('loading');intro.remove();
      }
      releaseBackground();main?.focus({preventScroll:true});
    }
    function keydown(event){
      if(event.key!=='Escape')return;
      if(launcher.close(true)){event.preventDefault();event.stopPropagation();return;}
      galleryFocus.release();
      if(arcade.exit({focus:true})){event.preventDefault();return;}
      if(intro?.isConnected){event.preventDefault();skipOpening();}
    }
    skipLink?.addEventListener('click',skipOpening,true);
    document.addEventListener('keydown',keydown,true);
    addEventListener('lart-entrance-reveal',releaseBackground);
    addEventListener('lart-entrance-complete',releaseBackground);
    return {arcade,menu,destroy(){
      menu.destroy();language.destroy();launcher.destroy();galleryDock.destroy();cdRomDrive.destroy();arcade.destroy();galleryFocus.destroy();telemetry.destroy();heroTelemetry.destroy();
      eye?.destroy();signing?.destroy();teamObserver?.disconnect();team?.classList.remove('is-in-view');
      releaseBackground();
      skipLink?.removeEventListener('click',skipOpening,true);
      document.removeEventListener('keydown',keydown,true);
      removeEventListener('lart-entrance-reveal',releaseBackground);
      removeEventListener('lart-entrance-complete',releaseBackground);
    }};
  };
  window.lartExhibitionUI=window.createExhibitionUI();
})();
