(() => {
  'use strict';
  const tr = value => window.lartHistory?.gameText?.(value) ?? value;
  const { step, eras, PHYSICS_CONFIG, createWorld, createRenderer } = window.FrenchTouchRunner;
  const storageKey = 'lart-french-touch-runner-best';
  const movementNames = {running:'Course',jumping:'Saut',gliding:'Plané',diving:'Plongeon',sliding:'Glissade',
    'wall-slide':'Glissade murale','wall-kick':'Saut mural',swinging:'Balancement'};
  function createScoreStore(storage = null) {
    const access = () => storage || window.localStorage;
    const valid = value => Number.isSafeInteger(value) && value >= 0 && value <= 10000000;
    let best = 0, saved = 0;
    try {
      const value = Number(access().getItem(storageKey));
      if (valid(value)) best = saved = value;
    } catch {}
    return {
      get value() { return best; },
      record(value) { if (valid(value)) best = Math.max(best, value); return best; },
      save() {
        if (best <= saved) return;
        try { access().setItem(storageKey, String(best)); saved = best; } catch {}
      }
    };
  }
  function createGame(root) {
    const frames=window.museumFrames;
    const queueFrame=()=>frames?frames.requestAnimationFrame(tick):window.requestAnimationFrame(tick);
    const cancelFrame=id=>frames?frames.cancelAnimationFrame(id):window.cancelAnimationFrame(id);
    const find = selector => root.querySelector(selector);
    const canvas = find('.ftr-canvas'), overlay = find('.ftr-overlay');
    const heading = find('[data-ftr-heading]'), description = find('[data-ftr-description]');
    const startButton = find('[data-ftr-start]'), pauseButton = find('[data-ftr-pause]'), jumpButton = find('[data-ftr-jump]');
    const diveButton = find('[data-ftr-dive]');
    const status = find('[data-ftr-status]');
    const renderer = createRenderer(canvas);
    if (!renderer) {
      const unavailable = () => {
        heading.textContent = tr('Canvas indisponible');
        description.textContent = tr('Ce navigateur ne permet pas de lancer le jeu. L’exposition reste accessible.');
      };
      unavailable();
      window.addEventListener('lart-lang-change', unavailable);
      startButton.disabled = true;
      return { destroy() { window.removeEventListener('lart-lang-change', unavailable); } };
    }
    const store = createScoreStore();
    const scoreLabel = find('[data-ftr-score]'), bestLabel = find('[data-ftr-best]'), distanceLabel = find('[data-ftr-distance]');
    const eraLabel = find('[data-ftr-era]'), movementLabel = find('[data-ftr-movement]');
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => document.documentElement.classList.contains('motion-reduced') || (media.matches && !document.documentElement.classList.contains('motion-full'));
    const world = createWorld({ reducedMotion: reduced(), onEvent: onWorldEvent });
    const state = world.state;
    const cleanups = [], cache = new Map(), keys = new Set();
    const jumpCodes = ['Space', 'ArrowUp', 'KeyW', 'KeyZ'];
    const diveCodes = new Set(['ArrowDown','KeyS']);
    const capturedCodes = new Set([...jumpCodes, ...diveCodes, 'ArrowLeft', 'ArrowRight']);
    const input = {jump:false,jumpPressed:false,jumpReleased:false,divePressed:false};
    let running = false, visible = false, destroyed = false;
    let frameId = 0, previous = -1, accumulator = 0;
    let pointerHeld = false, touchHeld = false;
    let pointerId = null, touchId = null;
    let bestAtStart = store.value;
    const sound = effect => window.LartSound?.play(effect);
    let notice = () => tr('Les toits vous attendent. Choisissez Jouer pour commencer.');
    function announce(value) {
      notice = typeof value === 'function' ? value : () => tr(value);
      status.textContent = notice();
    }

    function listen(element, type, callback, options) {
      element.addEventListener(type, callback, options);
      cleanups.push(() => element.removeEventListener(type, callback, options));
    }
    function setText(element, value) {
      if (cache.get(element) === value) return;
      cache.set(element, value);
      const text = element.firstChild;
      if (text?.nodeType === 3 && !text.nextSibling) text.nodeValue = value;
      else element.textContent = value;
    }
    function syncHud() {
      store.record(state.score);
      setText(scoreLabel, String(state.score).padStart(4, '0'));
      setText(bestLabel, String(store.value).padStart(4, '0'));
      setText(distanceLabel, `${Math.floor(state.distance / 10)} m`);
      setText(eraLabel, `${tr(eras[state.era].year)} · ${tr(eras[state.era].name)}`);
      setText(movementLabel, tr(movementNames[state.player.movement]));
      if (root.dataset.era !== String(state.era)) root.dataset.era = String(state.era);
    }
    function clearInput() {
      keys.clear(); pointerHeld = touchHeld = input.jump = input.jumpPressed = input.jumpReleased = input.divePressed = false;
      world.releaseInput();
      if (pointerId !== null && canvas.hasPointerCapture?.(pointerId)) canvas.releasePointerCapture(pointerId);
      if (touchId !== null && jumpButton.hasPointerCapture?.(touchId)) jumpButton.releasePointerCapture(touchId);
      pointerId = touchId = null;
      jumpButton.setAttribute('aria-pressed', 'false');
    }
    function stopFrames() {
      if (frameId) cancelFrame(frameId);
      frameId = 0; previous = -1; accumulator = 0;
    }
    function showOverlay(mode) {
      overlay.hidden = false; root.dataset.state = mode;
      renderOverlay(mode);
    }

    function renderOverlay(mode) {
      if (mode === 'over') {
        heading.textContent = tr(state.score > bestAtStart ? 'Un nouvel horizon. Un nouveau record.' : 'L’odyssée continue.');
        description.textContent = `${tr(state.cause)} ${tr('Score :')} ${state.score} points · ${tr('Meilleur Score :')} ${store.value}. ${tr('Un autre toit vous attend.')}`;
        startButton.textContent = tr('Rejouer');
      } else if (mode === 'paused') {
        heading.textContent = tr('Une pause au-dessus de Paris.');
        description.textContent = tr('Votre course attend. Les touches sont libérées ; choisissez Reprendre pour retrouver les toits.');
        startButton.textContent = tr('Reprendre');
      } else {
        heading.textContent = tr('D’un rêve à l’autre.');
        description.textContent = tr('Courez sur les toits, récoltez les Lums et laissez un souffle d’imagination prolonger chaque saut.');
        startButton.textContent = tr('Cliquer pour Jouer');
      }
    }
    function canRun() { return running && !destroyed && visible && !document.hidden && document.activeElement === canvas; }
    function pause({ release = false } = {}) {
      if (destroyed) return;
      const wasRunning = running;
      running = false; stopFrames(); clearInput();
      store.record(state.score); store.save();
      if (state.phase !== 'over' && (wasRunning || root.dataset.state === 'paused')) showOverlay('paused');
      if (release && document.activeElement === canvas) canvas.blur();
      syncHud(); renderer.draw(state);
      if (wasRunning) announce('Pause. Le focus est libéré. Reprenez la course quand vous le souhaitez.');
    }
    function tick(timestamp) {
      frameId = 0;
      if (!canRun()) { pause({ release: true }); return; }
      accumulator += previous < 0 ? 0 : Math.max(0, Math.min(PHYSICS_CONFIG.timing.maxDelta, (timestamp - previous) * .001));
      previous = timestamp;
      while (accumulator + 1e-10 >= step && running) {
        accumulator = Math.max(0,accumulator-step);world.update(step,input);
        input.jumpPressed = input.jumpReleased = input.divePressed = false;
      }
      syncHud(); renderer.draw(state, Math.max(0, Math.min(1, accumulator / step)));
      if (canRun()) frameId = queueFrame();
    }
    function start() {
      if (destroyed || running || document.hidden) return;
      const bounds = canvas.getBoundingClientRect();
      const w = Math.max(0, Math.min(bounds.right, window.innerWidth) - Math.max(0, bounds.left));
      const h = Math.max(0, Math.min(bounds.bottom, window.innerHeight) - Math.max(0, bounds.top));
      visible = bounds.width > 0 && bounds.height > 0 && w * h / (bounds.width * bounds.height) >= .15;
      if (!visible) return;
      if (root.dataset.fullscreen !== 'true') canvas.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      if (state.phase === 'over') { world.restart(); bestAtStart = store.value; }
      clearInput(); stopFrames();
      overlay.hidden = true; root.dataset.state = 'playing';
      canvas.focus({ preventScroll: true });
      if (document.activeElement !== canvas) { showOverlay('paused'); return; }
      running = true; frameId = queueFrame();
      syncHud();
      announce('Espace : sauter, planer ou saisir un anneau. Bas ou S : plonger. Échap : pause.');
      sound('click');
    }
    function restart() {
      if (destroyed) return;
      running = false; stopFrames(); clearInput();
      store.record(state.score); store.save(); bestAtStart = store.value;
      world.restart(); showOverlay('idle');
      if (document.activeElement === canvas) canvas.blur();
      syncHud(); renderer.draw(state);
      announce('Nouvelle odyssée. Votre meilleur score est conservé.');
    }
    function onWorldEvent(type) {
      if (type === 'jump' || type === 'bounce' || type === 'wall-kick' || type === 'swing-release') sound('jump');
      else if (type === 'lum' || type === 'hook' || type === 'break') sound('chime');
      else if (type === 'slam') sound('click');
      else if (type === 'artifact') { sound('chime'); announce('Artefact français retrouvé ! +50 points.'); }
      else if (type === 'era') { sound('win'); announce(() => `${tr(eras[state.era].year)}${tr(' :')} ${tr(eras[state.era].name)}. ${tr('Un nouvel horizon s’ouvre.')}`); }
      else if (type === 'over') {
        running = false; stopFrames(); clearInput();
        store.record(state.score); store.save(); syncHud(); showOverlay('over');
        canvas.blur(); startButton.focus({ preventScroll: true });
        announce(() => `${tr('Fin de course.')} ${state.score} points. ${tr('Meilleur Score :')} ${store.value}. ${tr('Choisissez Rejouer pour repartir.')}`);
        sound('fail');
      }
    }
    function updateJumpInput() {
      const held = pointerHeld || touchHeld || jumpCodes.some(code=>keys.has(code));
      if (held === input.jump) return;
      input.jump = held;
      if (held) input.jumpPressed = true;
      else input.jumpReleased = true;
    }
    function onKeydown(event) {
      if (!canRun() || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.code === 'Escape' || event.key === 'Escape') {
        event.preventDefault(); pause({ release: true }); pauseButton.focus({ preventScroll: true }); return;
      }
      if (!capturedCodes.has(event.code)) return;
      event.preventDefault();
      if (diveCodes.has(event.code) && !event.repeat && !keys.has(event.code)) input.divePressed = true;
      keys.add(event.code);
      if (jumpCodes.includes(event.code)) updateJumpInput();
    }
    function onKeyup(event) {
      if (!canRun() || !capturedCodes.has(event.code)) return;
      event.preventDefault(); keys.delete(event.code);
      if (jumpCodes.includes(event.code)) updateJumpInput();
    }
    const intersection = new window.IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      visible = entry.isIntersecting && entry.intersectionRatio >= .15;
      if (!visible && running) pause({ release: true });
    }, { threshold: [0, .15] });
    intersection.observe(canvas);
    const resize = new window.ResizeObserver(() => { renderer.resize(); if (!running) renderer.draw(state); });
    resize.observe(canvas);
    listen(startButton, 'click', start);
    listen(pauseButton, 'click', () => pause({ release: true }));
    listen(find('[data-ftr-restart]'), 'click', restart);
    listen(canvas, 'keydown', onKeydown);
    listen(canvas, 'keyup', onKeyup);
    listen(canvas, 'blur', () => { if (running) pause(); });
    listen(canvas, 'pointerdown', event => {
      if (!canRun() || event.button !== 0 || pointerHeld) return;
      event.preventDefault(); pointerHeld = true; pointerId = event.pointerId;
      canvas.setPointerCapture(pointerId);updateJumpInput();
    });
    const releasePointer = event => {
      if (event.pointerId !== undefined && event.pointerId !== pointerId) return;
      pointerHeld = false; pointerId = null;updateJumpInput();
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(canvas, type, releasePointer);
    listen(jumpButton, 'pointerdown', event => {
      if (!canRun() || event.button !== 0 || touchHeld) return;
      event.preventDefault(); touchHeld = true; touchId = event.pointerId;
      jumpButton.setAttribute('aria-pressed', 'true'); jumpButton.setPointerCapture(touchId);updateJumpInput();
    });
    const releaseTouch = event => {
      if (event.pointerId !== undefined && event.pointerId !== touchId) return;
      touchHeld = false; touchId = null; jumpButton.setAttribute('aria-pressed', 'false');updateJumpInput();
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(jumpButton, type, releaseTouch);
    if (diveButton) listen(diveButton,'pointerdown',event=>{
      if (!canRun() || event.button!==0) return;
      event.preventDefault();input.divePressed=true;
    });
    listen(document, 'visibilitychange', () => { if (document.hidden && running) pause({ release: true }); });
    listen(window, 'blur', () => { if (running && !window.lartExhibitionUI?.arcade?.ignoresWindowBlur(root)) pause({ release: true }); });
    const motionChanged = () => { world.setReducedMotion(reduced()); if (!running) renderer.draw(state); };
    listen(window, 'lart-lang-change', () => {
      syncHud();
      if (root.dataset.state !== 'playing') renderOverlay(root.dataset.state);
      status.textContent = notice();
      renderer.setLanguage?.();
      if (!running) renderer.draw(state);
    });
    listen(window, 'lart-motion-change', motionChanged);
    listen(window, 'lart-dialog-change', () => { if(running)pause({release:true}); });
    listen(media, 'change', motionChanged);
    listen(window, 'pagehide', event => { if (event.persisted) pause({ release: true }); else destroy(); });
    function destroy() {
      if (destroyed) return;
      running = false; stopFrames(); clearInput();
      store.record(state.score); store.save(); destroyed = true;
      intersection.disconnect(); resize.disconnect(); cleanups.forEach(cleanup => cleanup());
      if (document.activeElement === canvas) canvas.blur();
    }
    renderOverlay('idle');
    status.textContent = notice();
    syncHud(); renderer.draw(state); window.LartSound?.sync();
    return { start, pause, restart, destroy, get state() { return state; }, get running() { return running; }, get paints() { return renderer.paints; }, get highScore() { return store.value; } };
  }
  window.FrenchTouchRunner.createGame = createGame;
  window.FrenchTouchRunner.createScoreStore = createScoreStore;
  const root = document.querySelector('#french-touch-runner-game');
  if (root) window.FrenchTouchRunner.game = createGame(root);
})();
