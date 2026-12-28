(() => {
  'use strict';
  const runner=window.FrenchTouchRunner;
  const {PHYSICS_CONFIG:C}=runner;
  const R=C.rig,V=C.camera;
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

  function follow(value,target,rate,dt) {
    const delta=value.x-target, term=(value.v+rate*delta)*dt, decay=Math.exp(-rate*dt);
    value.x=target+(delta+term)*decay;
    value.v=(value.v-rate*term)*decay;
  }

  runner.createMotion=state=>{
    const p=state.player;
    const horizontal={x:0,v:0},vertical={x:0,v:0},zoom={x:1,v:0};
    const deformation={x:0,v:0},shake={x:0,v:0};
    const limbs=[[-8,-3],[8,-3],[-15,-22],[15,-22]].map(([x,y])=>({x,y,vx:0,vy:0}));
    const scarf=Array.from({length:R.scarfNodes},()=>({x:0,y:0,px:0,py:0}));
    p.limbs=limbs;p.scarf=scarf;

    function resetScarf() {
      for(let i=0;i<scarf.length;i++) {
        const node=scarf[i];
        node.x=node.px=p.x-6-i*R.scarfSegment;
        node.y=node.py=p.y-28-Math.sin(i*.42)*5;
      }
    }

    function poseLimbs(dt) {
      const stride=p.grounded?Math.sin(state.distance*.092):.22;
      for(let i=0;i<limbs.length;i++) {
        const limb=limbs[i],side=i%2?1:-1,foot=i<2;
        let tx=side*(foot?8:15),ty=foot?-3:-21;
        if(p.grounded) {tx+=stride*side*(foot?10:-4);ty-=Math.max(0,stride*side)*(foot?5:3);}
        else if(p.diving) {tx*=.75;ty+=foot?3:-6;}
        else if(p.gliding) {tx*=foot?1.2:1.46;ty+=foot?-4:-2;}
        else if(p.swing&&i===3) {
          tx=clamp((p.swing.hook.x-p.x)*.35,-21,23);
          ty=-32;
        } else if(p.wall&&p.wallTime>0&&i>=2) {tx=p.wallSide*(i===3?13:5);ty=i===3?-28:-17;}
        else if(foot) {tx*=1.35;ty-=Math.max(0,-p.vy)*.011;}
        if(state.reducedMotion){limb.x=tx;limb.y=ty;limb.vx=limb.vy=0;continue;}
        tx-=(p.vx-C.runner.pace)*.018;
        ty-=clamp(p.vy*.009,-5,8);
        limb.vx+=((tx-limb.x)*R.limbStiffness-limb.vx*R.limbDamping)*dt;
        limb.vy+=((ty-limb.y)*R.limbStiffness-limb.vy*R.limbDamping)*dt;
        limb.x+=limb.vx*dt;limb.y+=limb.vy*dt;
      }
    }

    function updateScarf(dt) {
      const anchor=scarf[0],x=p.x-6,y=p.y-28;
      if(state.reducedMotion||Math.hypot(anchor.x-x,anchor.y-y)>R.scarfReset){resetScarf();return;}
      anchor.x=anchor.px=x;anchor.y=anchor.py=y;
      const drag=R.scarfDamping**(dt*120),dt2=dt*dt;
      for(let i=1;i<scarf.length;i++) {
        const node=scarf[i],beforeX=node.x,beforeY=node.y;
        const wave=Math.sin(state.time*(p.gliding?18:9)-i*.84)*R.scarfFlutter*i/(scarf.length-1);
        node.x+=(node.x-node.px)*drag+(R.scarfWind-Math.max(0,p.vx)*2.5)*dt2;
        node.y+=(node.y-node.py)*drag+(R.scarfGravity+wave*(p.gliding?1.65:1))*dt2;
        node.px=beforeX;node.py=beforeY;
      }
      for(let pass=0;pass<R.scarfPasses;pass++)for(let i=1;i<scarf.length;i++) {
        const a=scarf[i-1],b=scarf[i],dx=b.x-a.x,dy=b.y-a.y;
        const length=Math.hypot(dx,dy)||1,correction=(length-R.scarfSegment)/length*(i===1?1:.5);
        b.x-=dx*correction;b.y-=dy*correction;
        if(i>1){a.x+=dx*correction;a.y+=dy*correction;}
      }
    }

    function reset() {
      horizontal.x=horizontal.v=vertical.x=vertical.v=zoom.v=deformation.x=deformation.v=shake.x=shake.v=0;
      zoom.x=1;
      Object.assign(state,{camera:0,previousCamera:0,cameraY:0,previousCameraY:0,zoom:1,previousZoom:1,shakeY:0,previousShakeY:0});
      p.scaleX=p.scaleY=1;poseLimbs(C.timing.step);
      for(const limb of limbs){limb.vx=limb.vy=0;}
      Object.assign(limbs[0],{x:-8,y:-3});Object.assign(limbs[1],{x:8,y:-3});
      Object.assign(limbs[2],{x:-15,y:-21});Object.assign(limbs[3],{x:15,y:-21});
      resetScarf();
    }

    function shape(impulse,camera=0) {
      if(state.reducedMotion)return;
      deformation.v=clamp(deformation.v+impulse,-14,14);
      shake.v=clamp(shake.v+camera,-155,155);
    }

    function update(dt) {
      poseLimbs(dt);updateScarf(dt);
      state.previousCamera=state.camera;state.previousCameraY=state.cameraY;
      state.previousZoom=state.zoom;state.previousShakeY=state.shakeY;
      const gain=clamp((p.vx-C.runner.pace)/(C.runner.maxSpeed-C.runner.pace)+state.flow*.55,0,1);
      follow(horizontal,Math.max(0,p.x-C.runner.startX+gain*V.lookAhead),V.follow,dt);
      follow(vertical,clamp((p.y-C.runner.startY)*V.heightTrack,-V.riseLimit,V.dropLimit),V.vertical,dt);
      const elevation=Math.max(0,C.runner.startY-p.y-45);
      const target=clamp(1-Math.max(0,p.vx-C.runner.pace)*V.speedZoom-elevation*V.heightZoom,V.minZoom,1);
      if(state.reducedMotion) {
        zoom.x=1;zoom.v=deformation.x=deformation.v=shake.x=shake.v=0;
        p.scaleX=p.scaleY=1;
      } else {
        follow(zoom,target,V.zoomRate,dt);
        const pose=p.diving?.16:p.gliding?-.09:p.swing?.07:0;
        deformation.v+=((pose-deformation.x)*R.shapeStiffness-deformation.v*R.shapeDamping)*dt;
        deformation.x+=deformation.v*dt;
        const stretch=clamp(deformation.x,-.29,.29);
        p.scaleY=1+stretch;p.scaleX=1-stretch*.7;
        shake.v-=(shake.x*V.shakeStiffness+shake.v*V.shakeDamping)*dt;
        shake.x+=shake.v*dt;
      }
      state.camera=horizontal.x;state.cameraY=vertical.x;state.zoom=zoom.x;state.shakeY=shake.x;
    }
    return {reset,shape,update};
  };
})();
