import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const clockSource=await fs.readFile(new URL('../dist/frame-clock.js',import.meta.url),'utf8');
const cursorSource=await fs.readFile(new URL('../dist/cursor.js',import.meta.url),'utf8');
const surfaceSource=await fs.readFile(new URL('../dist/cursor-surface.js',import.meta.url),'utf8');
const performanceSource=await fs.readFile(new URL('../dist/render-performance.js',import.meta.url),'utf8');
const gsapSource=await fs.readFile(new URL('../dist/assets/vendor/gsap.min.js',import.meta.url),'utf8');
const headlinesSource=await fs.readFile(new URL('../dist/headlines.js',import.meta.url),'utf8');

test('headline rebuilds leave all four cabinets and their live titles under game control',()=>{
  const cabinets=['vera-cruz-game','bubble-ghost-game','french-touch-runner-game','quiz-arcade-game'];
  const headings=cabinets.map(id=>({
    innerHTML:'Initial screen',textContent:'Initial screen',
    closest(selector){return selector.split(',').includes('#'+id)?this:null;},
    getAttribute(){assert.fail('game headings must never be captured by SplitType');}
  }));
  let reduced=false;
  const scope={window:{},document:{querySelectorAll:()=>headings}};
  vm.runInNewContext(headlinesSource,scope);
  const reveals=scope.window.createHeadlineReveals({gsap:{},isReduced:()=>reduced});
  const container={querySelectorAll:()=>headings,contains:element=>headings.includes(element)};
  reveals.setup();
  for(const [index,heading] of headings.entries())heading.innerHTML='Active room / question '+index;
  const live=headings.map(heading=>heading.innerHTML);
  reveals.setup();
  reveals.revealWithin(container);
  reduced=true;reveals.setup();
  reduced=false;reveals.setup();
  reveals.releaseWithin(container);reveals.reset();
  assert.deepEqual(headings.map(heading=>heading.innerHTML),live);
  reveals.setContent(headings[0],'Explicit update');
  reveals.setup();reveals.reset();
  assert.equal(headings[0].innerHTML,'Explicit update');
});
test('mobile headline setup only inspects text after a heading comes into view',()=>{
  const observed=new Set();
  let enter,reads=0;
  class IntersectionObserver {
    constructor(callback){enter=callback;}
    observe(element){observed.add(element);}
    disconnect(){observed.clear();}
  }
  const heading={
    closest:()=>null,hasAttribute:()=>false,
    get textContent(){reads++;return '';}
  };
  const alternate={closest:()=>null,hasAttribute:name=>name==='data-static-headline'};
  const window={IntersectionObserver};
  vm.runInNewContext(headlinesSource,{window,IntersectionObserver,document:{querySelectorAll:()=>[heading,alternate]}});
  const reveals=window.createHeadlineReveals({gsap:{},isReduced:()=>false});
  reveals.setup({lazy:true,enabled:false});
  assert.equal(reads,0);
  assert.equal(observed.size,0);
  reveals.start();
  assert.deepEqual([...observed],[heading]);
  enter([{target:heading,isIntersecting:false}]);
  assert.equal(reads,0);
  enter([{target:heading,isIntersecting:true}]);
  assert.equal(reads,1);
  reveals.reset();
  assert.equal(observed.size,0);
});
class Events{
 listeners=new Map();
 addEventListener(type,callback){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(callback);}
 removeEventListener(type,callback){this.listeners.get(type)?.delete(callback);}
 fire(type,event={}){for(const listener of [...this.listeners.get(type)||[]])listener(event);}
}
function cursorFixture(){
 const window=new Events(),document=new Events(),query=new Events(),motionQuery=new Events();
 const pending=new Map(),mutations=[],flags={reduced:false,dialog:false};
 const stats={bounds:0,hits:0,clears:0,tracks:[],fogPaints:0};
 const styles=(props={})=>({backgroundColor:'rgba(0, 0, 0, 0)',backgroundImage:'none',opacity:'1',...props});
 const root=new Events(),values=new Set();
 root.dataset={};root.classList={add:name=>values.add(name),remove:name=>values.delete(name),contains:name=>values.has(name)};
 const makeStyle=()=>({setProperty(name,value){this[name]=value;},removeProperty(name){delete this[name];}});
 function element(kind,parent=null,paint=styles()){
  const el={kind,parentElement:parent,paint,style:makeStyle(),dataset:{},
   matches(selector){return (this.kind==='image'&&selector.split(',').includes('img'))||
    (this.kind==='header'&&selector==='.site-header');},
   contains(other){for(let node=other;node;node=node.parentElement)if(node===this)return true;return false;},
   closest(selector){
    for(let node=this;node;node=node.parentElement){
     if(selector.startsWith('[data-cursor-theme=')&&node.dataset.cursorTheme)return node;
     if(selector==='[data-cursor-label],[data-cursor]'&&(node.dataset.cursor||node.dataset.cursorLabel))return node;
     if(selector.startsWith('a[href],button')&&['button','label','edit','magnet'].includes(node.kind))return node;
     if(selector.startsWith('textarea,input')&&node.kind==='edit')return node;
     if(selector.startsWith('p,h1')&&node.kind==='text')return node;
     if(selector.startsWith('.magnetic')&&node.kind==='magnet')return node;
     if(selector==='.exhibition-dialog'&&node.kind==='dialog')return node;
     if(selector.startsWith('[data-state="playing"]')&&node.kind==='game')return node;
     if(node.matches(selector))return node;
    }
    return null;
   },
   getBoundingClientRect(){stats.bounds++;return {left:0,top:0,width:400,height:250};}
  };
  return el;
 }
 const paper=element('paper',null,styles({backgroundColor:'rgb(242, 236, 225)'}));
 const midnight=element('midnight',null,styles({backgroundColor:'rgb(28, 28, 28)'}));
 const button=element('button',paper), copy=element('text',midnight), magnet=element('magnet',paper);
 const label=element('label',midnight), edit=element('edit',paper), game=element('game');
 label.dataset.cursorLabel='OPEN ARCHIVE';
 const surface={dataset:{}};
 const ringLabel={textContent:''},dot={style:makeStyle()},ring={style:makeStyle(),querySelector:()=>ringLabel};
 document.querySelector=selector=>({'.cursor-effects':surface,'.cursor-dot':dot,'.cursor-ring':ring})[selector]||null;
 document.body={classList:{contains:()=>false}};
 document.documentElement=root;document.hidden=false;query.matches=true;motionQuery.matches=false;
 let stack=[paper],time=0,id=0;
 const pixels=new Uint8ClampedArray(48*48*4);
 for(let y=0;y<48;y++)for(let x=0;x<48;x++)pixels.set(x<24?[28,28,28,255]:[242,236,225,255],(y*48+x)*4);
 document.createElement=()=>({getContext:()=>({drawImage(){},clearRect(){},fillRect(){},getImageData:()=>({data:pixels})})});
 document.elementsFromPoint=()=>{stats.hits++;return stack;};
 window.createCursorFog=()=>({resize(){},track(...args){stats.tracks.push(args);},paint(){stats.fogPaints++;return false;},
  clear(){stats.clears++;},breakTrail(){},destroy(){}});
 const context={window,document,innerWidth:1280,innerHeight:720,performance:{now:()=>time},
  getComputedStyle:(el,pseudo)=>pseudo?el.pseudo:el.paint,
  requestAnimationFrame(callback){pending.set(++id,callback);return id;},cancelAnimationFrame:key=>pending.delete(key),
  MutationObserver:class{constructor(callback){this.callback=callback;mutations.push(this);}observe(){}disconnect(){this.disconnected=true;}}
 };
 vm.runInNewContext([clockSource,performanceSource,surfaceSource,cursorSource].join('\n'),context);
 const cursor=window.createMuseumCursor({isReduced:()=>flags.reduced,pointerQuery:query,motionQuery,isDialogOpen:()=>flags.dialog});
 function pointer(type,{x=160,y=120,pointerType='mouse',pointerId=1,button=0}={}){
  window.fire(type,{clientX:x,clientY:y,pointerType,pointerId,button});
 }
 function step(dt=16.67){time+=dt;const batch=[...pending.values()];pending.clear();batch.forEach(callback=>callback(time));}
 function scroll(y){window.scrollY=y;document.fire('scroll');}
 return {window,document,query,motionQuery,pending,flags,stats,dot,ring,ringLabel,root,surface,cursor,pointer,step,scroll,mutations,
  button,copy,magnet,game,paper,midnight,label,edit,element,styles,
  retarget(...nodes){stack=nodes;},move(x,y){pointer('pointermove',{x,y});},settle(){for(let i=0;i<100&&pending.size;i++)step();}};
}

