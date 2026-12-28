(() => {
  'use strict';
  if (window.LartSound) return;
  let context = null;
  let output = null;
  let muted = true;
  let available = true;
  let destroyed = false;
  let revision = 0;
  let lastEffect = -Infinity;
  const voices = new Set();
  const comboNotes = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const effects = {
    click: [[620, 0, .035]],
    type: [[880, 0, .025], [660, .045, .025], [880, .09, .025]],
    chime: [[523, 0, .1], [784, .1, .16]],
    jump: [[220, 0, .045], [330, .045, .045], [440, .09, .07]],
    win: [[523, 0, .11], [659, .12, .11], [784, .24, .11], [1047, .36, .24]],
    fail: [[220, 0, .13], [147, .15, .2]],
    oricWall: [[1090, 0, .045, 'triangle', 740, .105]],
    oricPaddle: [[168, 0, .105, 'triangle', 58, .28], [370, 0, .028, 'square', 210, .046]],
    oricArmor: [[235, 0, .13, 'square', 115, .15], [541, .006, .086, 'triangle', 310, .12]],
    oricBreak: [[322, 0, .091, 'sawtooth', 104, .12], [668, .004, .078, 'square', 375, .075], [912, .026, .08, 'triangle']],
    oricArmorBreak: [[177, 0, .135, 'sawtooth', 57, .17], [349, .008, .087, 'square', 138, .10], [783, .022, .11, 'triangle', 498, .12]],
    oricCore: [[205, 0, .20, 'triangle', 44, .25], [481, .011, .13, 'sawtooth', 158, .075], [854, .045, .135, 'triangle', 608, .11]],
    oricChain: [[660, 0, .082, 'triangle', 310, .11], [235, .01, .07, 'square', 125, .056]],
    oricOverdrive: [[523, 0, .09, 'square', 659, .10], [784, .045, .13, 'triangle'], [1175, .092, .18, 'triangle', 1047, .14]]
  };

  function getContext() {
    if (destroyed) return null;
    if (!context) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) throw new Error('Web Audio unavailable');
      context = new Context();
      output = context.createGain();
      output.gain.value = muted ? 0 : .24;
      output.connect(context.destination);
    }
    return context;
  }

  function syncControls() {
    const tr = value => window.lartHistory?.translate?.(value) ?? value;
    const gameText = value => window.lartHistory?.gameText?.(value) ?? value;
    document.querySelectorAll('[data-game-sound-toggle], .sound-toggle').forEach(button => {
      const header = button.classList.contains('sound-toggle');
      const action = available ? (muted ? 'Unmute all sounds' : 'Mute all sounds') : 'Audio unavailable';
      button.setAttribute('aria-pressed', String(!muted));
      button.setAttribute('aria-label', tr(action));
      button.disabled = !available;
      const label = button.querySelector(header ? '.sound-label' : '[data-game-sound-label]');
      if (label) label.textContent = header ? tr(available ? (muted ? 'SOUND OFF' : 'SOUND ON') : 'Audio indisponible') :
        gameText(available ? (muted ? 'Son : coupé' : 'Son : actif') : 'Audio indisponible');
      const translation = button.querySelector('[data-game-sound-english]');
      if (translation) translation.textContent = action;
    });
  }
  function sync() {
    syncControls();
    window.dispatchEvent(new CustomEvent('lart-sound-change', { detail: { muted, available } }));
  }

  async function setMuted(value) {
    const current = ++revision;
    muted = Boolean(value);
    if (destroyed) return;
    try {
      if (!muted) {
        const audio = getContext();
        if (audio.state !== 'running') await audio.resume();
      }
      if (current !== revision || destroyed) return;
      if (output) {
        output.gain.cancelScheduledValues(context.currentTime);
        output.gain.setTargetAtTime(muted ? 0 : .24, context.currentTime, .015);
      }
      if (muted) stopVoices();
    } catch {
      if (current !== revision || destroyed) return;
      muted = true;
      available = false;
    }
    sync();
  }

  function stopVoices() {
    for (const voice of voices) {
      try { voice.stop(); } catch {}
      voice.disconnect();
    }
    voices.clear();
  }

  function play(name = 'click', streak = 0) {
    if (muted || destroyed || !available || document.hidden || !effects[name]) return;
    try {
      const audio = getContext();
      if (audio.state !== 'running') return;
      if ((name === 'click' || name === 'type') && audio.currentTime - lastEffect < .03) return;
      lastEffect = audio.currentTime;
      const note = Math.min(comboNotes.length - 1, Math.max(0, Math.floor(streak || 0) - 1));
      const pitch = 2 ** (comboNotes[note] / 12);
      for (const [frequency, delay, duration, wave, endFrequency, volume = .16] of effects[name]) {
        if (voices.size >= 36) break;
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const start = audio.currentTime + delay;
        oscillator.type = wave || (name === 'type' ? 'square' : 'triangle');
        oscillator.frequency.value = frequency * pitch;
        if (endFrequency) {
          oscillator.frequency.setValueAtTime(frequency * pitch, start);
          oscillator.frequency.exponentialRampToValueAtTime(endFrequency * pitch, start + duration);
        }
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(volume, start + .004);
        gain.gain.exponentialRampToValueAtTime(.001, start + duration);
        oscillator.connect(gain);
        gain.connect(output);
        voices.add(oscillator);
        oscillator.onended = () => {
          voices.delete(oscillator);
          oscillator.disconnect();
          gain.disconnect();
        };
        oscillator.start(start);
        oscillator.stop(start + duration + .01);
      }
    } catch {
      muted = true;
      available = false;
      sync();
    }
  }

  function onClick(event) {
    if (event.target.closest('[data-game-sound-toggle], .sound-toggle')) void setMuted(!muted);
  }
  function onVisibility() {
    if (!context || destroyed) return;
    stopVoices();
    const operation = document.hidden ? context.suspend() : (!muted ? context.resume() : null);
    operation?.catch(() => {});
  }
  function onPageHide(event) {
    if (event.persisted) return;
    window.LartSound.destroy();
  }
  window.LartSound = {
    get muted() { return muted; },
    get output() { return output; },
    getContext, setMuted, play, sync,
    destroy() {
      destroyed = true;
      revision++;
      stopVoices();
      document.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('lart-lang-change', syncControls);
      if (context) context.close().catch(() => {});
    }
  };
  document.addEventListener('click', onClick);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('lart-lang-change', syncControls);
  sync();
})();
