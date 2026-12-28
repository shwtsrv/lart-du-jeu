(() => {
  'use strict';
  window.createHeadlineReveals = ({gsap,isReduced}) => {
    const entries=new Map(),completed=new WeakSet();
    let observer=null,enabled=false,pending=[];
    const selector='main h2, main h3, main h4, main .quote-text, main .ledger-title';
    const cabinets='#vera-cruz-game,#bubble-ghost-game,#french-touch-runner-game,#quiz-arcade-game';
    const isCabinetHeading=element=>Boolean(element?.closest(cabinets));
    const canReveal=element=>!isCabinetHeading(element)&&!element.hasAttribute('data-static-headline');
    function prepareWipes(blocks) {
      gsap.set(blocks,{x:0,xPercent:-102,scaleX:1,visibility:'visible'});
    }
    function addWipe(timeline,block,text,start) {
      const {inOut,quintOut}=window.museumMotion.ease;
      timeline
        .to(block,{xPercent:0,duration:.46,ease:inOut},start)
        .fromTo(text,{yPercent:22,autoAlpha:0},{yPercent:0,autoAlpha:1,duration:.62,ease:quintOut},start+.46)
        .to(block,{scaleX:0,duration:.68,ease:inOut},start+.48);
    }
    function release(element,restore=true){
      const entry=entries.get(element);if(!entry)return;
      observer?.unobserve(element);entry.timeline?.kill();
      entry.split?.revert();
      if(restore)element.innerHTML=entry.html;
      if(entry.aria===null)element.removeAttribute('aria-label');else element.setAttribute('aria-label',entry.aria);
      element.classList.remove('headline-prepared','headline-revealing');
      entries.delete(element);
    }
    function prepare(element,delay=0){
      if(!gsap||isReduced()||!element||!canReveal(element)||!element.textContent.trim())return null;
      if(entries.has(element))return entries.get(element);
      const quiet=element.matches('h3,h4,.ledger-title,[data-quiet-reveal]')&&!element.matches('.chronicle-header h3,.signature-header h3');
      const entry={element,html:element.innerHTML,aria:element.getAttribute('aria-label'),timeline:null,lines:[],blocks:[],masks:[],delay,quiet};
      try{
        if(entry.aria===null)element.setAttribute('aria-label',element.innerText.replace(/\s+/g,' ').trim());
        const decorations=[...element.querySelectorAll('[data-headline-decoration]'),...(element.matches('.ledger-title')?element.querySelectorAll('small'):[])];
        decorations.forEach(node=>node.remove());
        if(window.SplitType){
          const split=new SplitType(element,{types:'lines',tagName:'span',lineClass:'headline-copy'});
          entry.split=split;entry.lines=split.lines;
        }
        if(!entry.lines.length){
          const line=document.createElement('span');line.className='headline-copy';
          line.append(...element.childNodes);element.append(line);entry.lines=[line];
        }
        const copies=[];
        for(const row of entry.lines){
          const line=document.createElement('span'),mask=document.createElement('span'),block=document.createElement('span');
          row.classList.remove('headline-copy');row.classList.add('headline-row');
          line.className='headline-copy';line.append(...row.childNodes);
          mask.className='headline-mask';block.className='headline-block';
          if(line.querySelector('em,i')||element.matches('.quote-text'))mask.classList.add('headline-mask-editorial');
          block.setAttribute('aria-hidden','true');
          row.append(mask);mask.append(line,block);
          copies.push(line);entry.masks.push(mask);entry.blocks.push(block);
        }
        entry.lines=copies;
        decorations.forEach(node=>element.append(node));
        element.classList.add('headline-prepared');
        entries.set(element,entry);
        gsap.set(entry.lines,quiet?{yPercent:28,autoAlpha:0}:{autoAlpha:0});
        return entry;
      }catch{
        entry.split?.revert();element.innerHTML=entry.html;if(entry.aria===null)element.removeAttribute('aria-label');element.classList.remove('headline-prepared');
        entries.delete(element);return null;
      }
    }
    function play(element,delay=0){
      const entry=entries.get(element)||prepare(element,delay);
      if(!entry||entry.timeline||!enabled)return;
      observer?.unobserve(element);element.classList.add('headline-revealing');
      if(!entry.quiet)prepareWipes(entry.blocks);
      entry.timeline=gsap.timeline({delay:entry.delay,onComplete:()=>{
        if(entries.get(element)!==entry)return;
        gsap.set(entry.lines,{clearProps:'transform,opacity,visibility'});
        entry.blocks.forEach(block=>block.style.visibility='hidden');
        entry.masks.forEach(mask=>mask.classList.add('headline-settled'));
        element.classList.remove('headline-revealing');completed.add(element);
      }});
      entry.lines.forEach((line,index)=>{
        const start=index*(entry.quiet ? .12 : .10),block=entry.blocks[index];
        if(entry.quiet){entry.timeline.to(line,{yPercent:0,autoAlpha:1,duration:.65,ease:window.museumMotion.ease.quintOut},start);return;}
        addWipe(entry.timeline,block,line,start);
      });
    }
    function watch(element){
      if(!enabled)return;
      if(observer)observer.observe(element);else play(element);
    }
    function start(){
      enabled=true;
      for(const [element,entry] of entries)if(!entry.timeline)watch(element);
      pending.forEach(watch);pending=[];
    }
    function reset(){
      enabled=false;observer?.disconnect();observer=null;pending=[];
      for(const element of [...entries.keys()])release(element);
    }
    function setup({animated=true,enabled:active=true,lazy=false}={}){
      reset();if(!animated||!gsap||isReduced())return;
      if(window.IntersectionObserver)observer=new IntersectionObserver(changes=>{
        for(const change of changes)if(change.isIntersecting)play(change.target);
      },{threshold:.08,rootMargin:'-90px 0px -6% 0px'});
      const headings=[...document.querySelectorAll(selector)].filter(element=>canReveal(element)&&!completed.has(element));
      if(lazy&&observer)pending=headings;
      else headings.forEach(element=>prepare(element));
      if(active)start();
    }
    function setContent(element,value,{animate=true,textOnly=false}={}){
      release(element);
      if(textOnly)element.textContent=value;else element.innerHTML=value;
      if(animate&&enabled&&!isReduced()){prepare(element);play(element);}
    }
    function revealWithin(container,{delay=.7}={}){
      container.querySelectorAll('h2,h3').forEach(element=>{
        if(isCabinetHeading(element))return;
        completed.delete(element);release(element);prepare(element,delay);watch(element);
      });
    }
    function releaseWithin(container){
      for(const element of [...entries.keys()])if(container.contains(element)){release(element);completed.delete(element);}
    }
    return {setup,start,reset,setContent,revealWithin,releaseWithin,prepareWipes,addWipe};
  };
})();