test('pointer storms share a frame with the fog, and the precision point beats the follower',()=>{
 const f=cursorFixture();f.move(100,100);f.step();
 for(let i=0;i<250;i++)f.move(100+i,120);
 assert.equal(f.pending.size,1);
 f.step();assert.equal(f.stats.hits,2);
 assert.match(f.dot.style.transform,/349\.00px,120\.00px/);
 assert.notEqual(f.ring.style.transform,f.dot.style.transform);
 assert.deepEqual(f.stats.tracks.at(-1).slice(0,2),[349,120]);
 assert.equal(f.stats.fogPaints,2);
 f.settle();assert.equal(f.ring.style.transform,f.dot.style.transform);assert.equal(f.pending.size,0);
 f.retarget(f.magnet,f.paper);f.move(200,120);f.step();
 for(let i=0;i<50;i++)f.move(200+i,120);
 f.step();assert.equal(f.stats.bounds,1,'magnetic bounds are cached until layout changes');
 f.scroll(80);f.step();assert.equal(f.stats.bounds,2);
 f.cursor.destroy();
});

test('controls, editable and editorial text, and opt-in labels select distinct modes',()=>{
 const f=cursorFixture();
 f.retarget(f.button,f.paper);f.move();f.step();
 assert.equal(f.surface.dataset.cursorMode,'hover');
 assert.equal(f.surface.dataset.cursorSurface,'light');
 f.retarget(f.copy,f.midnight);f.move();f.step();
 assert.equal(f.surface.dataset.cursorMode,'text');
 assert.equal(f.surface.dataset.cursorSurface,'dark');
 f.retarget(f.edit,f.paper);f.move();f.step();
 assert.equal(f.surface.dataset.cursorMode,'text');
 f.retarget(f.label,f.midnight);f.move();f.step();
 assert.equal(f.surface.dataset.cursorMode,'label');
 assert.equal(f.ringLabel.textContent,'OPEN ARCHIVE');
 assert.equal(f.stats.tracks.length,0,'interactive and text states emit no mist');
 f.cursor.destroy();
});

