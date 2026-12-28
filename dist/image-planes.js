(() => {
  'use strict';
  window.createImagePlanes = ({ THREE, isReduced, isDesktop, pointerQuery, isDialogOpen = () => false }) => {
    if (!THREE) return { destroy() { } };
    const controllers = new Map(), pendingDisposals=new Map(), frames=window.museumFrames;
    const {damp,blend,response}=globalThis.museumMotion;
    let suspended = false, destroyed = false;
    const allowed = () => !destroyed && !suspended && !document.hidden && !isReduced() && !isDialogOpen() && isDesktop() && pointerQuery.matches;
    function disposeResources(dispose,whenIdle){
      if(!whenIdle||!window.requestIdleCallback||!window.cancelIdleCallback){dispose();return;}
      const task=window.requestIdleCallback(()=>{pendingDisposals.delete(task);dispose();},{timeout:900});
      pendingDisposals.set(task,dispose);
    }
    function flushDisposals(){
      for(const [task,dispose] of pendingDisposals){window.cancelIdleCallback(task);dispose();}
      pendingDisposals.clear();
    }
    const intersection = new IntersectionObserver(entries => {
      entries.forEach(entry => controllers.get(entry.target)?.setVisible(entry.isIntersecting));
    }, { rootMargin: '0px' });
    const sizes = new ResizeObserver(entries => {
      entries.forEach(entry => controllers.get(entry.target)?.queueSize());
    });
    for (const container of document.querySelectorAll('.image-distort')) {
      const image = container.querySelector('img'); if (!image) continue;
      let renderer = null, scene = null, camera = null, material = null, texture = null, geometry = null;
      let visible = false, hover = false, lost = false, frame = 0, elapsed = 0, dirty = false;
      let lastWidth = 0, lastHeight = 0, lastRatio = 0;
      let width=0,height=0,startTask=null;
      const pointerGeometry = window.createFrameGeometry(container), bounds = pointerGeometry.bounds, pointer = new Float32Array(2);
      let pointerPending = false; pointerGeometry.setActive(false);
      const clock = globalThis.createFrameClock();
      const target = new THREE.Vector2(.5, .5);
      function stop() { frames.cancelAnimationFrame(frame); frame = 0; clock.reset(); }
      function cancelSize(){frames.cancel(measureSize);frames.cancel(resize);}
      function cancelStart(){if(startTask!==null){window.cancelIdleCallback(startTask);startTask=null;}}
      function release(whenIdle=false) {
        stop();cancelStart();cancelSize();container.classList.remove('webgl-ready');
        if (renderer) {
          const canvas = renderer.domElement;
          canvas.removeEventListener('webglcontextlost', onLost);
          canvas.removeEventListener('webglcontextrestored', onRestored);
          canvas.remove();
          const resources=[geometry,material,texture], previous=renderer;
          disposeResources(()=>{
            resources.forEach(resource=>resource?.dispose());
            previous.dispose();previous.forceContextLoss?.();
          },whenIdle);
        }
        renderer = scene = camera = material = texture = geometry = null;
        lost = false; dirty = pointerPending = false; lastWidth = lastHeight = lastRatio = 0;
      }
      function onLost(event) {
        event.preventDefault();lost=true;stop();cancelSize();pointerGeometry.setActive(false);container.classList.remove('webgl-ready');
      }
      function onRestored() {
        lost=false;dirty=true;lastWidth=0;sync();
      }
      function resize() {
        if (!allowed()) { release(); return; }
        if (!renderer || lost) return;
        const ratio=Math.min(devicePixelRatio||1,1.25,Math.sqrt(650000/(width*height)));
        if(width===lastWidth&&height===lastHeight&&ratio===lastRatio)return;
        lastWidth=width;lastHeight=height;lastRatio=ratio;
        renderer.setDrawingBufferSize(width,height,ratio);
        material.uniforms.uPlaneAspect.value = width / height; dirty = true;
        if (visible) queue();
      }
      function measureSize(){
        width=Math.max(1,container.clientWidth);height=Math.max(1,container.clientHeight);
        if(renderer)frames.write(resize);
      }
      const queueSize=()=>{if(visible&&hover&&allowed()&&!lost)frames.read(measureSize);};
      function start() {
        if (renderer || !hover || !visible || !allowed() || !image.complete || !image.naturalWidth) return;
        try {
          measureSize();
          renderer = window.createMuseumRenderer({ THREE, alpha: true });
          if (!renderer) return;
          renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
          renderer.domElement.setAttribute('aria-hidden', 'true');
          const source = document.createElement('canvas'), pixelArt = image.classList.contains('pixel-art');
          const scale = pixelArt ? 1 : Math.min(1, 1280 / image.naturalWidth, 1280 / image.naturalHeight, Math.sqrt(1000000 / (image.naturalWidth * image.naturalHeight)));
          source.width = Math.max(1, Math.round(image.naturalWidth * scale));
          source.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = source.getContext('2d'); if (!context) throw new Error('Image texture canvas unavailable');
          context.drawImage(image, 0, 0, source.width, source.height);
          texture = new THREE.CanvasTexture(source); texture.colorSpace = THREE.NoColorSpace;
          texture.minFilter=pixelArt?THREE.NearestFilter:THREE.LinearFilter;
          if(pixelArt)texture.magFilter=THREE.NearestFilter;
          texture.generateMipmaps=false;
          material = new THREE.ShaderMaterial({
            uniforms: { uTexture: { value: texture }, uMouse: { value: new THREE.Vector2(.5, .5) }, uStrength: { value: 0 }, uTime: { value: 0 }, uImageAspect: { value: image.naturalWidth / image.naturalHeight }, uPlaneAspect: { value: 1 } },
            vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
            fragmentShader: 'precision highp float;varying vec2 vUv;uniform sampler2D uTexture;uniform vec2 uMouse;uniform float uStrength,uTime,uImageAspect,uPlaneAspect;void main(){vec2 uv=vUv;vec2 scale=vec2(min(uPlaneAspect/uImageAspect,1.),min(uImageAspect/uPlaneAspect,1.));uv=(uv-.5)*scale+.5;vec2 offset=vUv-uMouse;float d=length(offset);float ripple=sin(d*22.-uTime*2.)*exp(-d*5.)*uStrength*.013;uv+=offset/(d+.18)*ripple;gl_FragColor=texture2D(uTexture,clamp(uv,vec2(.001),vec2(.999)));}'
          });
          geometry = new THREE.PlaneGeometry(2, 2); scene = new THREE.Scene();
          scene.add(new THREE.Mesh(geometry, material)); camera = new THREE.Camera();
          renderer.domElement.addEventListener('webglcontextlost', onLost);
          renderer.domElement.addEventListener('webglcontextrestored', onRestored);
          container.insertBefore(renderer.domElement, image.nextSibling);
          resize();dirty=true;
        } catch { release(); }
      }
      function queueStart() {
        if(renderer||startTask!==null||!image.complete||!image.naturalWidth)return;
        if(window.requestIdleCallback&&window.cancelIdleCallback){
          startTask=window.requestIdleCallback(()=>{startTask=null;start();},{timeout:160});
        }else start();
      }
      function draw(time) {
        frame = 0;
        if (!renderer || !visible || !allowed() || lost) { clock.reset(); return; }
        if (pointerPending && bounds[2] && bounds[3]) { target.set((pointer[0] - bounds[0]) / bounds[2], 1 - (pointer[1] - bounds[1]) / bounds[3]); pointerPending = false; }
        const dt = clock.step(time); elapsed += dt;
        const strength = material.uniforms.uStrength;
        strength.value = damp(strength.value, hover ? 1 : 0, response.scroll, dt);
        material.uniforms.uMouse.value.lerp(target, blend(response.plane,dt));
        material.uniforms.uTime.value = elapsed;
        renderer.render(scene, camera); dirty = false;
        if(!container.classList.contains('webgl-ready'))container.classList.add('webgl-ready');
        if (hover || strength.value > .005) frame = frames.requestAnimationFrame(draw); else clock.reset();
      }
      function queue() { if (!frame && renderer && visible && allowed() && !lost) frame = frames.requestAnimationFrame(draw); }
      function sync() {
        if (isDialogOpen()) hover = false;
        stop();
        pointerGeometry.setActive(allowed() && visible && hover);
        if (!allowed()) { release(isDialogOpen()&&!suspended&&!document.hidden); return; }
        if (visible && hover) {queueSize();queueStart();}
        if (visible && (hover || dirty || material?.uniforms.uStrength.value > .005)) queue();
      }
      function enter(event) {
        if(event?.pointerType==='touch'||!visible||!allowed())return;
        hover=true;pointerGeometry.setActive(true);queueSize();queueStart();queue();
      }
      function leave() { hover = false; cancelStart();pointerGeometry.setActive(false); queue(); }
      function move(event) {
        if (!hover || !allowed()) return;
        pointer[0] = event.clientX; pointer[1] = event.clientY; pointerPending = true; queue();
      }
      function loaded() { if (visible && hover) { queueStart(); queue(); } }
      container.addEventListener('pointerenter', enter);
      container.addEventListener('pointerleave', leave);
      container.addEventListener('pointermove', move, { passive: true });
      image.addEventListener('load', loaded);
      controllers.set(container, {
        setVisible(value) { visible = value; if (!value) { hover = false; pointerGeometry.setActive(false);release(!document.hidden); } else sync(); },
        queueSize, sync,
        destroy() {
          release();pointerGeometry.destroy();container.removeEventListener('pointerenter', enter);
          container.removeEventListener('pointerleave', leave); container.removeEventListener('pointermove', move);
          image.removeEventListener('load', loaded);
        }
      });
      intersection.observe(container);sizes.observe(container);
    }
    const sync = () => controllers.forEach(controller => controller.sync());
    addEventListener('lart-dialog-change', sync);addEventListener('lart-arcade-change',sync);addEventListener('lart-menu-change',sync);
    const hide = () => { suspended = true; sync(); flushDisposals(); };
    const show = () => { suspended = false; sync(); };
    document.addEventListener('visibilitychange', sync);
    addEventListener('lart-motion-change', sync); addEventListener('pagehide', hide); addEventListener('pageshow', show);
    pointerQuery.addEventListener('change', sync);
    return {
      destroy() {
        if (destroyed) return; destroyed = true; intersection.disconnect(); sizes.disconnect();
        controllers.forEach(controller => controller.destroy()); controllers.clear();flushDisposals();
        removeEventListener('lart-dialog-change', sync);removeEventListener('lart-arcade-change',sync);removeEventListener('lart-menu-change',sync);
        document.removeEventListener('visibilitychange', sync);
        removeEventListener('lart-motion-change', sync); removeEventListener('pagehide', hide); removeEventListener('pageshow', show);
        pointerQuery.removeEventListener('change', sync);
      }
    };
  };
})();
