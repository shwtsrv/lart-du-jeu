import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const clockSource=await fs.readFile(new URL('../dist/frame-clock.js',import.meta.url),'utf8');
const coreSource=await fs.readFile(new URL('../dist/hero-ascii-renderer.js',import.meta.url),'utf8');
const performanceSource=await fs.readFile(new URL('../dist/render-performance.js',import.meta.url),'utf8');
const source=await fs.readFile(new URL('../dist/hero-ascii.js',import.meta.url),'utf8');
const workerSource=await fs.readFile(new URL('../dist/hero-ascii-worker.js',import.meta.url),'utf8');
class Events{
 listeners=new Map();
 addEventListener(type,callback){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(callback);}
 removeEventListener(type,callback){this.listeners.get(type)?.delete(callback);}
 fire(type,event={}){for(const callback of this.listeners.get(type)||[])callback(event);}
}
function fixture({workers=false,reduced=false,opening=false,width=960,height=632}={}){
 const window=new Events(),document=new Events(),pending=new Map(),intersections=[],sizes=[],mutations=[];
 const flags={reduced,opening,dialog:false,firstPaints:0},frames=[];
 let frameId=0,time=0;
 const classNames=new Set(['ready']),root={classList:{contains:name=>classNames.has(name)}};
 const hero=new Events(),host=new Events();host.clientWidth=width;host.clientHeight=height;
 host.classList={add:name=>classNames.add(name),remove:name=>classNames.delete(name),contains:name=>classNames.has(name)};
 host.getBoundingClientRect=()=>({left:0,top:0,width:host.clientWidth,height:host.clientHeight});
 const context={setTransform(){},clearRect(){frames.push([]);},drawImage(_atlas,glyph){frames[frames.length-1].push(glyph);},fillRect(){}};
 const replacements=[],workerList=[];
 const canvas={getContext:()=>context,width:0,height:0,dataset:{}};context.canvas=canvas;
 canvas.transferControlToOffscreen=()=>({});
 canvas.cloneNode=()=>{
  const replacement={width:0,height:0,dataset:{},getContext(){context.canvas=replacement;return context;}};
  replacements.push(replacement);return replacement;
 };
 canvas.replaceWith=()=>{};
 const atlasColors=new Set(),brush={clearRect(){},fillText(){atlasColors.add(this.fillStyle);}};
 let fontsReady;
 document.querySelector=selector=>selector==='.hero-ascii'?host:selector==='#entrance'?hero:canvas;
 document.createElement=()=>({getContext:()=>brush,width:0,height:0});
 document.documentElement=root;document.hidden=false;document.fonts={ready:new Promise(resolve=>{fontsReady=resolve;})};
 const scope={window,document,devicePixelRatio:2,getComputedStyle:()=>({getPropertyValue:name=>({'--ascii-atmosphere':'#1836B2','--ascii-terrain':'#2B54E8','--ascii-highlight':'#191D25','--ascii-signal':'#C85228'}[name]||'monospace')}),
 requestAnimationFrame(callback){pending.set(++frameId,callback);return frameId;},cancelAnimationFrame:id=>pending.delete(id),
 IntersectionObserver:class{constructor(callback){this.callback=callback;intersections.push(this);}observe(){}disconnect(){this.disconnected=true;}},
 ResizeObserver:class{constructor(callback){this.callback=callback;sizes.push(this);}observe(){}disconnect(){this.disconnected=true;}},
 MutationObserver:class{constructor(callback){this.callback=callback;mutations.push(this);}observe(){}disconnect(){this.disconnected=true;}}};
 if(workers){
  document.baseURI='http://127.0.0.1:4173/';scope.URL=URL;
  scope.createImageBitmap=async()=>({close(){}});
  scope.Worker=class {
   messages=[];terminated=false;
   constructor(){workerList.push(this);}
   postMessage(message,transfer){this.messages.push(message.type==='pointer'?structuredClone(message,{transfer}):message);}
   terminate(){this.terminated=true;}
  };
 }
 vm.runInNewContext(clockSource+'\n'+performanceSource+'\n'+coreSource+'\n'+source,scope);
 const controller=window.createHeroAscii({isReduced:()=>flags.reduced,isDialogOpen:()=>flags.dialog,isOpening:()=>flags.opening,onFirstPaint:()=>flags.firstPaints++});
 function step(delta=34){time+=delta;const callbacks=[...pending.values()];pending.clear();callbacks.forEach(callback=>callback(time));}
 step(0);
 return {window,document,hero,host,canvas,flags,frames,pending,controller,intersections,sizes,mutations,step,workerList,replacements,scope,atlasColors,fontsReady,
 visible(value){intersections[0].callback([{isIntersecting:value}]);}};
}
test('ASCII world changes its glyph field and respects its rendering budget',()=>{
 const f=fixture();assert.ok(f.frames[0].length>200,'a real glyph scene is painted before animation');
 assert.equal(f.pending.size,0,'offscreen scene stays idle');
 assert.ok(f.canvas.width*f.canvas.height<1005000,'bounded high-DPI canvas');
 const initial=f.frames[f.frames.length-1].join(',');
 f.visible(true);for(let i=0;i<24;i++)f.step();
 assert.notEqual(f.frames[f.frames.length-1].join(','),initial,'the planet and terrain animate');
 assert.ok(f.frames.every(frame=>frame.length<=156*88),'bounded glyph count');
 for(const hz of [60,75,90,120,144,165,180,200,240,360]){
  const paints=f.frames.length;f.step(1000/hz);
  assert.equal(f.frames.length,paints+1,`every ${hz} Hz callback paints without a software gate`);
 }
 f.host.clientWidth=390;f.host.clientHeight=263;f.sizes[1].callback();f.step(0);
 assert.ok(f.frames[f.frames.length-1].length>50,'small screens retain the artwork');
 f.controller.destroy();
});
test('ASCII world sleeps offscreen, behind panels, and in reduced motion, then resumes cleanly',()=>{
 const f=fixture();f.visible(true);assert.equal(f.pending.size,1);
 f.visible(false);assert.equal(f.pending.size,0);
 f.visible(true);f.flags.dialog=true;f.mutations[0].callback();assert.equal(f.pending.size,0);
 f.flags.dialog=false;f.mutations[0].callback();assert.equal(f.pending.size,1);
 f.document.hidden=true;f.document.fire('visibilitychange');assert.equal(f.pending.size,0);
 f.document.hidden=false;f.document.fire('visibilitychange');assert.equal(f.pending.size,1);
 f.flags.reduced=true;f.window.fire('lart-motion-change');assert.equal(f.pending.size,0);
 const paints=f.frames.length;f.step();assert.equal(f.frames.length,paints);
 f.flags.reduced=false;f.window.fire('lart-motion-change');assert.equal(f.pending.size,1);
 f.window.fire('pagehide');assert.equal(f.pending.size,0);
 f.window.fire('pageshow');assert.equal(f.pending.size,1);
 f.controller.destroy();f.controller.destroy();
 assert.equal(f.pending.size,0);
 assert.equal(f.intersections[0].disconnected,true);assert.ok(f.sizes.every(observer=>observer.disconnected));assert.equal(f.mutations[0].disconnected,true);
});

