import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source=await fs.readFile(new URL('../dist/exhibition-ui.js',import.meta.url),'utf8');
const catalogueSource=await fs.readFile(new URL('../dist/exhibition-content.js',import.meta.url),'utf8');
const frameClockSource=await fs.readFile(new URL('../dist/frame-clock.js',import.meta.url),'utf8');
const discAsciiSource=await fs.readFile(new URL('../dist/disc-ascii.js',import.meta.url),'utf8');
const gallerySource=await fs.readFile(new URL('../dist/auteur-gallery.js',import.meta.url),'utf8');

test('all four embedded playfields allow the exhibition to handle wheel scrolling',async()=>{
  const page=await fs.readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  for(const id of ['vera-cruz-game','bubble-ghost-game','french-touch-runner-game','quiz-arcade-game']){
    const cabinet=page.indexOf(`id="${id}"`),canvas=page.indexOf('</canvas>',cabinet);
    assert.ok(cabinet>=0&&canvas>cabinet,`${id} has an embedded playfield`);
    assert.doesNotMatch(page.slice(cabinet,canvas),/\bdata-lenis-prevent(?:-wheel)?(?=[\s=>])/,id);
  }
});

class Events {
  listeners=new Map();
  addEventListener(type,callback){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(callback);}
  removeEventListener(type,callback){this.listeners.get(type)?.delete(callback);}
  dispatchEvent(event){this.fire(event.type,event);}
  fire(type,event={}){for(const callback of this.listeners.get(type)||[])callback(event);}
}
function fixture({opening=true,release=true,headerInert=false,features=false,poster=false,fullscreen=false,launcher=false,gallery=false,language=false,savedLanguage,blockedStorage=false,cdRom=false,menuPanel=false,menuMotion=false,teamSigning=false}={}){
  const document=new Events(),window=new Events();
  const intersections=[],mutations=[],sizes=[],reads=new Set(),writes=new Set();
  class Element extends Events {
    nodeType=1;childNodes=[];innerHTML='';
    inert=false;isConnected=true;attributes=new Map();title='';textContent='';
    dataset={};style={setProperty(name,value){this[name]=value;},removeProperty(name){delete this[name];}};id='';parent=null;top=0;clientWidth=1440;scrollHeight=6000;measurements=0;animations=[];
    values=new Set();
    classList={contains:value=>this.values.has(value),add:value=>this.values.add(value),remove:value=>this.values.delete(value),toggle:(value,on)=>on?this.values.add(value):this.values.delete(value)};
    setAttribute(name,value){this.attributes.set(name,String(value));}
    removeAttribute(name){this.attributes.delete(name);}
    getAttribute(name){return this.attributes.get(name)??null;}
    querySelector(selector){return selector==='.hero-ascii'?this.card:selector==='[data-ascii-telemetry]'?this.telemetry:selector==='[data-room-number]'?this.number:selector==='[data-room-name]'?this.name:this.label;}
    closest(selector){
      for(let node=this;node;node=node.parent)if(selector.split(',').includes('#'+node.id)||
        (selector==='[data-playable-frame]'&&node.frame)||(selector==='a[href]'&&node.getAttribute('href'))||
        (selector==='.exhibition-menu'&&node.classList.contains('exhibition-menu'))||
        (selector==='[inert]'&&node.inert)||
        (selector==='[data-gallery-dot]'&&node.dataset.galleryDot!==undefined))return node;
      return null;
    }
    append(node){node.parent=node.parentElement=this;this.childNodes.push(node);}
    after(node){this.parent.append(node);}
    contains(element){for(let node=element;node;node=node.parent)if(node===this)return true;return false;}
    getBoundingClientRect(){this.measurements++;return {top:this.top-window.scrollY,bottom:this.top-window.scrollY+600,height:600};}
    animate(){const animation={cancelled:false,cancel(){this.cancelled=true;}};this.animations.push(animation);return animation;}
    focus(){const previous=document.activeElement;document.activeElement=this;document.fire('focusout',{target:previous,relatedTarget:this});document.fire('focusin',{target:this});}
    blur(){if(document.activeElement===this)document.body.focus();}
    remove(){this.isConnected=false;}
  }
  const root=new Element(),body=new Element(),intro=new Element(),skipLink=new Element(),main=new Element(),header=new Element(),nav=new Element(),menu=new Element();
  header.inert=headerInert;intro.isConnected=opening;
  if(opening){body.classList.add('loading');root.classList.add('entrance-pending');}
  document.documentElement=root;document.body=body;document.activeElement=body;
  const menuClose=new Element();
  const nodes=new Map([['.preloader',intro],['.skip-link',skipLink],['main',main],['.site-header',header],['#exhibition-menu',nav],['[data-exhibition-menu-toggle]',menu]]);
  header.append(menu);
  nav.classList.add('exhibition-menu');
  if(menuPanel){
    nav.open=false;
    nav.querySelector=selector=>selector==='[data-exhibition-menu-close]'?menuClose:null;
    nav.showModal=()=>{nav.open=true;menuClose.focus();};
    nav.close=()=>{nav.open=false;};
    nav.animate=undefined;
    if(menuMotion)nav.animate=(frames,options)=>{
      let complete;
      const finished=new Promise(resolve=>{complete=resolve;});
      const animation={frames,options,finished,complete,cancelled:false,cancel(){this.cancelled=true;}};
      nav.animations.push(animation);
      return animation;
    };
    nav.scrollTop=100;
    menu.setAttribute('aria-expanded','false');
  }
  const cabinets=['vera-cruz-game','bubble-ghost-game','french-touch-runner-game','quiz-arcade-game'].map(id=>{
    const element=new Element();element.id=id;element.dataset={state:'idle',phase:'idle',paused:'false'};
    element.parent=new Element();element.parent.frame=true;
    element.control=new Element();element.control.parent=element;
    return element;
  });
  if(fullscreen)for(const [index,[prefix,namespace]] of [
    ['vc','LartVeraCruz'],['bg','BubbleGhost'],['ftr','FrenchTouchRunner'],['qa','EclipseNeon']
  ].entries()){
    const cabinet=cabinets[index];
    const parts=new Map();
    cabinet.parent.offsetHeight=688+index;
    cabinet.querySelector=selector=>parts.get(selector);
    nodes.set('#'+cabinet.id,cabinet);
    for(const [name,selector] of Object.entries({
      canvas:'canvas[tabindex]',start:`[data-${prefix}-start]`,restart:`[data-${prefix}-restart]`,
      pause:`[data-${prefix}-pause]`,toggle:'[data-game-fullscreen-toggle]',sound:'[data-game-sound-toggle]'
    })){
      const part=new Element();
      part.parent=part.parentElement=cabinet;
      parts.set(selector,part);
      cabinet[name]=part;
    }
    cabinet.pause.disabled=true;
    window[namespace]={game:{pause(){
      if(cabinet.dataset.state==='playing')cabinet.dataset.state='paused';
      cabinet.dataset.paused='true';
      cabinet.pause.disabled=true;
      cabinet.canvas.blur();
    }}};
  }
  const editorial=new Element(),gameCopy=new Element();gameCopy.parent=cabinets[0];
  const badge=new Element(),tick=new Element(),track=new Element();badge.number=new Element();badge.name=new Element();
  tick.offsetWidth=1;
  const rooms=['entrance','pioneers','auteurs','worlds','renaissance','colophon'].map((id,index)=>{const element=new Element();element.id=id;element.top=index*1000;return element;});
  if(features){nodes.set('.room-badge',badge);nodes.set('.header-progress-tick',tick);nodes.set('.header-progress-track',track);}
  const launcherMenu=new Element(),desktopArcade=new Element(),mobileArcade=new Element(),gameLink=new Element();
  const arcadeButtons=launcher?[desktopArcade,mobileArcade]:[];
  if(launcher){
    header.append(desktopArcade);nav.append(mobileArcade);header.append(launcherMenu);launcherMenu.append(gameLink);
    launcherMenu.hidden=true;
    launcherMenu.querySelector=()=>gameLink;
    gameLink.setAttribute('href','#vera-cruz-game');
    for(const button of arcadeButtons)button.setAttribute('aria-expanded','false');
    nodes.set('[data-arcade-launcher-menu]',launcherMenu);
  }
  const dock=new Element(),dots=Array.from({length:5},(_,index)=>{
    const dot=new Element();dock.append(dot);dot.dataset.galleryDot=String(index);return dot;
  });
  const visits=[];
  if(gallery){
    dock.querySelectorAll=()=>dots;
    dock.querySelector=()=>dots.find(dot=>dot.getAttribute('aria-current'));
    dots[0].setAttribute('aria-current','true');
    window.lartGallery={index:0,goTo(index){visits.push(index);this.index=index;window.fire('lart-gallery-change');}};
    nodes.set('[data-gallery-dots]',dock);
  }
  document.querySelector=selector=>nodes.get(selector)||null;
  const languageButtons=language?Array.from({length:3},()=>{
    const button=new Element();
    button.segments=['en','fr'].map(code=>{
      const segment=new Element();segment.dataset.langCode=code;return segment;
    });
    button.querySelectorAll=()=>button.segments;
    return button;
  }):[];
  const heading=new Element(),paragraph=new Element(),copy={nodeType:3,nodeValue:'  Some games ask you to win. '};
  const originalHeading='A different way<br>to <em>imagine.</em>';
  const storage=new Map(savedLanguage===undefined?[]:[['lart-lang',savedLanguage]]);
  const languageEvents=[],headingWrites=[];
  const context={window,document,Event,queueMicrotask,IntersectionObserver:null,MutationObserver:null,ResizeObserver:null,
    addEventListener:(...args)=>window.addEventListener(...args),removeEventListener:(...args)=>window.removeEventListener(...args),
    CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}}
  };
  if(menuMotion)Object.assign(context,{setTimeout,clearTimeout,getComputedStyle:()=>({clipPath:'ellipse(132% 48% at 50% 0%)'})});
  if(language){
    vm.runInNewContext(catalogueSource,context);
    root.append(heading);root.append(paragraph);paragraph.append(copy);
    heading.id='note-title';heading.innerHTML=originalHeading;heading.matches=()=>true;
    paragraph.matches=()=>false;
    paragraph.setAttribute('aria-label','Exhibition introduction');
    window.localStorage={getItem(key){if(blockedStorage)throw Error('blocked');return storage.get(key);},setItem(key,value){if(blockedStorage)throw Error('blocked');storage.set(key,value);}};
    window.dispatchEvent=event=>{languageEvents.push(event);window.fire(event.type,event);};
    window.lartHeadlines={setContent(element,html,options){headingWrites.push([html,options.animate]);element.innerHTML=html;}};
  }
  document.querySelectorAll=selector=>{
    if(selector==='[data-arcade-launcher-toggle]')return arcadeButtons;
    if(selector==='[data-lang-toggle]')return languageButtons;
    if(language){
      if(selector==='#note-title'||selector.startsWith('main h2,'))return [heading];
      if(selector.startsWith('[aria-label],'))return [paragraph];
    }
    return !features?[]:selector==='main p'?[editorial,gameCopy]:cabinets;
  };
  document.getElementById=id=>rooms.find(room=>room.id===id);
  document.fonts={ready:new Promise(()=>{})};document.hidden=false;
  window.innerHeight=1000;window.scrollY=0;
  const scrolls=[];
  window.scrollTo=position=>{scrolls.push(position.top);window.scrollY=position.top;};
  window.museumFrames={read:callback=>reads.add(callback),write:callback=>writes.add(callback),cancel:callback=>{reads.delete(callback);writes.delete(callback);}};
  const hero=new Element(),card=new Element(),field=new Element(),finePointer=new Events(),geometries=[];
  hero.card=card;hero.telemetry=field;finePointer.matches=true;
  if(poster){
    nodes.set('#entrance',hero);root.classList.add('ready');
    window.matchMedia=()=>finePointer;
    window.createFrameGeometry=element=>{
      const geometry={bounds:new Float32Array(element===hero?[0,96,1440,804]:[720,180,640,460]),active:true,destroyed:false,
        setActive(value){this.active=value;},destroy(){this.destroyed=true;}};
      geometries.push(geometry);return geometry;
    };
  }
  const discParts=new Map(),discTracks=[],discCards=[],discArt={paints:0,glyphs:[]},motionPreference=new Events(),animationFrames=new Map();
  let timestamp=0,animationId=0;
  if(cdRom||teamSigning){
    motionPreference.matches=false;
    window.matchMedia=query=>query.includes('reduced-motion')?motionPreference:finePointer;
    vm.runInNewContext(frameClockSource,context);
    window.createFrameClock=context.createFrameClock;window.museumMotion=context.museumMotion;
    window.requestAnimationFrame=callback=>{animationFrames.set(++animationId,callback);return animationId;};
    window.cancelAnimationFrame=id=>animationFrames.delete(id);
    Object.assign(window.museumFrames,{requestAnimationFrame:window.requestAnimationFrame,cancelAnimationFrame:window.cancelAnimationFrame});
    context.performance=window.performance={now:()=>timestamp};
  }
  const team=new Element(),teamPaths=[];
  if(teamSigning){
    const ledger=new Element(),teamGrid=new Element();
    nodes.set('.footer-team',team);
    team.querySelector=()=>ledger;
    ledger.querySelector=()=>teamGrid;
    ledger.top=5250;
    const rows=Array.from({length:4},()=>{
      const row=new Element(),path=new Element();
      path.getTotalLength=()=>100;
      row.querySelectorAll=()=>[path];
      teamPaths.push(path);
      return row;
    });
    teamGrid.querySelectorAll=()=>rows;
    window.innerHeight=860;
    window.visualViewport=Object.assign(new Events(),{height:800,offsetTop:0});
  }
  if(cdRom){
    const section=new Element(),reader=new Element();
    nodes.set('#cd-rom',section);
    section.querySelector=selector=>selector==='[data-disc-drive]'?reader:null;
    for(const part of ['bay','assembly','ascii','telemetry'])discParts.set(part,new Element());
    discParts.get('assembly').clientWidth=342;
    const context2d={
      setTransform(){},
      clearRect(){discArt.paints++;discArt.glyphs=[];},
      fillText(glyph,x,y){discArt.glyphs.push([glyph,x,y,this.fillStyle]);}
    };
    discParts.get('ascii').getContext=()=>context2d;
    discParts.set('section',section);discParts.set('reader',reader);
    reader.querySelector=selector=>discParts.get(selector.slice(11,-1));
    reader.querySelectorAll=()=>discTracks;
    section.querySelectorAll=()=>discCards;
    for(let index=0;index<3;index++){
      const trackButton=new Element(),trackCard=new Element();
      trackButton.dataset.discTrack=trackCard.dataset.discCard=String(index);
      discTracks.push(trackButton);discCards.push(trackCard);
    }
    document.createElement=()=>({getContext:()=>null});
    window.createFrameGeometry=()=>{
      const bounds=new Float32Array(4);
      const measure=()=>{bounds.set([100,200,400,360]);discParts.get('bay').measurements++;};
      const geometry={bounds,active:false,destroyed:false,
        setActive(value){
          if(value===this.active)return;
          this.active=value;
          if(value)reads.add(measure);else reads.delete(measure);
        },
        destroy(){this.setActive(false);this.destroyed=true;}
      };
      geometries.push(geometry);return geometry;
    };
  }
  function step(){for(const callback of [...reads]){reads.delete(callback);callback();}for(const callback of [...writes]){writes.delete(callback);callback();}}
  function animateFrame(time){
    timestamp=time;step();
    for(const [id,callback] of [...animationFrames]){animationFrames.delete(id);callback(time);}
  }
  const observer=list=>class{constructor(callback){this.callback=callback;list.push(this);}observe(){}disconnect(){this.disconnected=true;}};
  let releases=0;
  if(release)window.lartRevealEntrance=()=>{
    releases++;window.fire('lart-entrance-complete');intro.remove();body.classList.remove('loading');
  };
  Object.assign(context,{IntersectionObserver:observer(intersections),MutationObserver:observer(mutations),ResizeObserver:observer(sizes)});
  if(cdRom)vm.runInNewContext(discAsciiSource,context);
  vm.runInNewContext(source,context);
  if(cdRom)sizes[0].callback([{contentRect:{width:discParts.get('assembly').clientWidth}}]);
  return {window,document,root,body,intro,skipLink,main,header,nav,menu,menuClose,releases:()=>releases,ui:window.lartExhibitionUI,cabinets,editorial,gameCopy,badge,tick,track,rooms,intersections,mutations,sizes,reads,writes,step,hero,card,field,finePointer,geometries,nodes,scrolls,
    launcherMenu,desktopArcade,mobileArcade,gameLink,dock,dots,visits,languageButtons,heading,paragraph,copy,originalHeading,storage,languageEvents,headingWrites,
    discParts,discTracks,discCards,discArt,motionPreference,animationFrames,animateFrame,team,teamPaths};
}

