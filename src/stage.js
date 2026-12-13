import {camera, mouthFrame} from './animation.js';
import {viralStyle,drawCaption, PRESETS} from './captions.js';
import {voiceSpeed} from './voiceStyle.js';
import {drawIllustration} from './illustration.js';
import {drawArticulated} from './rig.js';
import {atmosphereAt,drawAir,drawSky,lightBackground} from './atmosphere.js';
import {normalizeCrop} from './crop.js';
import {AUDIO_DELAY} from './sceneAudio.js';

export function newScene(text=''){
 return {text, speaker:0, partner:-1, shot:'solo', cameraMove:'in',cameraFocus:'center',actorScale:100,groundLine:70,motionStrength:55, mood:'calm',
  color:'#344536', background:'', bgName:'', foreground:'', fgName:'', depth:65,weather:'still',lighting:'day',weatherStrength:50, entrance:'none', lipMode:'volume', duration:4, voiceDelay:AUDIO_DELAY,
  voiceGain:100, sensitivity:100, rate:100, voicePitch:0, voiceTone:'natural', voiceEnergy:50,
  puppet:'stick', gesture:'auto', expression:'auto', blink:true};
}

export const totalTime=scenes=>scenes.reduce((sum,scene)=>sum+scene.duration,0);

export function locateScene(scenes,time){
 let start=0;
 for(let i=0;i<scenes.length;i++){
  const end=start+scenes[i].duration;
  if(time<end||i===scenes.length-1)return {index:i,elapsed:Math.max(0,Math.min(time-start,scenes[i].duration))};
  start=end;
 }
 return {index:-1,elapsed:0};
}

function openImage(src){
 if(!src)return Promise.resolve(null);
 return new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>reject(new Error('Não foi possível abrir uma imagem. Escolha um PNG, JPEG ou WebP válido.'));
  image.src=src;
 });
}

export async function prepareStage(project){
 const images=new Map();
 const captionStyle=project.captionStyle==='Viral'?viralStyle(project.viralCaption):PRESETS[project.captionStyle]||PRESETS.Karaokê;
 const read=src=>{
  if(!images.has(src))images.set(src,openImage(src));
  return images.get(src);
 };
 const cast=await Promise.all(project.cast.map(async person=>({
  ...person,frameSources:person.frames,frames:await Promise.all(person.frames.map(read)),blinkImage:await read(person.blinkFrame)
 })));
 let atmosphereStart=0;
 return Promise.all(project.scenes.map(async scene=>{
  const atmosphereOffset=atmosphereStart;
  atmosphereStart+=scene.duration;
  const speed=voiceSpeed(scene);
  const shift=t=>scene.voiceDelay+(t-AUDIO_DELAY)/speed;
  const speech=scene.speech&&{start:shift(scene.speech.start),end:shift(scene.speech.end)};
  const voiced=scene.voiced?.map(([a,b])=>[shift(a),shift(b)]);
  const [backgroundImage,foregroundImage]=await Promise.all([read(scene.background),read(scene.foreground)]);
  return {...scene,speech,voiced,cast,backgroundImage,foregroundImage,captionStyle,atmosphereOffset};
 }));
}

function layerView(view, factor){
 return {x:view.x*factor,y:view.y*factor,zoom:1+(view.zoom-1)*factor};
}

function drawLayer(ctx,image,w,h,view){
 const zoom=Math.max(w/image.width,h/image.height);
 const bw=image.width*zoom,bh=image.height*zoom;
 ctx.save();
 ctx.translate(view.x,view.y);
 ctx.scale(view.zoom,view.zoom);
 ctx.drawImage(image,(w-bw)/2,(h-bh)/2,bw,bh);
 ctx.restore();
}

function drawBackdrop(ctx, scene, w, h, view){
 const background=scene.backgroundImage;
 const gradient=ctx.createLinearGradient(0,0,w,h);
 gradient.addColorStop(0,scene.color);
 gradient.addColorStop(1,'#161523');
 ctx.fillStyle=gradient;
 ctx.fillRect(0,0,w,h);
 if(background)drawLayer(ctx,background,w,h,view);
 const floor=ctx.createLinearGradient(0,h*.52,0,h);
 floor.addColorStop(0,'#0e101500');
 floor.addColorStop(1,scene.puppet==='illustrated'?'#100a1d33':'#100a1dd1');
 ctx.fillStyle=floor;
 ctx.fillRect(0,h*.5,w,h*.5);
}

