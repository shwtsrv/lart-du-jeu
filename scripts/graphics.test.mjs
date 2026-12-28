import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
const clockSource=await fs.readFile(new URL('../dist/frame-clock.js',import.meta.url),'utf8');
const performanceSource=await fs.readFile(new URL('../dist/render-performance.js',import.meta.url),'utf8');
const fieldSource=await fs.readFile(new URL('../dist/signature-field.js',import.meta.url),'utf8');
const asciiSource=await fs.readFile(new URL('../dist/signature-ascii.js',import.meta.url),'utf8');
const signatureSource=fieldSource+'\n'+asciiSource+'\n'+await fs.readFile(new URL('../dist/signature.js',import.meta.url),'utf8');
const plotSource=await fs.readFile(new URL('../dist/chronicle-plot.js',import.meta.url),'utf8');
const chronicleSource=await fs.readFile(new URL('../dist/chronicle.js',import.meta.url),'utf8');
const eyeSource=await fs.readFile(new URL('../dist/colophon-eye.js',import.meta.url),'utf8');

class Element {
 listeners=new Map();style={setProperty(){}};dataset={};clientWidth=640;clientHeight=480;children=[];attributes=new Map();
 viewBox={baseVal:{x:0,y:0,width:800,height:420}};
 classList={add(){},remove(){},toggle(){},contains(){return false;}};
 addEventListener(type,callback){this.listeners.set(type,callback);}
 removeEventListener(type){this.listeners.delete(type);}
 fire(type,event={}){this.listeners.get(type)?.(event);}
 setAttribute(name,value){this.attributes.set(name,String(value));if(name==='viewBox'){const [x,y,width,height]=value.split(/\s+/).map(Number);Object.assign(this.viewBox.baseVal,{x,y,width,height});}}
 removeAttribute(name){this.attributes.delete(name);}
 getBoundingClientRect(){return {left:0,top:0,width:640,height:480};}
 append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}
 insertBefore(node){node.parentNode=this;}
 getContext(){return this.context;}
 remove(){}
}
function fixture(source,{ratio=1,gpu=true,webgl=true,ascii=true}={}){
 const events=new Element(),document=new Element(),pending=new Map(),intersections=[],resizes=[],materials=[],attributes=[];
 const stats={queries:0,draws:0,uploads:0,pixelRatio:0,strokes:0,labels:[],disposed:0},nodes=new Map(),tabs=Array.from({length:4},()=>new Element());
 const surfaces=[],chartButtons=Array.from({length:8},()=>new Element());
 const section=new Element();
 const canvas=new Element();
 stats.asciiFrames=0;stats.glyphs=[];
 if(ascii)canvas.context={
  setTransform(){},
  clearRect(){stats.asciiFrames++;stats.glyphs=[];},
  fillText(value,x,y){stats.glyphs.push([value,x,y,this.fillStyle]);}
 };
 nodes.set('.signature-canvas',canvas);
 section.querySelector=selector=>{
  stats.queries++;
  if(selector==='.signature-mobile-stories')return null;
  if(!nodes.has(selector))nodes.set(selector,new Element());
  return nodes.get(selector);
 };
 section.querySelectorAll=selector=>selector.includes('data-signature-theme')?tabs:selector.includes('data-chart-year')?chartButtons:[];
 const story=new Element();
 story.querySelector=selector=>section.querySelector(selector==='h4'?'#signature-story-title':selector);
 story.querySelectorAll=()=>[];
 nodes.set('.signature-story-content',story);
 document.querySelector=()=>section;document.querySelectorAll=()=>[];document.createElement=()=>new Element();
 document.createElement=()=>{
  const element=new Element();
  element.context=webgl?{}:null;
  surfaces.push(element);return element;
 };
 document.addEventListener=()=>{};document.hidden=false;document.fonts={ready:new Promise(()=>{})};document.documentElement=new Element();
 document.createElementNS=()=>new Element();
 let id=0;
 class Vector {constructor(){this.set(0,0,0,0);}set(x,y,z,w){this.x=x;this.y=y;this.z=z;this.w=w;return this;}}
 class Group {rotation=new Vector();position=new Vector();children=[];add(value){this.children.push(value);}}
 class Geometry {attributes={};setAttribute(key,value){this.attributes[key]=value;}setIndex(value){this.index=value;}dispose(){}}
 class Mesh {constructor(geometry,material){this.geometry=geometry;this.material=material;}}
 const THREE={
  Vector2:Vector,Vector3:Vector,Vector4:Vector,Scene:Group,Group,Mesh,LineSegments:Mesh,Points:Mesh,BufferGeometry:Geometry,PlaneGeometry:Geometry,Camera:class{},
  PerspectiveCamera:class {position=new Vector();updateProjectionMatrix(){}},
  BufferAttribute:class {constructor(array){this.array=array;attributes.push(this);}set needsUpdate(value){if(value)stats.uploads++;}},
  ShaderMaterial:class {constructor(options){Object.assign(this,options);materials.push(this);}dispose(){}},
  Color:class {constructor(hex){[this.r,this.g,this.b]=hex.slice(1).match(/../g).map(channel=>parseInt(channel,16)/255);}convertLinearToSRGB(){return this;}},
  WebGLRenderer:class {constructor({canvas}){this.domElement=canvas;}setClearColor(){}setPixelRatio(value){stats.pixelRatio=value;}setSize(){}setDrawingBufferSize(width,height,ratio){stats.pixelRatio=ratio;}render(){stats.draws++;}dispose(){stats.disposed++;}forceContextLoss(){}}
 };
 const window=new Element();window.THREE=gpu?THREE:null;
 const room={foreground:'#F2ECE1',plot:'#D37D92',accent:'#800020'};
 window.lartPalette={subscribe(callback){callback(room);return ()=>{};}};
 const scope={window,document,THREE,devicePixelRatio:ratio,innerWidth:1280,innerHeight:900,
  requestAnimationFrame(callback){pending.set(++id,callback);return id;},cancelAnimationFrame:key=>pending.delete(key),
  addEventListener:(...args)=>window.addEventListener(...args),setTimeout:()=>1,clearTimeout(){},
  ResizeObserver:class {constructor(callback){resizes.push(callback);}observe(){}disconnect(){}},
  IntersectionObserver:class {constructor(callback){intersections.push(callback);}observe(){}disconnect(){}}
 };
 vm.runInNewContext(clockSource+'\n'+performanceSource+'\n'+source,scope);
 let time=1000;
 function step(delta=1000/120){time+=delta;const batch=[...pending.values()];pending.clear();for(const callback of batch)callback(time);}
 return {window,section,nodes,tabs,chartButtons,document,events:window,stats,intersections,resizes,scope,pending,materials,attributes,step,surfaces,room};
}

