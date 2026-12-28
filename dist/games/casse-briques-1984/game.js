(() => {
  'use strict';
  const tr = value => window.lartHistory?.gameText?.(value) ?? value;
  const { width, step, levels, maxMultiplier, createWorld, createRenderer } = window.LartVeraCruz;
  const twoDigits = n => String(n).padStart(2, '0');
  const formatTime = s => twoDigits(Math.floor(s / 60)) + ':' + twoDigits(Math.floor(s % 60));
  const leftKeys = ['ArrowLeft', 'KeyA', 'KeyQ'];
  const rightKeys = ['ArrowRight', 'KeyD'];
  const launchKeys = ['Space', 'ArrowUp', 'KeyW', 'KeyZ'];
  const keyCodes = { ' ': 'Space', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ArrowUp: 'ArrowUp',
    a: 'KeyA', d: 'KeyD', q: 'KeyQ', w: 'KeyW', z: 'KeyZ' };
  const sounds = { launch: 'jump', wall: 'oricWall', paddle: 'oricPaddle', deflect: 'oricWall',
    overdrive: 'oricOverdrive', catch: 'chime', lost: 'fail', level: 'win', victory: 'win' };
  const pitchedSounds = { chip: 'oricArmor', break: 'oricBreak', armorBreak: 'oricArmorBreak', core: 'oricCore', chain: 'oricChain' };
  const bonusNames = { wide: 'Large', multi: 'Multi', slow: 'Aimant ×2' };

  function createGame(root) {
    const frames=window.museumFrames;
    const queueFrame=()=>frames?frames.requestAnimationFrame(tick, measureInput):window.requestAnimationFrame(time=>{measureInput();tick(time);});
    const cancelFrame=id=>frames?frames.cancelAnimationFrame(id):window.cancelAnimationFrame(id);
    const find = selector => root.querySelector(selector);
    const canvas = find('.vc-canvas');
    const overlay = find('.vc-overlay');
    const heading = find('[data-vc-heading]');
    const description = find('[data-vc-description]');
    const startButton = find('[data-vc-start]');
    const pauseButton = find('[data-vc-pause]');
    const restartButton = find('[data-vc-restart]');
    const leftButton = find('[data-vc-left]');
    const rightButton = find('[data-vc-right]');
    const launchButton = find('[data-vc-launch]');
    const levelLabel = find('[data-vc-level]');
    const comboLabel = find('[data-vc-combo]');
    const scoreLabel = find('[data-vc-score]');
    const timeLabel = find('[data-vc-time]');
    const lostLabel = find('[data-vc-lost]');
    const bonusLabel = find('[data-vc-bonus]');
    const hint = find('[data-vc-hint]');
    const status = find('[data-vc-status]');
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = () => document.documentElement.classList.contains('motion-reduced') ||
      (media.matches && !document.documentElement.classList.contains('motion-full'));
    const world = createWorld({ reducedMotion: reduced(), onEvent: onWorldEvent });
    const state = world.state;
    const renderer = createRenderer(canvas);
    root.dataset.state = 'idle';
    if (!renderer) {
      const unavailable = () => {
        heading.textContent = tr('Canvas indisponible');
        description.textContent = tr('Votre navigateur ne permet pas de lancer ce jeu. L’exposition reste accessible.');
      };
      unavailable();
      window.addEventListener('lart-lang-change', unavailable);
      startButton.disabled = true;
      return { start() {}, pause() {}, restart() {}, destroy() { window.removeEventListener('lart-lang-change', unavailable); }, running: false, state, paints: 0 };
    }

    const keys = new Set();
    const cleanups = [];
    const input = { direction: 0, targetX: null, launch: false };
    const sound = (name, streak) => window.LartSound?.play(name, streak);
    let running = false, visible = false, destroyed = false;
    let frameId = null, previous = null, accumulator = 0;
    let bounds = canvas.getBoundingClientRect(), boundsDirty = false, resizeDirty = false;
    let pointerX = 0, pointerY = 0, pointerActive = false, drag = null, dragX = 0, dragY = 0, dragged = false;
    let leftHold = null, rightHold = null, nudge = 0, launchPending = false;
    let lastLevel = -1, lastCombo = -1, lastScore = -1, lastTime = -1, lastLost = -1, lastBonus = '';
    let displayedScore = 0, lastPulse = -1;

    let notice = () => tr('À votre rythme. Choisissez Jouer pour commencer.');
    function announce(value) {
      notice = typeof value === 'function' ? value : () => tr(value);
      status.textContent = notice();
    }

    function listen(element, event, handler, options) {
      element.addEventListener(event, handler, options);
      cleanups.push(() => element.removeEventListener(event, handler, options));
    }

    function syncHud(delta = 0, playing = false) {
      if (lastLevel !== state.level) {
        lastLevel = state.level;
        levelLabel.textContent = tr('Tableau') + ' ' + (lastLevel + 1) + '/' + levels.length + ' · ' + tr(levels[lastLevel].name);
        hint.textContent = tr(levels[lastLevel].hint);
      }
      if (lastCombo !== state.combo) {
        lastCombo = state.combo;
        comboLabel.textContent = (lastCombo > maxMultiplier ? 'COMBO MAX' : 'COMBO ×' + state.multiplier) +
          (state.overdrive ? ' · OVERDRIVE' : '');
        root.dataset.heat = state.overdrive ? 'overdrive' : state.combo >= 2 ? 'building' : 'idle';
      }
      if (!playing || state.reducedMotion || displayedScore > state.score || state.score - displayedScore < 1) {
        displayedScore = state.score;
      } else displayedScore += (state.score - displayedScore) * -Math.expm1(-delta * 15);
      const score = Math.floor(displayedScore);
      if (lastScore !== score) {
        lastScore = score;
        scoreLabel.textContent = String(lastScore).padStart(4, '0');
      }
      const pulse = playing && !state.reducedMotion ? Math.round(state.fx.hudPulse * 20) / 20 : 0;
      if (pulse !== lastPulse) {
        lastPulse = pulse;
        const value = String(pulse);
        scoreLabel.style.setProperty('--vc-hit', value);
        comboLabel.style.setProperty('--vc-hit', value);
      }
      const seconds = Math.floor(state.elapsed);
      if (lastTime !== seconds) { lastTime = seconds; timeLabel.textContent = formatTime(seconds); }
      if (lastLost !== state.lostBalls) { lastLost = state.lostBalls; lostLabel.textContent = twoDigits(lastLost); }
      const multi = state.ballCount > 1 || state.reserve > 0;
      const bonus = state.slowTicks ? (state.wideTicks ? 'Large + Aimant ×2' : 'Aimant ×2') :
        state.wideTicks ? 'Large' : multi ? 'Multi' : 'Prêt';
      if (lastBonus !== bonus) { lastBonus = bonus; bonusLabel.textContent = tr(bonus); }
    }

    function stopFrames() {
      if (frameId !== null) cancelFrame(frameId);
      frameId = previous = null;
      accumulator = 0;
    }

    function releaseCapture(element, id) {
      if (id !== null && element.hasPointerCapture?.(id)) element.releasePointerCapture(id);
    }

    function clearInput() {
      const dragId = drag, leftId = leftHold, rightId = rightHold;
      drag = leftHold = rightHold = null;
      releaseCapture(canvas, dragId);
      releaseCapture(leftButton, leftId);
      releaseCapture(rightButton, rightId);
      keys.clear();
      pointerActive = launchPending = input.launch = false;
      nudge = input.direction = 0;
      input.targetX = null;
      state.paddle.vx = 0;
      state.paddle.px = state.paddle.x;
    }

    function setMode(mode) {
      root.dataset.state = mode;
      overlay.hidden = mode === 'playing';
      pauseButton.disabled = mode !== 'playing';
      if (mode === 'playing') return;
      renderOverlay(mode);
    }

    function renderOverlay(mode) {
      if (mode === 'paused') {
        heading.textContent = tr('Partie en pause.');
        description.textContent = tr('Vos briques, votre score et votre temps sont conservés.');
        startButton.textContent = tr('Reprendre');
      } else if (mode === 'victory') {
        heading.textContent = tr('L’Aigle d’Or s’illumine !');
        description.textContent = resultText();
        startButton.textContent = tr('Rejouer');
      } else {
        heading.textContent = tr('L’Atelier 8-Bit');
        description.textContent = tr('Déplacez la raquette, lancez la bille et brisez les trois mosaïques.');
        startButton.textContent = tr('Cliquer pour Jouer');
      }
    }

    function resultText() {
      return tr('Score :') + ' ' + String(state.score).padStart(4, '0') +
        ' · ' + tr('Temps :') + ' ' + formatTime(state.elapsed) + ' · ' + tr('Balles perdues :') + ' ' + twoDigits(state.lostBalls);
    }

    function stop() {
      running = false;
      stopFrames();
      clearInput();
    }

    function pause({ focus = false } = {}) {
      if (!running) return;
      stop();
      setMode('paused');
      if (document.activeElement === canvas) canvas.blur();
      if (focus) startButton.focus({ preventScroll: true });
      announce('Pause. Les touches sont libérées. Choisissez Reprendre pour continuer.');
      syncHud();
      renderer.draw(state, 1, true);
    }

    function canRun() {
      return running && !destroyed && visible && !document.hidden && document.activeElement === canvas;
    }

    function measureInput() {
      if (boundsDirty) {
        bounds = window.lartExhibitionUI?.arcade?.canvasBounds?.(canvas) ?? canvas.getBoundingClientRect();
        boundsDirty = false;
      }
    }

    function readInput() {
      const direction = Number(rightHold !== null || rightKeys.some(hasKey)) - Number(leftHold !== null || leftKeys.some(hasKey));
      input.direction = direction || nudge;
      const aimX = bounds.sideways ? pointerY : pointerX;
      input.targetX = pointerActive && !input.direction && bounds.width > 0 ? (aimX - bounds.left) / bounds.width * width : null;
      input.launch = launchPending;
    }
    function hasKey(code) { return keys.has(code); }

    function tick(timestamp) {
      frameId = null;
      if (!canRun()) { pause(); return; }
      const delta = previous === null ? 0 : Math.max(0, Math.min(.05, (timestamp - previous) * .001));
      previous = timestamp;
      accumulator += delta;
      if(resizeDirty){renderer.resize(bounds.width);resizeDirty=false;}
      readInput();
      while (accumulator + 1e-9 >= step && running) {
        accumulator -= step;
        const canLaunch = !state.hitstopTicks && !state.stageClearTicks;
        world.update(step, input);
        if (input.launch && canLaunch) launchPending = input.launch = false;
        if (nudge) { nudge = 0; readInput(); }
      }
      syncHud(delta, running);
      renderer.draw(state, running ? Math.max(0, accumulator / step) : 1, running);
      if (canRun()) frameId = queueFrame();
    }

    function start() {
      if (destroyed || running || document.hidden) return;
      if (state.phase === 'victory') world.restart();
      clearInput();
      stopFrames();
      setMode('playing');
      bounds = canvas.getBoundingClientRect();
      const headerHeight = document.querySelector('.site-header')?.offsetHeight || 0;
      if (root.dataset.fullscreen !== 'true' && (bounds.top < headerHeight || bounds.bottom > window.innerHeight)) {
        canvas.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        bounds = canvas.getBoundingClientRect();
      }
      const visibleHeight = Math.max(0, Math.min(bounds.bottom, window.innerHeight) - Math.max(0, bounds.top));
      const visibleWidth = Math.max(0, Math.min(bounds.right, window.innerWidth) - Math.max(0, bounds.left));
      visible = bounds.width > 0 && bounds.height > 0 && visibleWidth * visibleHeight >= bounds.width * bounds.height * .15;
      canvas.focus({ preventScroll: true });
      if (!visible || document.activeElement !== canvas) {
        setMode('paused');
        if (document.activeElement === canvas) canvas.blur();
        startButton.focus({ preventScroll: true });
        return;
      }
      boundsDirty = true;
      running = true;
      frameId = queueFrame();
      announce(state.launched ? 'À vous de jouer.' : 'Espace, clic ou Lancer pour lancer la bille. Échap pour quitter le focus.');
      syncHud();
      sound('click');
    }

    function restart() {
      if (destroyed) return;
      stop();
      world.restart();
      setMode('idle');
      if (document.activeElement === canvas) canvas.blur();
      announce('Nouvelle partie. Les trois mosaïques vous attendent.');
      syncHud();
      renderer.draw(state);
    }

    function onWorldEvent(event, _state, detail) {
      if (pitchedSounds[event]) sound(pitchedSounds[event], state.combo);
      else if (sounds[event]) sound(sounds[event]);
      if (event === 'lost') {
        launchPending = input.launch = false;
        announce('Bille perdue. Vos briques cassées sont conservées. Relancez quand vous êtes prêt.');
      } else if (event === 'catch') {
        announce(() => 'Bonus ' + tr(bonusNames[detail]) + tr(' : 50 points.'));
      } else if (event === 'level') {
        launchPending = input.launch = false;
        announce(() => tr('Tableau') + ' ' + (state.level + 1) + '. ' + tr(levels[state.level].hint));
      } else if (event === 'victory') {
        stop();
        setMode('victory');
        canvas.blur();
        startButton.focus({ preventScroll: true });
        announce(() => tr('Victoire !') + ' ' + resultText());
      }
    }

    function keyCode(event) { return event.code || keyCodes[event.key?.toLowerCase()] || keyCodes[event.key]; }
    function onKeydown(event) {
      if (!canRun() || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'Escape' || event.code === 'Escape') {
        event.preventDefault();
        pause({ focus: true });
        return;
      }
      const code = keyCode(event);
      if (leftKeys.includes(code) || rightKeys.includes(code)) {
        event.preventDefault();
        keys.add(code);
        pointerActive = false;
      } else if (launchKeys.includes(code)) {
        event.preventDefault();
        if (!event.repeat) launchPending = true;
      }
    }
    function onKeyup(event) {
      if (!canRun()) return;
      const code = keyCode(event);
      if (leftKeys.includes(code) || rightKeys.includes(code) || launchKeys.includes(code)) {
        keys.delete(code);
        if (!event.altKey && !event.ctrlKey && !event.metaKey) event.preventDefault();
      }
    }

    function trackPointer(event) {
      if (!canRun() || (event.pointerType === 'touch' && drag !== event.pointerId)) return;
      if (drag !== null && event.pointerId !== drag) return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      pointerActive = true;
      if (drag !== null && (Math.abs(pointerX - dragX) > 8 || Math.abs(pointerY - dragY) > 8)) dragged = true;
    }
    function onPointerdown(event) {
      if (!canRun() || event.button !== 0 || drag !== null) return;
      if (event.pointerType === 'touch') {
        drag = event.pointerId;
        dragX = event.clientX; dragY = event.clientY; dragged = false;
        canvas.setPointerCapture?.(drag);
      }
      trackPointer(event);
    }
    function endDrag(event) {
      if (drag !== event.pointerId) return;
      if (event.type === 'pointerup') {
        trackPointer(event);
        if (!dragged) launchPending = true;
      } else if (event.type === 'pointercancel') pointerActive = false;
      drag = null;
    }

    function bindDirection(button, direction) {
      listen(button, 'pointerdown', event => {
        if (!canRun() || event.button !== 0 || (direction < 0 ? leftHold : rightHold) !== null) return;
        event.preventDefault();
        pointerActive = false;
        nudge = direction;
        if (direction < 0) leftHold = event.pointerId; else rightHold = event.pointerId;
        button.setPointerCapture?.(event.pointerId);
      });
      function release(event) {
        if (direction < 0 && leftHold === event.pointerId) leftHold = null;
        if (direction > 0 && rightHold === event.pointerId) rightHold = null;
      }
      listen(button, 'pointerup', release);
      listen(button, 'pointercancel', release);
      listen(button, 'lostpointercapture', release);
      listen(button, 'click', event => {
        if (!canRun() || event.detail !== 0) return;
        pointerActive = false;
        nudge = direction;
      });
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
      world.setReducedMotion(reduced());
      if (!running && !destroyed) {
        syncHud();
        renderer.draw(state, 1, root.dataset.state === 'paused');
      }
    }
    const intersection = new window.IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      visible = entry.isIntersecting && entry.intersectionRatio >= .15;
      if (!visible) pause();
    }, { threshold: [0, .15] });
    intersection.observe(canvas);
    const sizes = new window.ResizeObserver(entries => {
      if (destroyed) return;
      boundsDirty = true;
      if (running) resizeDirty = true;
      else if (renderer.resize(entries[0].contentRect.width)) renderer.draw(state, 1, root.dataset.state === 'paused');
    });
    sizes.observe(canvas);
    listen(startButton, 'click', start);
    bindAction(pauseButton, () => pause({ focus: true }));
    listen(restartButton, 'click', () => { restart(); startButton.focus({ preventScroll: true }); });
    listen(canvas, 'keydown', onKeydown);
    listen(canvas, 'keyup', onKeyup);
    listen(canvas, 'blur', () => pause());
    listen(canvas, 'pointermove', trackPointer);
    listen(canvas, 'pointerdown', onPointerdown);
    listen(canvas, 'pointerup', endDrag);
    listen(canvas, 'pointercancel', endDrag);
    listen(canvas, 'lostpointercapture', endDrag);
    listen(canvas, 'pointerleave', () => { if (drag === null) pointerActive = false; });
    listen(canvas, 'click', event => {
      if (!canRun() || event.pointerType === 'touch' || event.sourceCapabilities?.firesTouchEvents) return;
      if (Number.isFinite(event.clientX)) trackPointer(event);
      launchPending = true;
    });
    bindDirection(leftButton, -1);
    bindDirection(rightButton, 1);
    bindAction(launchButton, () => { launchPending = true; });
    listen(document, 'visibilitychange', () => { if (document.hidden) pause(); });
    listen(window, 'blur', () => { if (!window.lartExhibitionUI?.arcade?.ignoresWindowBlur(root)) pause(); });
    listen(window, 'scroll', () => { boundsDirty = true; }, { passive: true, capture: true });
    listen(window, 'resize', () => { boundsDirty = resizeDirty = true; });
    listen(window, 'lart-lang-change', () => {
      lastLevel = -1; lastBonus = '';
      syncHud();
      if (root.dataset.state !== 'playing') renderOverlay(root.dataset.state);
      status.textContent = notice();
      renderer.setLanguage?.();
      if (!running) renderer.draw(state, 1, root.dataset.state === 'paused');
    });
    listen(window, 'lart-motion-change', motionChanged);
    listen(window, 'lart-dialog-change', () => pause());
    listen(media, 'change', motionChanged);
    listen(window, 'pagehide', event => { if (event.persisted) pause(); else destroy(); });

    function destroy() {
      if (destroyed) return;
      pause();
      destroyed = true;
      intersection.disconnect();
      sizes.disconnect();
      for (const cleanup of cleanups) cleanup();
    }

    setMode('idle');
    status.textContent = notice();
    syncHud();
    renderer.resize(bounds.width);
    renderer.draw(state);
    window.LartSound?.sync();
    return { start, pause, restart, destroy, get running() { return running; }, get state() { return state; },
      get paints() { return renderer.paints; } };
  }

  window.LartVeraCruz.createGame = createGame;
  const root = document.querySelector('#vera-cruz-game');
  if (root) window.LartVeraCruz.game = createGame(root);
})();
