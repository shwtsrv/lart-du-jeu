(() => {
 'use strict';
 const reads=new Set(),writes=new Set(),callbacks=new Map();
 let scheduled=0,sequence=0,flushing=false;
 const hasWork=()=>reads.size||writes.size||callbacks.size;
 function schedule(){if(!scheduled&&!flushing&&hasWork())scheduled=requestAnimationFrame(flush);}
 function cancelIdle(){if(scheduled&&!hasWork()){cancelAnimationFrame(scheduled);scheduled=0;}}
 function drain(queue,time){
  for(const callback of queue){queue.delete(callback);callback(time);}
 }
 function flush(time){
  scheduled=0;flushing=true;
  const last=sequence;
  try{
   drain(reads,time);
   for(const [id,entry] of callbacks){
    if(id>last)break;
    entry.measure?.(time);
   }
   drain(reads,time);
   drain(writes,time);
   for(const [id,entry] of callbacks){
    if(id>last)break;
    callbacks.delete(id);entry.callback(time);
   }
   drain(writes,time);
  }finally{
   flushing=false;schedule();
  }
 }
 function enqueue(queue,callback){
  queue.add(callback);schedule();
 }
 window.museumFrames={
  read(callback){enqueue(reads,callback);},write(callback){enqueue(writes,callback);},
  cancel(callback){reads.delete(callback);writes.delete(callback);cancelIdle();},
  requestAnimationFrame(callback,measure){const id=++sequence;callbacks.set(id,{callback,measure});schedule();return id;},
  cancelAnimationFrame(id){callbacks.delete(id);cancelIdle();}
 };
 const geometries=[];
 function invalidateGeometry(){for(let i=0;i<geometries.length;i++)geometries[i].invalidate();}
 window.createFrameGeometry=(element,offsetX=null,offsetY=null)=>{
  const bounds=new Float32Array(4);
  let destroyed=false,active=true;
  function measure(){
   if(destroyed||!active)return;
   const rect=element.getBoundingClientRect();
   bounds[0]=rect.left-(offsetX?offsetX():0);bounds[1]=rect.top-(offsetY?offsetY():0);bounds[2]=rect.width;bounds[3]=rect.height;
  }
  function invalidate(){if(!destroyed&&active)window.museumFrames.read(measure);}
  const observer=new ResizeObserver(invalidate);
  const record={bounds,invalidate,setActive(value){if(active!==value){active=value;if(value)invalidate();else window.museumFrames.cancel(measure);}},destroy(){destroyed=true;observer.disconnect();window.museumFrames.cancel(measure);const index=geometries.indexOf(record);if(index>=0)geometries.splice(index,1);}};
  geometries.push(record);observer.observe(element);invalidate();
  return record;
 };
 if(typeof document!=='undefined'&&typeof addEventListener==='function'){
  document.addEventListener('scroll',invalidateGeometry,{passive:true,capture:true});
  addEventListener('resize',invalidateGeometry,{passive:true});
  document.fonts?.ready.then(invalidateGeometry);
  document.addEventListener('DOMContentLoaded',()=>window.ScrollTrigger?.addEventListener('refresh',invalidateGeometry),{once:true});
 }
 window.createMuseumRenderer=({THREE,canvas=document.createElement('canvas'),alpha=false,depth=true})=>{
  const options={alpha,depth,antialias:false,powerPreference:'high-performance'};
  try{
   const context=canvas.getContext('webgl2',options)||canvas.getContext('webgl',options);
   return context?new THREE.WebGLRenderer({canvas,context,...options}):null;
  }catch{return null;}
 };
 window.createRenderBudget=({maximum=1100000,minimum=420000,onChange=()=>{}}={})=>{
  const intervals=new Float64Array(96),ordered=new Float64Array(96);
  let pixels=maximum,slow=0,fast=0,base=0,count=0,index=0,calibration=0,probe=0,warmup=0;
  function reset(){slow=fast=base=count=index=calibration=probe=warmup=0;}
  function estimate(){
   for(let i=0;i<count;i++){
    const value=intervals[i];let j=i;
    while(j>0&&ordered[j-1]>value){ordered[j]=ordered[j-1];j--;}
    ordered[j]=value;
   }
   return ordered[Math.floor((count-1)*.2)];
  }
  return {
   get pixels(){return pixels;},
   get frameMilliseconds(){return base;},
   get refreshRate(){return base?1000/base:0;},
   sample(milliseconds){
    if(!Number.isFinite(milliseconds)||milliseconds<=0||milliseconds>250){slow=fast=warmup=0;return;}
    intervals[index]=milliseconds;index=(index+1)%intervals.length;count=Math.min(count+1,intervals.length);
    calibration+=milliseconds;probe+=milliseconds;warmup+=milliseconds;
    if(!base){
     if(count<12||calibration<400)return;
     base=estimate();slow=fast=0;return;
    }
    if(probe>=250){
     probe=0;
     const candidate=estimate();
     if(candidate<base*.92){base=candidate;slow=fast=0;}
    }
    if(warmup<400)return;
    const threshold=base*1.4;
    if(milliseconds>threshold){slow+=Math.min(milliseconds,base*4);fast=0;}
    else{slow=Math.max(0,slow-milliseconds*2);fast+=milliseconds;}
    if(slow>900&&pixels>minimum){pixels=Math.max(minimum,Math.round(pixels*.78));slow=fast=warmup=0;onChange(pixels);}
    else if(fast>10000&&pixels<maximum){pixels=Math.min(maximum,Math.round(pixels*1.12));fast=slow=warmup=0;onChange(pixels);}
   },
   reset
  };
 };
 window.createScrollKinetics=({isReduced})=>{
  const active=new Set(),records=new Map();
  for(const element of document.querySelectorAll('.hero-deck,.exhibit-card>p,.image-distort>img')){
   records.set(element,{element,property:element.matches('img')?'--scroll-stretch':'--scroll-velocity',value:'0'});
  }
  const reset=record=>{if(record.value!=='0'){record.element.style.setProperty(record.property,'0');record.value='0';}};
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries){
    const record=records.get(entry.target);if(!record)continue;
    if(entry.isIntersecting)active.add(record);else{active.delete(record);reset(record);}
   }
  },{rootMargin:'60px'});
  records.forEach(record=>observer.observe(record.element));
  return {
   update(velocity){
    const skew=isReduced()?'0':String(Math.abs(velocity)<1?0:Math.max(-1.5,Math.min(1.5,velocity/1800)).toFixed(2));
    const stretch=isReduced()?'0':String(Math.abs(velocity)<1?0:Math.min(.018,Math.abs(velocity)/180000).toFixed(3));
    for(const record of active){
     const value=record.property==='--scroll-stretch'?stretch:skew;
     if(value!==record.value){record.element.style.setProperty(record.property,value);record.value=value;}
    }
   },
   reset(){records.forEach(reset);},
   destroy(){observer.disconnect();records.forEach(reset);active.clear();}
  };
 };
})();
