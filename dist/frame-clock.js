(() => {
  'use strict';
  globalThis.museumMotion = Object.freeze({
    response: Object.freeze({ pointer:24, control:16, plane:12, tilt:11, artwork:7, drift:5, scroll:9 }),
    ease: Object.freeze({ quintOut:'power4.out', expoOut:'expo.out', inOut:'power3.inOut' }),
    blend(rate,dt){return -Math.expm1(-rate*dt);},
    damp(value,target,rate,dt){return value+(target-value)*-Math.expm1(-rate*dt);},
    expoOut(progress){return progress===1?1:1-2**(-10*progress);}
  });
  globalThis.createFrameClock=(maximumDelta=.05)=>{
    let previous=-1;
    return {
      step(timestamp){
        if(!Number.isFinite(timestamp))return 0;
        if(previous>=0&&timestamp<previous)return 0;
        const dt=previous<0?0:Math.min(maximumDelta,(timestamp-previous)*.001);
        previous=timestamp;return dt;
      },
      reset(timestamp=-1){previous=Number.isFinite(timestamp)?timestamp:-1;}
    };
  };
})();