test('team signatures sign before the document end and only replace erased ink at full visibility',()=>{
  const f=fixture({opening:false,teamSigning:true});
  let time=0;
  const advance=frames=>{for(let i=0;i<frames;i++)f.animateFrame(time+=50);};
  const scroll=position=>{f.window.scrollY=position;f.window.fire('scroll');advance(1);};
  const ink=()=>f.teamPaths.reduce((total,path)=>total+(1-Number(path.style['--team-ink-offset']??1)),0);

  f.intersections[0].callback([{isIntersecting:true}]);
  scroll(5000);
  advance(20);
  assert.equal(ink(),0);
  assert.equal(f.animationFrames.size,0);

  scroll(5080);
  assert.ok(f.window.scrollY+f.window.innerHeight<f.root.scrollHeight);
  advance(80);
  assert.equal(ink(),4);
  assert.equal(f.animationFrames.size,0);

  scroll(4750);
  const erased=ink();
  assert.ok(erased>0&&erased<4);
  scroll(5030);
  advance(20);
  assert.equal(ink(),erased);
  assert.equal(f.animationFrames.size,0);

  scroll(5080);
  advance(20);
  assert.ok(ink()>erased&&ink()<4);
  advance(80);
  assert.equal(ink(),4);

  f.intersections[0].callback([{isIntersecting:false}]);
  f.intersections[0].callback([{isIntersecting:true}]);
  scroll(5000);
  assert.equal(ink(),0);
});

