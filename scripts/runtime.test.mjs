import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const clockSource=await fs.readFile(new URL('../dist/frame-clock.js',import.meta.url),'utf8');
const performanceSource=await fs.readFile(new URL('../dist/render-performance.js',import.meta.url),'utf8');
const themeSource=await fs.readFile(new URL('../dist/theme.js',import.meta.url),'utf8');
const planesSource=await fs.readFile(new URL('../dist/image-planes.js',import.meta.url),'utf8');
class Events {
  listeners=new Map();
  addEventListener(type,callback){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(callback);}
  removeEventListener(type,callback){this.listeners.get(type)?.delete(callback);}
  fire(type,event={}){for(const callback of [...this.listeners.get(type)||[]])callback(event);}
}
function classes(){
  const values=new Set();return {add(...items){items.forEach(item=>values.add(item));},remove(...items){items.forEach(item=>values.delete(item));},contains(item){return values.has(item);}};
}
function scheduler(){
  const pending=new Map();let id=0,time=0;
  return {pending,request(callback){pending.set(++id,callback);return id;},cancel(key){pending.delete(key);},now:()=>time,
    step(){time+=16;const batch=[...pending];pending.clear();for(const [,callback] of batch)callback(time);}};
}
function themeFixture({storage=new Map(),blocked=false}={}){
  const document=new Events(),window=new Events(),button=new Element();
  const root={dataset:{theme:'light'}},meta={content:'#F2ECE1'};
  button.hidden=true;
  button.setAttribute('aria-pressed','false');
  window.dispatchEvent=event=>window.fire(event.type,event);
  window.localStorage={
    getItem(key){if(blocked)throw Error('Storage blocked');return storage.get(key);},
    setItem(key,value){if(blocked)throw Error('Storage blocked');storage.set(key,value);}
  };
  document.querySelector=selector=>selector.startsWith('meta')?meta:button;
  document.documentElement=root;
  const Event=class{constructor(type){this.type=type;}};
  vm.runInNewContext(themeSource,{window,document,Event});
  return {window,document,button,root,meta,storage,palette:window.lartPalette};
}

test('only the theme toggle changes the page palette and notifies renderers',()=>{
  const f=themeFixture(),colors=[],modes=[];
  const unsubscribe=f.palette.subscribe(palette=>colors.push(palette.foreground));
  f.window.addEventListener('lart-theme-change',()=>modes.push(f.root.dataset.theme));
  f.document.fire('DOMContentLoaded');
  assert.equal(f.button.hidden,false);
  f.button.fire('click');
  assert.equal(f.button.attributes.get('aria-pressed'),'true');
  assert.equal(f.meta.content,'#1C1C1C');
  assert.equal(f.storage.get('lart-theme'),'dark');
  for(const event of ['scroll','resize','lart-lang-change','pageshow'])f.window.fire(event);
  assert.equal(f.root.dataset.theme,'dark');
  f.button.fire('click');
  assert.equal(f.root.dataset.theme,'light');
  assert.equal(f.button.attributes.get('aria-pressed'),'false');
  assert.equal(f.meta.content,'#F2ECE1');
  assert.equal(f.storage.get('lart-theme'),'light');
  unsubscribe();
  f.button.fire('click');
  assert.deepEqual(colors,['#1C1C1C','#F2ECE1','#1C1C1C']);
  assert.deepEqual(modes,['dark','light','dark']);
});

test('a saved theme is applied before the exhibition controls bind',()=>{
  const storage=new Map([['lart-theme','dark']]);
  const f=themeFixture({storage});
  assert.equal(f.root.dataset.theme,'dark');
  assert.equal(f.meta.content,'#1C1C1C');
  f.palette.subscribe(palette=>assert.equal(palette.plot,'#D37D92'));
  assert.equal(f.button.hidden,true);
  f.document.fire('DOMContentLoaded');
  assert.equal(f.button.attributes.get('aria-pressed'),'true');
});