test('GPU chart updates uniforms without mutating accessible SVG geometry',()=>{
 const f=fixture(plotSource),chart=new Element(),parent=new Element();parent.append(chart);
 let mutations=0;chart.setAttribute=()=>{mutations++;};
 const plot=f.window.createChroniclePlot(chart);f.step();
 const before=f.stats.draws;
 let expected=0;
 for(const hz of [60,75,90,120,144,165,180,200,240,360])for(let i=0;i<=hz;i++){
  assert.equal(plot.draw(i/hz,340,40),true);expected++;
 }
 assert.equal(f.stats.draws-before,expected);assert.equal(mutations,0);
 const uniforms=f.materials[0].uniforms;
 assert.equal(uniforms.uStep.value,7);assert.equal(uniforms.uBaseline.value,340);
 assert.equal(uniforms.uInk.value.x,211/255);assert.equal(uniforms.uAccent.value.x,128/255);
 chart.viewBox.baseVal.height=280;plot.resize(false);
 plot.draw(.5,204,24);assert.equal(uniforms.uHeight.value,280);assert.equal(uniforms.uUnit.value,24);
 plot.destroy();
});

test('GPU plot matches the SVG meet viewport in wide, tall, pinned, and mobile chart boxes',()=>{
 const f=fixture(plotSource),chart=new Element(),parent=new Element();parent.append(chart);
 const plot=f.window.createChroniclePlot(chart),uniforms=f.materials[0].uniforms;
 const cases=[
  [800,420,420,0,0,1],[640,480,420,0,72,.8],[800,210,420,200,0,.5],
  [400,420,420,0,105,.5],[800,280,280,0,0,1],[400,280,280,0,70,.5],
  [600,210,280,0,0,.75],[600,140,280,100,0,.5],[320,112,280,0,0,.4]
 ];
 for(const [width,height,viewHeight,x,y,scale] of cases){
  chart.clientWidth=width;chart.clientHeight=height;chart.viewBox.baseVal.height=viewHeight;plot.resize(false);
  const viewport=uniforms.uViewport.value;
  assert.ok(Math.abs(viewport.x-x)<1e-9);assert.ok(Math.abs(viewport.y-y)<1e-9);assert.ok(Math.abs(viewport.z-scale)<1e-9);
  const baseline=viewHeight===280?204:340,unit=viewHeight===280?24:40;
  for(let i=0;i<8;i++){
   const logicalX=68+96*i,logicalY=baseline-(i?Math.min(i+1,7):0)*unit;
   const svgX=x+logicalX*scale,svgY=y+logicalY*scale;
   assert.ok(Math.abs((svgX-viewport.x)/viewport.z-logicalX)<1e-9,'GPU x maps to the same SVG point');
   assert.ok(Math.abs((svgY-viewport.y)/viewport.z-logicalY)<1e-9,'GPU y maps to the same SVG point');
  }
 }
 plot.destroy();
});

