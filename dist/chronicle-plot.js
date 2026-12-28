(() => {
  'use strict';
  window.createChroniclePlot=(chart,{onFallback=()=>{},isActive=()=>true}={})=>{
    const T=window.THREE;if(!T)return null;
    const renderer=window.createMuseumRenderer({THREE:T,alpha:true});
    if(!renderer)return null;
    const wrapper=document.createElement('div');wrapper.className='chronicle-plot';
    chart.parentNode.insertBefore(wrapper,chart);wrapper.append(chart,renderer.domElement);
    renderer.domElement.setAttribute('aria-hidden','true');renderer.outputColorSpace=T.LinearSRGBColorSpace;
    const uniforms={uStep:{value:0},uBaseline:{value:340},uUnit:{value:40},uHeight:{value:420},uPixel:{value:1},uResolution:{value:new T.Vector2()},uViewport:{value:new T.Vector3()},uViewBox:{value:new T.Vector4()},uInk:{value:new T.Vector3()},uAccent:{value:new T.Vector3()}};
    const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`
      precision highp float;
      varying vec2 vUv;
      uniform float uStep,uBaseline,uUnit,uHeight,uPixel;
      uniform vec3 uInk,uAccent;
      uniform vec2 uResolution;
      uniform vec3 uViewport;
      uniform vec4 uViewBox;
      float count(float i){return i<.5?0.:min(i+1.,7.);}
      float segment(vec2 p,vec2 a,vec2 b){vec2 ab=b-a;return length(p-a-ab*clamp(dot(p-a,ab)/dot(ab,ab),0.,1.));}
      void main(){
        // Match SVG's xMidYMid meet mapping, including its letterboxed margins.
        vec2 pixel=vec2(vUv.x,1.-vUv.y)*uResolution;
        vec2 p=(pixel-uViewport.xy)/uViewport.z+uViewBox.xy;
        if(p.x<uViewBox.x||p.x>uViewBox.x+uViewBox.z||p.y<uViewBox.y||p.y>uViewBox.y+uHeight)discard;
        float whole=floor(uStep),part=fract(uStep),headX=68.+96.*uStep;
        float headY=uBaseline-mix(count(whole),count(min(whole+1.,7.)),part)*uUnit;
        float aa=max(.65,uPixel),line=0.,bars=0.;
        for(int i=0;i<7;i++){
          float n=float(i);vec2 a=vec2(68.+96.*n,uBaseline-count(n)*uUnit),b=vec2(a.x+96.,uBaseline-count(n+1.)*uUnit);
          line=max(line,1.-smoothstep(.8,1.4+aa,segment(p,a,b)));
        }
        for(int i=0;i<8;i++){
          float n=float(i),h=count(n)*uUnit*clamp(uStep-n+1.,0.,1.);
          if(abs(p.x-(68.+96.*n))<20.&&p.y<uBaseline&&p.y>uBaseline-h)bars=max(bars,abs(n-floor(uStep+.5))<.5?.16:.08);
        }
        float column=clamp((p.x-68.)/96.,0.,7.),cell=floor(column);
        float curve=uBaseline-mix(count(cell),count(min(cell+1.,7.)),fract(column))*uUnit;
        float fill=p.x>=68.&&p.x<=headX&&p.y>curve&&p.y<uBaseline?.12*(uBaseline-p.y)/max(1.,7.*uUnit):0.;
        float guide=abs(p.x-headX)<.5&&p.y>25.&&p.y<uBaseline&&mod(p.y,9.)<3.?.3:0.;
        float alpha=max(max(fill,bars),guide);alpha=max(alpha,line*step(p.x,headX));
        vec3 color=uInk;float d=length(p-vec2(headX,headY));
        float halo=(1.-smoothstep(13.,14.+aa,d))*.09;
        alpha=max(alpha,halo);
        if(d<7.+aa){float head=1.-smoothstep(5.,6.+aa,d);color=mix(uInk,uAccent,head);alpha=1.-smoothstep(7.,7.+aa,d);}
        else if(halo>alpha*.5)color=uInk;
        gl_FragColor=vec4(color,alpha);
      }
    `});
    const scene=new T.Scene(),geometry=new T.PlaneGeometry(2,2),camera=new T.Camera();scene.add(new T.Mesh(geometry,material));
    let lost=false,destroyed=false,bufferWidth=0,bufferHeight=0,bufferRatio=0;
    function resize(paint=true,measuredWidth=chart.clientWidth,measuredHeight=chart.clientHeight){
      if(destroyed)return;
      const width=Math.max(1,measuredWidth),height=Math.max(1,measuredHeight);
      const box=chart.viewBox.baseVal,scale=Math.min(width/box.width,height/box.height);
      const ratio=Math.min(devicePixelRatio||1,1.25,Math.sqrt(500000/(width*height)));
      uniforms.uResolution.value.set(width,height);uniforms.uHeight.value=box.height;
      uniforms.uViewBox.value.set(box.x,box.y,box.width,box.height);
      uniforms.uViewport.value.set((width-box.width*scale)/2,(height-box.height*scale)/2,scale);
      uniforms.uPixel.value=1/(scale*ratio);
      if(lost)return;
      if(width!==bufferWidth||height!==bufferHeight||ratio!==bufferRatio){
        renderer.setDrawingBufferSize(width,height,ratio);
        bufferWidth=width;bufferHeight=height;bufferRatio=ratio;
      }
      if(paint&&isActive())renderer.render(scene,camera);
    }
    function draw(value,baseline,unit){
      uniforms.uStep.value=value*7;uniforms.uBaseline.value=baseline;uniforms.uUnit.value=unit;
      if(lost||destroyed)return false;
      if(isActive())renderer.render(scene,camera);
      return true;
    }
    function onLost(event){event.preventDefault();if(destroyed)return;lost=true;chart.classList.remove('gpu-plot-ready');onFallback();}
    function onRestored(){if(destroyed)return;lost=false;bufferWidth=0;chart.classList.add('gpu-plot-ready');resize();}
    renderer.domElement.addEventListener('webglcontextlost',onLost);
    renderer.domElement.addEventListener('webglcontextrestored',onRestored);
    chart.classList.add('gpu-plot-ready');
    let pendingWidth,pendingHeight;
    function applySize(){resize(true,pendingWidth,pendingHeight);}
    const sizes=new ResizeObserver(([{contentRect}])=>{
      pendingWidth=contentRect.width;pendingHeight=contentRect.height;window.museumFrames.write(applySize);
    });
    const setColor=(name,pigment)=>{
      const color=new T.Color(pigment).convertLinearToSRGB();
      uniforms[name].value.set(color.r,color.g,color.b);
    };
    setColor('uAccent','#800020');
    const unsubscribe=window.lartPalette.subscribe(palette=>{
      setColor('uInk',palette.plot);
      if(bufferWidth&&!lost&&!destroyed&&isActive())renderer.render(scene,camera);
    });
    sizes.observe(chart);resize(false);
    return {draw,resize,destroy(){destroyed=true;unsubscribe();window.museumFrames.cancel(applySize);sizes.disconnect();renderer.domElement.removeEventListener('webglcontextlost',onLost);renderer.domElement.removeEventListener('webglcontextrestored',onRestored);geometry.dispose();material.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();chart.classList.remove('gpu-plot-ready');}};
  };
})();