function drawPerson(ctx, person, x, y, size, talking, mouth, time, mood, index){
 const amplitude={calm:.012,comic:.040,dramatic:.021}[mood]??.012;
 const bob=Math.sin(time*(talking?6:3)+index)*size*amplitude*(talking?1:.42);
 ctx.save();
 ctx.translate(x,y+bob-mouth*size*.008);
 ctx.rotate(Math.sin(time*3+index)*amplitude*(talking?1:.35));
 const image=person.frames[mouth]||person.frames[0];
 if(image){
  const zoom=size/Math.max(image.width,image.height);
  const iw=image.width*zoom,ih=image.height*zoom;
  ctx.shadowColor='#160c1c70';ctx.shadowBlur=size*.048;ctx.shadowOffsetY=size*.025;
  ctx.drawImage(image,-iw/2,-ih/2,iw,ih);
  }else{
  ctx.scale(size/104,size/104);
  // Vetor de reserva para manter um protagonista visível até a importação da grade.
  ctx.fillStyle='#f0d3a4';ctx.strokeStyle='#161a17';ctx.lineWidth=4;
  ctx.beginPath();ctx.arc(0,-24,21,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#a8e0c6';ctx.fillRect(-17,1,34,34);ctx.strokeRect(-17,1,34,34);
  ctx.strokeStyle='#161a17';ctx.lineWidth=4;ctx.lineCap='round';
  for(const side of [-1,1]){
   ctx.beginPath();ctx.moveTo(side*8,34);ctx.lineTo(side*10,50);ctx.moveTo(side*17,10);ctx.lineTo(side*26,24);ctx.stroke();
  }
  ctx.fillStyle='#161a17';for(const x of [-7,7]){ctx.beginPath();ctx.arc(x,-27,2.5,0,Math.PI*2);ctx.fill();}
  ctx.fillStyle='#bb3655';ctx.fillRect(-21,-42,42,7);
  ctx.fillStyle='#161a17';ctx.beginPath();ctx.ellipse(0,52,26,5,0,0,Math.PI*2);ctx.fill();
  if(talking){ctx.fillStyle='#34221c';ctx.beginPath();ctx.ellipse(0,-15,3+mouth,2+mouth*1.4,0,0,Math.PI*2);ctx.fill();}
 }
 ctx.restore();
}

export function frameCast(scene){
 const indices=scene.cast.map((_,index)=>index);
 if(scene.shot==='background')return [];
 if(scene.shot==='group')return indices;
 if(indices.length<2&&scene.shot==='duo')return [scene.speaker];
 if(scene.shot!=='duo')return [scene.speaker];
 const partner=indices.includes(scene.partner)&&scene.partner!==scene.speaker
  ?scene.partner:indices.find(index=>index!==scene.speaker);
 return [scene.speaker,partner].sort((a,b)=>a-b);
}

export function paintFrame(ctx,scene,index,scenes,elapsed,{width:w,height:h,caption,silent,ignoreCrop=false}){
 const crop=ignoreCrop?null:normalizeCrop(scene.crop);
 ctx.save();
 if(crop){
  ctx.scale(1/crop.size,1/crop.size);
  ctx.translate(-crop.x*w,-crop.y*h);
 }
 const cast=frameCast(scene);
 const group=cast.length>2;
 const multiple=cast.length>1;
 const focus=scene.cameraFocus||'center';
 const view=camera({...scene,cameraFocus:focus},Math.min(1,elapsed/scene.duration),w,h);
 const depth=(scene.depth??65)/100;
 const air=atmosphereAt(scene,(scene.atmosphereOffset||0)+elapsed);
 drawBackdrop(ctx,scene,w,h,layerView(view,1-.82*depth));
 lightBackground(ctx,air,w,h);
 drawSky(ctx,air,w,h);
 const mouth=silent?0:mouthFrame(scene,elapsed),talking=mouth>0;
 ctx.save();
 ctx.translate(view.x,view.y);
 ctx.scale(view.zoom,view.zoom);
 cast.forEach((slot,index)=>{
  const person=scene.cast[slot],active=slot===scene.speaker;
  const illustrated=scene.puppet==='illustrated'&&person.frames[0];
  const largeGroup=cast.length>4;
  const scale=(scene.actorScale??100)/100;
  const ground=(scene.groundLine??70)/100;
  const size=w*(illustrated?(largeGroup?.29:group?.227:multiple?.43:.78):group?.34:multiple?(active?.49:.43):.78)*scale;
  const entrance=active?scene.entrance:'none';
  const progress=Math.min(1,elapsed/.65);
  const remaining=(1-progress)**3;
  const direction=entrance==='left'?-1:entrance==='right'?1:0;
  const anchorX=illustrated&&largeGroup?(index%3+.5)/3:illustrated&&group?(index+.5)/cast.length:multiple?(index%2===0?.27:.73):.5;
  const x=w*anchorX+direction*w*remaining*(illustrated?.23:1);
  const y=illustrated
   ?h*(largeGroup?(index<3?ground-.17:ground+.03):group?ground-.03:ground)-size/2-(entrance==='pop'?h*.035*remaining:0)
   :h*(group?(index<2?.42:.67):multiple?.55:.52)+(entrance==='pop'?h*.16*remaining:0);
  if(illustrated){
   drawIllustration(ctx,scene,person,x,y,size,active,active?mouth:0,elapsed,slot,silent);
  }else if(scene.puppet==='stick'){
   drawArticulated(ctx,scene,x,y,size,active,active?mouth:0,elapsed,slot,silent);
  }else{
   drawPerson(ctx,person,x,y,size,active&&talking,active?mouth:0,elapsed,scene.mood,slot);
  }
 });
 ctx.restore();
 if(scene.foregroundImage){
  const front=layerView(view,1+.8*depth);
  front.x+=air.sway*w*.012;
  front.y+=air.lift*h*.004;
  drawLayer(ctx,scene.foregroundImage,w,h,front);
 }
 drawAir(ctx,air,w,h);
 ctx.restore();
 if(scene.credit){
  ctx.save();
  const label=String(scene.credit).slice(0,48);
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.fillStyle='#fff6dd';
  ctx.strokeStyle='#4c3229';
  ctx.lineWidth=Math.max(3,w*.006);
  ctx.lineJoin='round';
  ctx.font=`800 ${w*(label.length>20?.065:.087)}px system-ui`;
  ctx.strokeText(label,w/2,h*.14,w*.9);
  ctx.fillText(label,w/2,h*.14,w*.9);
  ctx.restore();
 }
 if(caption&&scene.text)drawCaption(ctx,scene,elapsed,w,h,scene.captionStyle);
}
