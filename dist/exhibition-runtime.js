(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const tr = value => window.lartHistory?.translate?.(value) ?? value;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function targetFromHash(hash) {
    try{return hash?.startsWith('#')?document.getElementById(decodeURIComponent(hash.slice(1))):null;}
    catch{return null;}
  }
  const finePointer = matchMedia('(hover:hover) and (pointer:fine)');
  const shortTouch = matchMedia('(max-height:520px) and (orientation:landscape) and (pointer:coarse)');
  const panoramicGallery = () => innerWidth > 760 && innerHeight >= 650;
  const reducedPreference = matchMedia('(prefers-reduced-motion:reduce)');
  const desktop = () => innerWidth > 760;
  const openingOnPhone = !desktop() || shortTouch.matches;
  const hasGSAP = Boolean(window.gsap && window.ScrollTrigger);
  const root = document.documentElement;
  const frames=window.museumFrames;
  const {damp,response,ease,expoOut}=window.museumMotion;
  const galleryActive=()=>!root.classList.contains('is-game-fullscreen')&&!root.classList.contains('is-game-focused')&&
    !root.classList.contains('is-exhibition-menu-open');
  let reduced = reducedPreference.matches;
  let lenis = null, lenisTicker = null, motionContext = null;
  let splits = [], resizing = false, heroTitleTimeline = null, heroEntranceTimeline = null, launchTimeline = null;
  let copyObserver=null;
  const revealedCopy=new WeakSet();
  let motionMounted = false;
  let openingFinished = false, startupQueued = false;
  let artworkWarmup,heroArtwork,syncOpeningContours,artworkRevealed=false;
  let scrollVelocity = 0, velocitySmoothed = 0;
  const headlines=window.createHeadlineReveals({gsap:hasGSAP?gsap:null,isReduced:()=>reduced});
  window.lartHeadlines=headlines;
  const scrollKinetics=window.createScrollKinetics({isReduced:()=>reduced});
  let restoringDialogFocus = false;
  let keyboardNavigation = false;
  let lastScroll = scrollY, lastScrollTime = performance.now();
  const pointer = { x: innerWidth / 2, y: innerHeight / 2, nx: .5, ny: .5, moved: false, active: false };
  const ripples = Array.from({length:4}, () => ({x:.5,y:.5,time:-100}));
  let rippleIndex = 0, ambientElapsed = 0;
  function springAxis(state, key, velocityKey, target, rate, dt) {
    const offset=state[key]-target, impulse=(state[velocityKey]+rate*offset)*dt, decay=Math.exp(-rate*dt);
    state[key]=target+(offset+impulse)*decay;
    state[velocityKey]=(state[velocityKey]-rate*impulse)*decay;
  }
  function trackPointer(event) {
    if(!finePointer.matches||event.pointerType==='touch'||reduced)return;
    pointer.x=event.clientX;pointer.y=event.clientY;
    pointer.nx=event.clientX/innerWidth;pointer.ny=1-event.clientY/innerHeight;
    pointer.moved=true;pointer.active=true;
  }
  addEventListener('pointermove',trackPointer,{passive:true});
  document.addEventListener('pointerleave',()=>{pointer.active=false;});
  addEventListener('blur',()=>{pointer.active=false;});
  addEventListener('pointerdown',event=>{
    keyboardNavigation=false;
    if(!finePointer.matches||event.pointerType==='touch'||reduced||!galleryActive())return;
    trackPointer(event);
    const ripple=ripples[rippleIndex];ripple.x=pointer.nx;ripple.y=pointer.ny;ripple.time=ambientElapsed;
    rippleIndex=(rippleIndex+1)%ripples.length;
  },{passive:true,capture:true});
  addEventListener('keydown',event=>{
    if(['Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))keyboardNavigation=true;
  },true);
  const artifacts = {
    'another-world': { title: 'Another World', year: '1991', creator: 'Éric Chahi', studio: 'Delphine Software', image: 'another-world-20th-anniversary.jpg', deck: 'An alien planet. An unlikely friendship. A whole new language.', copy: 'Created largely by Éric Chahi, with music by Jean-François Freitas, Another World made economy an expressive force. Flat polygons, carefully observed movement, and a wordless narrative turn the player’s uncertainty into the story itself.\n\nChahi’s rotoscoped animation gives Lester a fragile, human presence. The cinematic cuts are not simply decoration: they guide perception, frame danger, and make the bond with an alien companion legible without dialogue. Here, technical constraint becomes an artistic signature.', url: 'https://www.anotherworld.fr/anotherworld_uk/', credit: 'Éric Chahi / Delphine Software. Image: 20th Anniversary Edition, via the official Steam listing. Original release: 1991.' },
    'alone-in-the-dark': { title: 'Alone in the Dark', year: '1992', creator: 'Frédérick Raynal', studio: 'Infogrames', image: 'alone-in-the-dark.jpg', deck: 'The camera becomes an accomplice to fear.', copy: 'At Derceto Manor, a shift of viewpoint can be as unnerving as a monster. Frédérick Raynal and the Infogrames team combine real-time polygonal characters with pre-rendered backgrounds, making the house an instrument of suspense.\n\nExploration, puzzles, vulnerable protagonists, and limited supplies help establish the grammar of 3D survival horror. Its historical importance is inseparable from its atmosphere: danger lives in what the frame refuses to show.', url: 'https://store.steampowered.com/app/548090/', credit: 'Infogrames / THQ Nordic. Official store screenshot of the classic game. Exhibition date refers to the original 1992 release.' },
    flashback: { title: 'Flashback', year: '1992', creator: 'Paul Cuisset', studio: 'Delphine Software', image: 'flashback.jpg', deck: 'Science fiction told through the smallest human gesture.', copy: 'Paul Cuisset’s Flashback follows Conrad B. Hart through a science-fiction conspiracy with an unusually tactile sense of movement. Running, reaching, landing: rotoscoped animation makes the body feel present in every frame.\n\nIts deliberate platforming and cinematic storytelling helped define an auteur tradition in which illustration, film, and code meet. Fluidity is more than spectacle here. It is how the player learns the character’s relationship to the world.', url: 'https://store.steampowered.com/app/961620/', credit: 'Delphine Software / Microids. Official Flashback store imagery, from a later commercial edition. Original release: 1992.' },
    dune: { title: 'Dune', year: '1992', creator: 'The Cryo team', studio: 'Cryo Interactive', image: 'dune.gif', deck: 'A hybrid form for a world that resists simple categories.', copy: 'Cryo’s Dune moves between illustrated adventure and strategic command. On Arrakis, conversation, ecology, politics, and resource management inhabit the same experience. It is distinct from Westwood’s Dune II, also released in 1992.\n\nThe electronic music of Stéphane Picq and Philip Ulrich gives the desert a dreamlike, intimate character. The result feels less like a checklist of genres than a coherent act of world-building: a place to inhabit as well as a conflict to direct.', url: 'https://www.myabandonware.com/game/dune-23h', credit: 'Cryo Interactive / Virgin Games, 1992. Archival game screenshot via My Abandonware. Dune is based on Frank Herbert’s work.' },
    rayman: { title: 'Rayman', year: '1995', creator: 'Michel Ancel', studio: 'Ubisoft', image: 'rayman-forever.jpg', deck: 'A hand-drawn invitation to take imagination seriously.', copy: 'Created at Ubisoft Montpellier in 1995, Rayman gives platforming a vivid, painterly personality. Michel Ancel’s limbless protagonist moves through worlds of music, vegetation, and visual invention.\n\nThe game’s expressive 2D animation and detailed environments made it an international success. Its place in this exhibition is also a reminder that the French Touch can be exuberant: curiosity and playfulness belong beside melancholy and cinematic ambition.', url: 'https://www.ubisoft.com/en-us/company/about-us/our-brands/rayman', credit: 'Ubisoft. Image from the Rayman Forever collection via GOG. The original Rayman was released in 1995.' },
    loriciels: { title: 'Loriciels', year: 'FOUNDED 1983', creator: 'Laurent Weill & Marc Bayle', studio: 'French publisher', image: null, deck: 'An independent scene finds its publisher.', copy: 'The name Loriciels joins “Oric” and “logiciels”: a compact record of the company’s beginnings in home-computer software. Founded in 1983, the publisher became a meeting point for French creators working across the Oric, Amstrad, Thomson, and other platforms.\n\nÉric Chahi’s early work, including Doggy and Infernal Runner, is part of that history. The bedroom pioneer was rarely truly alone: a developing network of publishers helped experiments reach players.', url: 'https://www.anotherworld.fr/anotherworld_es/page_ludographie.htm', credit: 'Historical entry. No original hardware or publisher artifact is represented by an illustrative image.' },
    infogrames: { title: 'Infogrames', year: 'FOUNDED 1983', creator: 'Bruno Bonnell & Christophe Sapet', studio: 'Lyon, France', image: 'alone-in-the-dark.jpg', deck: 'From a Lyon start-up to an international publishing name.', copy: 'Founded in Lyon in 1983, Infogrames helped turn a young creative scene into a structured industry. Its armadillo identity became familiar to a generation of players.\n\nThe company’s history spans adaptations, experiments, and international expansion. In this exhibition, Alone in the Dark represents the moment when technical innovation and a distinctly authored atmosphere could travel together to a worldwide audience.', url: 'https://www.kinephanos.ca/Revue_files/2015_Sidre_Fr.pdf', credit: 'Illustrated with Alone in the Dark, Infogrames, 1992. Official store screenshot.' },
    titus: { title: 'Titus Interactive', year: 'FOUNDED 1985', creator: 'Éric & Hervé Caen', studio: 'France', image: null, deck: 'A new publishing voice in the home-computer generation.', copy: 'Founded in 1985 by the Caen brothers, Titus is part of the wave of French companies that grew around home computers. Its games and publishing activity belong to a period in which small teams could experiment quickly and reach audiences across competing machines.\n\nIts inclusion here marks the widening of the scene: French game development was becoming a network of businesses, tastes, and technical approaches rather than a single local tradition.', url: 'https://www.abandonware-france.org/', credit: 'Historical publisher entry. No original artifact image is reproduced.' },
    ubisoft: { title: 'Ubisoft', year: 'FOUNDED 1986', creator: 'The five Guillemot brothers', studio: 'Brittany → the world', image: 'rayman-forever.jpg', deck: 'A local beginning. A global canvas.', copy: 'Founded in Brittany in 1986, Ubisoft grew into a major international developer and publisher. Rayman reflects the company’s early creative ambition; later series, including Assassin’s Creed, made large-scale open worlds central to its identity.\n\nThese worlds are collaborative productions made across an international studio network. A history of French gaming therefore has to hold two ideas together: local cultural origins and the global exchange of people, techniques, and imagination.', url: 'https://www.ubisoft.com/en-us/company/about-us/our-story', credit: 'Ubisoft. Illustrated with imagery from the Rayman Forever collection via GOG.' },
    dishonored: { title: 'Dishonored', year: '2012', creator: 'Raphaël Colantonio & Harvey Smith', studio: 'Arkane Studios', image: 'dishonored.jpg', deck: 'A city that rewards looking—and doing things your own way.', copy: 'Arkane’s immersive-simulation tradition makes the environment an active participant. Arx Fatalis (2002) had already explored interlocking systems and player discovery. Dishonored develops that ambition in Dunwall, an industrial city whose architecture, social divisions, and strange technologies tell their own stories.\n\nDeveloped across Arkane’s Lyon and Austin teams, it offers multiple routes and consequences rather than one prescribed performance. The player does not simply pass through the world; their choices give it a particular shape.', url: 'https://bethesda.net/en-US/news/arx-fatalis-birth-of-a-dynasty', credit: 'Arkane Studios / Bethesda Softworks. Official Dishonored screenshot via Steam. Released 2012.' },
    'quantic-dream': { title: 'Quantic Dream', year: 'FOUNDED 1997', creator: 'David Cage', studio: 'Paris, France', image: null, deck: 'Cinema becomes a space for decisions.', copy: 'Quantic Dream explores the meeting point of performance, cinematic framing, and player choice. Fahrenheit (2005), Heavy Rain (2010), and Beyond: Two Souls (2013) place dramatic interaction at the centre of the experience.\n\nThese works form a different strand of French authorship from Arkane’s systems or Rayman’s animation. Their presence makes the exhibition’s central point: the French Touch is a conversation between approaches, not one fixed aesthetic.', url: 'https://www.quanticdream.com/en', credit: 'Historical studio entry. Game titles and trademarks belong to their respective rights holders.' },
    'life-is-strange': { title: 'Life is Strange', year: '2015', creator: 'Michel Koch & Raoul Barbet', studio: 'DON’T NOD', image: 'life-is-strange-episode-1.jpg', deck: 'The extraordinary power of an ordinary moment.', copy: 'Developed by the Paris studio then known as Dontnod Entertainment, Life is Strange began its episodic release in January 2015. Max Caulfield’s ability to rewind time makes a familiar coming-of-age question into a playable system: what would happen if I chose differently?\n\nPhotography, music, friendship, and uncertainty create an intimate scale for interactive storytelling. Although its setting is American, the work belongs to a French studio’s search for new emotional forms.', url: 'https://dont-nod.com/en/about-us/', credit: 'DON’T NOD / Square Enix. Official Life is Strange screenshot via Steam. Original episodic release: 2015.' },
    'dead-cells': { title: 'Dead Cells', year: '2018', creator: 'Motion Twin', studio: 'Bordeaux, France', image: 'dead-cells.jpg', deck: 'Repetition becomes a form of discovery.', copy: 'Developed by Bordeaux’s Motion Twin, Dead Cells reached its full release in 2018. Its combination of run-based structure, precise combat, and interconnected spaces makes failure the beginning of another attempt.\n\nElaborate pixel art and fluid animation give each action a distinctive physicality. Here, the independent tradition is expressed through craft and iteration: the pleasure of a game that keeps inviting the player to understand it more deeply.', url: 'https://store.steampowered.com/app/588650/', credit: 'Motion Twin / Evil Empire. Official Dead Cells screenshot via Steam. Full release: 2018.' },
    'plague-tale': { title: 'A Plague Tale', year: '2019 / 2022', creator: 'Asobo Studio', studio: 'Bordeaux, France', image: 'a-plague-tale-innocence.jpg', deck: 'History becomes an intimate, unsettling landscape.', copy: 'A Plague Tale: Innocence (2019) and Requiem (2022) follow Amicia and Hugo through a darkly imagined medieval world. Asobo Studio pairs environmental detail with a story built around a sibling bond.\n\nLight, architecture, and overwhelming swarms turn the landscape into a dramatic force. These are historical fictions, not documentary reconstructions: their power comes from making a vast, hostile world feel personal.', url: 'https://www.asobostudio.com/games', credit: 'Asobo Studio / Focus Entertainment. Official A Plague Tale: Innocence screenshot via Steam. Innocence: 2019; Requiem: 2022.' },
    stray: { title: 'Stray', year: '2022', creator: 'BlueTwelve Studio', studio: 'Montpellier, France', image: 'stray.jpg', deck: 'Change the body. Change the way a city is seen.', copy: 'BlueTwelve’s Stray asks the player to explore from the scale of a cat. Ledges become roads; furniture becomes architecture; familiar urban spaces acquire new affordances.\n\nReleased in 2022, the game builds its character through movement, curiosity, and attention to small gestures. Beneath its futuristic setting sits an unusually quiet proposition: empathy can begin with seeing the world from somewhere else.', url: 'https://stray.game/', credit: 'BlueTwelve Studio / Annapurna Interactive. Official Stray screenshot via Steam. Released 2022.' },
    'clair-obscur': { title: 'Clair Obscur', year: '2025', creator: 'Sandfall Interactive', studio: 'Montpellier, France', image: 'clair-obscur-expedition-33.jpg', deck: 'Expedition 33. A painted world with something to lose.', copy: 'Released on 24 April 2025, Sandfall Interactive’s debut brings a French artistic sensibility to a role-playing tradition shaped by Japanese games. Its world draws on Belle Époque imagery while combining turn-based choices with real-time reactions.\n\nThe contrast between beauty and erasure runs through its story, art direction, and music. At the end of this exhibition’s route, Expedition 33 offers a new answer to an old creative impulse: absorb influences from everywhere, then make them your own.', url: 'https://www.expedition33.com/post/out-now', credit: 'Sandfall Interactive / Kepler Interactive. Official Clair Obscur: Expedition 33 screenshot via Steam. Released 24 April 2025.' }
  };

  Object.assign(artifacts, window.lartHistory?.artifacts || {});

  if(hasGSAP){
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ignoreMobileResize:true});
    gsap.ticker.fps(Infinity);
    gsap.ticker.lagSmoothing(0);
  }
  function applyMotionPreference() {
    root.classList.toggle('motion-reduced', reduced);
    root.classList.toggle('motion-full', !reduced);
    if (reduced && (heroTitleTimeline || heroEntranceTimeline)) settleHeroEntrance();
    dispatchEvent(new Event('lart-motion-change'));
  }
  applyMotionPreference();

  const progressLabel=$('.scroll-progress'),progressLine=$('.header-progress');
  const eraSections=['pioneers','auteurs','worlds','renaissance'].map(id=>({id,element:document.getElementById(id)}));
  const eraLinks=$$('a[data-era]');
  let lastProgress=-1,lastProgressPosition=NaN,lastActiveEra=null,maximumScroll=1,eraOffsets=new Float32Array(eraSections.length);
  function measureProgressGeometry(){
    maximumScroll=Math.max(1,root.scrollHeight-innerHeight);
    for(let i=0;i<eraSections.length;i++)eraOffsets[i]=eraSections[i].element.getBoundingClientRect().top+scrollY;
    headerHeight=parseInt(getComputedStyle(root).getPropertyValue('--header-height'))||78;
    frames.write(updateProgress);
  }
  let headerHeight=110;
  const invalidateProgressGeometry=()=>frames.read(measureProgressGeometry);
  if(hasGSAP)ScrollTrigger.addEventListener('refresh',invalidateProgressGeometry);
  new ResizeObserver(invalidateProgressGeometry).observe($('#main'));
  addEventListener('resize',invalidateProgressGeometry,{passive:true});
  invalidateProgressGeometry();
  function updateProgress() {
    const position=scrollY,progress=clamp(position/maximumScroll,0,1);
    let active='';
    for(let i=0;i<eraOffsets.length;i++)if(eraOffsets[i]<position+innerHeight*.5)active=eraSections[i].id;
    if(position!==lastScroll){
      const now=performance.now();
      if(now>lastScrollTime)scrollVelocity=(position-lastScroll)*1000/Math.min(50,now-lastScrollTime);
      lastScroll=position;lastScrollTime=now;queueScrollMotion();
    }
    const percent=Math.round(progress*100);
    if(percent!==lastProgress){progressLabel.textContent=String(percent).padStart(3,'0')+'%';lastProgress=percent;}
    if(progress!==lastProgressPosition){progressLine.style.transform='scaleX('+progress+')';lastProgressPosition=progress;}
    if(active!==lastActiveEra){
      lastActiveEra=active;
      eraLinks.forEach(link=>{
        const current=link.dataset.era===active;link.classList.toggle('is-active',current);
        if(current)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');
      });
    }
  }
  addEventListener('scroll',()=>{if(!lenis)frames.write(updateProgress);},{passive:true});

  function initSmoothScroll() {
    if (lenis) {lenis.destroy();lenis=null;}
    if (lenisTicker && hasGSAP) gsap.ticker.remove(lenisTicker);
    lenisTicker = null;
    if (!reduced && desktop() && hasGSAP && window.Lenis && finePointer.matches) {
      lenis = new Lenis({duration:.92, easing:expoOut, smoothWheel:true, syncTouch:false});
      let syncedScroll=scrollY;
      lenis.on('scroll',()=>{
        const position=scrollY;
        if(position===syncedScroll)return;
        syncedScroll=position;ScrollTrigger.update();frames.write(updateProgress);
      });
      const clock=globalThis.createFrameClock();let elapsed=0;
      lenisTicker = time => {
        if(document.hidden||dialogOpen||!galleryActive()){clock.reset();return;}
        elapsed+=clock.step(time*1000)*1000;lenis?.raf(elapsed);
      };
      gsap.ticker.add(lenisTicker,false,true);
      if (dialogOpen||!galleryActive()||document.body.classList.contains('loading')) lenis.stop();
    }
  }
  function syncScrollAvailability(){
    if(!galleryActive())lenis?.stop();
    else if(!dialogOpen&&!document.body.classList.contains('loading'))lenis?.start();
  }
  addEventListener('lart-arcade-change',syncScrollAvailability);
  addEventListener('lart-menu-change',syncScrollAvailability);
  let navigationUntil=0;
  function scrollToTarget(target, options={}) {
    const offset=typeof target==='number'?0:Math.max(headerHeight,parseFloat(getComputedStyle(target).scrollMarginTop)||0);
    if(typeof target!=='number'){
      navigationUntil=performance.now()+(options.immediate?350:((options.duration??1.6)*1000+500));
      if(hasGSAP)ScrollTrigger.getAll().forEach(trigger=>trigger.getTween(true)?.kill());
    }
    if (lenis) lenis.scrollTo(target, {offset:-offset, duration:1.6,...options});
    else {const top=typeof target==='number'?target:target.getBoundingClientRect().top+scrollY-offset;scrollTo({top,behavior:reduced||options.immediate?'instant':'smooth'});}
  }
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const target = targetFromHash(a.getAttribute('href'));
    if (!target) return;
    const fromMenu=a.closest('#exhibition-menu');
    e.preventDefault();
    const navigate=()=>{
      scrollToTarget(target,{immediate:a.hasAttribute('data-scroll-immediate')});
      history.replaceState(null,'',a.getAttribute('href'));
      if(fromMenu||a.classList.contains('skip-link')) {
        const destination=fromMenu&&target.matches('section,footer')?$('h1,h2,h3',target)||target:target;
        destination.tabIndex=-1;
        destination.focus({preventScroll:true});
      }
    };
    if(!window.lartExhibitionUI?.menu.close(navigate)){
      navigate();
    }
  }));

  const auteurGallery=window.createAuteurGallery({
    gsap:hasGSAP?gsap:null,scrollTo:scrollToTarget,headerHeight:()=>headerHeight,
    isReduced:()=>reduced,isAvailable:()=>!document.hidden&&!dialogOpen&&galleryActive(),
    followFocus:()=>keyboardNavigation&&!restoringDialogFocus
  });
  window.lartGallery=auteurGallery;

  const sectionRules=$$('.section-rule');
  for(let i=0;i<sectionRules.length;i++){
    const rule=document.createElement('span');rule.className='section-progress-rule';rule.setAttribute('aria-hidden','true');sectionRules[i].prepend(rule);
  }
  function releaseEditorialLayout() {
    copyObserver?.disconnect();copyObserver=null;
    auteurGallery.reset();headlines.reset();scrollKinetics.reset();
    motionContext?.revert();motionContext=null;
    splits.forEach(s=>s.revert());splits=[];
  }
  function watchMobileCopy(elements) {
    const observer=new IntersectionObserver(entries=>{
      if(copyObserver!==observer)return;
      for(const {isIntersecting,target} of entries){
        if(!isIntersecting)continue;
        observer.unobserve(target);revealedCopy.add(target);
        motionContext.add(()=>gsap.from(target,{y:14,opacity:.65,duration:.5,ease:ease.quintOut,clearProps:'transform,opacity'}));
      }
    },{threshold:.12});
    copyObserver=observer;
    elements.filter(element=>!revealedCopy.has(element)).forEach(element=>observer.observe(element));
  }
  function setupMotion() {
    if (!hasGSAP) return;
    motionMounted=true;
    releaseEditorialLayout();
    studioChronicle.reset();
    frenchSignature.reset();
    initSmoothScroll();
    if (reduced) {
      gsap.set('.reveal',{clearProps:'all'});gsap.set('.section-progress-rule',{scaleX:1});
      headlines.setup({animated:false});
      auteurGallery.setup({animated:false});
      studioChronicle.setup({animated:false});
      frenchSignature.setup({animated:false});
      updateProgress();return;
    }
    const compact=!desktop()||shortTouch.matches;
    const copy=$$('.reveal').filter(el=>!el.matches('h2,h3,h4,.quote-text'));
    motionContext = gsap.context(()=>{
      if(compact)watchMobileCopy(copy);
      else copy.forEach(el=>{
        if(window.SplitType) {
          const split=new SplitType(el,{types:'lines',lineClass:'split-line'});splits.push(split);
          const masks=split.lines.map(line=>{
            const mask=document.createElement('span');mask.className='line-mask';
            line.parentNode.insertBefore(mask,line);mask.appendChild(line);return mask;
          });
          gsap.from(split.lines,{
            yPercent:115,opacity:.15,duration:.94,stagger:.065,ease:ease.quintOut,
            onComplete:()=>masks.forEach(mask=>mask.classList.add('is-revealed')),
            scrollTrigger:{trigger:el,start:'top 91%',once:true}
          });
        } else gsap.from(el,{y:35,opacity:0,duration:.9,scrollTrigger:{trigger:el,start:'top 92%',once:true}});
      });
      sectionRules.forEach(section=>gsap.fromTo(section.querySelector('.section-progress-rule'),{scaleX:0},{scaleX:1,duration:1.2,ease:'power3.inOut',scrollTrigger:{trigger:section,start:'top 92%',once:true}}));
      studioChronicle.setup({animated:true});
      auteurGallery.setup({animated:panoramicGallery()});
      gsap.fromTo('.gallery-intro-main',{y:56},{
        y:-56,ease:'none',
        scrollTrigger:{trigger:'.gallery-intro',start:'top bottom',end:'bottom top',scrub:.5}
      });
      if (desktop()) {
        gsap.fromTo('.worlds-image',{y:45},{y:-32,ease:'none',scrollTrigger:{trigger:'.worlds-intro',start:'top bottom',end:'bottom top',scrub:.85}});
        gsap.fromTo('.footer-art h2',{scale:.93,y:30},{scale:1,y:0,ease:'none',scrollTrigger:{trigger:'.footer-art',start:'top bottom',end:'bottom 75%',scrub:1.4}});
      }
      frenchSignature.setup({animated:true});
    });
    headlines.setup({animated:true,enabled:root.classList.contains('ready'),lazy:true});
    ScrollTrigger.refresh();lenis?.resize();updateProgress();
  }
  const studioChronicle=window.createStudioChronicle({
    gsap:hasGSAP?gsap:null,ScrollTrigger:hasGSAP?ScrollTrigger:null,
    isReduced:()=>reduced,isDialogOpen:()=>dialogOpen,isOpening:()=>!openingFinished,
    isNavigating:()=>performance.now()<navigationUntil,scrollTo:scrollToTarget
  });
  const frenchSignature=window.createFrenchSignature({
    gsap:hasGSAP?gsap:null,ScrollTrigger:hasGSAP?ScrollTrigger:null,
    isReduced:()=>reduced,isDialogOpen:()=>dialogOpen,isNavigating:()=>performance.now()<navigationUntil,scrollTo:scrollToTarget
  });

  let previousFocus=null,dialogOpen=false,activeDialog=null;
  let dialogTrigger=null,dialogTransition=null;
  const artifactDialog=$('.artifact-dialog'),sourcesDialog=$('.sources-dialog');
  const modalBackdrop=$('.modal-backdrop');
  const backgroundElements=$$('#main,.site-header,.skip-link');
  const inertStates=new Map();
  const dialogMorphEase='cubic-bezier(.72, 0, .25, 1)';
  function dialogControls(dialog) {
    return $$('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',dialog)
      .filter(element=>!element.closest('[hidden]')&&element.getClientRects().length>0);
  }
  function visibleFrame(element) {
    const rect=element.getBoundingClientRect();
    const left=Math.max(0,rect.left),top=Math.max(0,rect.top);
    const width=Math.min(innerWidth,rect.right)-left,height=Math.min(innerHeight,rect.bottom)-top;
    return width>=2&&height>=2?{left,top,width,height}:null;
  }
  function originFrame(trigger) {
    if(!trigger?.isConnected)return null;
    const control=trigger.querySelector('[data-dialog-origin]')||trigger;
    const frame=visibleFrame(control);
    if(!frame){
      const visible=control===trigger?null:visibleFrame(trigger);
      if(!visible)return null;
      const size=Math.min(44,visible.width,visible.height);
      return {left:visible.left+visible.width-size,top:visible.top+visible.height-size,width:size,height:size};
    }
    return frame;
  }
  function frameOf(element) {
    const {left,top,width,height}=element.getBoundingClientRect();
    return {left,top,width,height,borderRadius:parseFloat(getComputedStyle(element).borderTopLeftRadius)||0};
  }
  function morphTransform(frame,base) {
    return `translate3d(${frame.left-base.left}px, ${frame.top-base.top}px, 0) scale(${frame.width/base.width}, ${frame.height/base.height})`;
  }
  function positionDialogMorph(shell,frame) {
    for(const key of ['left','top','width','height'])shell.style[key]=frame[key]+'px';
    shell.style.right='auto';
    shell.style.borderRadius=frame.borderRadius+'px';
  }
  function createDialogMorph(frame) {
    const shell=document.createElement('div');shell.className='dialog-morph';
    shell.setAttribute('aria-hidden','true');shell.inert=true;
    if(frame)positionDialogMorph(shell,frame);
    document.body.append(shell);return shell;
  }
  function startDialogTransition(dialog,shell,base,phase,restoreFocus) {
    const transition={dialog,shell,base,phase,restoreFocus,viewportWidth:innerWidth,animations:[],timer:0};
    dialogTransition=transition;
    dialog.classList.add('is-morphing');
    return transition;
  }
  function animateDialog(transition,element,frames,options) {
    const animation=element.animate(frames,{...options,fill:'both'});
    transition.animations.push(animation);
    return animation;
  }
  function stopDialogAnimations(transition) {
    clearTimeout(transition.timer);
    transition.animations.forEach(animation=>animation.cancel());
  }
  function watchDialogTransition(transition,animation,complete,timeout) {
    const finish=()=>{if(dialogTransition===transition)complete();};
    animation.finished.then(finish,()=>{});
    transition.timer=setTimeout(finish,timeout);
  }
  function resetDialogTransition() {
    const transition=dialogTransition;if(!transition)return;
    dialogTransition=null;stopDialogAnimations(transition);transition.shell.remove();
    transition.dialog.classList.remove('is-morphing');
  }
  const canMorphDialog=dialog=>!reduced&&typeof dialog.animate==='function';
  function finishDialogClose(dialog,restoreFocus) {
    resetDialogTransition();
    dialog.hidden=true;dialog.setAttribute('aria-hidden','true');
    modalBackdrop.hidden=true;activeDialog=null;dialogOpen=false;dialogTrigger=null;
    root.classList.remove('modal-open');document.body.classList.remove('modal-open');
    dispatchEvent(new Event('lart-dialog-change'));
    inertStates.forEach((wasInert,element)=>{element.inert=wasInert;});inertStates.clear();
    if(!document.body.classList.contains('loading'))lenis?.start();
    auteurGallery.cancelDrag();
    if(restoreFocus&&previousFocus?.isConnected){
      restoringDialogFocus=true;
      try{previousFocus.focus({preventScroll:true});}finally{restoringDialogFocus=false;}
    }
  }
  function openDialog(dialog,trigger=document.activeElement,key) {
    if(activeDialog===dialog)return;
    if(activeDialog)closeDialog(activeDialog,false,true);
    previousFocus=trigger;dialogTrigger=trigger;
    const origin=canMorphDialog(dialog)?originFrame(trigger):null;
    const shell=origin?createDialogMorph():null;
    const destination=shell?frameOf(shell):null;
    if(key)renderArtifact(key);
    auteurGallery.cancelDrag();
    lenis?.stop();
    dialog.hidden=false;dialog.setAttribute('aria-hidden','false');
    modalBackdrop.hidden=false;dialog.scrollTop=0;
    activeDialog=dialog;dialogOpen=true;
    root.classList.add('modal-open');document.body.classList.add('modal-open');
    backgroundElements.forEach(element=>{inertStates.set(element,element.inert);element.inert=true;});
    if(shell){
      const transition=startDialogTransition(dialog,shell,destination,'opening');
      animateDialog(transition,shell,{transform:[morphTransform(origin,destination),'none']},{duration:520,easing:dialogMorphEase});
      animateDialog(transition,modalBackdrop,{opacity:[0,1]},{duration:425,easing:'ease-out'});
      const crossfade={delay:460,duration:185};
      animateDialog(transition,shell,{opacity:[1,0]},crossfade);
      const reveal=animateDialog(transition,dialog,{opacity:[0,1]},crossfade);
      watchDialogTransition(transition,reveal,resetDialogTransition,1000);
    }
    dispatchEvent(new Event('lart-dialog-change'));
    const close=$('.dialog-close',dialog);
    close.focus({preventScroll:true});
    if(document.activeElement!==close)dialog.focus({preventScroll:true});
  }
  function closeDialog(dialog=activeDialog,restoreFocus=true,immediate=false) {
    if(!dialog||dialog!==activeDialog)return;
    if(dialogTransition?.phase==='closing'&&!immediate)return;
    const destination=!immediate&&canMorphDialog(dialog)?originFrame(dialogTrigger):null;
    if(!destination){finishDialogClose(dialog,restoreFocus);return;}
    const existing=dialogTransition,source=existing?.base||frameOf(dialog);
    const shell=existing?.shell||createDialogMorph(source);
    const transform=existing?getComputedStyle(shell).transform:'none';
    const shellOpacity=existing?Number(getComputedStyle(shell).opacity):0;
    const panelOpacity=Number(getComputedStyle(dialog).opacity);
    const backdropOpacity=Number(getComputedStyle(modalBackdrop).opacity);
    if(existing)stopDialogAnimations(existing);
    const transition=startDialogTransition(dialog,shell,source,'closing',restoreFocus);
    const duration=510;
    const shrink=animateDialog(transition,shell,{transform:[transform,morphTransform(destination,source)]},{duration,easing:dialogMorphEase});
    animateDialog(transition,shell,[
      {opacity:shellOpacity},{opacity:1,offset:.22},{opacity:1,offset:.76},{opacity:0}
    ],{duration});
    animateDialog(transition,dialog,{opacity:[panelOpacity,0]},{duration:115});
    animateDialog(transition,modalBackdrop,{opacity:[backdropOpacity,0]},{duration:465,easing:'ease-in-out'});
    watchDialogTransition(transition,shrink,()=>finishDialogClose(dialog,restoreFocus),900);
  }
  function settleDialogTransition() {
    if(!dialogTransition)return;
    if(dialogTransition.phase==='closing')finishDialogClose(dialogTransition.dialog,dialogTransition.restoreFocus);
    else resetDialogTransition();
  }
  function resizeDialogTransition() {
    const transition=dialogTransition;
    if(!transition)return;
    if(innerWidth!==transition.viewportWidth){settleDialogTransition();return;}
    if(transition.phase==='opening'){
      const base=frameOf(transition.dialog);
      if(base.left===transition.base.left&&base.top===transition.base.top&&base.width===transition.base.width&&base.height===transition.base.height)return;
      frames.write(()=>{
        if(dialogTransition!==transition)return;
        transition.base=base;positionDialogMorph(transition.shell,base);
      });
    }
  }
  const queueDialogResize=()=>{if(dialogTransition)frames.read(resizeDialogTransition);};
  addEventListener('resize',queueDialogResize,{passive:true});
  window.visualViewport?.addEventListener('resize',queueDialogResize,{passive:true});
  addEventListener('pagehide',settleDialogTransition);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)settleDialogTransition();});
  addEventListener('lart-motion-change',()=>{if(reduced)settleDialogTransition();});
  modalBackdrop.addEventListener('click',()=>closeDialog());
  document.addEventListener('keydown',event=>{
    if(!activeDialog)return;
    if(event.key==='Escape'){event.preventDefault();closeDialog();return;}
    if(event.key!=='Tab')return;
    const controls=dialogControls(activeDialog),first=controls[0],last=controls.at(-1);
    if(!first){event.preventDefault();activeDialog.focus({preventScroll:true});return;}
    if(event.shiftKey&&(document.activeElement===first||document.activeElement===activeDialog)){
      event.preventDefault();last.focus({preventScroll:true});
    }else if(!event.shiftKey&&(document.activeElement===last||!activeDialog.contains(document.activeElement))){
      event.preventDefault();first.focus({preventScroll:true});
    }
  },true);
  document.addEventListener('focusin',event=>{
    if(activeDialog&&!activeDialog.contains(event.target)){
      (dialogControls(activeDialog)[0]||activeDialog).focus({preventScroll:true});
    }
  });
  [artifactDialog,sourcesDialog].forEach(dialog=>{
    dialog.addEventListener('wheel',event=>event.stopPropagation(),{passive:true});
    dialog.addEventListener('touchmove',event=>event.stopPropagation(),{passive:true});
  });
  $$('.dialog-close').forEach(button=>button.addEventListener('click',()=>closeDialog(button.closest('[role="dialog"]'))));
  function renderArtifact(key) {
    const a={...artifacts[key],...window.lartHistory?.i18n?.[root.dataset.lang]?.archives?.[key]};
    $('.dialog-catalog').textContent=tr('THE COLLECTION / ')+key.replaceAll('-',' ').toUpperCase();
    $('.dialog-image').hidden=!a.image;
    if(a.image){
      const image=$('.dialog-image img'),src='assets/'+a.image;
      if(image.getAttribute('src')!==src)image.src=src;
      image.alt=a.title+tr(' — exhibition image');
    }
    $('.dialog-year').textContent=a.year;headlines.setContent($('#artifact-title'),a.title,{animate:false,textOnly:true});$('.dialog-deck').textContent=a.deck;$('.dialog-copy').textContent=a.copy;
    const details=$('.dialog-details');details.replaceChildren();
    for(const [label,value] of [['CREATOR / TEAM',a.creator],['STUDIO / ORIGIN',a.studio]]){const cell=document.createElement('div'),small=document.createElement('span'),strong=document.createElement('strong');small.textContent=tr(label);strong.textContent=tr(value);cell.append(small,strong);details.append(cell);}
    $('.dialog-source').href=a.url;$('.dialog-credit').textContent=a.credit;
  }
  $$('[data-inspect]').forEach(button=>button.addEventListener('click',()=>{
    const key=button.dataset.inspect;if(!artifacts[key])return;
    openDialog(artifactDialog,button,key);
  }));
  $('#sources-button').addEventListener('click',event=>openDialog(sourcesDialog,event.currentTarget));
  let imageCredits, creditsUnavailable=false;
  function renderCredits() {
    const list=$('#image-credit-list');
    if(creditsUnavailable){
      list.textContent=tr('Individual image credits and source links appear in each artifact’s exhibition notes.');
      return;
    }
    if(!imageCredits)return;
    list.replaceChildren(...imageCredits.map(credit=>{
      const li=document.createElement('li'),a=document.createElement('a');
      a.href=credit.url;a.textContent=`${credit.title||credit.slug.replaceAll('-',' ')} — ${tr(credit.credit)} ↗`;
      a.target='_blank';a.rel='noopener noreferrer';li.append(a);return li;
    }));
  }
  fetch('assets/image-credits.json').then(r=>{if(!r.ok)throw Error('Image credits');return r.json();})
    .then(credits=>{imageCredits=credits;renderCredits();})
    .catch(()=>{creditsUnavailable=true;renderCredits();});
  addEventListener('lart-lang-change',()=>{
    if(activeDialog===artifactDialog&&dialogTrigger?.dataset.inspect)renderArtifact(dialogTrigger.dataset.inspect);
    renderCredits();
  });

  let audioContext=null,audioGain=null;
  function createAudio() {
    audioContext=window.LartSound?.getContext();if(!audioContext)return false;
    audioGain=audioContext.createGain();audioGain.gain.value=0;
    const filter=audioContext.createBiquadFilter();filter.type='lowpass';filter.frequency.value=1100;filter.Q.value=.3;filter.connect(audioGain);audioGain.connect(window.LartSound.output);
    [130.81,196,261.63,329.63].forEach((hz,i)=>{
      const osc=audioContext.createOscillator(),gain=audioContext.createGain(),lfo=audioContext.createOscillator(),depth=audioContext.createGain();osc.type='sine';osc.frequency.value=hz;osc.detune.value=(i-1.5)*3;gain.gain.value=.12;osc.connect(gain);gain.connect(filter);lfo.frequency.value=.03+i*.013;depth.gain.value=.025;lfo.connect(depth);depth.connect(gain.gain);osc.start();lfo.start();
    });return true;
  }
  window.addEventListener('lart-sound-change',event=>{
    if(event.detail.muted)return;
    try {
      if(!audioContext&&!createAudio())throw Error('Audio unavailable');
      audioGain.gain.cancelScheduledValues(audioContext.currentTime);audioGain.gain.setTargetAtTime(.625,audioContext.currentTime,.65);
    } catch {void window.LartSound?.setMuted(true);}
  });

  window.createMuseumCursor?.({isReduced:()=>reduced,pointerQuery:matchMedia('(hover:hover) and (pointer:fine)'),
    motionQuery:reducedPreference,isDialogOpen:()=>dialogOpen,artifacts});
  window.createFooterTrail($('.trail-grid'));

  function initAmbientFallback() {
    const surface=$('.ambient-fallback'),position={x:0,y:0};
    const clock=globalThis.createFrameClock();
    let frame=0,lastTransform='';
    const draw=time=>{
      frame=0;
      if(document.hidden||reduced||dialogOpen||!galleryActive())return;
      const dt=clock.step(time);
      const x=(pointer.nx-.5)*45,y=(.5-pointer.ny)*35;
      position.x=damp(position.x,x,response.drift,dt);
      position.y=damp(position.y,y,response.drift,dt);
      const transform=`translate3d(${position.x.toFixed(2)}px,${position.y.toFixed(2)}px,0)`;
      if(transform!==lastTransform){surface.style.transform=transform;lastTransform=transform;}
      if(Math.abs(position.x-x)+Math.abs(position.y-y)>.02)queue();else clock.reset();
    };
    function queue(){if(!frame&&!document.hidden&&!reduced&&!dialogOpen&&galleryActive())frame=frames.requestAnimationFrame(draw);}
    function stop(){frames.cancelAnimationFrame(frame);frame=0;clock.reset();}
    const sync=()=>{stop();queue();};
    const listeners=[[document,'visibilitychange',sync],[window,'pagehide',stop],[window,'pageshow',sync],
      [window,'lart-motion-change',sync],[window,'lart-dialog-change',sync],[window,'lart-arcade-change',sync],[window,'lart-menu-change',sync],[window,'pointermove',queue]];
    listeners.forEach(([target,event,listener])=>target.addEventListener(event,listener,{passive:true}));
    queue();
    return ()=>{stop();listeners.forEach(([target,event,listener])=>target.removeEventListener(event,listener));};
  }

  function initWebGL() {
    if(!window.THREE){initAmbientFallback();return;}
    const canvas=$('#ambient-canvas');
    const renderer=window.createMuseumRenderer({THREE,canvas,alpha:true,depth:false});
    if(!renderer){canvas.hidden=true;initAmbientFallback();return;}
    const budget=window.createRenderBudget({maximum:750000,minimum:340000,onChange:resizeBuffer});
    let bufferWidth=0,bufferHeight=0,bufferRatio=0,resizeTimer=0;
    function resizeBuffer(){
      if(resizeTimer||contextLost||document.hidden||dialogOpen||!galleryActive())return;
      const width=innerWidth,height=innerHeight;
      const ratio=Math.min(devicePixelRatio||1,1.25,Math.sqrt(budget.pixels/(width*height)));
      if(width===bufferWidth&&height===bufferHeight&&ratio===bufferRatio)return;
      renderer.setDrawingBufferSize(width,height,ratio);
      bufferWidth=width;bufferHeight=height;bufferRatio=ratio;
      return true;
    }
    renderer.outputColorSpace=THREE.LinearSRGBColorSpace;
    renderer.autoClear=false;
    const motion={x:.5,y:.5,vx:0,vy:0},wake={x:.5,y:.5,vx:0,vy:0};
    const uniforms={
      uTime:{value:0},uCrestGain:{value:.8},uMouse:{value:new THREE.Vector2(.5,.5)},uWake:{value:new THREE.Vector2(.5,.5)},
      uFlow:{value:new THREE.Vector2()},uVelocity:{value:0},uPresence:{value:0},uScroll:{value:scrollY/innerHeight},
      uInk:{value:new THREE.Vector3()},uAccent:{value:new THREE.Vector3()},
      uResolution:{value:new THREE.Vector2(innerWidth,innerHeight)},uHasRipples:{value:false},
      uRipples:{value:ripples.map(()=>new THREE.Vector4())}
    };
    const material=new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,extensions:{derivatives:true},vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      uniform float uCrestGain;
      uniform vec2 uMouse,uWake,uFlow;
      uniform float uVelocity,uPresence;
      uniform float uScroll;
      uniform vec2 uResolution;
      uniform vec4 uRipples[4];
      uniform bool uHasRipples;
      uniform vec3 uInk,uAccent;
      void main(){
        float aspect=uResolution.x/uResolution.y;
        vec2 uv=vUv;vec2 p=uv*vec2(aspect,1.);
        float influence=0.,wave=0.;
        if(uPresence>0.){
          vec2 delta=p-uMouse*vec2(aspect,1.);
          influence=exp(-dot(delta,delta)*5.)*uPresence;
          vec2 wakeDelta=p-uWake*vec2(aspect,1.);
          float wakeInfluence=exp(-dot(wakeDelta,wakeDelta)*4.)*uPresence;
          p+=delta*influence*(.21+uVelocity*.10);
          p-=uFlow*vec2(aspect,1.)*influence*.028;
          p+=wakeDelta*wakeInfluence*uVelocity*.08;
          wave=sin(length(delta)*16.-uTime*.9)*influence*(.006+uVelocity*.012);
        }
        p+=.13*vec2(sin(p.y*1.7+uTime*.15),cos(p.x*1.5-uTime*.12));
        p.y+=uScroll*.045;
        if(uHasRipples)for(int i=0;i<4;i++){
          vec4 ripple=uRipples[i];
          if(ripple.w>0.){
            float front=length((uv-ripple.xy)*vec2(aspect,1.))-ripple.z;
            wave+=sin(front*30.)*exp(-front*front*85.)*ripple.w;
          }
        }
        float field=sin(p.x*1.65+p.y*1.4+uTime*.12)*.43
          +cos(p.y*2.4-p.x*.8-uTime*.09)*.31
          +sin(p.x*3.1+p.y*.9+uTime*.07)*.14+wave;
        // Denser elevation bands continuously arrive as the field drifts through them.
        float level=field*14.5-uTime*.32;
        float edge=max(fwidth(level),.0005);
        // A travelling crest widens the contours and brings up the burgundy ink.
        float chromaticWave=.5+.5*sin(p.x*4.1+p.y*2.7+field*2.4-uTime*1.35);
        float pulse=chromaticWave*chromaticWave*chromaticWave;
        pulse*=pulse*uCrestGain;
        // The crest widens the stroke; antialiasing stays one pixel soft.
        float halfWidth=edge*(.9+pulse*1.6);
        float contours=1.-smoothstep(halfWidth-edge*.55,halfWidth+edge*.55,abs(fract(level+.5)-.5));
        float crest=smoothstep(.12,.78,pulse);
        vec3 ink=mix(uInk,uAccent,crest);
        float alpha=contours*(mix(.08,.44,crest)+influence*.025);
        gl_FragColor=vec4(ink*alpha,alpha);
      }`});
    const scene=new THREE.Scene(),plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material),camera=new THREE.Camera();
    plane.frustumCulled=false;scene.add(plane);
    function smoothstep(start,end,value){const t=clamp((value-start)/(end-start),0,1);return t*t*(3-2*t);}
    const clock=globalThis.createFrameClock();
    let previousFrame=-1;
    let frame=0,contextLost=false,pointerEstablished=false,stopFallback=null;
    resizeBuffer();
    let contourPainted=false;
    window.lartPalette?.subscribe(palette=>{
      const accent=getComputedStyle(root).getPropertyValue('--contour-accent').trim();
      uniforms.uInk.value.setFromColor(new THREE.Color(palette.foreground).convertLinearToSRGB());
      uniforms.uAccent.value.setFromColor(new THREE.Color(accent).convertLinearToSRGB());
      if(contourPainted&&!contextLost&&!frame&&!document.hidden&&!dialogOpen&&galleryActive())renderer.render(scene,camera);
    });
    const render=time=>{
      frame=0;
      if(!artworkRevealed||document.hidden||reduced||contextLost||dialogOpen||!galleryActive())return;
      if(previousFrame>=0)budget.sample(time-previousFrame);previousFrame=time;
      const dt=clock.step(time);
      ambientElapsed+=dt;uniforms.uTime.value=ambientElapsed;
      uniforms.uCrestGain.value=.8+.2*Math.sin(ambientElapsed*.55);
      if(pointer.moved&&!pointerEstablished){motion.x=wake.x=pointer.nx;motion.y=wake.y=pointer.ny;pointerEstablished=true;}
      springAxis(motion,'x','vx',pointer.nx,14,dt);springAxis(motion,'y','vy',pointer.ny,14,dt);
      springAxis(wake,'x','vx',motion.x,6,dt);springAxis(wake,'y','vy',motion.y,6,dt);
      uniforms.uMouse.value.set(motion.x,motion.y);uniforms.uWake.value.set(wake.x,wake.y);
      const speed=Math.hypot(motion.vx,motion.vy),limit=1/Math.max(1,speed/1.4);
      uniforms.uFlow.value.set(motion.vx*limit,motion.vy*limit);
      uniforms.uVelocity.value=damp(uniforms.uVelocity.value,Math.min(speed*.65,1),4,dt);
      const presence=damp(uniforms.uPresence.value,pointer.active?1:0,3.5,dt);
      uniforms.uPresence.value=!pointer.active&&presence<.0001?0:presence;
      uniforms.uScroll.value=damp(uniforms.uScroll.value,scrollY/innerHeight,4,dt);
      uniforms.uHasRipples.value=ambientElapsed-ripples[(rippleIndex+ripples.length-1)%ripples.length].time<5;
      if(uniforms.uHasRipples.value)for(let i=0;i<ripples.length;i++){
        const ripple=ripples[i],age=ambientElapsed-ripple.time;
        const strength=age>=0&&age<5?Math.exp(-age*.8)*smoothstep(0,.28,age)*(1-smoothstep(3,5,age))*.035:0;
        uniforms.uRipples.value[i].set(ripple.x,ripple.y,age*.22,strength);
      }
      renderer.render(scene,camera);frame=frames.requestAnimationFrame(render);
    };
    const syncAmbient=()=>{
      frames.cancelAnimationFrame(frame);frame=0;clock.reset();previousFrame=-1;budget.reset();
      if(document.hidden||contextLost||dialogOpen||!galleryActive())return;
      resizeBuffer();
      if(reduced)renderer.render(scene,camera);
      else if(artworkRevealed)frame=frames.requestAnimationFrame(render);
    };
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;syncAmbient();canvas.style.opacity='0';root.classList.remove('webgl-active');stopFallback=initAmbientFallback();});
    canvas.addEventListener('webglcontextrestored',()=>{contextLost=false;bufferWidth=0;stopFallback?.();stopFallback=null;canvas.style.opacity='';root.classList.add('webgl-active');syncAmbient();});
    document.addEventListener('visibilitychange',syncAmbient);
    addEventListener('lart-motion-change',syncAmbient);
    addEventListener('lart-dialog-change',syncAmbient);
    addEventListener('lart-arcade-change',syncAmbient);
    addEventListener('lart-menu-change',syncAmbient);
    addEventListener('pagehide',()=>{frames.cancelAnimationFrame(frame);frame=0;clock.reset();clearTimeout(resizeTimer);resizeTimer=0;});
    addEventListener('pageshow',syncAmbient);
    renderer.render(scene,camera);contourPainted=true;root.classList.add('webgl-active');
    if(artworkRevealed&&!reduced)syncAmbient();
    function applyViewportBuffer(){
      if(reduced)syncAmbient();
      else if(resizeBuffer()&&!artworkRevealed)renderer.render(scene,camera);
    }
    function resizeAmbient(){
      const viewport=uniforms.uResolution.value;
      const width=innerWidth,height=innerHeight;
      if(resizeTimer&&width===viewport.x&&height===viewport.y)return;
      const chromeMoving=!finePointer.matches&&width===viewport.x&&height!==viewport.y&&!reduced;
      viewport.set(width,height);
      clearTimeout(resizeTimer);
      resizeTimer=0;
      if(chromeMoving){
        resizeTimer=setTimeout(()=>{resizeTimer=0;frames.write(applyViewportBuffer);},150);
      }else applyViewportBuffer();
    }
    addEventListener('resize',()=>frames.write(resizeAmbient),{passive:true});
    return syncAmbient;
  }
  function afterOpening(task,delay) {
    function run(){
      if(document.hidden)document.addEventListener('visibilitychange',run,{once:true});
      else task();
    }
    setTimeout(()=>{
      if(window.requestIdleCallback)window.requestIdleCallback(run,{timeout:450});
      else run();
    },delay);
  }
  window.createImagePlanes({THREE:window.THREE,isReduced:()=>reduced,isDesktop:desktop,pointerQuery:finePointer,isDialogOpen:()=>dialogOpen||!galleryActive()});
  const compass=$('.compass'),scrollClock=globalThis.createFrameClock();
  let scrollFrame=0,angle=0,compassVisible=false;
  new IntersectionObserver(([entry])=>{compassVisible=entry.isIntersecting;}).observe(compass);
  const heroArcade=$('.hero-arcade');
  new IntersectionObserver(([entry])=>{
    heroArcade.classList.toggle('is-offscreen',!entry.isIntersecting);
  }).observe(heroArcade);
  function animateScroll(time){
    scrollFrame=0;
    if(reduced||document.hidden||dialogOpen||!galleryActive()){stopScrollMotion();return;}
    const dt=scrollClock.step(time),decay=Math.exp(-2.5*dt),follow=Math.exp(-response.scroll*dt);
    velocitySmoothed=velocitySmoothed*follow+scrollVelocity*response.scroll/(response.scroll-2.5)*(decay-follow);
    scrollVelocity*=decay;
    scrollKinetics.update(velocitySmoothed);
    if(compassVisible&&Math.abs(velocitySmoothed)>.1){angle=(angle+clamp(velocitySmoothed*.042,-90,90)*dt)%360;compass.style.transform=`rotate(${angle.toFixed(2)}deg)`;}
    if(Math.abs(velocitySmoothed)+Math.abs(scrollVelocity)>1)scrollFrame=frames.requestAnimationFrame(animateScroll);else stopScrollMotion();
  }
  function queueScrollMotion(){
    if(!scrollFrame&&!reduced&&!document.hidden&&!dialogOpen&&galleryActive()){
      scrollClock.reset(performance.now());scrollFrame=frames.requestAnimationFrame(animateScroll);
    }
  }
  function stopScrollMotion(){
    frames.cancelAnimationFrame(scrollFrame);scrollFrame=0;scrollClock.reset();
    velocitySmoothed=scrollVelocity=0;scrollKinetics.reset();
  }
  document.addEventListener('visibilitychange',stopScrollMotion);
  for(const event of ['lart-motion-change','lart-dialog-change','lart-arcade-change','lart-menu-change','pagehide'])addEventListener(event,stopScrollMotion);

  function settleHeroTitle() {
    heroTitleTimeline?.kill();heroTitleTimeline=null;
    if(hasGSAP){gsap.set('.hero-line-text',{clearProps:'transform,opacity,visibility'});gsap.set('.hero-line-wipe',{clearProps:'transform,visibility'});}
    root.classList.remove('hero-title-entering');
  }
  function settleHeroEntrance() {
    heroEntranceTimeline?.kill();heroEntranceTimeline=null;
    settleHeroTitle();
    if(hasGSAP){
      gsap.set('.hero-artifact',{clearProps:'opacity,visibility'});
      gsap.set('.site-header,.hero-intro,.hero-kicker,.hero-side-note,.hero-bottom',{clearProps:'transform,opacity,visibility'});
    }
    root.classList.remove('entrance-pending');
    queueExhibitionStartup();
  }
  function animateHeroTitle(paused=false) {
    settleHeroTitle();
    if(!hasGSAP||reduced)return;
    const lines=$$('.hero-line');
    root.classList.add('hero-title-entering');
    gsap.set('.hero-line-text',{autoAlpha:0});
    headlines.prepareWipes('.hero-line-wipe');
    heroTitleTimeline=gsap.timeline({paused,onComplete:settleHeroTitle});
    lines.forEach((line,index)=>{
      const block=$('.hero-line-wipe',line),text=$('.hero-line-text',line);
      headlines.addWipe(heroTitleTimeline,block,text,.28+index*.16);
    });
  }
  function prepareHeroEntrance() {
    animateHeroTitle(true);
    gsap.set('.hero-artifact',{autoAlpha:0});
    gsap.set('.hero-intro,.hero-kicker,.hero-side-note,.hero-bottom',{y:20,autoAlpha:0});
    gsap.set('.site-header',{y:-12,autoAlpha:0});
    heroEntranceTimeline=gsap.timeline({paused:true,onComplete:settleHeroEntrance})
      .to('.site-header',{y:0,autoAlpha:1,duration:.85,ease:ease.quintOut},.12)
      .to('.hero-artifact',{autoAlpha:1,duration:1.6,ease:'power4.inOut'},.12)
      .to('.hero-intro,.hero-kicker,.hero-side-note,.hero-bottom',{y:0,autoAlpha:1,duration:.92,stagger:.08,ease:ease.expoOut},.35);
    root.classList.remove('entrance-pending');
  }
  const afterPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  function warmArtwork() {
    artworkWarmup ??= (async()=>{
      await afterPaint();
      const ascii=new Promise(resolve=>{
        if(!window.createHeroAscii){resolve();return;}
        heroArtwork=window.createHeroAscii({isReduced:()=>reduced,isOpening:()=>!artworkRevealed,
          isDialogOpen:()=>dialogOpen||root.classList.contains('is-exhibition-menu-open'),onFirstPaint:resolve});
      }).catch(()=>{});
      await afterPaint();
      try{syncOpeningContours=initWebGL();}catch{initAmbientFallback();}
      await ascii;
    })().catch(()=>{});
    return artworkWarmup;
  }
  async function holdForArtwork() {
    const prepared=warmArtwork().then(()=>{
      if(!openingFinished&&!motionMounted)setupMotion();
    });
    await Promise.all([wait(2000),Promise.race([prepared,wait(3800)])]);
    await afterPaint();
    return !openingFinished;
  }
  function revealArtwork() {
    if(artworkRevealed)return;
    artworkRevealed=true;
    heroArtwork?.sync?.();syncOpeningContours?.();
  }
  function queueExhibitionStartup() {
    if(!openingFinished||startupQueued)return;
    startupQueued=true;
    afterOpening(()=>{
      if(!motionMounted)setupMotion();
      if(location.hash){const destination=targetFromHash(location.hash);if(destination)scrollToTarget(destination,{immediate:true});}
      updateProgress();
    },55);
    if(!artworkWarmup)afterOpening(warmArtwork,180);
  }
  function finishOpening() {
    if(openingFinished)return;openingFinished=true;
    $('.preloader')?.remove();
    root.classList.add('ready');document.body.classList.remove('loading');
    lenis?.start();headlines.start();revealArtwork();
    dispatchEvent(new Event('lart-entrance-complete'));
    if(!heroEntranceTimeline||location.hash)queueExhibitionStartup();
  }
  function forceEntranceVisible() {
    launchTimeline?.kill();launchTimeline=null;
    settleHeroEntrance();finishOpening();
  }
  window.lartRevealEntrance=forceEntranceVisible;
  addEventListener('lart-motion-change',()=>{
    if(reduced&&!openingFinished)forceEntranceVisible();
  });
  async function playEntrance(loader) {
    if(!await holdForArtwork())return;
    if(openingOnPhone){
      document.body.classList.remove('loading');
      dispatchEvent(new Event('lart-entrance-reveal'));
      await afterPaint();
      if(openingFinished)return;
    }
    loader.classList.add('is-releasing');
    revealArtwork();
    launchTimeline=gsap.timeline({onComplete:()=>{launchTimeline=null;finishOpening();}})
      .call(()=>{heroTitleTimeline?.play(0);heroEntranceTimeline?.play(0);},null,.18)
      .set(loader,{visibility:'hidden'},.96);
  }
  function launch() {
    if(document.fonts.status!=='loaded')document.fonts.ready.then(()=>{
      if(motionMounted)refreshFontLayout();
    });
    const loader=$('.preloader');
    if(reduced||!loader||!hasGSAP){forceEntranceVisible();return;}
    prepareHeroEntrance();
    const count={value:0},countLabel=$('.loader-count'),yearLabel=$('.loader-year'),logLabel=$('.loader-log');
    const years=['1983','1991','1998','2012','PRESENT'];
    const logs=['INDEXING // THE FIRST PIXELS','LOADING // ANOTHER_WORLD_POLYGON_DATA','MAPPING // THE AUTEUR GENERATION','TRACING // WORLDS_WITHOUT_LIMITS','ARCHIVE READY'];
    let lastLoadingCount=-1,lastLoadingIndex=-1,nextCountUpdate=0;
    launchTimeline=gsap.to(count,{value:100,duration:2.1,ease:'power2.inOut',onComplete:()=>{
      launchTimeline=null;playEntrance(loader).catch(forceEntranceVisible);
    },onUpdate:()=>{
        const now=performance.now();
        if(now<nextCountUpdate&&count.value<100)return;
        nextCountUpdate=now+1000/30;
        const n=Math.round(count.value),index=Math.min(4,Math.floor(n/22));
        if(n!==lastLoadingCount){countLabel.textContent=String(n).padStart(3,'0')+'%';lastLoadingCount=n;}
        if(index!==lastLoadingIndex){yearLabel.textContent=tr(years[index]);logLabel.textContent=tr(logs[index]);lastLoadingIndex=index;}
    }});
  }
  try{launch();}catch{forceEntranceVisible();}
  function refreshFontLayout() {
    if(!hasGSAP)return;
    const anchor=dialogOpen?previousFocus:document.elementFromPoint(innerWidth*.5,innerHeight*.5)?.closest('section[id],footer[id]');
    rebuildMotionKeepingPlace(anchor);
  }
  function capturePlace(anchor) {
    const top=anchor?.isConnected?anchor.getBoundingClientRect().top:null;
    return ()=>{
      if(top===null||!anchor.isConnected)return;
      scrollToTarget(scrollY+anchor.getBoundingClientRect().top-top,{immediate:true,force:true});
      if(hasGSAP)ScrollTrigger.update();
      updateProgress();
    };
  }
  function rebuildMotionKeepingPlace(anchor) {
    const restore=capturePlace(anchor);
    applyMotionPreference();
    if(motionMounted){setupMotion();restore();}
  }
  window.lartLanguageLayout=()=>{
    if(!motionMounted)return;
    const anchor=document.elementFromPoint(innerWidth*.5,innerHeight*.5)?.closest('section[id],footer[id]');
    const restore=capturePlace(anchor);
    releaseEditorialLayout();
    return ()=>{setupMotion();restore();};
  };
  reducedPreference.addEventListener('change',e=>{
    const anchor=dialogOpen?previousFocus:document.elementFromPoint(innerWidth*.5,innerHeight*.5)?.closest('section[id],footer[id]');
    reduced=e.matches;rebuildMotionKeepingPlace(anchor);
  });
  let resizeTimer,lastWidth=innerWidth,lastHeight=innerHeight,lastShortTouch=shortTouch.matches;
  function queueMotionResize(){
    if(!motionMounted)return;
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(()=>{
      const touchLayout=shortTouch.matches;
      const crossedBreakpoint=desktop()!==(lastWidth>760);
      const crossedGalleryHeight=desktop()&&(innerHeight>=650)!==(lastHeight>=650);
      if(!crossedBreakpoint&&!crossedGalleryHeight&&touchLayout===lastShortTouch&&Math.abs(innerWidth-lastWidth)<3&&(innerWidth<=760||Math.abs(innerHeight-lastHeight)<40))return;
      lastWidth=innerWidth;lastHeight=innerHeight;lastShortTouch=touchLayout;
      resizing=true;setupMotion();resizing=false;
    },250);
  }
  addEventListener('resize',queueMotionResize,{passive:true});
  shortTouch.addEventListener('change',queueMotionResize);
  finePointer.addEventListener('change',()=>{if(motionMounted)initSmoothScroll();});
})();
