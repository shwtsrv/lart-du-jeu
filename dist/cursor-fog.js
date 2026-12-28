(() => {
  'use strict';
  window.createCursorFog = canvas => {
    const context = canvas?.getContext('2d', {alpha:true});
    if (!context) return null;
    const limit = 80, stride = 9;
    const particles = new Float32Array(limit * stride), bounds = new Float32Array(4);
    let index = 0, width = 0, height = 0, ratio = 1, dirty = false, awake = false;
    let previousX = 0, previousY = 0, previousTime = 0, previousTone = '', anchored = false, carry = 0;

    function sprite(rgb) {
      const image = document.createElement('canvas');
      image.width = image.height = 128;
      const brush = image.getContext('2d');
      if (!brush) return null;
      const gradient = brush.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [position, opacity] of [[0,.85],[.25,.60],[.58,.2],[1,0]]) {
        gradient.addColorStop(position, `rgba(${rgb},${opacity})`);
      }
      brush.fillStyle = gradient;
      brush.fillRect(0, 0, 128, 128);
      return image;
    }
    const sprites = [sprite('48,67,98'), sprite('186,219,255')];
    if (sprites.some(image => !image)) return null;

    function clear() {
      if (dirty) context.clearRect(bounds[0], bounds[1], bounds[2]-bounds[0], bounds[3]-bounds[1]);
      dirty = awake = anchored = false;
      particles.fill(0);
    }

    function resize(w, h, density) {
      const next = Math.min(density, 1, Math.sqrt(900000/Math.max(1, w*h)));
      if (w === width && h === height && next === ratio) return;
      clear();
      width = w; height = h; ratio = next;
      canvas.width = Math.ceil(width*ratio); canvas.height = Math.ceil(height*ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    function track(x, y, now, tone) {
      if (anchored && tone === previousTone) {
        const dx = x-previousX, dy = y-previousY, distance = Math.hypot(dx, dy);
        if (distance < .35) return;
        const speed = Math.min(distance/Math.max(1, now-previousTime)/2, 1);
        const spacing=Math.max(6,distance/24);
        const vx = dx/distance, vy = dy/distance;
        for (let along=spacing-carry;along<=distance;along+=spacing) {
          const offset = index*stride, side = Math.random()-.5;
          index = (index+1)%limit;
          particles[offset] = previousX + vx*along - vy*side*1.5;
          particles[offset+1] = previousY + vy*along + vx*side*1.5;
          particles[offset+2] = -vx*(2+speed*2)-vy*side*5;
          particles[offset+3] = -vy*(2+speed*2)+vx*side*5-1;
          particles[offset+4] = 9+speed*4+Math.random()*2;
          particles[offset+6] = .32+Math.random()*.12;
          particles[offset+5] = particles[offset+6]+Math.min(.05,Math.max(0,(now-previousTime)*.001))*along/distance;
          particles[offset+7] = Math.random()*Math.PI*2;
          particles[offset+8] = Number(tone === 'dark');
          awake = true;
        }
        carry=(carry+distance)%spacing;
      } else carry=0;
      anchored = true; previousX = x; previousY = y; previousTime = now; previousTone = tone;
    }

    function paint(dt) {
      if (!awake) return false;
      if (dirty) context.clearRect(bounds[0], bounds[1], bounds[2]-bounds[0], bounds[3]-bounds[1]);
      dirty = false;
      for (let offset = 0; offset < particles.length; offset += stride) {
        if (particles[offset+5] <= 0) continue;
        const life = Math.max(0, particles[offset+5]-dt);
        particles[offset+5] = life;
        if (!life) continue;
        const ttl = particles[offset+6], age = Math.max(0,ttl-life), progress = age/ttl;
        const travel=Math.min(dt,age);
        particles[offset] += particles[offset+2]*travel; particles[offset+1] += particles[offset+3]*travel;
        const radius = particles[offset+4]*(1+progress*.2), phase = particles[offset+7];
        const x = particles[offset]+Math.sin(phase+age*2.1)*age*2-radius;
        const y = particles[offset+1]+Math.cos(phase+age*1.7)*age*1.5-radius;
        const right = x+radius*2+2, bottom = y+radius*2+2;
        if (!dirty) {
          bounds[0] = x-2; bounds[1] = y-2; bounds[2] = right; bounds[3] = bottom;
          dirty = true;
        } else {
          bounds[0] = Math.min(bounds[0], x-2); bounds[1] = Math.min(bounds[1], y-2);
          bounds[2] = Math.max(bounds[2], right); bounds[3] = Math.max(bounds[3], bottom);
        }
        const tone = particles[offset+8];
        context.globalAlpha = (tone ? .19 : .13)*Math.min(age/.025, 1)*(1-progress)**1.6;
        context.drawImage(sprites[tone], x, y, radius*2, radius*2);
      }
      context.globalAlpha = 1;
      awake = dirty;
      return awake;
    }

    return {resize, track, paint, clear, breakTrail(){anchored = false;}, destroy(){
      clear();
      for (const image of sprites) image.width = image.height = 1;
      canvas.width = canvas.height = 1;
    }};
  };
})();