test('the hero worker reports its first usable frame before the entrance allows animation',async()=>{
 const f=fixture({workers:true,opening:true});f.visible(true);
 const worker=f.workerList[0];
 await worker.onmessage({data:{type:'ready',supported:true}});
 const init=worker.messages.find(message=>message.type==='init');
 worker.onmessage({data:{type:'painted',version:init.version-1}});
 assert.equal(f.flags.firstPaints,0);
 worker.onmessage({data:{type:'painted',version:init.version}});
 assert.equal(f.host.classList.contains('is-ascii-ready'),true);
 assert.equal(f.flags.firstPaints,1);
 assert.equal(worker.messages.findLast(message=>message.type==='state').running,false);
 f.flags.opening=false;f.controller.sync();
 assert.equal(worker.messages.findLast(message=>message.type==='state').running,true);
 worker.onmessage({data:{type:'painted',version:init.version}});
 assert.equal(f.flags.firstPaints,1);
 f.controller.destroy();
});

test('unrelated root-class changes do not repaint the ASCII world behind a reading panel',()=>{
 const f=fixture();f.visible(true);f.step();f.flags.dialog=true;f.mutations[0].callback();
 const paints=f.frames.length;
 for(let i=0;i<100;i++)f.mutations[0].callback();
 assert.equal(f.frames.length,paints);assert.equal(f.pending.size,0);
 f.controller.destroy();
});

function workerFixture(){
 const pending=new Map(),messages=[],samples=[],frames=[];let id=0;
 const canvas={width:0,height:0},context={canvas,setTransform(){},clearRect(){frames.push([]);},drawImage(...args){frames.at(-1).push(args.slice(1));}};
 canvas.getContext=()=>context;
 const scope={self:{},OffscreenCanvas:class{},
  requestAnimationFrame(callback){pending.set(++id,callback);return id;},cancelAnimationFrame:key=>pending.delete(key),
  postMessage(message,transfer){messages.push(structuredClone(message,transfer?{transfer}:undefined));}
 };
 vm.createContext(scope);
 scope.importScripts=()=>{
  vm.runInContext(clockSource+'\n'+coreSource,scope);
  const create=scope.createAsciiRenderer;
  scope.createAsciiRenderer=(context,atlas)=>{
   const renderer=create(context,atlas),paint=renderer.paint;
   renderer.paint=(...args)=>{samples.push(args);return paint(...args);};return renderer;
  };
 };
 vm.runInContext(workerSource,scope);
 const send=data=>scope.self.onmessage({data});
 send({type:'init',canvas,atlas:{},width:390,height:263,ratio:1,version:1});
 function step(now){const callbacks=[...pending.values()];pending.clear();callbacks.forEach(callback=>callback(now));}
 return {pending,messages,samples,frames,send,step};
}

