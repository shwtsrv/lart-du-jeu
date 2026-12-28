(() => {
  'use strict';
  const PHYSICS_CONFIG = {
    timing: { step: 1/120, maxDelta: .05 },
    runner: { startX:180, startY:410, pace:205, scorePace:.055, maxScorePace:55, maxSpeed:410,
      groundAcceleration:1600, airAcceleration:940, glideAcceleration:1280, slopeGravity:1.35, lipTime:.38, lipBoost:68,
      lipStart:.70, momentumDrag:.12, momentumThreshold:25 },
    jump: { speed:510, gravity:1060, holdGravity:.88, releaseCut:.5, fallGravity:1.72, apexSpeed:76, apexGravity:.6,
      coyote:.11, buffer:.12, glideCap:96, glideGravity:300, glideBrake:24, regrabRise:72 },
    dive: { startSpeed:510, gravity:2580, maxSpeed:1050, smashRadius:38, cameraKick:122 },
    collision: { halfWidth:10, bodyHeight:39, feetInset:2, landingMargin:4, vault:15, stepTolerance:1.6,
      wallTime:.39, wallSlide:104, kickX:158, kickY:555, kickLock:.095, kickPose:.36, separation:.02, fallY:630 },
    spring: { bounce:615, slamBounce:840, stiffness:430, damping:18, canopyKick:195, slamCanopyKick:355 },
    swing: { minLength:50, maxLength:146, attachAngle:1.35, releaseAngle:1.20, maxTime:1.18,
      gravity:870, drive:6.1, damping:.36, maxOmega:4.4, fistHeight:22, launchBoost:54, launchLift:38, cooldown:.36 },
    wind: { lift:515, glideLift:940, pace:35, glidePace:63, maxRise:285 },
    lum: { radius:84, hitRadius:10, artifactRadius:16, stiffness:94, damping:13, homeStiffness:32, bob:3, frequency:3.1 },
    flow: { speed:52, lum:.072, landing:.09, slope:.18, swing:.24, wind:.11, bounce:.18, break:.14,
      decay:.078, wallDecay:5.6 },
    course: { initialEnd:820, reserve:620, trim:310, gapMin:108, gapSpread:44, wideGapMin:182, wideGapSpread:34,
      roofMin:448, roofSpread:100, slopeDrop:56, slopeStart:.18, slopeEnd:.84, crumbleWidth:54, crumbleTime:.28,
      crumbleGravity:880, potPoints:25, obstacleInset:143, ringHeight:140, windHeight:225, roofLevels:[390,376,346,408,391,423] },
    rig: { limbStiffness:295, limbDamping:22, shapeStiffness:330, shapeDamping:21, takeoffStretch:4.1,
      landSquash:5.8, slamSquash:9.6, scarfNodes:7, scarfSegment:10, scarfDamping:.94, scarfGravity:155,
      scarfWind:-450, scarfFlutter:690, scarfPasses:5, scarfReset:100 },
    camera: { follow:6.8, vertical:5.1, zoomRate:4.2, lookAhead:62, heightTrack:.58, riseLimit:235, dropLimit:72,
      minZoom:.86, speedZoom:.00048, heightZoom:.00042, shakeStiffness:420, shakeDamping:19, landingKick:33 },
    effects: { pool:128, debrisGravity:720, debrisRestitution:.46, dustGravity:85, trailInterval:.074,
      flowTrailInterval:.029, reducedTrail:.20, debrisLife:1.05 }
  };
  const C = PHYSICS_CONFIG;
  const width = 960, height = 540, step = C.timing.step;
  const eras = [
    { year:'1995', name:'L’envol de l’imaginaire' },
    { year:'2007', name:'L’appel des toits' },
    { year:'Aujourd’hui', name:'L’élan indépendant' }
  ];
  const clamp = (value, low, high) => Math.max(low,Math.min(high,value));
  const approach = (value, target, limit) => value + clamp(target-value,-limit,limit);
  const damp = (value, target, rate, dt) => value + (target-value)*-Math.expm1(-rate*dt);
  function eraAt(score) { return score >= 650 ? 2 : score >= 200 ? 1 : 0; }
  function paletteStage(score) {
    if (score < 200) return {from:0,to:0,blend:0};
    if (score < 350) return {from:0,to:1,blend:(score-200)/150};
    if (score < 650) return {from:1,to:1,blend:0};
    return {from:1,to:2,blend:Math.min(1,(score-650)/150)};
  }
  function overlaps(a,b) { return a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y; }
  function circleHitsRect(x,y,radius,rect) {
    const dx=x-clamp(x,rect.x,rect.x+rect.w), dy=y-clamp(y,rect.y,rect.y+rect.h);
    return dx*dx+dy*dy<radius*radius;
  }
  function hazardX(hazard,time) { return hazard.x+(hazard.kind==='patrol' ? Math.sin(time*1.8+(hazard.phase||0))*36 : 0); }
  function roofHeight(roof,x) {
    return roof.y+(roof.drop||0)*clamp(((x-roof.x)/roof.w-C.course.slopeStart)/(C.course.slopeEnd-C.course.slopeStart),0,1);
  }
  function roofGrade(roof,x) {
    const u=(x-roof.x)/roof.w;
    return roof.drop && u>=C.course.slopeStart && u<=C.course.slopeEnd ? roof.drop/(roof.w*(C.course.slopeEnd-C.course.slopeStart)) : 0;
  }

  function createWorld({onEvent=()=>{},seed=1995,reducedMotion=false}={}) {
    const p = {w:24,h:42,limbs:[],scarf:[],swing:null};
    const particles = Array.from({length:C.effects.pool},()=>({life:0}));
    const state = {player:p,platforms:[],hazards:[],collectibles:[],hooks:[],winds:[],particles,reducedMotion};
    const course = window.FrenchTouchRunner.createCourse(state,seed);
    const motion = window.FrenchTouchRunner.createMotion(state);
    const contact = {roof:null,time:1,side:0,y:0};
    const groundContact = {roof:null,time:1};
    let carry=0, held=false, previousHeld=false, previousDive=false, pendingJump=false, pendingRelease=false, pendingDive=false;
    let particleIndex=0, effectSeed=17, trailClock=0, slammed=false;
    const random = () => {effectSeed=(effectSeed*16807)%2147483647;return effectSeed/2147483647;};
    const emit = (name,item=null) => onEvent(name,state,item);

    function particle(x,y,vx,vy,life,kind,size=2,spin=0) {
      const mote=particles[particleIndex]; particleIndex=(particleIndex+1)%particles.length;
      Object.assign(mote,{x,y,vx,vy,life,maxLife:life,kind,size,spin,angle:0});
    }
    function burst(x,y,kind,count=12) {
      if (state.reducedMotion) count=Math.ceil(count/3);
      for(let i=0;i<count;i++) {
        const angle=random()*Math.PI*2, speed=25+random()*(kind==='slam' ? 180 : 110);
        particle(x,y,Math.cos(angle)*speed,Math.sin(angle)*speed-28,.26+random()*.35,kind);
      }
    }
    function gainFlow(amount) { state.flow=clamp(state.flow+amount,0,1); }
    function award(amount,kind,item) {
      state.score+=amount; emit(kind,item);
      const era=eraAt(state.score);
      if (era!==state.era) {state.era=era;emit('era');}
    }
    function fail(cause) {
      state.phase='over';state.cause=cause;p.gliding=false;
      burst(p.x,p.y-24,'impact');emit('over');
    }
    function supportAt(x,y) {
      return state.platforms.find(roof=>!roof.falling && x>=roof.x && x<=roof.x+roof.w &&
        Math.abs(y-roofHeight(roof,x))<=C.collision.stepTolerance);
    }
    function windAt(x,y) {
      return state.winds.find(zone=>x>=zone.x && x<=zone.x+zone.w && y>=zone.y && y<=zone.y+zone.h);
    }
    function takeoff(speed=C.jump.speed) {
      p.vy=-speed*(held?1:C.jump.releaseCut);p.grounded=p.gliding=p.diving=false;p.buffer=p.coyote=0;p.canCut=held;
      if(p.lip>0) p.vx=Math.min(C.runner.maxSpeed,p.vx+C.runner.lipBoost);
      p.lip=0;motion.shape(C.rig.takeoffStretch);burst(p.x,p.y-2,'jump',8);emit('jump');
    }
    function kickWall() {
      const side=p.wallSide;
      p.vx=-side*C.collision.kickX;p.vy=-C.collision.kickY;p.kick=C.collision.kickPose;p.driveLock=C.collision.kickLock;
      p.wallTime=p.buffer=p.coyote=0;p.wall=null;p.grounded=p.gliding=p.diving=false;
      p.canCut=true;
      motion.shape(C.rig.takeoffStretch);burst(p.x+side*C.collision.halfWidth,p.y-21,'spark',12);emit('wall-kick');
    }
    function attach() {
      const S=C.swing;
      for (const hook of state.hooks) {
        if (hook.used) continue;
        const dx=p.x-hook.x,dy=p.y-S.fistHeight-hook.y;
        if (dy<=0 || dx>S.maxLength*.38) continue;
        const length=Math.hypot(dx,dy),angle=Math.atan2(dx,dy);
        if (length<S.minLength || length>S.maxLength || Math.abs(angle)>S.attachAngle) continue;
        const omega=(p.vx*Math.cos(angle)-p.vy*Math.sin(angle))/length;
        p.swing={hook,length,angle,omega:clamp(omega,-S.maxOmega,S.maxOmega),time:0};
        p.grounded=p.gliding=false;p.buffer=p.coyote=0;hook.used=true;
        gainFlow(C.flow.swing*.45);burst(hook.x,hook.y,'spark',9);emit('hook',hook);
        return;
      }
    }
    function releaseSwing(launch) {
      if (!p.swing) return;
      p.swing=null;p.hookLock=C.swing.cooldown;
      if (launch) {
        p.vx=clamp(p.vx+C.swing.launchBoost,C.runner.pace*.62,C.runner.maxSpeed);
        p.vy-=C.swing.launchLift;
        gainFlow(C.flow.swing);motion.shape(C.rig.takeoffStretch*.65);emit('swing-release');
      }
    }
    function swingTravel(dt) {
      const s=p.swing,S=C.swing;
      s.time+=dt;
      s.omega=clamp(s.omega+(-(S.gravity/s.length)*Math.sin(s.angle)+S.drive*Math.cos(s.angle)-S.damping*s.omega)*dt,-S.maxOmega,S.maxOmega);
      s.angle+=s.omega*dt;
      const sine=Math.sin(s.angle),cosine=Math.cos(s.angle);
      p.vx=s.length*cosine*s.omega;p.vy=-s.length*sine*s.omega;
      travel(s.hook.x+s.length*sine,s.hook.y+s.length*cosine+S.fistHeight,null);
      if(p.swing&&(s.angle>=S.releaseAngle||s.time>=S.maxTime))releaseSwing(true);
    }

    function findSide(x,y) {
      const dx=x-p.x, half=C.collision.halfWidth;
      contact.roof=null;contact.time=1;
      if(!dx)return contact;
      const side=Math.sign(dx),start=p.x+side*half,end=x+side*half;
      for(const roof of state.platforms) {
        if(roof.kind!=='roof'&&roof.kind!=='slope')continue;
        const edge=side>0?roof.x:roof.x+roof.w;
        if((p.x-edge)*side>=0 || (end-edge)*side<0)continue;
        const t=clamp((edge-start)/dx,0,1),top=roofHeight(roof,edge);
        if(t>contact.time || p.y+(y-p.y)*t<=top)continue;
        contact.roof=roof;contact.time=t;contact.side=side;contact.y=top;
      }
      return contact;
    }
    function findLanding(x,y) {
      const dx=x-p.x, margin=C.collision.landingMargin;
      const leftMargin=dx<0?0:margin, rightMargin=dx>0?0:margin;
      groundContact.roof=null;groundContact.time=1;
      for(const roof of state.platforms) {
        if(roof.falling)continue;
        const start=p.y-roofHeight(roof,p.x),end=y-roofHeight(roof,x);
        if(start>.55||end<0||end<=start)continue;
        const t=clamp(-start/(end-start),0,1),at=p.x+dx*t;
        if(t>groundContact.time||at<roof.x-leftMargin||at>roof.x+roof.w+rightMargin)continue;
        groundContact.roof=roof;groundContact.time=t;
      }
      return groundContact;
    }
    function land(roof,x,impact) {
      releaseSwing(false);p.x=x;p.y=roofHeight(roof,x);
      const slam=p.diving;
      slammed ||= slam;
      p.grounded=true;p.diving=p.gliding=false;p.vy=0;p.wall=null;p.wallTime=p.kick=p.driveLock=0;
      p.coyote=C.jump.coyote;
      p.canCut=false;
      if(roof.kind==='crumble'&&roof.countdown==null)roof.countdown=C.course.crumbleTime;
      if(slam) {
        motion.shape(-C.rig.slamSquash,C.dive.cameraKick);burst(x,p.y-2,'slam',23);emit('slam');
      } else if(impact>30) {
        const strength=clamp(impact/650,.14,1);
        gainFlow(C.flow.landing*(1-strength*.65));
        motion.shape(-C.rig.landSquash*strength,C.camera.landingKick*strength);
        if(impact>110)burst(x,p.y-1,'dust',8);
      }
      if(roof.kind==='awning') {
        roof.springVelocity=(roof.springVelocity||0)+(slam?C.spring.slamCanopyKick:C.spring.canopyKick);
        p.vy=-(slam?C.spring.slamBounce:C.spring.bounce);
        p.grounded=false;p.coyote=p.buffer=0;gainFlow(C.flow.bounce);
        motion.shape(C.rig.takeoffStretch*.8);burst(x,p.y-2,'spark',12);emit('bounce');
      } else if(p.buffer>0)takeoff();
    }
    function touchWall(hit,y) {
      const {roof,side}=hit;
      releaseSwing(false);
      p.x=(side>0?roof.x:roof.x+roof.w)-side*(C.collision.halfWidth+C.collision.separation);
      p.y=y;p.vx=0;p.lip=0;p.grounded=false;p.gliding=false;
      if(p.wall!==roof) {
        p.wall=roof;p.wallSide=side;p.wallTime=C.collision.wallTime;p.coyote=0;
        burst(p.x+side*C.collision.halfWidth,p.y-20,'spark',6);
      }
      if(p.wallTime>0&&!p.diving)p.vy=Math.min(p.vy,C.collision.wallSlide);
      if(p.buffer>0&&p.wallTime>0)kickWall();
    }
    function travel(x,y,support) {
      const side=findSide(x,y),floor=support ? null : findLanding(x,y);
      if(side.roof&&(!floor?.roof||side.time<floor.time)) {
        const edgeY=p.y+(y-p.y)*side.time;
        if(edgeY-side.y<=C.collision.vault) {
          const edge=side.side>0?side.roof.x:side.roof.x+side.roof.w;
          const steppedX=side.side>0?Math.max(x,edge+C.collision.separation):Math.min(x,edge-C.collision.separation);
          land(side.roof,steppedX,Math.max(0,p.vy));
        } else touchWall(side,y);
        return;
      }
      if(support&&x>=support.x&&x<=support.x+support.w) {
        p.x=x;p.y=roofHeight(support,x);p.vy=0;
        if(support.kind==='crumble'&&support.countdown==null)support.countdown=C.course.crumbleTime;
      } else if(floor?.roof) {
        land(floor.roof,clamp(x,floor.roof.x,floor.roof.x+floor.roof.w),Math.max(0,p.vy));
      } else {
        p.x=x;p.y=y;p.grounded=false;
      }
      if(p.wall&&Math.abs(p.x-(p.wallSide>0?p.wall.x:p.wall.x+p.wall.w))>C.collision.halfWidth+2) {
        p.wall=null;p.wallTime=0;
      }
    }

    function breakPot(hazard,x) {
      hazard.broken=true;gainFlow(C.flow.break);
      const count=state.reducedMotion?5:12;
      for(let i=0;i<count;i++)particle(x+hazard.w*.5,hazard.y-15,(random()-.37)*260,-95-random()*160,
        C.effects.debrisLife*(.7+random()*.5),'debris',3+random()*5,(random()-.5)*15);
      particle(x+hazard.w*.5,hazard.y-28,0,-42,.8,'+'+C.course.potPoints);
      award(C.course.potPoints,'break',hazard);
    }
    function checkHazards() {
      const body={x:Math.min(p.px,p.x)-C.collision.halfWidth,y:Math.min(p.py,p.y)-C.collision.bodyHeight,
        w:2*C.collision.halfWidth+Math.abs(p.x-p.px),h:C.collision.bodyHeight-C.collision.feetInset+Math.abs(p.y-p.py)};
      for(const hazard of state.hazards) {
        if(hazard.broken)continue;
        const x=hazardX(hazard,state.time);
        const hit=hazard.kind==='patrol'?circleHitsRect(x+14,hazard.y-20,12,body):
          overlaps(body,{x:x+3,y:hazard.y-hazard.h+3,w:hazard.w-6,h:hazard.h-3});
        if(hazard.kind==='pot'&&((hit&&(p.diving||p.kick>0))||
            (slammed&&Math.abs(x+hazard.w*.5-p.x)<C.dive.smashRadius&&Math.abs(hazard.y-p.y)<22))) {
          breakPot(hazard,x);continue;
        }
        if(!hit)continue;
        fail(hazard.kind==='spikes'?'Les pointes ont interrompu votre course.':hazard.kind==='patrol'?
          'Une sentinelle vous a surpris.':'Une cheminée a arrêté votre élan.');return;
      }
    }
    function updateCollectibles(dt) {
      const body={x:p.x-C.collision.halfWidth,y:p.y-C.collision.bodyHeight,w:2*C.collision.halfWidth,h:C.collision.bodyHeight-2};
      for(const item of state.collectibles) {
        if(item.collected)continue;
        if(item.kind==='lum') {
          if(item.homeX===undefined)Object.assign(item,{homeX:item.x,homeY:item.y,vx:0,vy:0});
          const dx=p.x-item.x,dy=p.y-21-item.y;
          const near=dx*dx+dy*dy<C.lum.radius**2;
          const tx=near?p.x:item.homeX,ty=near?p.y-21:item.homeY+Math.sin(state.time*C.lum.frequency+item.homeX*.014)*C.lum.bob;
          const k=near?C.lum.stiffness:C.lum.homeStiffness;
          item.vx+=((tx-item.x)*k-item.vx*C.lum.damping)*dt;item.vy+=((ty-item.y)*k-item.vy*C.lum.damping)*dt;
          item.x+=item.vx*dt;item.y+=item.vy*dt;
        }
        if(!circleHitsRect(item.x,item.y,item.kind==='lum'?C.lum.hitRadius:C.lum.artifactRadius,body))continue;
        item.collected=true;gainFlow(C.flow.lum*(item.kind==='artifact'?2:1));
        burst(item.x,item.y,item.kind,10);particle(item.x,item.y-8,0,-36,.85,'+'+item.value);
        award(item.value,item.kind,item);
      }
    }
    function updateParticles(dt) {
      for(const mote of particles) {
        if(mote.life<=0)continue;
        const previousY=mote.y;
        mote.life-=dt;mote.x+=mote.vx*dt;mote.y+=mote.vy*dt;mote.angle+=mote.spin*dt;
        if(mote.kind==='debris') {
          mote.vy+=C.effects.debrisGravity*dt;
          if(mote.vy>0)for(const roof of state.platforms) {
            if(roof.falling||mote.x<roof.x||mote.x>roof.x+roof.w)continue;
            const floor=roofHeight(roof,mote.x)-mote.size*.5;
            if(previousY<=floor&&mote.y>=floor){mote.y=floor;mote.vy*=-C.effects.debrisRestitution;mote.vx*=.78;mote.spin*=-.7;break;}
          }
        } else if(mote.kind==='dust'||mote.kind==='slam'||mote.kind==='spark')mote.vy+=C.effects.dustGravity*dt;
      }
      trailClock+=dt;
      const interval=state.reducedMotion?C.effects.reducedTrail:C.effects.trailInterval-state.flow*(C.effects.trailInterval-C.effects.flowTrailInterval);
      if(trailClock>=interval) {
        trailClock-=interval;
        const wall=p.wallTime>0&&p.wall&&!p.grounded;
        const x=p.x+(wall?p.wallSide*C.collision.halfWidth:-10),y=p.y-(wall?19:p.gliding?29:2);
        particle(x,y,wall?-p.wallSide*50:-24-state.flow*42,wall?36:-12,.29,wall?'spark':p.diving?'slam':'trail',1.5+state.flow*2);
      }
    }

    function simulate(dt,pressed,released,dived) {
      state.time+=dt;p.px=p.x;p.py=p.y;slammed=false;
      course.step(dt);
      let support=p.grounded?supportAt(p.x,p.y):null;
      p.grounded=Boolean(support);
      p.coyote=support?C.jump.coyote:Math.max(0,p.coyote-dt);
      p.buffer=pressed?C.jump.buffer:Math.max(0,p.buffer-dt);
      p.kick=Math.max(0,p.kick-dt);p.wallTime=Math.max(0,p.wallTime-dt);p.driveLock=Math.max(0,p.driveLock-dt);
      p.hookLock=Math.max(0,p.hookLock-dt);p.lip=Math.max(0,p.lip-dt);
      state.flow=Math.max(0,state.flow-C.flow.decay*dt);
      const grade=support?roofGrade(support,p.x):0;
      if(grade>0) {
        if((p.x-support.x)/support.w>=C.runner.lipStart)p.lip=C.runner.lipTime;
        gainFlow(C.flow.slope*dt);
      }
      if(p.wall)state.flow*=Math.exp(-C.flow.wallDecay*dt);

      if(p.swing&&(released||!held||dived))releaseSwing(!dived);
      if(!p.swing&&p.buffer>0) {
        if(p.wall&&p.wallTime>0&&!support)kickWall();
        else if(p.coyote>0)takeoff();
      }
      if(!p.grounded)support=null;
      if(dived&&!p.grounded&&!p.diving&&!p.swing) {
        p.diving=true;p.gliding=false;p.vy=Math.max(p.vy,C.dive.startSpeed);p.buffer=0;
        motion.shape(C.rig.takeoffStretch*.6);burst(p.x,p.y-26,'slam',8);emit('dive');
      }
      if(released&&!p.diving&&!p.swing&&p.vy<0&&p.canCut){p.vy*=C.jump.releaseCut;p.canCut=false;}
      if(!p.grounded&&held&&!p.diving&&!p.swing&&!p.hookLock&&!p.wall)attach();

      if(p.swing)swingTravel(dt);
      else {
        const wind=!p.grounded&&!p.diving?windAt(p.x,p.y-18):null;
        const regrab=pressed&&!p.canCut&&p.vy<0;
        p.gliding=held&&!p.grounded&&!p.diving&&(!p.wall||p.wallTime<=0)&&
          (p.vy>=0||p.gliding||regrab);
        if(regrab&&p.gliding&&!wind)p.vy=Math.max(p.vy,-C.jump.regrabRise);
        const pace=C.runner.pace+Math.min(C.runner.maxScorePace,state.score*C.runner.scorePace)+state.flow*C.flow.speed+
          (wind?(p.gliding?C.wind.glidePace:C.wind.pace):0);
        const acceleration=p.grounded?C.runner.groundAcceleration:p.gliding?C.runner.glideAcceleration:C.runner.airAcceleration;
        if(!p.driveLock) {
          const preserve=grade>0||p.lip>0||p.vx>pace+C.runner.momentumThreshold;
          p.vx=approach(p.vx,pace,acceleration*dt*(preserve&&p.vx>pace?C.runner.momentumDrag:1));
        }
        if(grade>0)p.vx+=C.jump.gravity*grade*C.runner.slopeGravity*dt;
        p.vx=Math.min(C.runner.maxSpeed,p.vx);
        if(!support) {
          const J=C.jump;
          if(p.diving)p.vy=Math.min(C.dive.maxSpeed,p.vy+C.dive.gravity*dt);
          else if(p.gliding) p.vy=p.vy>J.glideCap?damp(p.vy,J.glideCap,J.glideBrake,dt):Math.min(J.glideCap,p.vy+J.glideGravity*dt);
          else p.vy+=J.gravity*(p.vy>0?J.fallGravity:held?J.holdGravity:1)*(Math.abs(p.vy)<J.apexSpeed?J.apexGravity:1)*dt;
          if(wind) {
            p.vy=Math.max(-C.wind.maxRise,p.vy-(p.gliding?C.wind.glideLift:C.wind.lift)*dt);
            if(p.gliding)gainFlow(C.flow.wind*dt);
          }
          if(p.wall&&p.wallTime>0&&!p.diving)p.vy=Math.min(p.vy,C.collision.wallSlide);
        }
        travel(p.x+p.vx*dt,support?p.y:p.y+p.vy*dt,support);
      }
      state.distance=Math.max(state.distance,p.x-C.runner.startX,0);state.speed=p.vx;
      checkHazards();
      if(state.phase==='play'&&p.y>C.collision.fallY)fail('Le vide vous a rattrapé. Maintenez le saut pour planer.');
      if(state.phase==='play')updateCollectibles(dt);
      state.visualScore=damp(state.visualScore,state.score,2,dt);
      p.movement=p.swing?'swinging':p.diving?'diving':p.kick>0?'wall-kick':p.gliding?'gliding':p.wall&&p.wallTime>0?'wall-slide':
        p.grounded?(grade>0||p.lip>0?'sliding':'running'):'jumping';
      motion.update(dt);updateParticles(dt);course.ensure();
    }

    function update(dt,input={}) {
      if(state.phase!=='play'||!Number.isFinite(dt)||dt<=0)return;
      held=Boolean(input.jump);
      const dive=Boolean(input.dive);
      pendingJump ||= Boolean(input.jumpPressed??(held&&!previousHeld));
      pendingRelease ||= Boolean(input.jumpReleased??(!held&&previousHeld));
      pendingDive ||= Boolean(input.divePressed??(dive&&!previousDive));
      previousHeld=held;previousDive=dive;
      carry+=Math.min(C.timing.maxDelta,dt);
      while(carry+1e-10>=step&&state.phase==='play') {
        carry=Math.max(0,carry-step);
        const pressed=pendingJump,released=pendingRelease,dived=pendingDive;
        pendingJump=pendingRelease=pendingDive=false;
        simulate(step,pressed,released,dived);
      }
    }
    function releaseInput() {
      previousHeld=previousDive=held=pendingJump=pendingRelease=pendingDive=false;
      p.buffer=0;p.gliding=false;
    }
    function restart() {
      carry=trailClock=particleIndex=0;effectSeed=17;
      Object.assign(state,{phase:'play',time:0,score:0,visualScore:0,era:0,distance:0,speed:C.runner.pace,flow:0,cause:''});
      const {startX:x,startY:y,pace:vx}=C.runner;
      Object.assign(p,{x,y,px:x,py:y,vx,vy:0,grounded:true,gliding:false,diving:false,coyote:C.jump.coyote,buffer:0,
        canCut:false,wall:null,wallSide:0,wallTime:0,kick:0,driveLock:0,hookLock:0,swing:null,lip:0,movement:'running'});
      for(const mote of particles)mote.life=0;
      releaseInput();motion.reset();course.reset();
    }
    restart();
    return {state,update,restart,releaseInput,setReducedMotion(value){state.reducedMotion=Boolean(value);}};
  }
  window.FrenchTouchRunner={PHYSICS_CONFIG,width,height,step,eras,eraAt,paletteStage,hazardX,overlaps,circleHitsRect,roofHeight,createWorld};
})();
