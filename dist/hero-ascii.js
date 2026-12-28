(() => {
  'use strict';
  window.createHeroAscii=({isReduced,isDialogOpen,isOpening=()=>!document.documentElement.classList.contains('ready'),onFirstPaint=()=>{}})=>{
    const host=document.querySelector('.hero-ascii');
    const hero=document.querySelector('#entrance');
    let canvas=document.querySelector('#hero-ascii-canvas');
    if(!host||!hero||!canvas){onFirstPaint();return {destroy(){}};}
    const clock=globalThis.createFrameClock(),frames=window.museumFrames;
    const {blend,response}=globalThis.museumMotion;
    const root=document.documentElement,atlas=document.createElement('canvas');
    const finePointer=window.matchMedia?.('(hover:hover) and (pointer:fine)');
    atlas.width=16*16;atlas.height=24*4;
    const brush=atlas.getContext('2d');
    if(!brush){onFirstPaint();return {destroy(){}};}
    const geometry=window.createFrameGeometry(host),bounds=geometry.bounds;
    const point=new Float32Array(3),state=new Float32Array(3);
    const pointMessage={type:'pointer',point:null};
    let transferPoint=new Float32Array(3),pointDirty=false,inputFrame=0;
    let renderer=null,worker=null,workerReady=false,transferred=false,atlasVersion=0,atlasPending=false;
    let width=0,height=0,ratio=1,frame=0,elapsed=0;
    let measuredWidth=0,measuredHeight=0;
    let visible=false,suspended=false,destroyed=false,workerRunning=null,workerReduced=null;
    let paintVersion=0,lastReduced=isReduced(),firstPaint=false;
    const canRun=()=>!destroyed&&!suspended&&!document.hidden&&visible&&!isReduced()&&!isOpening()&&!isDialogOpen()&&!root.classList.contains('is-game-fullscreen')&&!root.classList.contains('is-game-focused');
    function makeAtlas(){
      const ramp=' .,:;i1tfLCG08@#';
      const styles=getComputedStyle(host);
      const ink=styles.getPropertyValue('--accent-primary').trim()||'#002FA7';
      const tones=['--ascii-atmosphere','--ascii-terrain','--ascii-highlight','--ascii-signal'];
      brush.clearRect(0,0,atlas.width,atlas.height);
      const mono=styles.getPropertyValue('--font-mono').trim()||'monospace';
      brush.font='500 20px '+mono;brush.textAlign='center';brush.textBaseline='middle';
      for(let tone=0;tone<tones.length;tone++){
        brush.fillStyle=styles.getPropertyValue(tones[tone]).trim()||ink;
        brush.globalAlpha=tone===0?.52:1;
        for(let i=1;i<ramp.length;i++)brush.fillText(ramp[i],i*16+8,tone*24+12);
      }
      brush.globalAlpha=1;
    }
    function pendingPaint(){host.classList.remove('is-ascii-ready');return ++paintVersion;}
    function ready(version){
      if(destroyed||atlasPending||version!==paintVersion||!width||!height)return;
      if(!host.classList.contains('is-ascii-ready'))host.classList.add('is-ascii-ready');
      signalFirstPaint();
    }
    function signalFirstPaint(){if(!firstPaint){firstPaint=true;onFirstPaint();}}
    function paint(still=false){
      if(renderer&&renderer.paint(elapsed,state[0],state[1],state[2],still||isReduced()))ready(paintVersion);
    }
    function stop(){frames.cancelAnimationFrame(frame);frame=0;clock.reset();}
    function tick(now){
      frame=0;if(!canRun()){clock.reset();return;}
      const dt=clock.step(now);elapsed+=dt;
      const amount=blend(response.artwork,dt);
      for(let i=0;i<3;i++)state[i]+=(point[i]-state[i])*amount;
      paint();queue();
    }
    function queue(){if(!worker&&renderer&&!frame&&canRun())frame=frames.requestAnimationFrame(tick);}
    function sync(){
      const running=canRun(),reduced=isReduced();
      geometry.setActive(running&&finePointer?.matches!==false);
      if(!running){frames.cancelAnimationFrame(inputFrame);inputFrame=0;point.fill(0);pointDirty=true;}
      const changed=reduced!==lastReduced;lastReduced=reduced;
      if(changed&&reduced)pendingPaint();
      if(workerReady){
        if(running!==workerRunning||reduced!==workerReduced){worker.postMessage({type:'state',running,reduced,version:paintVersion});workerRunning=running;workerReduced=reduced;}
      }else if(!worker){if(running)queue();else{stop();if(changed&&reduced)paint(true);}}
    }
    function measure(){
      measuredWidth=Math.round(host.clientWidth);measuredHeight=Math.round(host.clientHeight);
    }
    function resize(){
      if(destroyed)return;
      const nextW=measuredWidth,nextH=measuredHeight;
      const nextRatio=Math.min(devicePixelRatio||1,1.25,Math.sqrt(1080000/Math.max(1,nextW*nextH)));
      if(nextW===width&&nextH===height&&nextRatio===ratio)return;
      width=nextW;height=nextH;ratio=nextRatio;pendingPaint();
      geometry.invalidate();
      if(workerReady)worker.postMessage({type:'resize',width,height,ratio,version:paintVersion});
      else if(renderer){renderer.resize(width,height,ratio);paint(true);queue();}
    }
    function sendPointer(){
      inputFrame=0;
      if(!workerReady||!transferPoint||!pointDirty||!canRun())return;
      transferPoint.set(point);pointMessage.point=transferPoint;pointDirty=false;
      worker.postMessage(pointMessage,[transferPoint.buffer]);transferPoint=null;pointMessage.point=null;
    }
    function queuePointer(){if(workerReady&&transferPoint&&!inputFrame&&canRun())inputFrame=frames.requestAnimationFrame(sendPointer);}
    function move(event){
      if(event.pointerType==='touch'||!canRun()||finePointer?.matches===false)return;
      const x=(event.clientX-bounds[0])/bounds[2],y=(event.clientY-bounds[1])/bounds[3];
      if(!bounds[2]||!bounds[3]||x<0||x>1||y<0||y>1){leave();return;}
      point[0]=x*2-1;point[1]=y*2-1;
      point[2]=1;pointDirty=true;queuePointer();
    }
    function leave(){if(point[2]){point.fill(0);pointDirty=true;queuePointer();}}
    function fallback(){
      worker?.terminate();worker=null;workerReady=false;atlasPending=false;
      if(destroyed)return;
      pendingPaint();
      if(transferred){const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement;transferred=false;}
      const context=canvas.getContext('2d',{alpha:true,desynchronized:true});
      if(!context){signalFirstPaint();return;}
      canvas.dataset.renderer='main';renderer=globalThis.createAsciiRenderer(context,atlas);renderer.resize(width,height,ratio);paint(true);sync();
    }
    async function updateAtlas(){
      if(destroyed)return;
      makeAtlas();pendingPaint();
      if(!workerReady){if(renderer)paint(true);return;}
      const version=++atlasVersion,target=worker;
      atlasPending=true;
      try{
        const bitmap=await createImageBitmap(atlas);
        if(destroyed||target!==worker||!workerReady||version!==atlasVersion){bitmap.close();return;}
        atlasPending=false;
        worker.postMessage({type:'atlas',atlas:bitmap,version:pendingPaint()},[bitmap]);
      }catch{if(!destroyed&&target===worker&&version===atlasVersion)fallback();}
    }
    async function startWorker(){
      if(typeof Worker!=='function'||typeof createImageBitmap!=='function'||!canvas.transferControlToOffscreen){fallback();return;}
      try{
        worker=new Worker(new URL('hero-ascii-worker.js?v=4',document.baseURI));
        const target=worker;
        worker.onerror=event=>{event.preventDefault();if(target===worker)fallback();};
        worker.onmessage=async event=>{
          if(destroyed||target!==worker)return;
          const message=event.data;
          if(message.type==='ready'){
            if(!message.supported){fallback();return;}
            try{
              const version=paintVersion;
              const bitmap=await createImageBitmap(atlas);
              if(destroyed||target!==worker){bitmap.close();return;}
              const offscreen=canvas.transferControlToOffscreen();transferred=true;
              worker.postMessage({type:'init',canvas:offscreen,atlas:bitmap,width,height,ratio,version},[offscreen,bitmap]);
              workerReady=true;canvas.dataset.renderer='worker';workerRunning=workerReduced=null;
              if(version!==paintVersion)updateAtlas();
              sync();pointDirty=true;queuePointer();
            }catch{fallback();}
          }else if(message.type==='painted')ready(message.version);
          else if(message.type==='pointer'){transferPoint=message.point;if(pointDirty)queuePointer();}
        };
      }catch{fallback();}
    }
    function hide(){suspended=true;sync();}
    function show(){suspended=false;sync();}
    function themeChange(){pendingPaint();frames.read(updateAtlas);}
    function measureResize(){measure();frames.write(resize);}
    makeAtlas();measure();resize();startWorker();
    const intersection=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;sync();},{threshold:0});
    const sizes=new ResizeObserver(()=>frames.read(measureResize));
    const mutations=new MutationObserver(sync);
    intersection.observe(host);sizes.observe(host);mutations.observe(root,{attributes:true,attributeFilter:['class']});
    const listeners=[
      [hero,'pointermove',move],[hero,'pointerleave',leave],[hero,'pointercancel',leave],
      [document,'visibilitychange',sync],[window,'lart-motion-change',sync],[window,'lart-dialog-change',sync],
      [window,'lart-theme-change',themeChange],[window,'lart-arcade-change',sync],[window,'lart-entrance-complete',sync],
      [window,'pagehide',hide],[window,'pageshow',show]
    ];
    if(finePointer)listeners.push([finePointer,'change',()=>{leave();sync();}]);
    listeners.forEach(([target,type,listener])=>target.addEventListener(type,listener,{passive:true}));
    if(document.fonts.status!=='loaded')document.fonts.ready.then(()=>{if(!destroyed)updateAtlas();});
    return {sync,destroy(){
      if(destroyed)return;destroyed=true;stop();frames.cancel(measureResize);frames.cancel(resize);frames.cancel(updateAtlas);frames.cancelAnimationFrame(inputFrame);worker?.terminate();geometry.destroy();
      intersection.disconnect();sizes.disconnect();mutations.disconnect();
      listeners.forEach(([target,type,listener])=>target.removeEventListener(type,listener));
      atlas.width=atlas.height=1;if(!transferred)canvas.width=canvas.height=1;
      host.classList.remove('is-ascii-ready');
    }};
  };
})();
