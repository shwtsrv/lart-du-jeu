'use strict';
importScripts('frame-clock.js?v=2','hero-ascii-renderer.js?v=3');
const clock=globalThis.createFrameClock();
let renderer=null,atlas=null,frame=0,elapsed=0,running=false,reduced=false;
const state=new Float32Array(6);
const pointReply={type:'pointer',point:null};
function paint(still=false,version){
  if(renderer.paint(elapsed,state[0],state[1],state[2],still||reduced)&&version!==undefined)postMessage({type:'painted',version});
}
function tick(now){
  frame=0;if(!running||!renderer)return;
  const dt=clock.step(now);elapsed+=dt;
  const blend=museumMotion.blend(museumMotion.response.artwork,dt);
  for(let i=0;i<3;i++)state[i]+=(state[i+3]-state[i])*blend;
  paint();frame=requestAnimationFrame(tick);
}
function sync(version){
  cancelAnimationFrame(frame);frame=0;clock.reset();
  if(running&&!reduced)frame=requestAnimationFrame(tick);
  else if(renderer&&reduced)paint(true,version);
}
self.onmessage=event=>{
  const message=event.data;
  if(message.type==='init'){
    const context=message.canvas.getContext('2d',{alpha:true,desynchronized:true});
    if(!context)throw new Error('Offscreen 2D context unavailable');
    atlas=message.atlas;renderer=createAsciiRenderer(context,atlas);
    renderer.resize(message.width,message.height,message.ratio);paint(true,message.version);
  }else if(message.type==='resize'){
    renderer.resize(message.width,message.height,message.ratio);paint(true,message.version);
  }else if(message.type==='atlas'){
    atlas?.close?.();atlas=message.atlas;renderer.setAtlas(atlas);paint(true,message.version);
  }else if(message.type==='pointer'){
    state[3]=message.point[0];state[4]=message.point[1];state[5]=message.point[2];
    pointReply.point=message.point;
    postMessage(pointReply,[message.point.buffer]);pointReply.point=null;
  }else if(message.type==='state'){
    running=message.running;reduced=message.reduced;if(!running)state.fill(0);sync(message.version);
  }
};
postMessage({type:'ready',supported:typeof requestAnimationFrame==='function'&&typeof OffscreenCanvas==='function'});