test('team signing follows the visual viewport and suspends behind a dialog or with reduced motion',()=>{
  const f=fixture({opening:false,teamSigning:true});
  const viewport=f.window.visualViewport;
  f.window.scrollY=5000;
  f.intersections[0].callback([{isIntersecting:true}]);
  f.animateFrame(50);
  assert.equal(f.animationFrames.size,0);

  viewport.height=850;
  viewport.fire('resize');
  f.animateFrame(100);
  f.animateFrame(150);
  assert.equal(f.animationFrames.size,1);
  assert.ok(f.teamPaths[0].classList.contains('is-inked'));

  const offset=f.teamPaths[0].style['--team-ink-offset'];
  f.root.classList.add('modal-open');
  f.window.fire('lart-dialog-change');
  assert.equal(f.animationFrames.size,0);
  f.animateFrame(6000);
  assert.equal(f.teamPaths[0].style['--team-ink-offset'],offset);

  f.root.classList.remove('modal-open');
  f.window.fire('lart-dialog-change');
  f.animateFrame(6050);
  assert.equal(f.teamPaths[0].style['--team-ink-offset'],offset);

  viewport.height=550;
  viewport.fire('resize');
  f.animateFrame(6100);
  assert.equal(f.animationFrames.size,0);
  assert.equal(f.team.classList.contains('has-scroll-signatures'),false);

  viewport.height=850;
  viewport.fire('resize');
  f.animateFrame(6150);
  assert.equal(f.animationFrames.size,1);
  f.motionPreference.matches=true;
  f.motionPreference.fire('change');
  assert.equal(f.animationFrames.size,0);
  assert.equal(f.team.classList.contains('has-scroll-signatures'),false);
  f.ui.destroy();
  assert.equal(viewport.listeners.get('resize').size,0);
  assert.equal(f.teamPaths[0].style['--team-ink-offset'],undefined);
});

test('language toggles share their state, translate copy and restore the exact English heading markup',()=>{
  const f=fixture({opening:false,language:true});
  assert.equal(f.root.lang,'en');
  assert.equal(f.root.dataset.lang,'en');
  assert.equal(f.heading.innerHTML,f.originalHeading);
  f.languageButtons[0].fire('click');
  assert.equal(f.root.lang,'fr');
  assert.equal(f.root.dataset.lang,'fr');
  assert.equal(f.storage.get('lart-lang'),'fr');
  assert.equal(f.copy.nodeValue,'  Certains jeux vous demandent de gagner. ');
  assert.equal(f.paragraph.getAttribute('aria-label'),'Introduction de l’exposition');
  assert.equal(f.heading.innerHTML,'Une autre façon<br><em>d’imaginer.</em>');
  for(const button of f.languageButtons){
    assert.equal(button.getAttribute('aria-pressed'),'true');
    assert.equal(button.getAttribute('aria-label'),'Afficher le site en anglais');
    assert.deepEqual(button.segments.map(segment=>segment.classList.contains('is-active')),[false,true]);
  }
  f.languageButtons[2].fire('click');
  assert.equal(f.root.lang,'en');
  assert.equal(f.root.dataset.lang,'en');
  assert.equal(f.storage.get('lart-lang'),'en');
  assert.equal(f.copy.nodeValue,'  Some games ask you to win. ');
  assert.equal(f.paragraph.getAttribute('aria-label'),'Exhibition introduction');
  assert.equal(f.heading.innerHTML,f.originalHeading);
  for(const button of f.languageButtons){
    assert.equal(button.getAttribute('aria-pressed'),'false');
    assert.deepEqual(button.segments.map(segment=>segment.classList.contains('is-active')),[true,false]);
  }
  assert.deepEqual(f.languageEvents.map(event=>[event.type,event.detail.lang]),[['lart-lang-change','fr'],['lart-lang-change','en']]);
  assert.deepEqual(f.headingWrites.map(([,animate])=>animate),[false,false]);
  f.ui.destroy();
  assert.ok(f.languageButtons.every(button=>button.listeners.get('click').size===0));
});

test('a saved French preference is applied on boot and storage failures leave language switching usable',()=>{
  const saved=fixture({opening:false,language:true,savedLanguage:'fr'});
  assert.equal(saved.root.lang,'fr');
  assert.equal(saved.copy.nodeValue,'  Certains jeux vous demandent de gagner. ');
  assert.equal(saved.languageEvents[0].detail.lang,'fr');
  saved.ui.destroy();
  const blocked=fixture({opening:false,language:true,blockedStorage:true});
  assert.equal(blocked.root.lang,'en');
  blocked.languageButtons[1].fire('click');
  assert.equal(blocked.root.lang,'fr');
  blocked.ui.destroy();
});

test('arcade launcher toggles, focuses a game link and restores the opener on Escape',()=>{
  const f=fixture({opening:false,launcher:true});
  const open=()=>f.desktopArcade.fire('click',{currentTarget:f.desktopArcade});
  open();
  assert.equal(f.launcherMenu.hidden,false);
  assert.equal(f.desktopArcade.getAttribute('aria-expanded'),'true');
  assert.equal(f.document.activeElement,f.gameLink);
  open();
  assert.equal(f.launcherMenu.hidden,true);
  open();
  let prevented=false,stopped=false;
  f.document.fire('keydown',{key:'Escape',preventDefault(){prevented=true;},stopPropagation(){stopped=true;}});
  assert.equal(f.launcherMenu.hidden,true);
  assert.equal(f.desktopArcade.getAttribute('aria-expanded'),'false');
  assert.equal(f.document.activeElement,f.desktopArcade);
  assert.ok(prevented&&stopped);
  f.ui.destroy();
});

