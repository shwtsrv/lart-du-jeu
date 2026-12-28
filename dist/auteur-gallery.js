(() => {
  'use strict';
  const clamp = (number, min, max) => Math.min(max, Math.max(min, number));
  const depth = [[76,22],[-38,-28],[96,32],[-48,-28],[72,14]];

  function createAuteurGallery({ gsap, scrollTo, headerHeight, isReduced, isAvailable, followFocus }) {
    const pin = document.querySelector('.gallery-pin');
    if (!pin) return { setup() {}, reset() {}, cancelDrag() {} };
    const viewport = pin.querySelector('.gallery-window');
    const track = pin.querySelector('.gallery-track');
    const count = pin.querySelector('.gallery-count');
    const meter = pin.querySelector('.gallery-progress span');
    const prev = pin.querySelector('.gallery-prev'), next = pin.querySelector('.gallery-next');
    const cards = [...track.querySelectorAll('.exhibit-card')];
    const pieces = cards.map(card => card.querySelector('.gallery-piece'));
    const frames = window.museumFrames;
    let context = null, trigger = null, drag = null, suppressClick = false, resetClick;
    let width = 0, distance = 0, centers = [], stops = [], index = -1, position = 0, requested = null;
    const format = value => String(value).padStart(2, '0');
    const readScroll = () => window.scrollY;

    function measure() {
      width = viewport.clientWidth;
      distance = Math.max(0, track.scrollWidth - width);
      centers = cards.map(card => card.offsetLeft + card.offsetWidth / 2);
      stops = centers.map(center => clamp(center - width / 2, 0, distance));
      stops[0] = 0;
      stops[stops.length - 1] = distance;
      frames.write(sync);
    }

    function draw(left) {
      if (!width || !isAvailable()) return;
      position = clamp(left, 0, distance);
      const progress = distance ? position / distance : 0;
      let closest = 0;
      for (let i = 1; i < stops.length; i++) {
        if (Math.abs(position - stops[i]) < Math.abs(position - stops[closest])) closest = i;
      }
      if (closest !== index) {
        index = closest;
        count.textContent = format(index + 1) + ' / ' + format(cards.length);
        window.dispatchEvent(new Event('lart-gallery-change'));
      }
      if (requested !== null && Math.abs(position - stops[requested]) <= 2) requested = null;
      const selected = requested ?? index;
      prev.disabled = selected <= 0;
      next.disabled = selected >= cards.length - 1;
      meter.style.transform = 'scaleX(' + Math.max(.025, progress) + ')';
      if (isReduced()) return;
      pieces.forEach((piece, i) => {
        const relative = clamp((centers[i] - position - width / 2) / width, -.85, .85);
        const [x, y] = depth[i];
        piece.style.setProperty('--piece-x', Math.round(relative * (trigger ? x : 0)) + 'px');
        piece.style.setProperty('--piece-y', Math.round(relative * (trigger ? y : 0)) + 'px');
        piece.style.setProperty('--art-pan', Math.round(relative * (trigger ? -x * .36 : -18)) + 'px');
      });
    }

    function sync() {
      draw(trigger ? trigger.animation.progress() * distance : viewport.scrollLeft);
    }
    const queueMeasure = () => frames.read(measure);
    const queueSync = () => frames.write(sync);
    const settle = () => { requested = null; queueSync(); };
    new ResizeObserver(queueMeasure).observe(viewport);

    function goTo(index, immediate = false) {
      if (!isAvailable() || !Number.isInteger(index) || index < 0 || index >= cards.length || !stops.length) return;
      const left = stops[index];
      if (trigger) {
        const fraction = distance ? left / distance : 0;
        scrollTo(trigger.start + (trigger.end - trigger.start) * fraction, { immediate, duration: 1.05 });
        if (immediate) trigger.animation.progress(fraction);
      } else {
        viewport.scrollTo({ left, behavior: immediate || isReduced() ? 'instant' : 'smooth' });
      }
      requested = index;
      prev.disabled = index === 0;
      next.disabled = index === cards.length - 1;
      queueSync();
    }

    function cancelDrag() {
      drag = null;
      suppressClick = false;
      clearTimeout(resetClick);
      pin.classList.remove('is-dragging');
    }

    function beginDrag(event) {
      if (event.button !== 0 || event.pointerType !== 'mouse' || isReduced() || !isAvailable()) return;
      cancelDrag();
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: trigger ? readScroll() : viewport.scrollLeft, delta: 0 };
    }

    function applyDrag() {
      if (!drag || !suppressClick) return;
      if (trigger && distance) {
        const top = drag.start - drag.delta * (trigger.end - trigger.start) / distance;
        scrollTo(clamp(top, trigger.start, trigger.end), { immediate: true });
      } else viewport.scrollLeft = drag.start - drag.delta;
    }

    function moveDrag(event) {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!suppressClick && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { cancelDrag(); return; }
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
        suppressClick = true;
        pin.classList.add('is-dragging');
        requested = null;
      }
      if (!suppressClick) return;
      drag.delta = dx;
      frames.write(applyDrag);
    }

    function endDrag(event) {
      if (!drag || event.pointerId !== drag.id) return;
      applyDrag();
      drag = null;
      pin.classList.remove('is-dragging');
      resetClick = setTimeout(() => { suppressClick = false; }, 0);
    }

    viewport.addEventListener('scroll', queueSync, { passive: true });
    viewport.addEventListener('scrollend', settle, { passive: true });
    viewport.addEventListener('wheel', settle, { passive: true });
    viewport.addEventListener('pointerdown', beginDrag);
    viewport.addEventListener('click', event => {
      if (suppressClick) { event.preventDefault(); event.stopPropagation(); }
    }, true);
    viewport.addEventListener('dragstart', event => event.preventDefault());
    window.addEventListener('pointermove', moveDrag, { passive: true });
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', cancelDrag);
    window.addEventListener('blur', cancelDrag);
    window.addEventListener('pagehide', cancelDrag);
    for (const event of ['lart-dialog-change', 'lart-menu-change', 'lart-arcade-change']) {
      window.addEventListener(event, () => { cancelDrag(); queueSync(); });
    }
    document.addEventListener('visibilitychange', () => { cancelDrag(); queueSync(); });
    prev.addEventListener('click', () => goTo(clamp((requested ?? index) - 1, 0, cards.length - 1)));
    next.addEventListener('click', () => goTo(clamp((requested ?? index) + 1, 0, cards.length - 1)));
    cards.forEach((card, i) => card.addEventListener('focusin', () => {
      if (!trigger || !followFocus()) return;
      const screenX = centers[i] - position;
      if (screenX < width * .2 || screenX > width * .8) goTo(i, true);
    }));

    function reset() {
      cancelDrag();
      context?.revert();
      trigger = context = null;
      requested = null;
      pin.classList.remove('is-pinning', 'is-panorama');
      for (const piece of pieces) {
        for (const name of ['--piece-x', '--piece-y', '--art-pan']) piece.style.removeProperty(name);
      }
    }

    function setup({ animated }) {
      if (animated) {
        viewport.scrollLeft = 0;
        pin.classList.add('is-panorama');
        context = gsap.context(() => {
          const tween = gsap.to(track, {
            x: () => -Math.max(0, track.scrollWidth - viewport.clientWidth),
            ease: 'none',
            onUpdate() { draw(this.progress() * distance); },
            scrollTrigger: {
              trigger: pin, start: () => 'top ' + headerHeight() + 'px',
              end: () => '+=' + Math.max(1, (track.scrollWidth - viewport.clientWidth) * .94),
              pin: true, scrub: .68, invalidateOnRefresh: true, anticipatePin: 1,
              onRefresh: queueMeasure,
              onToggle: self => pin.classList.toggle('is-pinning', self.isActive)
            }
          });
          trigger = tween.scrollTrigger;
          gsap.to('.gallery-intro-main', {
            yPercent: -13, ease: 'none',
            scrollTrigger: { trigger: '.gallery-intro', start: 'top top', end: 'bottom top', scrub: true }
          });
        });
      }
      queueMeasure();
    }

    queueMeasure();
    return { setup, reset, cancelDrag, goTo, get index() { return Math.max(0, index); } };
  }

  window.createAuteurGallery = createAuteurGallery;
})();
