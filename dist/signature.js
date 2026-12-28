(() => {
 'use strict';
 const themes=[
  {name:'The drawn image',number:'01 / VISUAL CULTURE',title:'Beyond the<br><em>drawn panel.</em>',copy:'Bande dessinée offers a way to think in striking compositions, expressive silhouettes, and worlds suggested beyond the frame. Another World and Rayman take radically different routes through that visual imagination.',principle:'Composition becomes a language. A silhouette can tell a story before a word is spoken.',works:[['another-world','Another World'],['rayman','Rayman']]},
  {name:'Living systems',number:'02 / SYSTEMIC WORLD-BUILDING',title:'A place that<br><em>answers back.</em>',copy:'Arkane’s spaces are built for interpretation. A roof, an open window, a conversation: each can become a route. From Arx Fatalis to Dishonored, architecture, character, and interlocking rules invite the player to discover a personal way through.',principle:'A world becomes convincing when it responds. The player’s curiosity completes the design.',works:[['dishonored','Dishonored'],['ubisoft','Ubisoft’s worlds']]},
  {name:'Electronic dreams',number:'03 / ELECTRONIC MUSIC SCORING',title:'The sound<br><em>of elsewhere.</em>',copy:'Dune’s electronic score, composed by Stéphane Picq and Philip Ulrich, turns an unfamiliar planet into an intimate dream. Synthesised textures, repeating motifs, and spacious rhythms make music a form of world-building, carrying emotion beyond what the screen can show.',principle:'Sound gives an imagined place its own gravity. Rhythm becomes another way to travel.',works:[['dune','Dune'],['another-world','Another World']]},
  {name:'Beautiful melancholy',number:'04 / EMOTIONAL ATMOSPHERE',title:'Beauty with<br><em>an ache.</em>',copy:'Vulnerability, absence, and uncertain futures run through very different works. Another World’s isolation, Life is Strange’s fragile memories, and Clair Obscur’s threatened lives each let emotion shape the experience of play.',principle:'A feeling can outlive a mechanic. The world stays with us because something in it is fragile.',works:[['life-is-strange','Life is Strange'],['clair-obscur','Clair Obscur']]}
 ];
 window.createFrenchSignature=({gsap,ScrollTrigger,isReduced,isDialogOpen,isNavigating=()=>false,scrollTo})=>{
  const section=document.querySelector('#french-signature');
  if(!section)return {setup(){},reset(){}};
  const $=selector=>section.querySelector(selector),stage=$('.signature-stage'),art=$('.signature-art'),story=$('.signature-story-content');
  const tabs=[...section.querySelectorAll('[data-signature-theme]')],playhead={value:0};
  let index=-1,trigger=null,animation=null,entry=null,selectingUntil=0,announcement=0;
  let visible=false,suspended=false,destroyed=false;
  let compactScroll=false,mobileScroll=false,compactStart=0,compactSpan=1;
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const french=window.lartHistory?.i18n?.fr?.signature;
  const localized=french?themes.map((theme,i)=>({...theme,...french[i]})):themes;
  const currentThemes=()=>document.documentElement.dataset.lang==='fr'?localized:themes;
  const tr=value=>window.lartHistory?.translate?.(value)??value;
  const mobileList=$('.signature-mobile-stories');
  const mobileStories=mobileList?themes.map((_,i)=>{
   const article=story.parentElement.cloneNode(true);
   const title=article.querySelector('h4');
   title.id='signature-chapter-'+(i+1);
   title.setAttribute('data-static-headline','');
   article.setAttribute('aria-labelledby',title.id);
   mobileList.append(article);
   return article;
  }):[];
  const mobileProgress=mobileList?window.createAsciiStoryProgress(mobileStories,art):null;
  let renderedLang;
  function writeStory(container,theme,animate){
   const title=container.querySelector('h4');
   if(window.lartHeadlines&&container===story)window.lartHeadlines.setContent(title,theme.title,{animate});
   else title.innerHTML=container===story?theme.title:theme.title.replace('<br>',' ');
   container.querySelector('.signature-number').textContent=theme.number;
   container.querySelector('.signature-copy').textContent=theme.copy;
   container.querySelector('.signature-principle>p').textContent=theme.principle;
   [...container.querySelectorAll('.signature-work')].forEach((button,i)=>{
    button.dataset.inspect=theme.works[i][0];button.querySelector('span').textContent=tr(theme.works[i][1]);
   });
  }
  function writeMobileStories(){
   mobileStories.forEach((article,i)=>writeStory(article,currentThemes()[i],false));
  }
  function showTheme(next,animate=true){
   const lang=document.documentElement.dataset.lang;
   if(index===next&&lang===renderedLang)return;
   renderedLang=lang;
   index=next;const theme=currentThemes()[next];
   section.dataset.signatureTheme=String(next);
   if(!mobileScroll)writeStory(story,theme,animate);
   $('.signature-form-name').textContent=theme.name;
   $('.signature-form-index').textContent=String(next+1).padStart(2,'0')+' / 04';
   tabs.forEach((button,i)=>{
    button.classList.toggle('is-current',i===next);button.setAttribute('aria-pressed',String(i===next));
    if(i===next)button.setAttribute('aria-current','step');else button.removeAttribute('aria-current');
   });
   clearTimeout(announcement);
   announcement=setTimeout(()=>{$('.signature-live').textContent=theme.number+'. '+theme.name+'.';},350);
   if(!mobileScroll&&animate&&gsap&&!isReduced()){
    gsap.killTweensOf(story);
    gsap.fromTo(story,{opacity:.3,y:10},{opacity:1,y:0,duration:.5,ease:window.museumMotion.ease.quintOut,clearProps:'opacity,transform'});
   }
  }
  function update(value,animate=true){
   playhead.value=clamp(value,0,1);
   showTheme(Math.round(playhead.value*3),animate);
   tabs.forEach((button,i)=>button.style.setProperty('--chapter-fill',String(clamp(playhead.value*3-i+1,0,1))));
   if(isReduced())render();
   else sync();
  }
  function select(next){
   if(destroyed||isDialogOpen())return;
   next=clamp(next,0,3);
   if(mobileScroll){
    measureScroll();
    scrollTo(mobileProgress.position(next),{duration:1.15,immediate:isReduced()});
   }else if(trigger&&section.classList.contains('is-pinned')){
    trigger.getTween(true)?.kill?.();selectingUntil=performance.now()+1500;
    const target=clamp(trigger.start+(trigger.end-trigger.start)*next/3,trigger.start+1,trigger.end-1);
    scrollTo(target,{duration:1.15});
   }else if(compactScroll){
    scrollTo(compactStart+compactSpan*next/3,{duration:1.15});
   }else if(gsap&&!isReduced()){
    gsap.to(playhead,{value:next/3,duration:1.25,ease:'power3.inOut',overwrite:true,onUpdate:()=>update(playhead.value)});
   }else update(next/3,false);
  }
  tabs.forEach((button,i)=>{
   button.addEventListener('click',()=>select(i));
   button.addEventListener('keydown',event=>{
    const next=event.key==='ArrowRight'?i+1:event.key==='ArrowLeft'?i-1:event.key==='Home'?0:event.key==='End'?3:null;
    if(next===null)return;event.preventDefault();
    const target=clamp(next,0,3);tabs[target].focus({preventScroll:true});select(target);
   });
  });
  const canvas=$('.signature-canvas');
  const ascii=window.createSignatureAscii(canvas);
  if(ascii.ready)section.classList.add('has-ascii-study');

  function render(){
   if(canRender())ascii.render(playhead.value);
  }
  const overlayActive=()=>['is-game-fullscreen','is-game-focused','is-exhibition-menu-open'].some(mode=>document.documentElement.classList.contains(mode));
  function canRender(){
   return !destroyed&&!suspended&&visible&&!document.hidden&&!isDialogOpen()&&!overlayActive();
  }
  function sync(){
   if(canRender())window.museumFrames.write(render);
   else {
    window.museumFrames.cancel(render);
    window.museumFrames.cancel(updateScroll);
   }
  }
  function syncVisibility(){queueScroll();sync();}
  function measureScroll(){
   if(mobileScroll){mobileProgress.measure(true);return;}
   if(!compactScroll)return;
   const header=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-height'));
   const available=Math.max(1,innerHeight-(Number.isFinite(header)?header:0));
   const box=canvas.getBoundingClientRect();
   const center=window.scrollY+box.top+box.height*.5;
   compactStart=center-(innerHeight-available*.15);
   compactSpan=available*.63;
  }
  function updateScroll(){
   if(!canRender()||!mobileScroll&&(!compactScroll||isReduced()))return;
   let progress=mobileScroll?mobileProgress.progress():clamp((window.scrollY-compactStart)/compactSpan,0,1);
   if(isReduced())progress=Math.round(progress*3)/3;
   if(progress!==playhead.value)update(progress);
  }
  function queueScroll(){
   if((mobileScroll||compactScroll)&&canRender())window.museumFrames.write(updateScroll);
  }
  function resize(){
   if(destroyed)return;
   const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
   measureScroll();
   window.museumFrames.write(applySize);
   artWidth=width;artHeight=height;
  }
  let artWidth=0,artHeight=0;
  function applySize(){if(destroyed)return;ascii.resize(artWidth,artHeight);updateScroll();render();}
  const queueResize=()=>window.museumFrames.read(resize);
  const sizes=new ResizeObserver(queueResize);sizes.observe(art);
  if(mobileList){sizes.observe(mobileList);sizes.observe(document.body);}
  const intersection=new IntersectionObserver(([entry])=>{
   visible=entry.isIntersecting;
   syncVisibility();
  });intersection.observe(stage);
  const hide=()=>{suspended=true;sync();},show=()=>{suspended=false;queueResize();sync();};
  const updatePalette=()=>{
   ascii.setBackdrop(document.documentElement.dataset.theme==='dark');
   sync();
  };
  const unsubscribePalette=window.lartPalette?.subscribe(updatePalette);
  const listeners=[
   [document,'visibilitychange',syncVisibility],[window,'lart-motion-change',syncVisibility],[window,'lart-dialog-change',syncVisibility],
   [window,'lart-arcade-change',syncVisibility],[window,'lart-menu-change',syncVisibility],[window,'resize',queueResize],
   [window,'pagehide',hide],[window,'pageshow',show],[window,'scroll',queueScroll]
  ];
  function instruction(pinned){
   $('.signature-instruction').textContent=tr(pinned||compactScroll||mobileScroll?'SCROLL TO TRANSFORM / PAUSE TO DISCOVER':'SELECT A CHAPTER TO TRANSFORM THE STUDY');
  }
  function changeLanguage(){
   writeMobileStories();
   showTheme(Math.max(0,index),false);
   instruction(section.classList.contains('is-pinned'));
   queueResize();
  }
  listeners.push([window,'lart-lang-change',changeLanguage]);
  if(window.visualViewport)listeners.push([window.visualViewport,'resize',queueResize]);
  listeners.forEach(([target,type,callback])=>target.addEventListener(type,callback));
  ScrollTrigger?.addEventListener('refresh',queueResize);

  function reset(){
   trigger?.kill(true);animation?.kill();entry?.kill();trigger=null;animation=null;entry=null;
   gsap?.killTweensOf([story,playhead]);
   if(gsap)gsap.set([stage,story],{clearProps:'transform,opacity,clipPath'});
   selectingUntil=0;compactScroll=false;window.museumFrames.cancel(updateScroll);
   section.classList.remove('is-pinned','is-active','is-compact','is-condensed');
  }
  function storiesFit(){
   const main=$('.signature-main'),style=getComputedStyle(main);
   const available=main.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
   const probe=story.cloneNode(true);probe.setAttribute('aria-hidden','true');probe.inert=true;
   probe.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
   probe.style.cssText='position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none;width:'+story.clientWidth+'px;height:auto;transform:none;';
   story.parentNode.append(probe);
   let tallest=0;
   for(const theme of currentThemes()){
    probe.querySelector('h4').innerHTML=theme.title;
    probe.querySelector('.signature-copy').textContent=theme.copy;
    probe.querySelector('.signature-principle>p').textContent=theme.principle;
    [...probe.querySelectorAll('.signature-work')].forEach((button,i)=>button.querySelector('span').textContent=tr(theme.works[i][1]));
    tallest=Math.max(tallest,probe.getBoundingClientRect().height);
   }
   probe.remove();return tallest+18<=available;
  }
  function setup({animated=true}={}){
   if(destroyed)return;
   const useMobile=Boolean(mobileProgress&&innerWidth<=760);
   if(mobileScroll!==useMobile){
    mobileScroll=useMobile;
    renderedLang=null;showTheme(Math.max(0,index),false);
   }
   section.classList.toggle('has-mobile-stories',mobileScroll);
   tabs.forEach((tab,i)=>tab.setAttribute('aria-controls',mobileScroll?mobileStories[i].querySelector('h4').id:'signature-story-title'));
   const header=()=>parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-height'));
   const available=innerHeight-header();
   let pin=Boolean(animated&&gsap&&ScrollTrigger&&!isReduced()&&innerWidth>=1000&&available>=620);
   section.classList.remove('is-compact','is-condensed');
   section.classList.toggle('is-pinned',pin);
   if(pin&&!storiesFit()){
    section.classList.add('is-compact');
    if(!storiesFit())section.classList.add('is-condensed');
    pin=storiesFit();section.classList.toggle('is-pinned',pin);
    if(!pin)section.classList.remove('is-compact','is-condensed');
   }
   compactScroll=Boolean(animated&&!pin&&!mobileScroll&&!isReduced()&&ascii.ready);
   instruction(pin);
   if(pin){
    entry=gsap.fromTo(stage,{scale:.98,opacity:.72,clipPath:'inset(0% 0% 8% 0%)'},{
     scale:1,opacity:1,clipPath:'inset(0% 0% 0% 0%)',ease:'none',
     onComplete:()=>gsap.set(stage,{clearProps:'clipPath'}),
     scrollTrigger:{trigger:stage,start:'top 90%',end:()=> 'top '+header()+'px',scrub:.66,invalidateOnRefresh:true}
    });
    playhead.value=0;
    animation=gsap.to(playhead,{value:1,ease:'none',onUpdate:()=>update(playhead.value),scrollTrigger:{
     id:'french-signature',trigger:stage,start:()=> 'top '+header()+'px',
     end:()=>'+='+Math.max(innerHeight*.98,780)*3,pin:true,scrub:.72,anticipatePin:1,invalidateOnRefresh:true,
     snap:{snapTo:(value,self)=>self.isActive&&!isDialogOpen()&&!isNavigating()&&performance.now()>=selectingUntil?Math.round(value*3)/3:value,directional:false,inertia:false,delay:.3,duration:{min:.4,max:.85},ease:'power3.inOut'},
     onToggle:self=>section.classList.toggle('is-active',self.isActive),
     onRefresh:self=>{update(self.progress,false);resize();},
     onLeave:()=>update(1,false),onLeaveBack:()=>update(0,false)
    }});
    trigger=animation.scrollTrigger;
   }else if(!compactScroll&&!mobileScroll)update(Math.max(0,index)/3,false);
   resize();sync();
  }
  writeMobileStories();update(0,false);resize();
  return {setup,reset,destroy(){
   if(destroyed)return;reset();destroyed=true;clearTimeout(announcement);
   window.museumFrames.cancel(resize);window.museumFrames.cancel(applySize);window.museumFrames.cancel(render);
   sizes.disconnect();intersection.disconnect();mobileProgress?.destroy();unsubscribePalette?.();
   ScrollTrigger?.removeEventListener('refresh',queueResize);
   listeners.forEach(([target,type,callback])=>target.removeEventListener(type,callback));
   section.classList.remove('has-ascii-study','has-mobile-stories');
  }};
 };
})();
