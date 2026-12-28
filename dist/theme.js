(() => {
  'use strict';
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  const storageKey = 'lart-theme';
  const linen = '#F2ECE1', midnight = '#1C1C1C', burgundy = '#800020';
  const darkBurgundyInk = '#D37D92';
  const palettes = Object.freeze({
    light: Object.freeze({ background:linen, foreground:midnight, plot:burgundy }),
    dark: Object.freeze({ background:midnight, foreground:linen, plot:darkBurgundyInk })
  });
  const listeners = new Set();
  let mode = 'light';
  try { if (window.localStorage.getItem(storageKey) === 'dark') mode = 'dark'; } catch {}

  function apply() {
    root.dataset.theme = mode;
    if (meta) meta.content = palettes[mode].background;
  }
  apply();

  window.lartPalette = {
    subscribe(listener) {
      listeners.add(listener);
      listener(palettes[mode]);
      return () => listeners.delete(listener);
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.querySelector('[data-theme-toggle]');
    if (!button) return;
    const syncButton = () => button.setAttribute('aria-pressed', String(mode === 'dark'));
    button.addEventListener('click', () => {
      mode = mode === 'dark' ? 'light' : 'dark';
      try { window.localStorage.setItem(storageKey, mode); } catch {}
      apply();
      syncButton();
      for (const listener of listeners) listener(palettes[mode]);
      window.dispatchEvent(new Event('lart-theme-change'));
    });
    syncButton();
    button.hidden = false;
  }, { once:true });
})();