test('a stationary pointer rechecks the painted surface and hover mode through both scroll directions',()=>{
 const f=cursorFixture();f.move(120,100);f.step();
 const transform=f.dot.style.transform;
 f.retarget(f.copy,f.midnight);
 for(let i=1;i<=20;i++)f.scroll(i*3);
 assert.equal(f.pending.size,1);f.step();
 assert.equal(f.surface.dataset.cursorSurface,'dark');
 assert.equal(f.surface.dataset.cursorMode,'text');
 assert.equal(f.surface.dataset.cursorScroll,'down');
 assert.ok(parseFloat(f.ring.style['--cursor-scale-y'])>1);
 assert.equal(f.dot.style.transform,transform);
 f.retarget(f.button,f.paper);f.scroll(4);f.step();
 assert.equal(f.surface.dataset.cursorSurface,'light');
 assert.equal(f.surface.dataset.cursorScroll,'up');
 assert.equal(f.surface.dataset.cursorMode,'hover');
 f.settle();assert.equal(f.surface.dataset.cursorScroll,undefined);assert.equal(f.pending.size,0);
 assert.equal(f.stats.tracks.length,1,'scroll alone does not lay down a fog bridge');
 f.cursor.destroy();
});

test('contrast samples transparent glass, ancestor paint, overrides, and the local image hotspot',()=>{
 const f=cursorFixture();
 const header=f.element('header',f.midnight);
 header.paint=f.styles({backgroundColor:'rgba(242, 236, 225, 0.90)'});
 f.retarget(header,f.midnight);f.move();f.step();assert.equal(f.surface.dataset.cursorSurface,'light');
 const child=f.element('child',f.midnight);
 f.retarget(child);f.move();f.step();assert.equal(f.surface.dataset.cursorSurface,'dark');
 f.midnight.dataset.cursorTheme='light';f.move();f.step();assert.equal(f.surface.dataset.cursorSurface,'light');
 delete f.midnight.dataset.cursorTheme;
 const image=f.element('image',f.paper,f.styles({objectFit:'cover'}));
 Object.assign(image,{currentSrc:'local.png',complete:true,naturalWidth:400,naturalHeight:250});
 f.retarget(image,f.paper);f.move(60,100);f.step();assert.equal(f.surface.dataset.cursorSurface,'dark');
 assert.equal(f.surface.dataset.cursorDetail,'mixed');
 f.move(330,100);f.step();assert.equal(f.surface.dataset.cursorSurface,'light');
 f.cursor.destroy();
});

