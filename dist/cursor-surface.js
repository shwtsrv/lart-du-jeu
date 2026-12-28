(() => {
  'use strict';
  const rgb = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)$/;
  const stops = /\b(?:rgba?|color|lab|lch|oklab|oklch)\([^()]+\)|\btransparent\b/g;
  const override = '[data-cursor-theme="light"],[data-cursor-theme="dark"]';
  const detail = 'img,video,canvas,iframe';
  const transparent = [0, 0, 0, 0];
  const linear = value => {
    const channel = value / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  };
  const luminance = (r, g, b) => .2126 * linear(r) + .7152 * linear(g) + .0722 * linear(b);

  window.createCursorSurface = () => {
    const size = 48;
    const scratch = document.createElement('canvas');
    scratch.width = scratch.height = size;
    let context = scratch.getContext('2d', {willReadFrequently:true});
    const imageCache = new WeakMap(), geometry = new WeakMap(), paintCache = new Map();

    function color(value) {
      const match = rgb.exec(value);
      if (match) return [+match[1], +match[2], +match[3], +(match[4] ?? 1)];
      if (!context || !value || value === 'transparent') return transparent;
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = 'transparent';
      context.fillStyle = value;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a / 255];
    }

    function gradient(value) {
      if (paintCache.has(value)) return paintCache.get(value);
      const colors = value.includes('gradient(') && !/(?:url|image-set|paint|cross-fade)\(/.test(value)
        ? value.match(stops)?.map(color) : null;
      let result = null;
      if (colors?.length) {
        let r = 0, g = 0, b = 0, a = 0, darkest = 1, lightest = 0;
        for (const [red, green, blue, alpha] of colors) {
          r += red * alpha; g += green * alpha; b += blue * alpha; a += alpha;
          if (alpha < .2) continue;
          const light = luminance(red, green, blue);
          darkest = Math.min(darkest, light); lightest = Math.max(lightest, light);
        }
        result = {paint:a ? [r/a, g/a, b/a, a/colors.length] : transparent, varied:lightest-darkest>.28};
      }
      if (paintCache.size >= 64) paintCache.clear();
      paintCache.set(value, result);
      return result;
    }

    function imageAt(image, style, x, y, measure) {
      if (!context || !image.complete || !image.naturalWidth) return null;
      const src = image.currentSrc || image.src;
      let sample = imageCache.get(image);
      if (sample?.src !== src) {
        let pixels = null;
        try {
          context.clearRect(0, 0, size, size);
          context.drawImage(image, 0, 0, size, size);
          pixels = context.getImageData(0, 0, size, size).data;
        } catch {
          scratch.width = size;
          context = scratch.getContext('2d', {willReadFrequently:true});
        }
        sample = {src, pixels};
        imageCache.set(image, sample);
      }
      if (!sample.pixels) return null;
      let rect=geometry.get(image);
      if(!rect||measure){rect=image.getBoundingClientRect();geometry.set(image,rect);}
      let width = rect.width, height = rect.height;
      const fit = style.objectFit;
      if (fit && fit !== 'fill') {
        const contain = Math.min(width/image.naturalWidth, height/image.naturalHeight);
        const scale = fit === 'cover' ? Math.max(width/image.naturalWidth, height/image.naturalHeight)
          : fit === 'none' ? 1 : fit === 'scale-down' ? Math.min(1, contain) : contain;
        width = image.naturalWidth * scale; height = image.naturalHeight * scale;
      }
      const [posX, posY] = (style.objectPosition || '50% 50%').split(' ');
      const offset = (pos, extra) => pos?.endsWith('%') ? extra * parseFloat(pos)/100
        : pos?.endsWith('px') ? parseFloat(pos) : extra/2;
      const u = (x - rect.left - offset(posX, rect.width-width)) / width;
      const v = (y - rect.top - offset(posY, rect.height-height)) / height;
      if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return transparent;
      const index = (Math.floor(v*size)*size + Math.floor(u*size))*4;
      return [sample.pixels[index], sample.pixels[index+1], sample.pixels[index+2], sample.pixels[index+3]/255];
    }

    return (stack, x, y, measure) => {
      const hit = stack[0];
      const explicit = hit?.closest(override)?.dataset.cursorTheme;
      if (explicit) return {theme:explicit, varied:Boolean(hit.closest(detail))};
      let red = 0, green = 0, blue = 0, rest = 1, varied = false;
      function composite([r, g, b, a], opacity) {
        const weight = rest * a * opacity;
        red += r * weight; green += g * weight; blue += b * weight; rest -= weight;
      }
      function read(element) {
        const style = getComputedStyle(element);
        const opacity = Number(style.opacity || 1);
        if (opacity < .02) return;
        if (element.matches('img')) {
          varied = true;
          const pixel = imageAt(element, style, x, y, measure);
          if (pixel) composite(pixel, opacity);
        } else if (element.matches(detail)) varied = true;
        const image = style.backgroundImage;
        if (rest > .01 && image && image !== 'none') {
          const layer = gradient(image);
          if (layer) { composite(layer.paint, opacity); varied ||= layer.varied; }
          else varied = true;
        }
        if (rest > .01) composite(color(style.backgroundColor), opacity);
      }
      for (const element of stack) {
        read(element);
        if (rest < .01) break;
      }
      for (let ancestor = hit?.parentElement; rest > .01 && ancestor; ancestor = ancestor.parentElement) {
        if (!stack.includes(ancestor)) read(ancestor);
      }
      return {theme:luminance(red+242*rest, green+236*rest, blue+225*rest) < .2 ? 'dark' : 'light', varied};
    };
  };
})();