test('the overlay launcher shares the menu and closes on navigation, outside presses, dialogs and fullscreen',()=>{
  const f=fixture({opening:false,launcher:true,features:true,fullscreen:true});
  f.mobileArcade.fire('click',{currentTarget:f.mobileArcade});
  assert.equal(f.launcherMenu.parent,f.nav);
  assert.equal(f.mobileArcade.getAttribute('aria-expanded'),'true');
  f.launcherMenu.fire('click',{target:f.gameLink,preventDefault(){assert.fail('game links use the exhibition navigation');}});
  assert.equal(f.launcherMenu.hidden,true);
  assert.equal(f.document.activeElement,f.mobileArcade);
  const open=()=>f.desktopArcade.fire('click',{currentTarget:f.desktopArcade});
  open();
  assert.equal(f.launcherMenu.parent,f.header);
  f.document.fire('pointerdown',{target:f.main});
  assert.equal(f.launcherMenu.hidden,true);
  open();
  f.window.fire('lart-dialog-change');
  assert.equal(f.launcherMenu.hidden,true);
  open();
  f.document.fire('click',{target:f.cabinets[0].start});
  assert.equal(f.launcherMenu.hidden,true);
  assert.equal(f.root.classList.contains('is-game-fullscreen'),true);
  f.ui.destroy();
  assert.equal(f.desktopArcade.listeners.get('click').size,0);
  assert.equal(f.mobileArcade.listeners.get('click').size,0);
  assert.equal(f.launcherMenu.listeners.get('click').size,0);
  assert.equal(f.document.listeners.get('pointerdown').size,0);
  assert.equal(f.window.listeners.get('lart-dialog-change').size,0);
});

test('gallery dots navigate by exhibit index, follow the gallery state and detach on destroy',()=>{
  const f=fixture({opening:false,gallery:true});
  f.dock.fire('click',{target:f.dots[3]});
  assert.deepEqual(f.visits,[3]);
  assert.equal(f.dots[0].getAttribute('aria-current'),null);
  assert.equal(f.dots[3].getAttribute('aria-current'),'true');
  f.window.lartGallery.index=4;
  f.window.fire('lart-gallery-change');
  assert.equal(f.dots[3].getAttribute('aria-current'),null);
  assert.equal(f.dots[4].getAttribute('aria-current'),'true');
  f.ui.destroy();
  f.dock.fire('click',{target:f.dots[1]});
  assert.deepEqual(f.visits,[3]);
  assert.equal(f.window.listeners.get('lart-gallery-change').size,0);
});

test('the panorama targets the measured centers of uneven exhibits and clears depth in native reduced motion',()=>{
  function node(fields={}){
    const element=new Events(), classes=new Set(), properties=new Map();
    const style={setProperty:(name,value)=>properties.set(name,value),removeProperty:name=>properties.delete(name)};
    return Object.assign(element,fields,{
      style,properties,classList:{add:(...names)=>names.forEach(name=>classes.add(name)),
        remove:(...names)=>names.forEach(name=>classes.delete(name)),toggle:(name,on)=>on?classes.add(name):classes.delete(name)}
    });
  }
  const pieces=Array.from({length:5},()=>node());
  const cards=[[100,380],[740,200],[1110,360],[1630,220],[1920,420]].map(([offsetLeft,offsetWidth],index)=>
    node({offsetLeft,offsetWidth,querySelector:()=>pieces[index]}));
  const track=node({scrollWidth:2720,querySelectorAll:()=>cards});
  const viewport=node({clientWidth:800,scrollLeft:0,scrollTo({left}){this.scrollLeft=left;}});
  const parts=new Map([['.gallery-window',viewport],['.gallery-track',track],['.gallery-count',node()],
    ['.gallery-progress span',node()],['.gallery-prev',node()],['.gallery-next',node()]]);
  const pin=node({querySelector:selector=>parts.get(selector)});
  const window=new Events(),document=new Events();
  document.querySelector=()=>pin;
  window.museumFrames={read:fn=>fn(),write:fn=>fn()};
  vm.runInNewContext(gallerySource,{window,document,Event,ResizeObserver:class{observe(){}},clearTimeout});
  const targets=[];
  let progress=0,reduced=false;
  const trigger={start:1200,end:3000,animation:{progress(value){if(value!==undefined)progress=value;return progress;}}};
  const gsap={context(init){init();return {revert(){}};},to:()=>({scrollTrigger:trigger})};
  const gallery=window.createAuteurGallery({
    gsap,scrollTo:target=>targets.push(target),headerHeight:()=>92,isReduced:()=>reduced,isAvailable:()=>true,followFocus:()=>false
  });
  gallery.setup({animated:true});
  gallery.goTo(2,true);
  assert.equal(targets[0],1200+1800*(1110+360/2-800/2)/1920);
  assert.equal(gallery.index,2);
  assert.equal(parts.get('.gallery-count').textContent,'03 / 05');
  assert.ok(pieces[0].properties.has('--art-pan'));
  gallery.reset();
  reduced=true;
  viewport.clientWidth=1280;
  track.scrollWidth=3456;
  cards.forEach((card,i)=>{card.offsetLeft=392+544*i;card.offsetWidth=496;});
  gallery.setup({animated:false});
  gallery.goTo(3);
  assert.equal(viewport.scrollLeft,1632);
  assert.equal(gallery.index,3);
  gallery.goTo(4);
  assert.equal(viewport.scrollLeft,2176);
  assert.equal(gallery.index,4);
  assert.ok(pieces.every(piece=>!piece.properties.has('--art-pan')));
});

function arcadeFixture() {
  const f=fixture({opening:false,features:true,fullscreen:true});
  f.click=node=>f.document.fire('click',{target:node,stopPropagation(){}});
  f.setState=(cabinet,state)=>{
    cabinet.dataset.state=state;
    cabinet.dataset.phase=state==='playing'?'question':'finished';
    cabinet.dataset.paused=String(state==='paused');
    f.mutations[0].callback();
  };
  f.escape=()=>{
    let handled=false;
    f.document.fire('keydown',{key:'Escape',preventDefault(){handled=true;}});
    return handled;
  };
  return f;
}

function assertFullscreen(f,cabinet,expected) {
  assert.equal(f.root.classList.contains('is-game-fullscreen'),expected);
  assert.equal(cabinet.classList.contains('is-cabinet-fullscreen'),expected);
  assert.equal(cabinet.parent.classList.contains('is-frame-fullscreen'),expected);
  assert.equal(cabinet.dataset.fullscreen,expected?'true':undefined);
  assert.equal(cabinet.toggle.getAttribute('aria-pressed'),String(expected));
  assert.equal(cabinet.toggle.textContent,expected?'Quitter le plein écran (Échap)':'Plein écran');
}

test('all four cabinets enter fullscreen on play gestures and restore their frame and scroll on Escape',async()=>{
  const f=arcadeFixture();
  let requests=0,exits=0;
  f.root.requestFullscreen=()=>{
    requests++;
    f.document.fullscreenElement=f.root;
    f.document.fire('fullscreenchange');
    return Promise.resolve();
  };
  f.document.exitFullscreen=()=>{
    exits++;
    f.document.fullscreenElement=null;
    f.document.fire('fullscreenchange');
    return Promise.resolve();
  };
  for(const [index,cabinet] of f.cabinets.entries()){
    f.window.scrollY=420+index;
    const priorHeight=index===0?'30rem':'';
    cabinet.parent.style.minHeight=priorHeight;
    f.click(cabinet.start);
    assertFullscreen(f,cabinet,true);
    assert.equal(requests,index+1);
    assert.equal(cabinet.parent.style.minHeight,(688+index)+'px');
    f.setState(cabinet,'playing');
    cabinet.canvas.focus();
    await Promise.resolve();
    assert.equal(f.root.classList.contains('is-game-focused'),true);
    assert.equal(f.ui.arcade.ignoresWindowBlur(cabinet),true);
    f.window.fire('blur');
    assert.equal(f.root.classList.contains('is-game-focused'),true);
    f.window.scrollY=0;
    assert.equal(f.escape(),true);
    assertFullscreen(f,cabinet,false);
    assert.equal(cabinet.dataset.state,'paused');
    assert.equal(f.document.activeElement,cabinet.start);
    assert.equal(cabinet.parent.style.minHeight,priorHeight);
    assert.equal(f.window.scrollY,420+index);
    assert.equal(exits,index+1);
  }
  f.ui.destroy();
});