test('the theme toggle works for the current page when storage is blocked',()=>{
  const f=themeFixture({blocked:true});
  assert.equal(f.root.dataset.theme,'light');
  f.document.fire('DOMContentLoaded');
  f.button.fire('click');
  assert.equal(f.root.dataset.theme,'dark');
  assert.equal(f.button.attributes.get('aria-pressed'),'true');
});
class Element extends Events {
  classList=classes();children=[];attributes=new Map();
  constructor(){super();this.clientWidth=640;this.clientHeight=360;}
  setAttribute(name,value){this.attributes.set(name,value);}
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight};}
  insertBefore(child){child.parent=this;this.children.push(child);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);}
}
function planeFixture({desktop=true,reduced=false}={}){
  const stats={created:0,disposed:0,draws:0,textures:[],geometryReleased:0,materialReleased:0,textureReleased:0};
  const frames=scheduler(),globalEvents=new Events(),document=new Events();
  const containers=Array.from({length:2},()=>{
    const container=new Element(),image=new Element();image.complete=true;image.naturalWidth=1920;image.naturalHeight=1080;
    container.querySelector=()=>image;container.image=image;return container;
  });
  document.hidden=false;document.querySelectorAll=()=>containers;
  document.createElement=()=>{const canvas=new Element();canvas.getContext=()=>({drawImage(){}});return canvas;};
  const intersections=[],resizes=[];
  function observer(list){return class {
    targets=[];constructor(callback){this.callback=callback;list.push(this);}
    observe(target){this.targets.push(target);}disconnect(){this.targets=[];}
    emit(target,visible=true){this.callback([{target,isIntersecting:visible}]);}
  };}
  const pointer=new Events();pointer.matches=true;
  const flags={desktop,reduced,dialog:false};
  const THREE={
    Vector2:class {constructor(x=0,y=0){this.x=x;this.y=y;}set(x,y){this.x=x;this.y=y;}lerp(target,value){this.x+=(target.x-this.x)*value;this.y+=(target.y-this.y)*value;}},
    WebGLRenderer:class {
      constructor({canvas}){stats.created++;this.domElement=canvas;}
      setDrawingBufferSize(){}render(){stats.draws++;}forceContextLoss(){}
      dispose(){stats.disposed++;}
    },
    CanvasTexture:class {constructor(source){this.image=source;stats.textures.push(this);}dispose(){stats.textureReleased++;}},
    ShaderMaterial:class {constructor(options){Object.assign(this,options);}dispose(){stats.materialReleased++;}},
    PlaneGeometry:class {dispose(){stats.geometryReleased++;}},
    Scene:class {add(){}},Mesh:class {},Camera:class {},
    NearestFilter:'nearest',LinearSRGBColorSpace:'linear',NoColorSpace:'none'
  };
  const context={window:{},document,THREE,devicePixelRatio:2,
    IntersectionObserver:observer(intersections),ResizeObserver:observer(resizes),
    requestAnimationFrame:callback=>frames.request(callback),cancelAnimationFrame:id=>frames.cancel(id),
    addEventListener:(...args)=>globalEvents.addEventListener(...args),
    removeEventListener:(...args)=>globalEvents.removeEventListener(...args)};
  vm.runInNewContext(clockSource+'\n'+performanceSource+'\n'+planesSource,context);
  const controller=context.window.createImagePlanes({THREE,isReduced:()=>flags.reduced,isDesktop:()=>flags.desktop,pointerQuery:pointer,isDialogOpen:()=>flags.dialog});
  return {window:context.window,controller,stats,containers,frames,intersections,resizes,flags,globalEvents,document};
}
test('image effects allocate only on hover and release every resource offscreen',()=>{
  const fixture=planeFixture(),container=fixture.containers[0];
  fixture.intersections[0].emit(container);
  assert.equal(fixture.stats.created,0);
  container.fire('pointerenter');fixture.frames.step();
  assert.equal(fixture.stats.created,1);assert.equal(fixture.stats.draws,1);
  assert.equal(container.children.length,1);
  const source=fixture.stats.textures[0].image;
  assert.ok(source.width<=1600);assert.ok(source.width*source.height<=1500000);
  fixture.intersections[0].emit(container,false);
  assert.equal(container.children.length,0);assert.equal(fixture.frames.pending.size,0);
  assert.equal(fixture.stats.disposed,1);assert.equal(fixture.stats.geometryReleased,1);
  assert.equal(fixture.stats.materialReleased,1);assert.equal(fixture.stats.textureReleased,1);
});
test('image effects keep pixel art intrinsic and recover safely from context loss',()=>{
  const fixture=planeFixture(),container=fixture.containers[0];
  container.image.classList.add('pixel-art');
  container.image.naturalWidth=320;container.image.naturalHeight=200;
  fixture.intersections[0].emit(container);container.fire('pointerenter');
  assert.equal(fixture.stats.textures[0].image.width,320);
  assert.equal(fixture.stats.textures[0].minFilter,'nearest');
  const canvas=container.children[0];let prevented=false;
  canvas.fire('webglcontextlost',{preventDefault(){prevented=true;}});
  assert.ok(prevented);assert.equal(fixture.frames.pending.size,0);assert.equal(container.classList.contains('webgl-ready'),false);
  canvas.fire('webglcontextrestored');
  assert.equal(container.classList.contains('webgl-ready'),false,'the image remains visible until the restored canvas paints');
  assert.equal(fixture.frames.pending.size,1,'geometry and render use one native callback');
  fixture.frames.step();assert.equal(container.classList.contains('webgl-ready'),true);
  assert.equal(fixture.frames.pending.size,1,'only the render loop continues');
  fixture.controller.destroy();assert.equal(container.children.length,0);assert.equal(fixture.frames.pending.size,0);
});
test('image effects handle mobile-to-desktop changes, motion settings, and page restoration',()=>{
  const fixture=planeFixture({desktop:false}),container=fixture.containers[0];
  fixture.intersections[0].emit(container);container.fire('pointerenter');
  assert.equal(fixture.stats.created,0);
  fixture.flags.desktop=true;fixture.resizes[0].emit(container);container.fire('pointerenter');
  assert.equal(fixture.stats.created,1);
  fixture.flags.reduced=true;fixture.globalEvents.fire('lart-motion-change');
  assert.equal(fixture.stats.disposed,1);assert.equal(fixture.frames.pending.size,0);
  fixture.flags.reduced=false;fixture.globalEvents.fire('lart-motion-change');
  assert.equal(fixture.stats.created,2);
  fixture.globalEvents.fire('pagehide');assert.equal(fixture.frames.pending.size,0);
  fixture.globalEvents.fire('pageshow');assert.equal(fixture.stats.created,3);assert.equal(fixture.frames.pending.size,1);
  fixture.frames.step();assert.equal(fixture.frames.pending.size,1);
  fixture.controller.destroy();fixture.controller.destroy();
  assert.equal(fixture.stats.created,fixture.stats.disposed);
  container.fire('pointerenter');assert.equal(fixture.frames.pending.size,0);
});