test('game canvases use the native pointer and a subsequent scroll restores the cursor',()=>{
 const f=cursorFixture();f.move();f.step();
 f.retarget(f.game);f.scroll(100);f.step();
 assert.equal(f.root.classList.contains('custom-cursor'),false);
 assert.equal(f.pending.size,0);
 f.retarget(f.paper);f.scroll(180);f.step();
 assert.equal(f.root.classList.contains('custom-cursor'),true);
 f.cursor.destroy();
});

test('modal transitions refresh the same cursor and clear the wake',()=>{
 const f=cursorFixture();f.retarget(f.label,f.midnight);f.move();f.step();
 assert.equal(f.ringLabel.textContent,'OPEN ARCHIVE');
 f.flags.dialog=true;f.window.fire('lart-dialog-change');f.step();
 assert.equal(f.ringLabel.textContent,'');
 assert.equal(f.surface.dataset.cursorMode,'idle');
 assert.equal(f.root.classList.contains('custom-cursor'),true);
 assert.ok(f.stats.clears>0);
 f.flags.dialog=false;f.window.fire('lart-dialog-change');f.step();
 assert.equal(f.ringLabel.textContent,'OPEN ARCHIVE');
 f.cursor.destroy();
});

test('press IDs and suspension clear the wake, restore the native cursor, and stop scheduling',()=>{
 for(const suspend of [
  f=>f.root.fire('pointerleave'), f=>f.window.fire('pointercancel'), f=>f.window.fire('blur'),
  f=>{f.document.hidden=true;f.document.fire('visibilitychange');}, f=>f.window.fire('pagehide'),
  f=>{f.flags.reduced=true;f.window.fire('lart-motion-change');},
  f=>{f.motionQuery.matches=true;f.motionQuery.fire('change');}, f=>{f.query.matches=false;f.query.fire('change');},
  f=>{f.root.classList.add('is-game-fullscreen');f.mutations[0].callback();},
  f=>f.pointer('pointermove',{pointerType:'touch'})
 ]){
  const f=cursorFixture();f.move();f.step();
  f.pointer('pointerdown',{pointerId:2});f.step();assert.equal(f.surface.dataset.cursorPressed,'true');
  f.pointer('pointerup',{pointerId:3});f.step();assert.equal(f.surface.dataset.cursorPressed,'true');
  f.pointer('pointerup',{pointerId:2});f.step();assert.equal(f.surface.dataset.cursorPressed,undefined);
  f.move(300,100);suspend(f);
  assert.equal(f.pending.size,0);assert.equal(f.root.classList.contains('custom-cursor'),false);
  assert.ok(f.stats.clears>0);
  f.cursor.destroy();assert.equal(f.mutations[0].disconnected,true);
  assert.equal(f.window.listeners.get('pointerdown').size,0);
 }
});

test('graphics budgets ignore isolated pauses, scale down under sustained load, and recover slowly',()=>{
 const context={window:{}};vm.runInNewContext(performanceSource,context);
 const changes=[],budget=context.window.createRenderBudget({onChange:pixels=>changes.push(pixels)});
 const maximum=budget.pixels;
 for(let i=0;i<100;i++)budget.sample(16);
 budget.sample(100);for(let i=0;i<100;i++)budget.sample(16);
 assert.equal(budget.pixels,maximum,'a single long task must not lower quality');
 for(let i=0;i<1400;i++)budget.sample(34);
 assert.ok(budget.pixels<maximum);assert.ok(budget.pixels>=420000);
 const low=budget.pixels;budget.sample(5000);assert.equal(budget.pixels,low,'hidden-tab gaps do not affect quality');
 for(let i=0;i<1000;i++)budget.sample(16);
 assert.ok(budget.pixels>low);assert.ok(budget.pixels<=maximum);assert.ok(changes.length<20,'quality changes are bounded, not per-frame resizes');
});
test('scroll deformation updates only visible artwork and releases it in reduced motion',()=>{
 const writes=[],records=[false,true,false].map((image,index)=>({matches:()=>image,style:{setProperty:(key,value)=>writes.push({index,key,value})}}));
 let observer,reduced=false;
 const context={window:{},document:{querySelectorAll:()=>records},IntersectionObserver:class{constructor(callback){observer=callback;}observe(){}disconnect(){}}};
 vm.runInNewContext(performanceSource,context);
 const effects=context.window.createScrollKinetics({isReduced:()=>reduced});
 observer([{target:records[0],isIntersecting:true},{target:records[1],isIntersecting:true}]);
 effects.update(900);assert.equal(writes.length,2);assert.ok(writes.every(write=>write.index!==2));
 effects.update(900);assert.equal(writes.length,2,'unchanged values do not invalidate styles');
 reduced=true;effects.update(900);assert.ok(writes.slice(-2).every(write=>write.value==='0'));
 effects.destroy();
});