test('state-driven fullscreen works without native support and a rejected request keeps the layout',async()=>{
  const f=arcadeFixture();
  const [first,second]=f.cabinets;
  f.setState(first,'playing');
  assertFullscreen(f,first,true);
  assert.equal(f.document.activeElement,first.canvas);
  f.click(first.toggle);
  assertFullscreen(f,first,false);
  let requests=0;
  f.root.requestFullscreen=()=>{
    requests++;
    return Promise.reject(new Error('Fullscreen blocked'));
  };
  f.click(second.restart);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requests,1);
  assertFullscreen(f,second,true);
  assert.equal(f.ui.arcade.ignoresWindowBlur(second),false);
  assert.equal(second.dataset.state,'idle');
  f.setState(second,'playing');
  second.canvas.focus();
  let prevented=false;
  f.document.fire('mousedown',{target:second.sound,button:0,preventDefault(){prevented=true;}});
  f.click(second.sound);
  assert.equal(prevented,true);
  assert.equal(f.document.activeElement,second.canvas);
  assertFullscreen(f,second,true);
  f.click(second.pause);
  assertFullscreen(f,second,false);
  assert.equal(second.dataset.state,'paused');
  f.ui.destroy();
});

test('browser fullscreen exit pauses play and restores CSS without requesting a second native exit',()=>{
  const f=arcadeFixture();
  const cabinet=f.cabinets[2];
  f.root.requestFullscreen=()=>{f.document.fullscreenElement=f.root;};
  let exits=0;
  f.document.exitFullscreen=()=>{exits++;};
  f.click(cabinet.toggle);
  f.document.fire('fullscreenchange');
  f.setState(cabinet,'playing');
  cabinet.canvas.focus();
  f.document.fullscreenElement=null;
  f.document.fire('fullscreenchange');
  assertFullscreen(f,cabinet,false);
  assert.equal(cabinet.parent.style.minHeight,'');
  assert.equal(cabinet.dataset.state,'paused');
  assert.equal(exits,0);
  f.ui.destroy();
});

test('touch fullscreen promotes the cabinet, locks landscape, and restores scroll and focus on exit',async()=>{
  const f=arcadeFixture(),cabinet=f.cabinets[0];
  const calls=[];
  f.window.matchMedia=()=>({matches:true});
  f.window.screen={orientation:{
    lock(direction){calls.push(direction);return Promise.resolve();},
    unlock(){calls.push('unlock');}
  }};
  f.root.requestFullscreen=()=>assert.fail('touch fullscreen should target the cabinet');
  cabinet.requestFullscreen=function(){
    assert.equal(this,cabinet);
    f.document.fullscreenElement=cabinet;
    f.document.fire('fullscreenchange');
  };
  f.window.scrollY=360;
  f.click(cabinet.start);
  f.setState(cabinet,'playing');
  cabinet.canvas.focus();
  await Promise.resolve();
  assertFullscreen(f,cabinet,true);
  assert.deepEqual(calls,['landscape']);
  assert.equal(f.ui.arcade.ignoresWindowBlur(cabinet),true);
  f.window.scrollY=0;
  f.document.fullscreenElement=null;
  f.document.fire('fullscreenchange');
  assertFullscreen(f,cabinet,false);
  assert.equal(cabinet.dataset.state,'paused');
  assert.equal(f.document.activeElement,cabinet.start);
  assert.equal(f.window.scrollY,360);
  assert.deepEqual(calls,['landscape','unlock']);
  f.ui.destroy();
});

test('portrait touch fullscreen maps pointer coordinates onto the rotated canvas even if the lock fails',async()=>{
  const f=arcadeFixture(),cabinet=f.cabinets[0];
  Object.assign(f.window,{
    innerWidth:440,
    innerHeight:956,
    screen:{orientation:{lock:()=>Promise.reject(new Error('Browser declined orientation lock'))}}
  });
  const rect={left:6,top:138,right:384,bottom:810,width:378,height:672};
  cabinet.canvas.getBoundingClientRect=()=>rect;
  f.document.fire('click',{target:cabinet.start,pointerType:'touch'});
  await Promise.resolve();
  assertFullscreen(f,cabinet,true);
  assert.deepEqual({...f.ui.arcade.canvasBounds(cabinet.canvas)},{
    left:138,top:-384,width:672,height:378,sideways:true
  });
  [f.window.innerWidth,f.window.innerHeight]=[956,440];
  assert.equal(f.ui.arcade.canvasBounds(cabinet.canvas),rect);
  f.ui.destroy();
});

test('a late native fullscreen grant is released after the player has already exited',async()=>{
  const f=arcadeFixture();
  const cabinet=f.cabinets[0];
  let grant,exits=0;
  f.root.requestFullscreen=()=>new Promise(resolve=>{grant=resolve;});
  f.document.exitFullscreen=()=>{
    exits++;
    f.document.fullscreenElement=null;
    f.document.fire('fullscreenchange');
  };
  f.window.scrollY=523;
  f.click(cabinet.start);
  f.setState(cabinet,'playing');
  f.escape();
  assertFullscreen(f,cabinet,false);
  f.document.fullscreenElement=f.root;
  f.window.scrollY=0;
  grant();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.document.fullscreenElement,null);
  assert.equal(f.window.scrollY,523);
  assert.equal(exits,1);
  assertFullscreen(f,cabinet,false);
  f.ui.destroy();
});

test('results stay fullscreen and can exit through Escape, Pause, touch Pause, or the fullscreen button',()=>{
  const f=arcadeFixture();
  const states=['victory','won','over','gameover'];
  const actions=[
    ()=>f.escape(),
    cabinet=>f.click(cabinet.pause),
    cabinet=>f.document.fire('pointerup',{target:cabinet.pause,button:0,pointerType:'touch'}),
    cabinet=>f.click(cabinet.toggle)
  ];
  for(const [index,cabinet] of f.cabinets.entries()){
    f.setState(cabinet,'playing');
    cabinet.pause.disabled=true;
    f.setState(cabinet,states[index]);
    assertFullscreen(f,cabinet,true);
    assert.equal(cabinet.pause.disabled,false);
    actions[index](cabinet);
    assertFullscreen(f,cabinet,false);
    assert.equal(cabinet.dataset.state,states[index]);
  }
  f.ui.destroy();
});

test('an archive dialog, page hiding and teardown exit fullscreen and clear its listeners',()=>{
  const f=arcadeFixture();
  const [first,second,third]=f.cabinets;
  f.setState(first,'playing');
  f.nodes.set('.exhibition-dialog:not([hidden])',{});
  f.window.fire('lart-dialog-change');
  assertFullscreen(f,first,false);
  assert.equal(first.dataset.state,'paused');
  f.nodes.delete('.exhibition-dialog:not([hidden])');
  f.setState(second,'playing');
  f.document.hidden=true;
  f.document.fire('visibilitychange');
  assertFullscreen(f,second,false);
  assert.equal(second.dataset.state,'paused');
  f.document.hidden=false;
  f.setState(third,'playing');
  f.window.fire('pagehide');
  assertFullscreen(f,third,false);
  f.setState(third,'playing');
  f.ui.destroy();
  assertFullscreen(f,third,false);
  assert.equal(third.dataset.state,'paused');
  for(const type of ['click','mousedown','pointerup','fullscreenchange','webkitfullscreenchange','visibilitychange','keydown']){
    assert.equal(f.document.listeners.get(type).size,0,type);
  }
});

function showDrive(f, visible = true) {
  f.intersections[0].callback(['section','bay'].map(name=>({target:f.discParts.get(name),isIntersecting:visible})));
}

