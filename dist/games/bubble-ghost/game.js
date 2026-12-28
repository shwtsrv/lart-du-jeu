(() => {
  'use strict';
  const tr = value => window.lartHistory?.gameText?.(value) ?? value;
  const { width, height, step, levels, createWorld, createRenderer } = window.BubbleGhost;
  const formatTime = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  function createGame(root) {
    const frames=window.museumFrames;
    const queueFrame=()=>frames?frames.requestAnimationFrame(tick, measureInput):window.requestAnimationFrame(time=>{measureInput();tick(time);});
    const cancelFrame=id=>frames?frames.cancelAnimationFrame(id):window.cancelAnimationFrame(id);
    const canvas = root.querySelector('.bg-canvas');
    const overlay = root.querySelector('.bg-overlay');
    const heading = root.querySelector('[data-bg-heading]');
    const description = root.querySelector('[data-bg-description]');
    const startButton = root.querySelector('[data-bg-start]');
    const pauseButton = root.querySelector('[data-bg-pause]');
    const blowButton = root.querySelector('[data-bg-blow]');
    const status = root.querySelector('[data-bg-status]');
    const renderer = createRenderer(canvas);
    if (!renderer) {
      const unavailable = () => {
        heading.textContent = tr('Canvas indisponible');
        description.textContent = tr('Votre navigateur ne permet pas de lancer ce jeu. L’exposition reste accessible.');
      };
      unavailable();
      window.addEventListener('lart-lang-change', unavailable);
      startButton.disabled = true;
      return { destroy() { window.removeEventListener('lart-lang-change', unavailable); } };
    }
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => document.documentElement.classList.contains('motion-reduced') || (media.matches && !document.documentElement.classList.contains('motion-full'));
    const keys = new Set();
    const cleanups = [];
    const hudCache = new Map();
    const levelLabel = root.querySelector('[data-bg-level]');
    const timeLabel = root.querySelector('[data-bg-time]');
    const deathsLabel = root.querySelector('[data-bg-deaths]');
    const windLabel = root.querySelector('[data-bg-wind]');
    const hint = root.querySelector('[data-bg-hint]');
    const world = createWorld({ reducedMotion: reduced(), onEvent: onWorldEvent });
    const state = world.state;
    let running = false;
    let visible = false;
    let destroyed = false;
    let frameId = 0;
    let previous = -1;
    let accumulator = 0;
    let pointerActive = false;
    let pointerBlow = false;
    let pointerId = null;
    let blowId = null;
    let pointerX = 0;
    let pointerY = 0;
    let bounds = null;
    let boundsDirty = true;
    const input = { x: 0, y: 0, blow: false, target: null };
    const target = { x: 0, y: 0 };
    const acceptedCodes = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyQ', 'Space']);
    const sound = effect => window.LartSound?.play(effect);

    let notice = () => tr('À votre rythme. Choisissez Jouer pour commencer.');
    function announce(value) {
      notice = typeof value === 'function' ? value : () => tr(value);
      status.textContent = notice();
    }

    function listen(element, name, listener, options) {
      element.addEventListener(name, listener, options);
      cleanups.push(() => element.removeEventListener(name, listener, options));
    }
    function setText(element, value) {
      if (hudCache.get(element) === value) return;
      hudCache.set(element, value);
      element.textContent = value;
    }
    function syncHud() {
      setText(levelLabel, `${tr('Niveau')} ${state.level + 1}/3`);
      setText(timeLabel, formatTime(state.elapsed));
      setText(deathsLabel, String(state.deaths).padStart(2, '0'));
      const inRange = state.inRange || state.candleInRange;
      setText(windLabel, tr(state.blowing ? (inRange ? 'Actif' : 'Aucune cible') : 'Au repos'));
      const blowing = String(state.blowing && inRange);
      if (root.dataset.blowing !== blowing) root.dataset.blowing = blowing;
      setText(hint, tr(levels[state.level].hint));
    }
    function clearInput() {
      keys.clear();
      pointerActive = pointerBlow = false;
      input.x = input.y = 0;
      input.blow = false;
      input.target = null;
      state.blowing = false;
      if (pointerId !== null && canvas.hasPointerCapture?.(pointerId)) canvas.releasePointerCapture(pointerId);
      if (blowId !== null && blowButton.hasPointerCapture?.(blowId)) blowButton.releasePointerCapture(blowId);
      pointerId = blowId = null;
      blowButton.setAttribute('aria-pressed', 'false');
    }
    function stopFrames() {
      if (frameId) cancelFrame(frameId);
      frameId = 0;
      previous = -1;
      accumulator = 0;
    }
    function showOverlay(mode) {
      overlay.hidden = false;
      root.dataset.state = mode;
      renderOverlay(mode);
    }

    function renderOverlay(mode) {
      if (mode === 'won') {
        heading.textContent = tr('Libre comme une bulle.');
        description.textContent = tr('Bravo ! Trois pièces traversées en {time}, avec {pops}.')
          .replace('{time}', formatTime(state.elapsed))
          .replace('{pops}', state.deaths + ' ' + tr(state.deaths === 1 ? 'bulle éclatée' : 'bulles éclatées'));
        startButton.textContent = tr('Rejouer');
      } else if (mode === 'paused') {
        heading.textContent = tr('Un instant de calme.');
        description.textContent = tr('Le jeu est en pause et les touches sont libérées. Reprenez quand vous le souhaitez.');
        startButton.textContent = tr('Reprendre');
      } else {
        heading.textContent = tr('Un souffle. Tout un monde.');
        description.textContent = tr('Guidez une bulle fragile à travers trois pièces. Le fantôme traverse les murs ; la bulle doit les éviter.');
        startButton.textContent = tr('Cliquer pour Jouer');
      }
    }
    function pause({ release = false } = {}) {
      if (destroyed) return;
      const wasRunning = running;
      running = false;
      stopFrames();
      clearInput();
      if (state.phase !== 'won' && (wasRunning || root.dataset.state === 'paused')) showOverlay('paused');
      if (release && document.activeElement === canvas) canvas.blur();
      syncHud();
      renderer.draw(state);
      if (wasRunning) announce('Pause. Le focus du jeu est libéré. Choisissez Reprendre pour continuer.');
    }
    function canRun() {
      return running && !destroyed && visible && !document.hidden && document.activeElement === canvas;
    }
    function measureInput(){
      if (pointerActive && (boundsDirty || !bounds)) {
        bounds = window.lartExhibitionUI?.arcade?.canvasBounds?.(canvas) ?? canvas.getBoundingClientRect();
        boundsDirty = false;
      }
    }
    function readInput() {
      input.x = Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA') || keys.has('KeyQ'));
      input.y = Number(keys.has('ArrowDown') || keys.has('KeyS')) - Number(keys.has('ArrowUp') || keys.has('KeyW') || keys.has('KeyZ'));
      input.blow = keys.has('Space') || pointerBlow || blowId !== null;
      input.target = null;
      if (pointerActive && !input.x && !input.y) {
        const aimX = bounds.sideways ? pointerY : pointerX;
        const aimY = bounds.sideways ? -pointerX : pointerY;
        target.x = (aimX - bounds.left) / bounds.width * width;
        target.y = (aimY - bounds.top) / bounds.height * height;
        input.target = target;
      }
    }
    function tick(timestamp) {
      frameId = 0;
      if (!canRun()) { pause({ release: true }); return; }
      const delta = previous < 0 ? 0 : Math.max(0, Math.min(.05, (timestamp - previous) * .001));
      previous = timestamp;
      accumulator += delta;
      readInput();
      while (accumulator + 1e-10 >= step && running) {
        accumulator = Math.max(0, accumulator - step);
        world.update(step, input);
      }
      syncHud();
      renderer.draw(state, Math.max(0, accumulator / step));
      if (canRun()) frameId = queueFrame();
    }
    function start() {
      if (destroyed || document.hidden || running) return;
      bounds = canvas.getBoundingClientRect();
      const visibleWidth = Math.max(0, Math.min(bounds.right, window.innerWidth) - Math.max(0, bounds.left));
      const visibleHeight = Math.max(0, Math.min(bounds.bottom, window.innerHeight) - Math.max(0, bounds.top));
      visible = bounds.width > 0 && bounds.height > 0 && visibleWidth * visibleHeight / (bounds.width * bounds.height) >= .15;
      if (!visible) return;
      if (root.dataset.fullscreen !== 'true') canvas.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      if (state.phase === 'won') world.restart();
      clearInput();
      stopFrames();
      overlay.hidden = true;
      root.dataset.state = 'playing';
      canvas.focus({ preventScroll: true });
      if (document.activeElement !== canvas) { showOverlay('paused'); return; }
      boundsDirty = true;
      running = true;
      frameId = queueFrame();
      announce('Flèches ou WASD pour bouger. Placez-vous derrière la bulle ou près d’une bougie, puis maintenez Espace pour souffler.');
      sound('click');
    }
    function restart() {
      if (destroyed) return;
      running = false;
      stopFrames();
      clearInput();
      world.restart();
      showOverlay('idle');
      if (document.activeElement === canvas) canvas.blur();
      syncHud();
      renderer.draw(state);
      announce('Nouvelle partie. Les trois pièces vous attendent.');
    }
    function onWorldEvent(event) {
      if (event === 'pop') {
        clearInput();
        announce('La bulle a éclaté. Elle revient au départ de cette pièce.');
        sound('fail');
      } else if (event === 'respawn') {
        clearInput();
        announce('La bulle est de retour. Placez le fantôme derrière elle et soufflez doucement.');
      } else if (event === 'extinguish') {
        announce('Bougie éteinte ! La chaleur s’est dissipée. Le passage est libre.');
        sound('chime');
      } else if (event === 'level') {
        clearInput();
        announce(() => `${tr('Niveau')} ${state.level + 1}. ${tr(levels[state.level].hint)}`);
      } else if (event === 'exit') {
        clearInput();
        announce('Sortie atteinte ! En route pour la pièce suivante.');
        sound('chime');
      } else if (event === 'win') {
        running = false;
        stopFrames();
        clearInput();
        showOverlay('won');
        canvas.blur();
        startButton.focus({ preventScroll: true });
        announce(() => `${tr('Victoire !')} ${tr('Temps :')} ${formatTime(state.elapsed)}. ${tr('Bulles éclatées :')} ${state.deaths}.`);
        sound('win');
      }
    }
    function onKeydown(event) {
      if (!canRun() || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.code === 'Escape' || event.key === 'Escape') {
        event.preventDefault();
        pause({ release: true });
        pauseButton.focus({ preventScroll: true });
        return;
      }
      if (!acceptedCodes.has(event.code)) return;
      event.preventDefault();
      keys.add(event.code);
      if (event.code !== 'Space') pointerActive = false;
    }
    function onKeyup(event) {
      if (!canRun() || !acceptedCodes.has(event.code)) return;
      event.preventDefault();
      keys.delete(event.code);
    }
    function trackPointer(event) {
      if (!canRun() || (pointerId !== null && event.pointerId !== pointerId) ||
          (event.pointerType === 'touch' && pointerId === null)) return;
      pointerX = event.clientX; pointerY = event.clientY; pointerActive = true;
    }
    function releasePointer(event) {
      if (event.pointerId !== pointerId) return;
      if (event.pointerType === 'touch' || event.type !== 'pointerup') pointerActive = false;
      pointerBlow = false;
      pointerId = null;
    }
    function motionChanged() {
      world.setReducedMotion(reduced());
      if (!running) renderer.draw(state);
    }
    const observer = new window.IntersectionObserver(entries => {
      visible = entries[entries.length - 1].isIntersecting && entries[entries.length - 1].intersectionRatio >= .15;
      if (!visible && running) pause({ release: true });
    }, { threshold: [0, .15] });
    observer.observe(canvas);
    const resizeObserver = new window.ResizeObserver(() => {
      boundsDirty = true;
      renderer.resize();
      if (!running) renderer.draw(state);
    });
    resizeObserver.observe(canvas);
    listen(startButton, 'click', start);
    listen(pauseButton, 'click', () => pause({ release: true }));
    listen(root.querySelector('[data-bg-restart]'), 'click', restart);
    listen(canvas, 'keydown', onKeydown);
    listen(canvas, 'keyup', onKeyup);
    listen(canvas, 'blur', () => { if (running) pause(); });
    listen(canvas, 'pointermove', trackPointer);
    listen(canvas, 'pointerdown', event => {
      if (!canRun() || event.button !== 0 || pointerId !== null) return;
      event.preventDefault();
      pointerId = event.pointerId;
      trackPointer(event);
      pointerBlow = event.pointerType !== 'touch';
      canvas.setPointerCapture(event.pointerId);
    });
    listen(canvas, 'pointerup', releasePointer);
    listen(canvas, 'pointercancel', releasePointer);
    listen(canvas, 'lostpointercapture', releasePointer);
    listen(canvas, 'pointerleave', () => { if (pointerId === null) pointerActive = false; });
    listen(blowButton, 'pointerdown', event => {
      if (!canRun() || event.button !== 0 || blowId !== null) return;
      event.preventDefault();
      blowId = event.pointerId;
      blowButton.setAttribute('aria-pressed', 'true');
      blowButton.setPointerCapture(event.pointerId);
    });
    const releaseBlow = event => {
      if (blowId !== event.pointerId) return;
      blowId = null;
      blowButton.setAttribute('aria-pressed', 'false');
    };
    listen(blowButton, 'pointerup', releaseBlow);
    listen(blowButton, 'pointercancel', releaseBlow);
    listen(blowButton, 'lostpointercapture', releaseBlow);
    listen(document, 'visibilitychange', () => { if (document.hidden && running) pause({ release: true }); });
    listen(window, 'blur', () => { if (running && !window.lartExhibitionUI?.arcade?.ignoresWindowBlur(root)) pause({ release: true }); });
    listen(window, 'scroll', () => { boundsDirty = true; }, { passive: true });
    listen(window, 'resize', () => { boundsDirty = true; });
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
      running = false;
      stopFrames();
      clearInput();
      destroyed = true;
      observer.disconnect();
      resizeObserver.disconnect();
      cleanups.forEach(cleanup => cleanup());
      if (document.activeElement === canvas) canvas.blur();
    }
    renderOverlay('idle');
    status.textContent = notice();
    syncHud();
    renderer.draw(state);
    window.LartSound?.sync();
    return { start, pause, restart, destroy, get running() { return running; }, get state() { return state; }, get paints() { return renderer.paints; } };
  }
  window.BubbleGhost.createGame = createGame;
  window.BubbleGhost.formatTime = formatTime;
  const root = document.querySelector('#bubble-ghost-game');
  if (root) window.BubbleGhost.game = createGame(root);
})();
