(() => {
  'use strict';
  const runner=window.FrenchTouchRunner;
  const {width,PHYSICS_CONFIG:C,roofHeight}=runner;
  const A=C.course;

  runner.createCourse=(state,seed)=>{
    let rng, number, nextEnd, lastY, lastTrim;
    const random=()=>{rng=(rng*16807)%2147483647;return (rng-1)/2147483646;};
    const lum=(x,y)=>state.collectibles.push({x,y,homeX:x,homeY:y,vx:0,vy:0,kind:'lum',value:10,collected:false});
    const awning=(x,y,w)=>state.platforms.push({x,y,w,kind:'awning',compression:0,springVelocity:0});

    function generate() {
      const index=number++;
      const hookGap=index%6===2, windGap=index%6===4, wide=hookGap||windGap;
      const gap=Math.floor((wide?A.wideGapMin:A.gapMin)+random()*(wide?A.wideGapSpread:A.gapSpread));
      const x=nextEnd+gap,y=A.roofLevels[index%A.roofLevels.length],w=A.roofMin+Math.floor(random()*A.roofSpread);
      const sloped=index%4===0;
      const roof={x,y,w,kind:sloped?'slope':'roof',drop:sloped?A.slopeDrop:0,index:index+1};
      state.platforms.push(roof);
      if(hookGap) state.hooks.push({x:nextEnd+gap*.54,y:Math.min(lastY,y)-A.ringHeight,used:false});
      if(windGap) state.winds.push({x:nextEnd+12,y:Math.min(lastY,y)-A.windHeight,w:gap-24,h:A.windHeight+64});

      lum(nextEnd-23,lastY-52);
      lum(nextEnd+gap*.5,Math.min(lastY,y)-(wide?97:76));
      lum(x+26,y-51);
      for(let i=0;i<3;i++){const spot=x+79+i*78;lum(spot,roofHeight(roof,spot)-31);}
      const hazardX=x+w-A.obstacleInset;
      const kind=['pot','spikes','patrol'][index%3];
      state.hazards.push({x:hazardX,y:roofHeight(roof,hazardX+14),w:kind==='spikes'?46:28,
        h:kind==='pot'?37:24,kind,phase:random()*Math.PI*2,broken:false});

      if(index%4===1 || index%4===3) {
        awning(x+142,y-48,91);
        lum(x+168,y-119);lum(x+228,y-159);lum(x+294,y-125);
      }
      if(index%5===1) {
        state.platforms.push({x:x+242,y:y-94,w:108,kind:'floating',index:index+1});
        state.collectibles.push({x:x+294,y:y-127,kind:'artifact',variant:Math.floor(index/5)%3,value:50,collected:false});
      }
      nextEnd=x+w;
      lastY=roofHeight(roof,nextEnd);
      if(index%5===3) {
        state.platforms.push({x:nextEnd,y:lastY,w:A.crumbleWidth,kind:'crumble',countdown:null,falling:false,fallY:0,fallV:0});
        nextEnd+=A.crumbleWidth;
      }
    }

    function ensure() {
      const front=state.player.x;
      while(nextEnd<front+width+A.reserve)generate();
      if(front-lastTrim<72)return;
      lastTrim=front;
      const cutoff=front-A.trim;
      for(const list of [state.platforms,state.hazards,state.collectibles,state.hooks,state.winds]) {
        for(let i=list.length-1;i>=0;i--) {
          if((list[i].homeX??list[i].x)+(list[i].w||65)<cutoff)list.splice(i,1);
        }
      }
    }

    function step(dt) {
      for(const roof of state.platforms) {
        if(roof.kind==='awning'&&(roof.compression||roof.springVelocity)) {
          roof.springVelocity-=(roof.compression*C.spring.stiffness+roof.springVelocity*C.spring.damping)*dt;
          roof.compression+=roof.springVelocity*dt;
          if(Math.abs(roof.compression)<.01&&Math.abs(roof.springVelocity)<.1)roof.compression=roof.springVelocity=0;
        } else if(roof.kind==='crumble'&&roof.countdown!=null) {
          roof.countdown=Math.max(0,roof.countdown-dt);
          if(!roof.countdown){roof.falling=true;roof.fallV+=A.crumbleGravity*dt;roof.fallY+=roof.fallV*dt;}
        }
      }
    }

    function reset() {
      rng=seed||1995;number=0;nextEnd=A.initialEnd;lastY=C.runner.startY;lastTrim=state.player.x;
      for(const list of [state.platforms,state.hazards,state.collectibles,state.hooks,state.winds])list.length=0;
      state.platforms.push({x:-100,y:lastY,w:A.initialEnd+100,kind:'roof',index:0});
      for(const x of [360,430,500,570,640])lum(x,lastY-30);
      awning(585,lastY-62,89);
      lum(610,lastY-133);lum(665,lastY-155);
      ensure();
    }
    return {ensure,step,reset};
  };
})();