test('CD-ROM rotation is display-rate independent, and scroll boosts a throttled readout',()=>{
  const poses=[];
  for(const hz of [60,120,240,360]){
    const f=fixture({opening:false,cdRom:true});
    const {discArt}=f;
    const initial=discArt.glyphs;
    assert.equal(f.animationFrames.size,0);
    showDrive(f);
    for(let frame=0;frame<=hz;frame++)f.animateFrame(frame*1000/hz);
    assert.notDeepEqual(discArt.glyphs,initial);
    assert.equal(discArt.paints,hz+2,`disc paints on each ${hz} Hz tick`);
    poses.push(discArt.glyphs);
    f.ui.destroy();
  }
  assert.deepEqual(poses[0],poses[1]);
  const f=fixture({opening:false,cdRom:true});
  const telemetry=f.discParts.get('telemetry');
  const still=fixture({opening:false,cdRom:true});
  showDrive(still);still.animateFrame(0);still.animateFrame(17);still.animateFrame(34);
  showDrive(f);f.animateFrame(0);f.animateFrame(17);
  for(let i=1;i<=20;i++){f.window.scrollY=i*8;f.window.fire('scroll');}
  assert.equal(f.writes.size,0);
  f.animateFrame(34);
  assert.deepEqual(f.discArt.glyphs,still.discArt.glyphs);
  still.ui.destroy();
  assert.match(telemetry.textContent,/600 RPM/);
  for(let time=51;time<=136;time+=17)f.animateFrame(time);
  assert.match(telemetry.textContent,/600 RPM/);
  for(let time=153;time<3000;time+=17)f.animateFrame(time);
  assert.match(telemetry.textContent,/600 RPM/);
  f.ui.destroy();
});

test('CD-ROM pointer bursts measure and update tilt once per frame and settle on leave',()=>{
  const f=fixture({opening:false,cdRom:true}),bay=f.discParts.get('bay'),assembly=f.discParts.get('assembly');
  showDrive(f);f.animateFrame(0);
  bay.fire('pointermove',{pointerType:'touch',clientX:490,clientY:210});
  assert.equal(f.writes.size,0);
  const writes=[],set=assembly.style.setProperty;
  assembly.style.setProperty=function(name,value){writes.push(name);set.call(this,name,value);};
  for(let i=0;i<300;i++)bay.fire('pointermove',{pointerType:'mouse',clientX:190+i,clientY:210});
  assert.equal(f.reads.size,1);
  assert.equal(f.writes.size,1);
  assert.equal(bay.measurements,0);
  f.animateFrame(17);
  assert.equal(bay.measurements,1);
  assert.deepEqual(writes,['--disc-tilt-x','--disc-tilt-y']);
  assert.ok(parseFloat(assembly.style['--disc-tilt-x'])>0);
  assert.ok(parseFloat(assembly.style['--disc-tilt-y'])>0);
  bay.fire('pointerleave');
  assert.equal(f.geometries[0].active,false);
  for(let time=34;time<1000;time+=17)f.animateFrame(time);
  assert.equal(assembly.style['--disc-tilt-x'],'0.00deg');
  assert.equal(assembly.style['--disc-tilt-y'],'0.00deg');
  f.ui.destroy();
});

test('CD-ROM track buttons and archive cards seek together, including in a static pose',()=>{
  const f=fixture({opening:false,cdRom:true});
  const reader=f.discParts.get('reader'),telemetry=f.discParts.get('telemetry');
  showDrive(f);
  f.discTracks[1].fire('click');
  assert.equal(reader.dataset.discActive,'1');
  f.animateFrame(0);
  assert.ok(f.discArt.glyphs.some(([glyph,,,ink])=>glyph==='+'&&ink==='#926200'));
  assert.equal(f.discTracks[1].getAttribute('aria-pressed'),'true');
  assert.equal(f.discTracks[0].getAttribute('aria-pressed'),'false');
  assert.equal(telemetry.textContent,'SEEKING // 600 RPM · TRK 02');
  f.discCards[2].fire('pointerenter',{pointerType:'mouse'});
  assert.equal(reader.dataset.discActive,'2');
  assert.equal(f.discCards[2].classList.contains('is-disc-selected'),true);
  f.discCards[0].fire('focusin');
  assert.equal(reader.dataset.discActive,'0');
  f.motionPreference.matches=true;f.motionPreference.fire('change');
  f.discCards[2].fire('click');
  assert.equal(reader.dataset.discActive,'2');
  assert.ok(f.discArt.glyphs.some(([glyph,,,ink])=>glyph==='+'&&ink==='#186847'));
  assert.ok(f.discArt.glyphs.some(([glyph,,,ink])=>glyph==='@'&&ink==='#a33146'));
  assert.equal(telemetry.textContent,'4X CAV // 600 RPM · TRK 03');
  assert.equal(f.animationFrames.size,0);
  f.root.dataset.theme='dark';
  f.window.fire('lart-theme-change');
  assert.ok(f.discArt.glyphs.some(([glyph,,,ink])=>glyph==='+'&&ink==='#96e3ba'));
  assert.equal(f.animationFrames.size,0);
  f.ui.destroy();
});

test('CD-ROM worker keeps one paint in flight and sends the newest pose after an acknowledgement',()=>{
  const messages=[];
  let worker, ready=0;
  class Worker {
    constructor(){worker=this;}
    postMessage(message){messages.push(message);}
    terminate(){this.terminated=true;}
  }
  const window={Worker,devicePixelRatio:3},document={baseURI:'http://localhost/'};
  vm.runInNewContext(discAsciiSource,{window,document,Worker,URL});
  const surface={};
  const canvas={dataset:{},transferControlToOffscreen:()=>surface};
  const art=window.createDiscAscii(canvas,[.78,.62,.45],()=>ready++);
  assert.equal(messages[0].canvas,surface);
  art.resize(300);art.draw(12,0,0,.78);
  art.draw(15,0,0,.78);
  art.resize(320);art.draw(22,1,1,.7,true);
  assert.equal(messages.length,2);
  assert.equal(ready,0);
  worker.onmessage();
  assert.equal(ready,1);
  assert.equal(messages.length,3);
  const latest=messages.at(-1);
  assert.deepEqual([latest.width,latest.ratio,latest.angle,latest.reflection,latest.active,latest.pickup],[320,2,22,1,1,.7]);
  assert.equal(latest.dark,true);
  art.destroy();worker.onmessage();
  assert.equal(worker.terminated,true);
  assert.equal(messages.length,3);
});

test('CD-ROM sleeps when offscreen, hidden, behind a dialog, in fullscreen or after teardown',()=>{
  const f=fixture({opening:false,cdRom:true});
  const section=f.discParts.get('section'),bay=f.discParts.get('bay');
  f.intersections[0].callback([{target:section,isIntersecting:true}]);
  assert.equal(f.animationFrames.size,0);
  function assertSleeping(){
    const paints=f.discArt.paints;
    bay.fire('pointermove',{pointerType:'mouse',clientX:490,clientY:210});
    f.window.fire('scroll');
    f.animateFrame(100);
    assert.equal(f.discArt.paints,paints);
    assert.equal(f.animationFrames.size,0);
    assert.equal(f.reads.size,0);
    assert.equal(f.writes.size,0);
  }
  showDrive(f);
  bay.fire('pointermove',{pointerType:'mouse',clientX:490,clientY:210});
  f.intersections[0].callback([{target:bay,isIntersecting:false}]);
  assertSleeping();
  showDrive(f);f.document.hidden=true;f.document.fire('visibilitychange');
  assertSleeping();
  f.document.hidden=false;f.document.fire('visibilitychange');
  assert.equal(f.animationFrames.size,1);
  f.nodes.set('.exhibition-dialog:not([hidden])',{});
  f.window.fire('lart-dialog-change');
  assertSleeping();
  f.nodes.delete('.exhibition-dialog:not([hidden])');
  f.window.fire('lart-dialog-change');
  f.root.classList.add('is-game-fullscreen');f.window.fire('lart-arcade-change');
  assertSleeping();
  f.root.classList.remove('is-game-fullscreen');f.window.fire('lart-arcade-change');
  f.root.classList.add('is-game-focused');f.window.fire('lart-arcade-change');assertSleeping();
  f.root.classList.remove('is-game-focused');f.window.fire('lart-arcade-change');
  f.root.classList.add('motion-reduced');f.window.fire('lart-motion-change');
  assertSleeping();
  f.root.classList.remove('motion-reduced');f.window.fire('lart-motion-change');
  f.window.fire('pagehide');assertSleeping();
  f.window.fire('pageshow');assert.equal(f.animationFrames.size,1);
  f.ui.destroy();
  assertSleeping();
  assert.equal(f.geometries[0].destroyed,true);
  assert.equal(f.intersections[0].disconnected,true);
  assert.equal(f.window.listeners.get('lart-arcade-change').size,0);
  assert.equal(bay.listeners.get('pointermove').size,0);
  assert.equal(f.discTracks[1].listeners.get('click').size,0);
  assert.equal(f.discCards[0].listeners.get('focusin').size,0);
  assert.equal(f.motionPreference.listeners.get('change').size,0);
});

