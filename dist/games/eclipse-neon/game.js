(() => {
  'use strict';
  const tr = value => window.lartHistory?.gameText?.(value) ?? value;
  const { width, height, step, waves, maxIntegrity, createWorld, createRenderer, createConfetti } = window.EclipseNeon;
  const directions = {
    ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', KeyZ: 'up',
    ArrowDown: 'down', KeyS: 'down'
  };
  const fallbackCodes = { a: 'KeyA', q: 'KeyQ', d: 'KeyD', w: 'KeyW', z: 'KeyZ', s: 'KeyS',
    ' ': 'Space', Shift: 'ShiftLeft' };
  const effects = {
    dash: 'jump', parry: 'chime', drone: 'chime', slash: 'click',
    hit: 'fail', defeat: 'fail', 'wave-clear': 'win', victory: 'win'
  };
  const digits = n => String(n).padStart(2, '0');
  const time = seconds => digits(Math.floor(seconds / 60)) + ':' + digits(Math.floor(seconds % 60));

  function createGame(root) {
    const frames=window.museumFrames;
    const queueFrame=()=>frames?frames.requestAnimationFrame(tick, measureInput):window.requestAnimationFrame(time=>{measureInput();tick(time);});
    const cancelFrame=id=>frames?frames.cancelAnimationFrame(id):window.cancelAnimationFrame(id);
    const find = selector => root.querySelector(selector);
    const canvas = find('.qa-canvas'), overlay = find('.qa-overlay');
    const hud = find('.qa-hud');
    const startButton = find('[data-qa-start]'), pauseButton = find('[data-qa-pause]');
    const restartButton = find('[data-qa-restart]'), dashButton = find('[data-qa-dash]');
    const heading = find('[data-qa-heading]'), description = find('[data-qa-description]');
    const kicker = find('[data-qa-kicker]'), translation = find('[data-qa-rank-en]');
    const waveLabel = find('[data-qa-wave]'), coreLabel = find('[data-qa-core]');
    const integrityLabel = find('[data-qa-integrity]');
    const scoreLabel = find('[data-qa-score]'), comboLabel = find('[data-qa-combo]');
    const hitsLabel = find('[data-qa-hits]'), hint = find('[data-qa-hint]'), status = find('[data-qa-status]');
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => document.documentElement.classList.contains('motion-reduced') ||
      (media.matches && !document.documentElement.classList.contains('motion-full'));
    const world = createWorld({ onEvent: worldEvent, reducedMotion: reduced() }), state = world.state;
    const renderer = createRenderer(canvas);
    if (!renderer) {
      const unavailable = () => {
        heading.textContent = tr('Canvas indisponible');
        description.textContent = tr('Votre navigateur ne permet pas de lancer l’arène.');
      };
      unavailable();
      window.addEventListener('lart-lang-change', unavailable);
      startButton.disabled = true;
      return { start() {}, pause() {}, restart() {}, destroy() { window.removeEventListener('lart-lang-change', unavailable); }, running: false, state, paints: 0 };
    }
    const confetti = createConfetti(find('.qa-confetti'), reduced);
    const cleanups = [], held = new Set();
    const input = { moveX: 0, moveY: 0, targetX: null, targetY: null, dash: false };
    const viewport = document.querySelector('.site-header');
    let running = false, destroyed = false, visible = false;
    let frameId = null, previous = null, accumulator = 0;
    let bounds = canvas.getBoundingClientRect(), boundsDirty = false, sizeDirty = false;
    let pointerX = 0, pointerY = 0, pointerActive = false, dragId = null, dashPending = false;
    let lastWave = -1, lastHp = -1, lastIntegrity = -1, lastScore = -1, lastCombo = -1, lastHits = -1, lastReady = null;

    let notice = () => tr('Choisissez Jouer pour entrer dans l’arène.');
    function announce(value) {
      notice = typeof value === 'function' ? value : () => tr(value);
      status.textContent = notice();
    }

    function listen(element, type, handler, options) {
      element.addEventListener(type, handler, options);
      cleanups.push(() => element.removeEventListener(type, handler, options));
    }

    function syncHud() {
      if (lastWave !== state.wave) {
        lastWave = state.wave;
        const wave = waves[lastWave];
        root.dataset.wave = String(lastWave + 1);
        waveLabel.textContent = tr('Vague') + ' ' + (lastWave + 1) + '/' + waves.length + ' · ' + tr(wave.name);
        hint.textContent = tr(wave.hint);
      }
      const hp = Math.ceil(state.boss.hp / state.boss.maxHp * 100);
      if (lastHp !== hp) { lastHp = hp; coreLabel.textContent = hp + '%'; }
      const integrity = state.player.integrity;
      if (lastIntegrity !== integrity) {
        lastIntegrity = integrity;
        integrityLabel.textContent = integrity + '/' + maxIntegrity;
        integrityLabel.dataset.low = String(integrity <= 2);
      }
      if (lastScore !== state.score) { lastScore = state.score; scoreLabel.textContent = String(lastScore).padStart(4, '0'); }
      if (lastCombo !== state.multiplier) { lastCombo = state.multiplier; comboLabel.textContent = '×' + lastCombo; }
      if (lastHits !== state.hits) { lastHits = state.hits; hitsLabel.textContent = digits(lastHits); }
      const ready = running && state.phase === 'play' && !state.player.cooldown && !state.player.dashRemaining;
      if (ready !== lastReady) { lastReady = ready; dashButton.dataset.ready = String(ready); }
    }

    function setMode(mode) {
      root.dataset.state = mode;
      root.dataset.phase = mode === 'victory' || mode === 'defeat' ? 'finished' : mode === 'idle' ? 'idle' : 'question';
      root.dataset.paused = String(mode === 'paused');
      overlay.hidden = mode === 'playing';
      dashButton.disabled = pauseButton.disabled = mode !== 'playing';
      if (mode === 'playing') return;
      renderOverlay(mode);
    }

    function renderOverlay(mode) {
      translation.hidden = mode !== 'victory' || tr(state.rank.title) === state.rank.en;
      if (mode === 'paused') {
        kicker.textContent = tr('Ⅱ / PAUSE');
        heading.textContent = tr('L’arène vous attend.');
        description.textContent = tr('Votre progression et votre score sont conservés.');
        startButton.textContent = tr('Reprendre');
      } else if (mode === 'victory') {
        kicker.textContent = tr('03 / 03 · ARÈNE LIBÉRÉE');
        heading.textContent = tr(state.rank.title);
        translation.textContent = state.rank.en;
        description.textContent = 'Score ' + scoreLabel.textContent + ' · ' + time(state.elapsed) + ' · ' + tr('Touches reçues') + ' ' + digits(state.hits);
        startButton.textContent = tr('Rejouer');
      } else if (mode === 'defeat') {
        kicker.textContent = tr('INTÉGRITÉ ÉPUISÉE');
        heading.textContent = tr('Défaite.');
        description.textContent = tr('Vague') + ' ' + (state.wave + 1) + '/' + waves.length +
          ' · Score ' + scoreLabel.textContent + ' · ' + time(state.elapsed);
        startButton.textContent = tr('Rejouer');
      } else {
        kicker.textContent = tr('03 VAGUES / 01 SABRE');
        heading.textContent = tr('L’Arène Indé');
        description.textContent = tr('Traversez les orbes cyan ou or d’un Éclair pour les renvoyer vers le noyau.');
        startButton.textContent = tr('Cliquer pour Jouer');
      }
    }

    function clearInput() {
      held.clear();
      const captured = dragId;
      dragId = null;
      if (captured !== null && canvas.hasPointerCapture?.(captured)) canvas.releasePointerCapture(captured);
      pointerActive = dashPending = input.dash = false;
      input.moveX = input.moveY = 0;
      input.targetX = input.targetY = null;
      world.clearInput();
    }

    function stopPlay() {
      running = false;
      if (frameId !== null) cancelFrame(frameId);
      frameId = previous = null;
      accumulator = 0;
      clearInput();
    }

    function pause({ focus = false } = {}) {
      confetti.stop();
      if (!running) return;
      stopPlay();
      setMode('paused');
      if (document.activeElement === canvas) canvas.blur();
      if (focus) startButton.focus({ preventScroll: true });
      announce('Arène en pause. Choisissez Reprendre pour continuer.');
      syncHud(); renderer.draw(state);
    }

    function canRun() {
      return running && !destroyed && visible && !document.hidden && document.activeElement === canvas;
    }

    function measureInput(){
      if (boundsDirty) {
        bounds = window.lartExhibitionUI?.arcade?.canvasBounds?.(canvas) ?? canvas.getBoundingClientRect();
        boundsDirty = false;
      }
    }
    function sampleInput() {
      if (sizeDirty) { renderer.resize(bounds.width, bounds.height); sizeDirty = false; }
      let left = false, right = false, up = false, down = false;
      for (const code of held) {
        const direction = directions[code];
        left ||= direction === 'left'; right ||= direction === 'right';
        up ||= direction === 'up'; down ||= direction === 'down';
      }
      input.moveX = Number(right) - Number(left); input.moveY = Number(down) - Number(up);
      input.targetX = input.targetY = null;
      if (pointerActive && bounds.width && bounds.height) {
        const viewWidth = renderer.viewWidth;
        const aimX = bounds.sideways ? pointerY : pointerX;
        const aimY = bounds.sideways ? -pointerX : pointerY;
        input.targetX = (aimX - bounds.left) / bounds.width * viewWidth + (width - viewWidth) / 2;
        input.targetY = (aimY - bounds.top) / bounds.height * height;
      }
      input.dash = dashPending;
    }

    function tick(timestamp) {
      frameId = null;
      if (!canRun()) { pause(); return; }
      const delta = previous === null ? 0 : Math.max(0, Math.min(.05, (timestamp - previous) * .001));
      previous = timestamp;
      accumulator += delta;
      sampleInput();
      while (accumulator + 1e-9 >= step && running) {
        accumulator -= step;
        world.update(step, input);
        dashPending = input.dash = false;
      }
      syncHud();
      renderer.draw(state, running ? Math.max(0, accumulator / step) : 1);
      if (canRun()) frameId = queueFrame();
    }

    function start() {
      if (destroyed || running || document.hidden) return;
      confetti.stop();
      const oldMode = root.dataset.state;
      clearInput();
      setMode('playing');
      bounds = canvas.getBoundingClientRect();
      const headerHeight = viewport?.offsetHeight || 0;
      const preferredTop = headerHeight + (hud.offsetHeight || 0) + 8;
      const fitsWithHud = preferredTop + bounds.height <= window.innerHeight;
      if (root.dataset.fullscreen !== 'true' && (bounds.top < (fitsWithHud ? preferredTop : headerHeight) || bounds.bottom > window.innerHeight)) {
        if (fitsWithHud) window.scrollBy({ top: bounds.top - preferredTop, behavior: 'instant' });
        else canvas.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        bounds = canvas.getBoundingClientRect();
      }
      const visibleHeight = Math.max(0, Math.min(bounds.bottom, window.innerHeight) - Math.max(0, bounds.top));
      const visibleWidth = Math.max(0, Math.min(bounds.right, window.innerWidth) - Math.max(0, bounds.left));
      visible = bounds.width > 0 && bounds.height > 0 && visibleWidth * visibleHeight >= bounds.width * bounds.height * .15;
      if (visible) canvas.focus({ preventScroll: true });
      if (!visible || document.activeElement !== canvas) {
        setMode(oldMode);
        return;
      }
      if (state.phase === 'victory' || state.phase === 'defeat') world.restart();
      boundsDirty = true;
      measureInput();
      renderer.resize(bounds.width, bounds.height);
      sizeDirty = false;
      running = true;
      syncHud();
      announce('À vous de jouer. Déplacez-vous et traversez les orbes lumineux avec l’Éclair.');
      frameId = queueFrame();
      window.LartSound?.play('click');
    }

    function restart() {
      if (destroyed) return;
      stopPlay(); confetti.stop();
      world.restart();
      setMode('idle');
      if (document.activeElement === canvas) canvas.blur();
      announce('Nouvelle partie. Les trois vagues vous attendent.');
      syncHud(); renderer.draw(state);
    }

    function worldEvent(event) {
      const effect = effects[event];
      if (effect) window.LartSound?.play(effect);
      if (event === 'hit') {
        const integrity = state.player.integrity;
        announce(() => tr('Intégrité restante') + ' · ' + integrity + '/' + maxIntegrity);
      } else if (event === 'wave-clear') {
        announce('Noyau brisé. La prochaine vague arrive.');
      } else if (event === 'wave') {
        announce(() => tr(waves[state.wave].name) + '. ' + tr(waves[state.wave].hint));
      } else if (event === 'victory' || event === 'defeat') {
        stopPlay(); syncHud(); setMode(event);
        canvas.blur();
        startButton.focus({ preventScroll: true });
        announce(() => heading.textContent + ' ' + description.textContent);
        if (event === 'victory' && visible) confetti.burst(bounds.width, bounds.height);
      }
    }

    function onKeyDown(event) {
      if (!canRun() || event.ctrlKey || event.altKey || event.metaKey) return;
      const code = event.code || fallbackCodes[event.key] || event.key;
      if (code === 'Escape') {
        event.preventDefault(); pause({ focus: true });
      } else if (directions[code]) {
        event.preventDefault(); held.add(code); pointerActive = false;
      } else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        event.preventDefault();
        if (!event.repeat) dashPending = true;
      }
    }

    function onKeyUp(event) {
      if (!canRun()) return;
      const code = event.code || fallbackCodes[event.key] || event.key;
      held.delete(code);
      if (!event.ctrlKey && !event.altKey && !event.metaKey &&
          (directions[code] || code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight')) event.preventDefault();
    }

    function trackPointer(event) {
      if (!canRun() || (dragId !== null && event.pointerId !== dragId) ||
          (event.pointerType === 'touch' && dragId === null)) return;
      pointerActive = true;
      pointerX = event.clientX; pointerY = event.clientY;
    }

    function pressCanvas(event) {
      if (!canRun() || event.button !== 0 || dragId !== null) return;
      event.preventDefault();
      if (event.pointerType === 'touch') {
        dragId = event.pointerId;
        canvas.setPointerCapture?.(dragId);
      } else dashPending = true;
      trackPointer(event);
    }

    function endDrag(event) {
      if (dragId !== event.pointerId) return;
      dragId = null;
      pointerActive = false;
    }

    function bindAction(button, action) {
      listen(button, 'pointerdown', event => {
        if (canRun() && event.button === 0) event.preventDefault();
      });
      listen(button, 'pointerup', event => {
        if (canRun() && event.button === 0 && event.pointerType !== 'mouse') action();
      });
      listen(button, 'click', () => { if (canRun()) action(); });
    }

    function motionChanged() {
      if (destroyed || reduced() === state.reducedMotion) return;
      world.setReducedMotion(reduced());
      if (state.phase === 'victory' && state.reducedMotion && confetti.active && visible) {
        confetti.burst(bounds.width, bounds.height);
      }
      if (!running) renderer.draw(state);
    }

    const intersection = new window.IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      visible = entry.isIntersecting && entry.intersectionRatio >= .15;
      if (!visible) {pause();confetti.stop();}
    }, { threshold: [0, .15] });
    intersection.observe(canvas);
    const resize = new window.ResizeObserver(entries => {
      if (destroyed) return;
      boundsDirty = true;
      if (running) { sizeDirty = true; return; }
      const size = entries[0].contentRect;
      if (renderer.resize(size.width, size.height)) renderer.draw(state);
      confetti.resize(size.width, size.height);
    });
    resize.observe(canvas);

    listen(startButton, 'click', start);
    bindAction(pauseButton, () => pause({ focus: true }));
    bindAction(dashButton, () => { dashPending = true; });
    listen(restartButton, 'click', () => { restart(); startButton.focus({ preventScroll: true }); });
    listen(canvas, 'keydown', onKeyDown);
    listen(canvas, 'keyup', onKeyUp);
    listen(canvas, 'blur', () => { if (running) pause(); });
    listen(canvas, 'pointermove', trackPointer);
    listen(canvas, 'pointerdown', pressCanvas);
    listen(canvas, 'pointerup', endDrag);
    listen(canvas, 'pointercancel', endDrag);
    listen(canvas, 'lostpointercapture', endDrag);
    listen(canvas, 'pointerleave', () => { if (dragId === null) pointerActive = false; });
    listen(window, 'scroll', () => { boundsDirty = true; }, { passive: true, capture: true });
    listen(window, 'resize', () => { boundsDirty = sizeDirty = true; });
    listen(window, 'blur', () => { if (!window.lartExhibitionUI?.arcade?.ignoresWindowBlur(root)) pause(); });
    listen(document, 'visibilitychange', () => { if (document.hidden) {pause();confetti.stop();} });
    listen(window, 'lart-dialog-change', () => {pause();confetti.stop();});
    listen(window, 'lart-lang-change', () => {
      lastWave = -1;
      syncHud();
      if (root.dataset.state !== 'playing') renderOverlay(root.dataset.state);
      status.textContent = notice();
      renderer.setLanguage?.();
      if (!running) renderer.draw(state);
    });
    listen(window, 'lart-motion-change', motionChanged);
    listen(media, 'change', motionChanged);
    listen(window, 'pagehide', event => { if (event.persisted) {pause();confetti.stop();} else destroy(); });

    function destroy() {
      if (destroyed) return;
      pause();
      confetti.stop();
      destroyed = true;
      intersection.disconnect(); resize.disconnect();
      for (const cleanup of cleanups) cleanup();
    }

    setMode('idle');
    status.textContent = notice();
    syncHud();
    renderer.resize(bounds.width, bounds.height);
    renderer.draw(state);
    window.LartSound?.sync();
    return {
      start, pause, restart, destroy,
      get running() { return running; }, get state() { return state; }, get paints() { return renderer.paints; }
    };
  }

  window.EclipseNeon.createGame = createGame;
  const root = document.querySelector('#quiz-arcade-game');
  if (root) window.EclipseNeon.game = createGame(root);
})();