test('chart projection is cached outside the continuous draw path',()=>{
 const f=fixture(plotSource),chart=new Element(),parent=new Element();parent.append(chart);
 let reads=0;
 Object.defineProperty(chart,'clientWidth',{get(){reads++;return 640;}});
 Object.defineProperty(chart,'clientHeight',{get(){reads++;return 480;}});
 const plot=f.window.createChroniclePlot(chart);reads=0;
 for(let i=0;i<1000;i++)plot.draw((i%100)/99,340,40);
 assert.equal(reads,0,'scroll animation uses cached viewport uniforms');plot.destroy();
});

test('plot context loss immediately reveals SVG fallback and restores the latest progress',()=>{
 const f=fixture(plotSource),chart=new Element(),parent=new Element();parent.append(chart);
 let fallbacks=0;
 const plot=f.window.createChroniclePlot(chart,{onFallback(){fallbacks++;}}),canvas=chart.parentNode.children[1];
 plot.draw(.25,340,40);
 canvas.fire('webglcontextlost',{preventDefault(){}});assert.equal(fallbacks,1);
 const draws=f.stats.draws;assert.equal(plot.draw(1,340,40),false);assert.equal(f.stats.draws,draws);
 assert.equal(f.materials[0].uniforms.uStep.value,7,'fallback progress stays current');
 canvas.fire('webglcontextrestored');assert.ok(f.stats.draws>draws);
 plot.destroy();const stopped=f.stats.draws;canvas.fire('webglcontextrestored');assert.equal(f.stats.draws,stopped);
});

test('the chart keeps its SVG unwrapped when WebGL context creation is unavailable',()=>{
 const f=fixture(plotSource,{webgl:false}),chart=new Element(),parent=new Element();parent.append(chart);
 assert.equal(f.window.createChroniclePlot(chart),null);
 assert.equal(chart.parentNode,parent);
 assert.equal(f.materials.length,0);
});

test('the chronicle keeps its SVG during opening and creates the GPU plot on first exposure',()=>{
 const f=fixture(plotSource+'\n'+chronicleSource);
 const chart=f.section.querySelector('#studios-chart'),host=new Element();host.append(chart);
 let opening=true;
 f.window.createStudioChronicle({gsap:null,ScrollTrigger:null,isReduced:()=>false,isDialogOpen:()=>false,isOpening:()=>opening,scrollTo(){}});
 assert.equal(f.materials.length,0);
 f.intersections[0]([{isIntersecting:true}]);f.step();
 assert.equal(f.materials.length,0);
 f.chartButtons[2].fire('click');
 opening=false;f.events.fire('lart-entrance-complete');f.step();
 assert.equal(f.materials.length,1);
 assert.equal(f.materials[0].uniforms.uStep.value,2);
 const draws=f.stats.draws;
 f.intersections[0]([{isIntersecting:false}]);f.step();
 assert.equal(f.stats.draws,draws);
 f.intersections[0]([{isIntersecting:true}]);f.step();
 assert.equal(f.materials.length,1);
 assert.ok(f.stats.draws>draws);
});

test('mobile SVG labels, hit areas, bars, points, and fallback marker share the compact baseline',()=>{
 const f=fixture(plotSource+'\n'+chronicleSource,{gpu:false});
 const select=f.section.querySelectorAll;
 f.section.querySelectorAll=selector=>selector==='.chronicle-hit'?(f.nodes.get('.chronicle-points')?.children||[]).filter(node=>node.attributes.get('class')==='chronicle-hit'):select(selector);
 const controller=f.window.createStudioChronicle({gsap:null,ScrollTrigger:null,isReduced:()=>false,isDialogOpen:()=>false,scrollTo(){}});
 const chart=f.nodes.get('#studios-chart'),axis=f.nodes.get('.chronicle-axis'),head=f.nodes.get('.chronicle-head');
 assert.deepEqual(axis.children.slice(0,5).map(node=>node.attributes.get('y')),['340','260','180','100','60']);
 assert.ok(axis.children.slice(0,5).every(node=>node.attributes.get('dominant-baseline')==='middle'));
 f.scope.innerWidth=390;chart.clientWidth=350;chart.clientHeight=122.5;
 f.resizes[0]([{contentRect:{width:350,height:122.5}}]);f.step();
 assert.equal(chart.viewBox.baseVal.height,280);assert.equal(head.attributes.get('cy'),'204');
 assert.deepEqual(axis.children.slice(0,5).map(node=>node.attributes.get('y')),['204','156','108','60','36']);
 f.chartButtons[2].fire('click');
 assert.equal(head.style.transform,'translate3d(192px,-72px,0)');
 assert.equal(f.nodes.get('.chronicle-bars').children[2].attributes.get('y'),'132');
 assert.equal(f.nodes.get('.chronicle-points').children[4].attributes.get('cy'),'132');
 assert.ok(f.section.querySelectorAll('.chronicle-hit').every(node=>Number(node.attributes.get('y'))+Number(node.attributes.get('height'))===204));
 controller.reset();
});