test('hero field telemetry coalesces pointer bursts and leaves the entrance background untouched',()=>{
  const f=fixture({opening:false,poster:true});
  f.intersections[0].callback([{isIntersecting:true}]);
  for(let i=0;i<300;i++)f.hero.fire('pointermove',{pointerType:'mouse',clientX:1232,clientY:295});
  assert.equal(f.writes.size,1);assert.equal(f.hero.style.transform,undefined);
  f.step();assert.equal(f.hero.style.transform,undefined);
  assert.equal(f.field.textContent,'FIELD X 080 / Y 025');
  assert.equal(f.writes.size,0,'field telemetry has no continuous animation loop');
  f.hero.fire('pointerleave');
  assert.equal(f.hero.style.transform,undefined);assert.equal(f.field.textContent,'FIELD // AWAITING INPUT');
  assert.ok(f.geometries.every(g=>!g.active));
  f.ui.destroy();assert.ok(f.geometries.every(g=>g.destroyed));
});

test('hero field telemetry resets for reduced motion, touch, coarse pointers, hidden pages and teardown',()=>{
  const f=fixture({opening:false,poster:true});
  f.intersections[0].callback([{isIntersecting:true}]);
  const move=()=>{f.hero.fire('pointermove',{pointerType:'mouse',clientX:1232,clientY:295});f.step();};
  move();f.root.classList.add('motion-reduced');f.window.fire('lart-motion-change');
  assert.equal(f.field.textContent,'FIELD // STILL STUDY');
  move();assert.equal(f.writes.size,0);
  f.root.classList.remove('motion-reduced');
  f.hero.fire('pointermove',{pointerType:'touch',clientX:1232,clientY:295});assert.equal(f.writes.size,0);
  move();f.finePointer.matches=false;f.finePointer.fire('change');assert.equal(f.field.textContent,'FIELD // AWAITING INPUT');
  f.finePointer.matches=true;move();f.document.hidden=true;f.document.fire('visibilitychange');
  assert.equal(f.field.textContent,'FIELD // AWAITING INPUT');
  f.document.hidden=false;move();f.intersections[0].callback([{isIntersecting:false}]);assert.equal(f.field.textContent,'FIELD // AWAITING INPUT');
  f.ui.destroy();assert.equal(f.writes.size,0);assert.equal(f.hero.listeners.get('pointermove').size,0);assert.equal(f.finePointer.listeners.get('change').size,0);
});

test('opening keeps background controls inert and restores their prior state',()=>{
  const f=fixture({headerInert:true});
  assert.equal(f.main.inert,true);
  f.window.fire('lart-entrance-complete');
  assert.equal(f.main.inert,false);assert.equal(f.header.inert,true);
  assert.equal(f.document.activeElement,f.body,'ordinary completion does not steal focus');
});

test('the mobile curtain can restore focusability before the final reveal frame',()=>{
  const f=fixture({headerInert:true});
  assert.equal(f.main.inert,true);
  f.window.fire('lart-entrance-reveal');
  assert.equal(f.intro.isConnected,true);
  assert.equal(f.main.inert,false);
  assert.equal(f.header.inert,true);
  assert.equal(f.document.activeElement,f.body);
  f.main.inert=true;
  f.window.fire('lart-entrance-complete');
  assert.equal(f.main.inert,true,'completion does not undo subsequent focus locks');
  f.ui.destroy();
});

test('the keyboard skip-to-content link releases the opening once before navigating',()=>{
  const f=fixture();f.skipLink.fire('click');
  assert.equal(f.releases(),1);assert.equal(f.main.inert,false);assert.equal(f.document.activeElement,f.main);
  f.skipLink.fire('click');assert.equal(f.releases(),1);
});

test('Escape can release the intro even when the application failed before its hook',()=>{
  const f=fixture({release:false});let prevented=false;
  f.document.fire('keydown',{key:'Escape',preventDefault(){prevented=true;}});
  assert.equal(prevented,true);assert.equal(f.intro.isConnected,false);
  assert.equal(f.root.classList.contains('ready'),true);assert.equal(f.body.classList.contains('loading'),false);
  assert.equal(f.main.inert,false);assert.equal(f.document.activeElement,f.main);
});

test('the full-screen menu closes on cancel or lifecycle changes and restores focus on dismissal',()=>{
  const f=fixture({opening:false,launcher:true,menuPanel:true});
  f.menu.fire('click');
  assert.equal(f.nav.open,true);
  assert.equal(f.nav.scrollTop,0);
  assert.equal(f.menu.getAttribute('aria-expanded'),'true');
  assert.equal(f.root.classList.contains('is-exhibition-menu-open'),true);
  assert.equal(f.document.activeElement,f.menuClose);
  f.mobileArcade.fire('click',{currentTarget:f.mobileArcade});
  assert.equal(f.launcherMenu.hidden,false);
  const cancel={preventDefault(){}};
  f.nav.fire('cancel',cancel);
  assert.equal(f.launcherMenu.hidden,true);
  assert.equal(f.nav.open,true);
  f.nav.fire('cancel',cancel);
  assert.equal(f.nav.open,false);
  assert.equal(f.menu.getAttribute('aria-expanded'),'false');
  assert.equal(f.root.classList.contains('is-exhibition-menu-open'),false);
  assert.equal(f.document.activeElement,f.menu);
  f.menu.fire('click');
  f.window.fire('lart-dialog-change');
  assert.equal(f.nav.open,false);
  f.menu.fire('click');
  f.window.fire('pagehide');
  assert.equal(f.nav.open,false);
  f.ui.destroy();
  f.menu.fire('click');
  assert.equal(f.nav.open,false);
});

test('the menu reverses its curved reveal without unlocking the page before navigation',async()=>{
  const f=fixture({opening:false,menuPanel:true,menuMotion:true});
  let navigations=0;
  const navigate=()=>{
    assert.equal(f.nav.open,false);
    assert.equal(f.root.classList.contains('is-exhibition-menu-open'),false);
    navigations++;
  };
  f.menu.fire('click');
  const opening=f.nav.animations.at(-1);
  assert.ok(opening);
  assert.equal(opening.frames[0].clipPath,'ellipse(132% 0% at 50% 0%)');
  assert.equal(opening.frames[1].clipPath,'ellipse(132% 117% at 50% 0%)');
  assert.equal(f.ui.menu.close(navigate),true);
  const closing=f.nav.animations.at(-1);
  assert.equal(opening.cancelled,true);
  assert.equal(closing.frames[0].clipPath,'ellipse(132% 48% at 50% 0%)');
  assert.equal(closing.frames[1].clipPath,opening.frames[0].clipPath);
  assert.equal(f.nav.open,true);
  assert.equal(f.menu.getAttribute('aria-expanded'),'true');
  assert.equal(f.root.classList.contains('is-exhibition-menu-open'),true);
  f.menuClose.fire('click');
  assert.equal(f.nav.animations.at(-1),closing);
  closing.complete();
  await Promise.resolve();
  assert.equal(navigations,1);
  assert.equal(f.menu.getAttribute('aria-expanded'),'false');

  f.menu.fire('click');
  f.ui.menu.close(navigate);
  const interrupted=f.nav.animations.at(-1);
  f.window.fire('lart-dialog-change');
  assert.equal(f.nav.open,false);
  assert.equal(interrupted.cancelled,true);
  interrupted.complete();
  await Promise.resolve();
  assert.equal(navigations,1);
  f.ui.destroy();
});