test('the shared pipeline deduplicates reads, includes newly activated geometry, and defers late reads',()=>{
 const pending=new Map(),events=[];let id=0;
 const scope={window:{},requestAnimationFrame(callback){pending.set(++id,callback);return id;},cancelAnimationFrame:key=>pending.delete(key)};
 vm.runInNewContext(performanceSource,scope);
 const frames=scope.window.museumFrames;
 const late=()=>events.push('late read'),nested=()=>events.push('nested read');
 const read=()=>{events.push('read');frames.read(nested);};
 const write=()=>{events.push('write');frames.read(late);};
 for(let i=0;i<250;i++){frames.write(write);frames.read(read);}
 assert.equal(pending.size,1);
 const first=[...pending.values()];pending.clear();first[0]();
 assert.deepEqual(events,['read','nested read','write']);assert.equal(pending.size,1);
 const second=[...pending.values()];pending.clear();second[0]();
 assert.deepEqual(events,['read','nested read','write','late read']);assert.equal(pending.size,0);
 frames.write(write);frames.cancel(write);assert.equal(pending.size,0);
});

test('native callbacks share a timestamp and measure before writes at 360 and 480 Hz',()=>{
 const pending=new Map(),events=[];let id=0;
 const scope={window:{},requestAnimationFrame(callback){pending.set(++id,callback);return id;},cancelAnimationFrame:key=>pending.delete(key)};
 vm.runInNewContext(performanceSource,scope);
 const frames=scope.window.museumFrames;
 const measure=time=>events.push(['measure',time]);
 const draw=time=>{events.push(['draw',time]);frames.requestAnimationFrame(draw,measure);};
 frames.requestAnimationFrame(draw,measure);
 const canceled=frames.requestAnimationFrame(()=>assert.fail('canceled draw ran'),()=>assert.fail('canceled read ran'));
 frames.cancelAnimationFrame(canceled);
 let time=0;
 for(const hz of [360,480])for(let tick=0;tick<hz;tick++){
  time+=1000/hz;
  frames.write(stamp=>events.push(['write',stamp]));
  assert.equal(pending.size,1);
  const [callback]=pending.values();pending.clear();callback(time);
  assert.deepEqual(events.splice(0),[['measure',time],['write',time],['draw',time]]);
 }
});

test('the bundled GSAP ticker follows native frames through 480 Hz and resumes from idle',()=>{
 const pending=new Map();let id=0,time=0;
 const scope={performance:{now:()=>time},setTimeout:()=>0,clearTimeout(){},
  document:{createElement:()=>({style:{}}),documentElement:{}},
  requestAnimationFrame(callback){pending.set(++id,callback);return id;},cancelAnimationFrame:key=>pending.delete(key)};
 scope.window=scope;
 vm.runInNewContext(performanceSource+'\n'+gsapSource,scope);
 const ticker=scope.gsap.ticker;
 ticker.fps(Infinity);ticker.lagSmoothing(0);
 let ticks=0;const count=()=>ticks++;
 ticker.add(count);
 for(const hz of [60,120,240,360,480]){
  const before=ticks;
  for(let tick=0;tick<hz;tick++){
   time+=1000/hz;assert.equal(pending.size,1);
   const [callback]=pending.values();pending.clear();callback(time);
  }
  assert.equal(ticks-before,hz);
 }
 assert.ok(Math.abs(ticker.time-5)<1e-9);
 ticker.remove(count);ticker.sleep();assert.equal(pending.size,0);

 time+=3000;
 const target={value:0};
 scope.gsap.to(target,{value:1,duration:1,ease:'none'});
 time+=16;
 assert.equal(pending.size,1);
 const [callback]=pending.values();pending.clear();callback(time);
 assert.ok(Math.abs(target.value-.016)<.001,'the first frame after waking advances only 16 ms');
 ticker.sleep();assert.equal(pending.size,0);
});