test('image pointer events batch geometry reads and reading panels suspend GPU work',()=>{
  const fixture=planeFixture(),container=fixture.containers[0];let reads=0;
  container.getBoundingClientRect=()=>{reads++;return {left:0,top:0,width:640,height:360};};
  fixture.intersections[0].emit(container);container.fire('pointerenter');
  for(let i=0;i<250;i++)container.fire('pointermove',{clientX:i,clientY:150});
  assert.equal(reads,0);fixture.frames.step();assert.equal(reads,1);
  fixture.flags.dialog=true;fixture.globalEvents.fire('lart-dialog-change');
  assert.equal(fixture.frames.pending.size,0);assert.equal(fixture.stats.created,fixture.stats.disposed);
  fixture.flags.dialog=false;fixture.globalEvents.fire('lart-dialog-change');
  assert.equal(fixture.frames.pending.size,0,'closing a panel does not restart a stale hover');
  container.fire('pointerenter');assert.equal(fixture.frames.pending.size,1);fixture.frames.step();assert.equal(fixture.frames.pending.size,1);
  fixture.controller.destroy();
});

test('passing the pointer over a card cancels GPU startup and a reader panel detaches its canvas promptly',()=>{
  const fixture=planeFixture(),container=fixture.containers[0],idle=new Map();
  let task=0;
  fixture.window.requestIdleCallback=callback=>{idle.set(++task,callback);return task;};
  fixture.window.cancelIdleCallback=id=>idle.delete(id);
  fixture.intersections[0].emit(container);
  container.fire('pointerenter');container.fire('pointerleave');
  assert.equal(idle.size,0);assert.equal(fixture.stats.created,0);
  container.fire('pointerenter');
  const initialize=idle.get(task);idle.delete(task);initialize();fixture.frames.step();
  assert.equal(fixture.stats.draws,1);assert.equal(container.children.length,1);
  fixture.flags.dialog=true;fixture.globalEvents.fire('lart-dialog-change');
  assert.equal(container.children.length,0);assert.equal(fixture.frames.pending.size,0);
  assert.equal(fixture.stats.disposed,0);assert.equal(idle.size,1);
  fixture.controller.destroy();
  assert.equal(fixture.stats.disposed,1);assert.equal(idle.size,0);
});
