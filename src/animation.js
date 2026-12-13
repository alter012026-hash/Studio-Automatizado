import {AUDIO_DELAY} from './sceneAudio.js';
import {sourceVoiceTime} from './voiceStyle.js';

export const actors = [
 ['none','Sem personagem'], ['stick','Stickman'], ['custom','Personagem em três imagens']
];
export const moves = [
 ['default','Movimento padrão'], ['still','Parado'], ['in','Aproximar'],
 ['out','Afastar'], ['push','Aproximar e firmar'], ['reveal','Revelar o plano'], ['left','Mover à esquerda'], ['right','Mover à direita']
];
export const focuses = [['left','Esquerda'], ['center','Centro'], ['right','Direita']];
const focusX = {left:.29, center:.5, right:.71};

export function mouthFrame(scene, elapsed) {
 if (!scene.audioUrl) return 0;
 const time=sourceVoiceTime(scene,elapsed,AUDIO_DELAY);
 if (time < 0) return 0;
 if(scene.lipMode==='phonetic'&&scene.mouthCues?.length){
  const cue=scene.mouthCues.find(([start,end])=>time>=start&&time<end);
  if(!cue)return 0;
  const pose=cue[2];
  if(pose==='A'||pose==='X')return 0;
  return pose==='C'||pose==='D'?2:1;
 }
 // A boca abre na hora e fecha devagar: a mistura com os quadros anteriores evita o
 // tremor entre sílabas. Olhar 1 quadro (40 ms) à frente antecipa a abertura.
 const index=Math.floor(time*25),levels=scene.mouthLevels||[],at=i=>levels[Math.max(0,i)]||0;
 const level=Math.max(at(index+1)*.9,at(index),at(index-1)*.7,at(index-2)*.45)*(scene.sensitivity??100)/100;
 return level >= .55 ? 2 : level >= .15 ? 1 : 0;
}

export function camera(scene, t, w, h) {
 const clamp=value=>Math.max(0,Math.min(1,value));
 const smooth=value=>{const x=clamp(value);return x*x*x*(x*(x*6-15)+10)};
 const raw=clamp(t),progress=smooth(raw),strength=clamp(Number(scene.motionStrength??55)/100);
 const mode=scene.cameraMove==='default'||!scene.cameraMove?'in':scene.cameraMove;
 if(mode==='still'||strength===0)return {zoom:1,x:0,y:0};
 const focus=focusX[scene.cameraFocus]??.5;
 const centered=value=>-(value-1)*w*focus;
 let zoom=1,x=0,y=0;
 const pan=mode==='left'||mode==='right';
 if(mode==='in'){
  zoom=1+.22*strength*progress;x=centered(zoom);
 }else if(mode==='out'){
  zoom=1+.20*strength*(1-progress);x=centered(zoom);
 }else if(mode==='push'){
  zoom=1+.025*strength+.24*strength*progress;
  x=centered(zoom)-w*.075*strength*progress;
 }else if(mode==='reveal'){
  const reveal=1-progress;zoom=1+.19*strength*reveal;
  x=centered(zoom)+w*.12*strength*progress;
 }else if(pan){
  zoom=1+.075*strength;
  const direction=mode==='left'?1:-1;
  const start=mode==='left'?.5+.5:.5-.5;
  const panProgress=direction>0?progress:1-progress;
  x=centered(zoom)-w*.24*strength*(panProgress-.5);
 }
 // A restrained vertical arc adds depth without introducing handheld shake.
 y=-h*.012*strength*Math.sin(Math.PI*raw)*(mode==='push'||mode==='reveal'?1:.55);
 return {zoom,x,y};
}

function oval(ctx, x, y, rx, ry, color) {
 ctx.fillStyle=color;
 ctx.beginPath();
 ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
 ctx.fill();
}