for(const hz of [60,75,90,120,144,165,180,200,240,360,480])test(`${hz} Hz budgets retain healthy quality and detect sustained missed slots`,()=>{
 const scope={window:{}};vm.runInNewContext(performanceSource,scope);
 const budget=scope.window.createRenderBudget(),maximum=budget.pixels;
 const interval=1000/hz;
 for(let i=0;i<hz*2;i++)budget.sample(interval+(i%3-1)*.02);
 assert.ok(Math.abs(budget.frameMilliseconds-interval)<.025,'cadence follows the observed display interval');
 budget.sample(interval*2);for(let i=0;i<hz;i++)budget.sample(interval);
 assert.equal(budget.pixels,maximum,'an isolated missed slot is ignored');
 let overloaded=0;
 while(budget.pixels===maximum&&overloaded<2000){budget.sample(interval*2);overloaded+=interval*2;}
 assert.ok(budget.pixels<maximum,'missed slots lower graphics cost even at 240 Hz');
 assert.ok(overloaded>=900&&overloaded<1100,'load response is timed in milliseconds, not frame counts');
 const low=budget.pixels;
 for(let i=0;i<hz*12;i++)budget.sample(interval);
 assert.ok(budget.pixels>low,'sustained headroom restores quality at every display rate');
});

test('display upgrades are learned and slower display changes recalibrate without dropping quality',()=>{
 const scope={window:{}};vm.runInNewContext(performanceSource,scope);
 const budget=scope.window.createRenderBudget(),maximum=budget.pixels;
 for(let i=0;i<120;i++)budget.sample(1000/60);
 assert.ok(Math.abs(budget.refreshRate-60)<.01);
 for(let i=0;i<480;i++)budget.sample(1000/240);
 assert.ok(Math.abs(budget.refreshRate-240)<.01);
 budget.reset();assert.equal(budget.frameMilliseconds,0);
 for(let i=0;i<120;i++)budget.sample(1000/60);
 assert.ok(Math.abs(budget.refreshRate-60)<.01);assert.equal(budget.pixels,maximum);
});

test('isolated early callbacks do not misidentify a 60 Hz display as 240 Hz',()=>{
 const scope={window:{}};vm.runInNewContext(performanceSource,scope);
 const budget=scope.window.createRenderBudget(),maximum=budget.pixels;
 for(let i=0;i<600;i++)budget.sample(i%47===0?1000/240:1000/60);
 assert.ok(Math.abs(budget.refreshRate-60)<.01);assert.equal(budget.pixels,maximum);
});

test('the shared clock preserves elapsed time and damping at every 60–480 Hz test cadence',()=>{
 const scope={};vm.runInNewContext(clockSource,scope);
 for(const hz of [60,75,90,120,144,165,180,200,240,360,480]){
  const clock=scope.createFrameClock();let elapsed=0,position=0;
  assert.equal(clock.step(0),0);
  for(let i=1;i<=hz;i++){
   const dt=clock.step(i*1000/hz);elapsed+=dt;position+=(1-position)*-Math.expm1(-7*dt);
  }
  assert.ok(Math.abs(elapsed-1)<1e-9,`${hz} Hz advances exactly one second`);
  assert.ok(Math.abs(position-(1-Math.exp(-7)))<1e-9,`${hz} Hz follows the same damping curve`);
 }
});

test('the shared clock follows changing cadence and resets without startup or background jumps',()=>{
 const scope={};vm.runInNewContext(clockSource,scope);
 const clock=scope.createFrameClock();let elapsed=0,time=0;
 clock.step(0);
 for(const hz of [60,240,90,144,75,200,120,180,165])for(let i=0;i<hz;i++){
  time+=1000/hz;elapsed+=clock.step(time);
 }
 assert.ok(Math.abs(elapsed-9)<1e-8);
 assert.equal(clock.step(time+5000),.05,'a stalled frame is bounded');
 clock.reset();assert.equal(clock.step(100000),0,'resuming does not assume a 60 Hz step');
 clock.reset(0);assert.ok(Math.abs(clock.step(1000/240)-1/240)<1e-12,'timestamp zero is a valid origin');
 assert.equal(clock.step(NaN),0);assert.equal(clock.step(0),0,'backward timestamps do not reverse physics');
});