test('the vector scene uses atmosphere, terrain, highlight and signal glyphs in its still and animated poses',()=>{
 const f=workerFixture();
 const bands=()=>new Set(f.frames.at(-1).map(draw=>draw[1]));
 assert.deepEqual([...bands()].sort((a,b)=>a-b),[0,24,48,72]);
 f.send({type:'state',running:true,reduced:false});f.step(0);f.step(1000/60);
 assert.deepEqual([...bands()].sort((a,b)=>a-b),[0,24,48,72]);
 f.send({type:'state',running:false,reduced:true});
 assert.equal(f.pending.size,0,'depth does not require a decorative loop in reduced motion');
});

test('a wider field gains glyph columns at the same cell size',()=>{
 const f=workerFixture();
 const sample=width=>{
  f.send({type:'resize',width,height:540,ratio:1,version:2});
  const cells=f.frames.at(-1);
  return {columns:new Set(cells.map(draw=>draw[4])).size,width:cells[0][6],height:cells[0][7]};
 };
 const smaller=sample(600),larger=sample(1100);
 assert.ok(larger.columns>smaller.columns);
 assert.ok(Math.abs(larger.width-smaller.width)<.15);
 assert.equal(larger.height,smaller.height);
});

for(const hz of [60,75,90,120,144,165,180,200,240,360])test(`worker animation advances one second at ${hz} Hz`,()=>{
 const f=workerFixture();f.send({type:'state',running:true,reduced:false});f.step(0);
 for(let i=1;i<=hz;i++)f.step(i*1000/hz);
 assert.ok(Math.abs(f.samples.at(-1)[0]-1)<1e-9);
});

test('worker owns its clock, recycles transferable pointer storage, and sleeps on pause',()=>{
 const f=workerFixture();assert.equal(f.messages[0].supported,true);
 const point=new Float32Array([.5,-.25,1]);
 f.send({type:'pointer',point});
 assert.equal(point.byteLength,0,'worker transfers the buffer back instead of copying or retaining it');
 assert.deepEqual([...f.messages.at(-1).point],[.5,-.25,1]);
 f.send({type:'state',running:true,reduced:false});
 for(let i=0;i<120;i++)f.step(1000+i*1000/165);
 const last=f.samples.at(-1);assert.ok(last[1]>.49&&last[2]<-.24&&last[3]>.98);
 f.send({type:'state',running:false,reduced:false});assert.equal(f.pending.size,0);
 f.send({type:'state',running:true,reduced:true});assert.equal(f.pending.size,0,'reduced motion paints once');
});

test('main-thread worker bridge coalesces input with one recyclable buffer and recovers after transfer failure',async()=>{
 const f=fixture({workers:true}),worker=f.workerList[0];
 f.visible(true);await worker.onmessage({data:{type:'ready',supported:true}});
 assert.equal(f.canvas.dataset.renderer,'worker');assert.equal(f.frames.length,0,'main thread does not paint the worker canvas');
 f.step();
 let pointers=worker.messages.filter(message=>message.type==='pointer');
 assert.equal(pointers.length,1);
 for(let i=0;i<500;i++)f.hero.fire('pointermove',{clientX:100+i,clientY:200,pointerType:'mouse'});
 assert.equal(f.pending.size,0,'backpressure prevents another transfer while its buffer is in flight');
 await worker.onmessage({data:pointers[0]});f.step();
 pointers=worker.messages.filter(message=>message.type==='pointer');assert.equal(pointers.length,2);
 assert.ok(Math.abs(pointers[1].point[0]-(599/960*2-1))<1e-6,'latest pointer wins');
 f.hero.fire('pointermove',{clientX:599,clientY:700,pointerType:'mouse'});
 await worker.onmessage({data:pointers[1]});f.step();
 assert.deepEqual([...worker.messages.filter(message=>message.type==='pointer').at(-1).point],[0,0,0]);
 f.flags.dialog=true;f.window.fire('lart-dialog-change');
 assert.equal(worker.messages.at(-1).running,false);
 f.flags.dialog=false;f.window.fire('lart-dialog-change');
 worker.onerror({preventDefault(){}});
 assert.equal(worker.terminated,true);assert.equal(f.replacements.length,1,'a transferred canvas must be replaced before main-thread recovery');
 assert.ok(f.frames.length>0);assert.equal(f.pending.size,1);
 f.controller.destroy();assert.equal(f.pending.size,0);
});

