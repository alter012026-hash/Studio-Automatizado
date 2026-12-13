import {AUDIO_DELAY} from './sceneAudio.js';
import {illustrationJoints,paintBrows} from './joints.js';
import {sourceVoiceTime} from './voiceStyle.js';

const clamp=(value,low,high)=>Math.min(high,Math.max(low,value));

const hash=(a,b)=>{let h=Math.imul(a+1,2654435761)^Math.imul(b+7,40503);h=Math.imul(h^h>>>15,2246822519);return ((h^h>>>13)>>>0)/4294967295};
const blinkTimes=new Map();
// Piscadas em intervalos irregulares (2 a 5 s), com piscada dupla de vez em quando.
function blinking(time,slot,seed){
 const key=slot*1000003+seed;
 if(!blinkTimes.has(key)){
  const times=[];let t=hash(slot,seed)*2;
  for(let k=0;k<80;k++){times.push([t,hash(k,key)>.78]);t+=2.2+hash(k+90,key)*2.8}
  blinkTimes.set(key,times);
 }
 return blinkTimes.get(key).some(([start,double])=>
  (time>=start&&time<start+.12)||(double&&time>=start+.24&&time<start+.35));
}
const textSeed=text=>{let h=0;for(const c of String(text||''))h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)%997};

export function illustrationMotion(scene,active,time,slot,silent){
 const sound=sourceVoiceTime(scene,time,AUDIO_DELAY);
 const levels=scene.mouthLevels||[];
 const center=Math.floor(sound*25);
 const talking=!silent&&scene.audioUrl&&sound>=0;
 const at=i=>talking?(levels[Math.max(0,i)]||0):0;
 // Quem fala e quem escuta usam o mesmo áudio da cena: o ouvinte reage à fala do outro.
 const heard=(at(center-1)+2*at(center)+at(center+1))/4;
 const level=active?heard:0;
 const recent=(at(center-10)+at(center-8)+at(center-6)+at(center-4))/4;
 const emphasis=clamp(heard-recent*.9,0,1);
 const nod=clamp(at(center-4)-at(center-14)*.9,0,1);
 const gesture=active?scene.gesture:'still';
 const strength=clamp(Number(scene.voiceEnergy??50)/100,0,1);
 const lively=active&&gesture!=='still'?1:active?.35:0;
 const ease=n=>{n=clamp(n,0,1);return n*n*(3-2*n)};
 const lift=gesture==='wave'?Math.sin(Math.min(1,time/.7)*Math.PI)*.022:0;
 const drift=gesture==='walk'?Math.sin(Math.min(1,time/.9)*Math.PI)*.038:0;
 const tilt=gesture==='point'?.025*Math.min(1,time/.45):
  gesture==='wave'?.020*Math.sin(Math.min(1,time/.8)*Math.PI):0;
 const pulse=gesture==='still'?0:.008*level*strength;
 const enter=ease(time/.36)*(1-ease((time-1.3)/.5));
 const arm=gesture==='wave'?enter*(-.14+.04*Math.sin(time*18)):
  gesture==='point'?-.12*enter-.03*level:gesture==='auto'?-.16*level*strength:0;
 const face=active?(scene.expression||'auto'):'calm';
 const brow=face==='surprised'?.78:face==='curious'?.38:face==='happy'?.20:face==='auto'?.24*level:0;
 // Corpo mole: respira, pula nas ênfases, achata ao pousar e balança de leve.
 const breath=Math.sin(time*2.3+slot*1.7)*(active?1:.7);
 const arrive=active&&scene.entrance&&scene.entrance!=='none'&&time>.65?time-.65:null;
 const settle=arrive===null?0:Math.exp(-6.5*arrive)*Math.cos(19*arrive)*.07;
 const hop=emphasis*.022*strength*lively;
 const squash=breath*.010+settle-nod*.014*(active?0:1)-hop*.9+(active?level*.012*strength:0);
 const sy=1+squash,sx=1/Math.sqrt(sy);
 const lean=Math.sin(time*.9+slot*2.1)*.006+(active?Math.sin(time*3.1+slot)*.011*level*strength*lively:0)
  +(active?0:Math.sin(time*1.7+slot)*.003);
 return {lift:lift+pulse+hop,drift,tilt:tilt+pulse,arm,brow:brow+(active?level*.24:0),
  blink:scene.blink!==false&&blinking(time,slot,textSeed(scene.text)),sx,sy,lean,hop};
}

export function validPatch(patch){
 if(!Array.isArray(patch)||patch.length!==4||patch.some(value=>!Number.isFinite(value)))return null;
 const [x,y,w,h]=patch;
 return x>=0&&y>=0&&w>0&&h>0&&x+w<=1&&y+h<=1?patch:null;
}

function paintPatch(ctx,layer,patch,sourcePatch,x,y,w,h){
 if(!layer||!patch)return;
 const [a,b,c,d]=patch,[sx,sy,sw,sh]=sourcePatch||patch;
 ctx.save();
 ctx.beginPath();
 ctx.ellipse(x+w*(a+c/2),y+h*(b+d/2),w*c/2,h*d/2,0,0,Math.PI*2);
 ctx.clip();
 ctx.drawImage(layer,layer.width*sx,layer.height*sy,layer.width*sw,layer.height*sh,x+w*a,y+h*b,w*c,h*d);
 ctx.restore();
}

export function drawIllustration(ctx,scene,person,x,y,size,active,mouth,time,slot,silent){
 const base=person.frames[0];
 if(!base)return;
 const motion=illustrationMotion(scene,active,time,slot,silent);
 const scale=size/Math.max(base.width,base.height), w=base.width*scale,h=base.height*scale;
 ctx.save();
 ctx.translate(x+size*motion.drift,y+h/2);
 const away=Math.max(0,1-motion.hop*5);// a sombra encolhe quando ele pula
 ctx.fillStyle=`rgba(90,68,61,${.22*away})`;
 ctx.beginPath();
 ctx.ellipse(0,-h*.017,w*.25*(.85+.15*away),h*.018*(.85+.15*away),0,0,Math.PI*2);
 ctx.fill();
 ctx.rotate(motion.tilt*(slot%2===0?1:-1));
 ctx.transform(1,0,motion.lean,1,0,0);// inclinação presa aos pés: o topo balança mais que a base
 ctx.scale(motion.sx,motion.sy);
 const imageX=-w/2,imageY=-h-size*motion.lift;
 const joints=illustrationJoints(person);
 if(joints&&Math.abs(motion.arm)>.003){
  const px=w*joints.pivot[0],py=h*joints.pivot[1];
  ctx.save();
  ctx.translate(imageX+px,imageY+py);
  ctx.rotate(motion.arm);
  ctx.drawImage(joints.arm,-px,-py,w,h);
  ctx.restore();
  ctx.drawImage(joints.body,imageX,imageY,w,h);
 }else ctx.drawImage(base,imageX,imageY,w,h);
 if(motion.blink)paintPatch(ctx,person.blinkImage,person.blinkPatch,person.blinkSource,imageX,imageY,w,h);
 else paintBrows(ctx,base,joints,motion.brow,imageX,imageY,w,h);
 if(active&&mouth){
  paintPatch(ctx,person.frames[2]||person.frames[1],person.mouthPatch,person.mouthSource,imageX,imageY,w,h);
 }
 ctx.restore();
}