test('destroy releases intro locks and removes presentation listeners',()=>{
  const f=fixture();f.ui.destroy();
  assert.equal(f.main.inert,false);assert.equal(f.header.inert,false);
  f.skipLink.fire('click');assert.equal(f.releases(),0);
  f.skipLink.focus();f.window.fire('lart-entrance-complete');
  assert.equal(f.document.activeElement,f.skipLink);
});

test('gallery focus follows active game state without taking focus or dimming game copy',async()=>{
  const f=fixture({opening:false,features:true});
  const [,bubble,runner,quiz]=f.cabinets;
  bubble.control.focus();await Promise.resolve();
  assert.equal(f.root.classList.contains('is-game-focused'),false,'idle controls do not dim the exhibition');
  bubble.dataset.state='playing';f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),true);
  assert.equal(bubble.parent.classList.contains('is-frame-focused'),true);
  assert.equal(f.document.activeElement,bubble.control);
  assert.equal(f.editorial.classList.contains('gallery-editorial'),true);
  assert.equal(f.gameCopy.classList.contains('gallery-editorial'),false);
  runner.dataset.state='playing';runner.control.focus();await Promise.resolve();
  assert.equal(bubble.classList.contains('is-cabinet-focused'),false);
  assert.equal(runner.classList.contains('is-cabinet-focused'),true);
  runner.dataset.state='paused';f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  quiz.dataset.phase='question';quiz.control.focus();await Promise.resolve();
  assert.equal(quiz.classList.contains('is-cabinet-focused'),true);
  quiz.dataset.paused='true';f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  quiz.dataset.paused='false';quiz.dataset.phase='finished';f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  f.ui.destroy();
});

test('Escape, pause and victory release gallery focus without intercepting game keys',async()=>{
  const f=fixture({opening:false,features:true}),vera=f.cabinets[0];
  vera.control.focus();await Promise.resolve();
  assert.equal(f.root.classList.contains('is-game-focused'),false,'focusing an idle cabinet does not start gallery focus');
  vera.dataset.state='playing';f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),true);
  f.document.fire('keydown',{key:'Escape',preventDefault(){assert.fail('presentation must not capture the game key');}});
  f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),false,'a queued state mutation cannot undo Escape');
  f.document.fire('pointerdown',{target:vera.control});await Promise.resolve();
  assert.equal(f.root.classList.contains('is-game-focused'),true);
  vera.dataset.state='paused';f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  vera.dataset.state='playing';f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),true);
  vera.dataset.state='victory';f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  f.ui.destroy();
});

test('focused play can precede its first visible intersection notification',async()=>{
  const f=fixture({opening:false,features:true}),vera=f.cabinets[0];
  f.intersections[0].callback([{target:vera,isIntersecting:false,intersectionRatio:0}]);
  vera.dataset.state='playing';
  vera.control.focus();await Promise.resolve();
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  f.intersections[0].callback([{target:vera,isIntersecting:true,intersectionRatio:.8}]);
  assert.equal(f.root.classList.contains('is-game-focused'),true);
  f.ui.destroy();
});

test('gallery focus clears on blur, hidden pages, dialogs, focus departure, and scrolling away',async()=>{
  const f=fixture({opening:false,features:true}),vera=f.cabinets[0];
  vera.dataset.state='playing';
  async function engage(){f.document.fire('pointerdown',{target:vera.control});vera.control.focus();await Promise.resolve();}
  await engage();f.window.fire('blur');f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  await engage();f.document.hidden=true;f.document.fire('visibilitychange');
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  f.document.hidden=false;f.document.fire('visibilitychange');f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),false,'visibility alone does not restore focus mode');
  await engage();f.window.fire('lart-dialog-change');
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  await engage();f.header.focus();
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  await engage();f.intersections[0].callback([{target:vera,isIntersecting:false,intersectionRatio:0}]);
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  f.intersections[0].callback([{target:vera,isIntersecting:true,intersectionRatio:1}]);f.mutations[0].callback();
  assert.equal(f.root.classList.contains('is-game-focused'),false,'scrolling back does not reactivate a dismissed frame');
  f.ui.destroy();
});

test('room telemetry handles scroll jumps with cached geometry and sleeps between events',()=>{
  const f=fixture({opening:false,features:true});f.step();
  assert.equal(f.badge.name.textContent,'Prologue');
  assert.equal(f.badge.number.textContent,'00');
  for(const [position,label,index] of [[1100,'Pioneers','01'],[2100,'Auteurs','02'],[3100,'Worlds','03'],[4100,'Renaissance','04'],[5000,'Colophon','05'],[0,'Prologue','00']]){
    f.window.scrollY=position;for(let i=0;i<200;i++)f.window.fire('scroll');
    assert.equal(f.writes.size,1);f.step();
    assert.equal(f.badge.name.textContent,label);assert.equal(f.badge.number.textContent,index);
    assert.equal(f.reads.size+f.writes.size,0);
  }
  assert.ok(f.rooms.every(room=>room.measurements===1),'scrolling never remeasures section geometry');
  f.window.scrollY=5000;f.window.fire('scroll');f.step();
  assert.equal(f.tick.style.transform,'translate3d(1439.00px,0,0)','tick keeps its width at the end of the rule');
  f.rooms[3].top=3500;f.sizes[0].callback();f.step();
  assert.ok(f.rooms.every(room=>room.measurements===2));
  f.ui.destroy();
});

test('the progress tick stays inside the inset track after a responsive resize',()=>{
  const f=fixture({opening:false,features:true});
  f.track.clientWidth=310;f.tick.offsetWidth=4;
  f.step();
  assert.equal(f.tick.style.transform,'translate3d(0.00px,0,0)');
  f.window.scrollY=2500;f.window.fire('scroll');f.step();
  assert.equal(f.tick.style.transform,'translate3d(153.00px,0,0)');
  f.window.scrollY=6000;f.window.fire('scroll');f.step();
  assert.equal(f.tick.style.transform,'translate3d(306.00px,0,0)');
  f.track.clientWidth=700;f.sizes[0].callback();f.step();
  assert.equal(f.tick.style.transform,'translate3d(696.00px,0,0)');
  f.ui.destroy();
});

test('presentation teardown removes gallery emphasis, observers, queued work, and event listeners',async()=>{
  const f=fixture({opening:false,features:true});
  f.cabinets[0].dataset.state='playing';
  f.cabinets[0].control.focus();await Promise.resolve();
  assert.equal(f.root.classList.contains('is-game-focused'),true);
  f.ui.destroy();
  assert.equal(f.root.classList.contains('is-game-focused'),false);
  assert.equal(f.editorial.classList.contains('gallery-editorial'),false);
  assert.equal(f.reads.size+f.writes.size,0);
  assert.ok([...f.intersections,...f.mutations,...f.sizes].every(observer=>observer.disconnected));
  f.window.fire('scroll');f.window.fire('resize');f.cabinets[0].control.focus();await Promise.resolve();
  assert.equal(f.reads.size+f.writes.size,0);
  assert.equal(f.root.classList.contains('is-game-focused'),false);
});

test('room telemetry settles in reduced motion and cancels queued work when the page is hidden',()=>{
  const f=fixture({opening:false,features:true});
  f.root.classList.add('motion-reduced');f.step();
  assert.equal(f.badge.animations.length,0);
  f.window.scrollY=2100;f.window.fire('scroll');f.step();
  assert.equal(f.badge.name.textContent,'Auteurs');assert.equal(f.badge.animations.length,0);
  f.root.classList.remove('motion-reduced');f.window.scrollY=3100;f.window.fire('scroll');f.step();
  assert.equal(f.badge.animations.length,1);
  f.window.fire('scroll');assert.equal(f.writes.size,1);
  f.document.hidden=true;f.document.fire('visibilitychange');
  assert.equal(f.reads.size+f.writes.size,0);assert.equal(f.badge.animations[0].cancelled,true);
  f.window.fire('scroll');assert.equal(f.reads.size+f.writes.size,0);
  f.document.hidden=false;f.document.fire('visibilitychange');f.step();
  assert.equal(f.reads.size+f.writes.size,0);
  f.ui.destroy();
});