test('reduced-motion startup and resize paint a deterministic main-thread scene without a loop',()=>{
  const f=fixture({reduced:true,width:390,height:263});
  const still=f.frames.at(-1);
  assert.ok(still.length>200);
  assert.equal(f.host.classList.contains('is-ascii-ready'),true);
  f.visible(true);
  assert.equal(f.pending.size,0);
  f.window.fire('lart-theme-change');
  assert.deepEqual(f.frames.at(-1),still);
  assert.deepEqual([...f.atlasColors],['#1836B2','#2B54E8','#191D25','#C85228']);
  f.flags.reduced=false;f.window.fire('lart-motion-change');
  f.hero.fire('pointermove',{clientX:350,clientY:220,pointerType:'mouse'});
  for(let i=0;i<60;i++)f.step();
  assert.notDeepEqual(f.frames.at(-1),still);
  f.flags.reduced=true;f.window.fire('lart-motion-change');
  assert.deepEqual(f.frames.at(-1),still,'elapsed time and pointer history do not change the still pose');
  for(const [width,height] of [[320,220],[1440,960],[390,263]]){
    f.host.clientWidth=width;f.host.clientHeight=height;f.sizes[1].callback();f.step(0);
    assert.ok(f.frames.at(-1).length>(width===320?150:200));
    assert.equal(f.host.classList.contains('is-ascii-ready'),true);
    assert.equal(f.pending.size,0);
  }
  assert.deepEqual(f.frames.at(-1),still);
  f.controller.destroy();
  assert.equal(f.host.classList.contains('is-ascii-ready'),false);
});

test('worker acknowledges only painted scenes and settles to the same pose after animation, resize, and palette changes',()=>{
  const f=workerFixture(),still=f.frames.at(-1);
  assert.deepEqual(f.messages.at(-1),{type:'painted',version:1});
  f.send({type:'state',running:true,reduced:false});
  f.send({type:'pointer',point:new Float32Array([.8,-.6,1])});
  for(let i=0;i<60;i++)f.step(i*1000/60);
  assert.notDeepEqual(f.frames.at(-1),still);
  f.send({type:'state',running:false,reduced:true,version:2});
  assert.deepEqual(f.frames.at(-1),still);
  assert.equal(f.pending.size,0);
  f.send({type:'resize',width:320,height:220,ratio:1.25,version:3});
  assert.ok(f.frames.at(-1).length>150);
  assert.deepEqual(f.messages.at(-1),{type:'painted',version:3});
  f.send({type:'resize',width:390,height:263,ratio:1,version:4});
  f.send({type:'atlas',atlas:{},version:5});
  assert.deepEqual(f.frames.at(-1),still);
  assert.deepEqual(f.messages.at(-1),{type:'painted',version:5});
  const messages=f.messages.length;
  f.send({type:'resize',width:0,height:0,ratio:1,version:6});
  assert.equal(f.messages.length,messages,'zero-size canvases cannot acknowledge visible artwork');
  assert.equal(f.pending.size,0);
});

test('fallback remains visible until the current worker size and glyph atlas have both been painted',async()=>{
  const f=fixture({workers:true,reduced:true}),worker=f.workerList[0];
  const ready=()=>f.host.classList.contains('is-ascii-ready');
  const acknowledge=async version=>worker.onmessage({data:{type:'painted',version}});
  assert.equal(ready(),false);
  await worker.onmessage({data:{type:'ready',supported:true}});
  const init=worker.messages.find(message=>message.type==='init');
  assert.equal(ready(),false,'transferring the canvas is not a paint receipt');
  await acknowledge(init.version);assert.equal(ready(),true);
  let resolveBitmap;
  f.scope.createImageBitmap=()=>new Promise(resolve=>{resolveBitmap=resolve;});
  f.fontsReady();await Promise.resolve();assert.equal(ready(),false);
  f.host.clientWidth=390;f.host.clientHeight=263;f.sizes[1].callback();f.step(0);
  const resize=worker.messages.findLast(message=>message.type==='resize');
  await acknowledge(resize.version);
  assert.equal(ready(),false,'a resize using the old palette cannot hide the fallback');
  resolveBitmap({close(){}});await new Promise(resolve=>setImmediate(resolve));
  const atlas=worker.messages.findLast(message=>message.type==='atlas');
  await acknowledge(resize.version);assert.equal(ready(),false,'late resize receipts remain stale after atlas delivery');
  await acknowledge(atlas.version);assert.equal(ready(),true);
  worker.onerror({preventDefault(){}});
  assert.equal(f.replacements[0].dataset.renderer,'main');
  const paints=f.frames.length;
  await worker.onmessage({data:{type:'ready',supported:true}});
  assert.equal(f.frames.length,paints,'terminated worker messages cannot restart initialization');
  f.controller.destroy();
  await acknowledge(atlas.version);assert.equal(ready(),false);
});