test('ASCII morphs are reversible, bounded, and keep four distinct compositions',()=>{
 const f=fixture(signatureSource,{ratio:3});
 const canvas=f.nodes.get('.signature-canvas'),art=f.window.createSignatureAscii(canvas);
 art.resize(640,480);
 assert.equal(canvas.width,1280);assert.equal(canvas.height,960);
 const snapshots=[0,1/3,2/3,1].map(progress=>{
  art.render(progress);
  assert.ok(f.stats.glyphs.length>90);
  assert.ok(f.stats.glyphs.every(([glyph,x,y])=>/^[ .,:;+ox%#@]$/.test(glyph)&&x>0&&x<640&&y>0&&y<480));
  return JSON.stringify(f.stats.glyphs);
 });
 assert.equal(new Set(snapshots).size,4);
 art.render(.47);
 const between=JSON.stringify(f.stats.glyphs);
 assert.ok(!snapshots.includes(between));
 art.render(.61);art.render(.47);
 assert.equal(JSON.stringify(f.stats.glyphs),between);
 const paints=f.stats.asciiFrames;
 assert.equal(art.render(.47),false);
 assert.equal(f.stats.asciiFrames,paints);
 const linenInk=new Set(f.stats.glyphs.map(glyph=>glyph[3]));
 assert.equal(linenInk.size,3,'the authored morph retains three distinct tones');
 art.setBackdrop(true);art.render(.47);
 const midnightInk=new Set(f.stats.glyphs.map(glyph=>glyph[3]));
 assert.equal(midnightInk.size,3);
 assert.notDeepEqual(midnightInk,linenInk);
});

test('the ASCII study redraws when the visible chapter or palette changes',()=>{
 const f=fixture(signatureSource),flags={reduced:false,dialog:false};
 let updatePalette;
 f.window.lartPalette.subscribe=listener=>{
  updatePalette=listener;listener(f.room);return ()=>{};
 };
 const controller=f.window.createFrenchSignature({
  gsap:null,ScrollTrigger:null,isReduced:()=>flags.reduced,isDialogOpen:()=>flags.dialog,scrollTo(){}
 });
 f.intersections[0]([{isIntersecting:true}]);f.step();
 const first=JSON.stringify(f.stats.glyphs),paints=f.stats.asciiFrames;
 for(let i=0;i<240;i++)f.step(1000/240);
 assert.equal(f.stats.asciiFrames,paints);
 f.document.documentElement.dataset.theme='dark';updatePalette();f.step();
 assert.notEqual(JSON.stringify(f.stats.glyphs),first);
 f.document.documentElement.dataset.theme='light';updatePalette();f.step();
 assert.equal(JSON.stringify(f.stats.glyphs),first);
 f.tabs[3].fire('click');f.step();
 assert.equal(f.nodes.get('.signature-number').textContent,'04 / EMOTIONAL ATMOSPHERE');
 assert.notEqual(JSON.stringify(f.stats.glyphs),first);
 f.intersections[0]([{isIntersecting:false}]);
 const offscreen=f.stats.asciiFrames;
 f.tabs[0].fire('click');f.step();
 assert.equal(f.stats.asciiFrames,offscreen);
 f.intersections[0]([{isIntersecting:true}]);f.step();
 assert.equal(JSON.stringify(f.stats.glyphs),first);
 flags.dialog=true;f.events.fire('lart-dialog-change');assert.equal(f.pending.size,0);
 flags.dialog=false;flags.reduced=true;
 f.tabs[2].fire('click');f.step();
 assert.equal(f.nodes.get('.signature-number').textContent,'03 / ELECTRONIC MUSIC SCORING');
 assert.notEqual(JSON.stringify(f.stats.glyphs),first);
 controller.destroy();assert.equal(f.pending.size,0);
});

test('chapter content remains usable without a canvas context',()=>{
 const f=fixture(signatureSource,{ascii:false});
 const controller=f.window.createFrenchSignature({
  gsap:null,ScrollTrigger:null,isReduced:()=>true,isDialogOpen:()=>false,scrollTo(){}
 });
 f.tabs[1].fire('click');
 assert.equal(f.nodes.get('.signature-number').textContent,'02 / SYSTEMIC WORLD-BUILDING');
 assert.equal(f.stats.asciiFrames,0);
 controller.destroy();
});

test('a bottom-docked ASCII study centers each passage and holds its artwork around that position',()=>{
 const f=fixture(signatureSource);
 f.scope.getComputedStyle=()=>({getPropertyValue:()=> '80px'});
 f.window.innerHeight=800;f.window.scrollY=0;
 const dock={offsetHeight:300};
 const entries=[1400,1920,2440,2960].map(top=>({
  getBoundingClientRect:()=>({top:top-f.window.scrollY,height:320})
 }));
 const study=f.window.createAsciiStoryProgress(entries,dock);
 study.measure(true);
 assert.equal(study.position(0),1270);
 for(let index=0;index<entries.length;index++){
  for(const delta of [-100,0,100]){
   f.window.scrollY=study.position(index)+delta;
   assert.equal(study.progress(),index/3);
  }
 }
 f.window.scrollY=(study.position(1)+study.position(2))/2;
 assert.equal(study.progress(),.5);
});

test('mobile artwork fits the visual viewport and holds its pose through a long passage',()=>{
 const f=fixture(signatureSource);
 f.scope.getComputedStyle=()=>({position:'sticky',getPropertyValue:()=> '80px'});
 f.window.innerHeight=850;f.window.scrollY=0;
 f.window.visualViewport={height:660,offsetTop:0};
 const sizes=new Map();
 const dock={
  clientWidth:346,offsetHeight:240,
  querySelector:()=>({offsetHeight:194}),
  parentElement:{style:{setProperty:(name,value)=>sizes.set(name,value),removeProperty:name=>sizes.delete(name)}}
 };
 const entries=[1000,1560,2120].map((top,index)=>({
  getBoundingClientRect:()=>({top:top-f.window.scrollY,height:index===0?510:360})
 }));
 const study=f.window.createAsciiStoryProgress(entries,dock);
 study.measure(true);f.step();
 assert.equal(sizes.get('--ascii-fit-height'),'138px');
 assert.equal(sizes.get('--ascii-dock-height'),'240px');
 assert.equal(study.position(0),910);
 f.window.scrollY=study.position(0)+170;
 assert.equal(study.progress(),0);
 f.window.scrollY=study.position(1);
 assert.equal(study.progress(),.5);
 f.window.visualViewport.height=880;
 study.measure(true);f.step();
 assert.equal(sizes.get('--ascii-fit-height'),'224px');
 study.destroy();
 assert.equal(sizes.size,0);
});

test('the colophon eye animates at native cadence and suspends outside the visible exhibition',()=>{
 const f=fixture(eyeSource),eye=new Element(),canvas=new Element(),media=new Element();
 let glyphs=0,paints=0;
 canvas.context={setTransform(){},clearRect(){paints++;},fillText(){glyphs++;}};
 eye.querySelector=()=>canvas;
 f.section.querySelector=()=>eye;
 f.window.createFrameClock=f.scope.createFrameClock;
 f.window.matchMedia=()=>media;f.window.IntersectionObserver=f.scope.IntersectionObserver;f.window.ResizeObserver=f.scope.ResizeObserver;
 f.document.body=new Element();
 const root=f.document.documentElement,modes=new Set();
 root.classList.contains=name=>modes.has(name);
 const controller=f.window.createTeamEye(f.section,root);
 f.resizes[0]([{contentRect:{width:280,height:130}}]);
 assert.equal(f.pending.size,0);assert.equal(paints,0);
 f.intersections[0]([{isIntersecting:true}]);
 for(let i=0;i<540;i++){assert.equal(f.pending.size,1);f.step(1000/360);}
 assert.ok(glyphs>0&&paints>36,'eye pose changes render beyond the previous 24 Hz gate');
 modes.add('modal-open');f.events.fire('lart-dialog-change');assert.equal(f.pending.size,0);
 modes.delete('modal-open');f.events.fire('lart-dialog-change');assert.equal(f.pending.size,1);
 f.intersections[0]([{isIntersecting:false}]);assert.equal(f.pending.size,0);
 f.intersections[0]([{isIntersecting:true}]);controller.destroy();assert.equal(f.pending.size,0);
});
