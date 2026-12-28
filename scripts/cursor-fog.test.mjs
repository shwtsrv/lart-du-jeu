import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';

const source=await fs.readFile(new URL('../dist/cursor-fog.js',import.meta.url),'utf8');

function fixture(){
  const window={},draws=[],clears=[],sprites=[];
  const context={setTransform(){},clearRect(...rect){clears.push(rect);},
    drawImage(image,...rect){draws.push({image,rect,alpha:this.globalAlpha});}};
  const canvas={getContext:()=>context};
  const document={createElement(){
    const colors=[],image={colors,getContext:()=>({createRadialGradient:()=>({addColorStop(_position,color){colors.push(color);}}),fillRect(){}})};
    sprites.push(image);return image;
  }};
  vm.runInNewContext(source,{window,document});
  const fog=window.createCursorFog(canvas);
  fog.resize(1440,900,2);
  return {fog,canvas,draws,clears,sprites};
}

test('the fog renderer stays bounded and needs no frames after the wake fades',()=>{
  const {fog,canvas,draws,clears}=fixture();
  assert.ok(canvas.width*canvas.height<902000);
  fog.track(110,180,0,'light');
  for(let i=1;i<30;i++)fog.track(110+i*25,180,i*12,'light');
  assert.equal(fog.paint(.016),true);
  assert.ok(draws.length>0&&draws.length<=80);
  for(let i=0;i<30;i++)fog.paint(.016);
  assert.equal(fog.paint(.016),false);
  const operations=draws.length+clears.length;
  assert.equal(fog.paint(.016),false);
  assert.equal(draws.length+clears.length,operations);
  fog.destroy();
});

test('the mist uses reusable cool and ice sprites and retains the tone of each particle',()=>{
  const {fog,draws,sprites}=fixture();
  assert.equal(sprites.length,2);
  assert.match(sprites[0].colors[0],/48,67,98/);
  assert.match(sprites[1].colors[0],/186,219,255/);
  fog.track(80,100,0,'light');fog.track(130,100,18,'light');
  fog.track(330,100,30,'dark');fog.track(380,100,48,'dark');fog.paint(.028);
  assert.ok(draws.some(draw=>draw.image===sprites[0]&&draw.rect[0]<140));
  assert.ok(draws.some(draw=>draw.image===sprites[1]&&draw.rect[0]>300));
  assert.ok(draws.every(draw=>draw.rect[0]<140||draw.rect[0]>300),'tone changes never bridge the two surfaces');
  fog.destroy();
});

test('suppressed emission breaks the trail while existing particles can decay',()=>{
  const {fog,draws}=fixture();
  fog.track(80,100,0,'light');fog.track(130,100,18,'light');fog.paint(.028);
  fog.breakTrail();fog.track(510,100,44,'light');
  const start=draws.length;
  fog.paint(.04);
  assert.ok(draws.length>start);
  assert.ok(draws.slice(start).every(draw=>draw.rect[0]<145));
  fog.track(550,100,60,'light');fog.paint(.016);
  assert.ok(draws.some(draw=>draw.rect[0]>490));
  fog.destroy();
});

test('fog clears only its dirty area and releases its buffers on teardown',()=>{
  const {fog,canvas,clears,sprites}=fixture();
  fog.track(150,190,0,'dark');fog.track(190,190,18,'dark');
  fog.paint(.016);fog.paint(.016);
  assert.ok(clears.at(-1)[2]<100&&clears.at(-1)[3]<60);
  fog.clear();assert.equal(fog.paint(.016),false);
  fog.destroy();
  assert.equal(canvas.width,1);assert.ok(sprites.every(image=>image.width===1));
});
