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
 const smooth=value=>{
  const x=Math.max(0,Math.min(1,value));
  return x*x*x*(x*(x*6-15)+10);
 };
 const raw=Math.max(0,Math.min(1,t));
 const progress=smooth(raw);
 const strength = Math.max(0, Math.min(1, Number(scene.motionStrength ?? 40) / 100));
 const mode = scene.cameraMove === 'default' || !scene.cameraMove ? 'in' : scene.cameraMove;
 const pan = mode === 'left' || mode === 'right';
 const push=progress;
 const reveal=1-progress;
 const amount=mode==='push'?.30*push:mode==='reveal'?.27*reveal:
  .20*(pan?1:mode==='out'?1-progress:mode==='in'?progress:0);
 const zoom=1+strength*amount;
 const focus = focusX[scene.cameraFocus] ?? .5;
 const horizontal = pan ? (mode === 'left' ? 1-progress : progress) : focus;
 const vertical=.5+(mode==='reveal'?-.025*progress:0);
 // A câmera percorre uma pequena folga constante, como um movimento Ken Burns suave.
 const driftX=mode==='push'?-.018*progress:mode==='reveal'?.014*progress:0;
 const driftY=mode==='push'?.008*progress:mode==='out'?-.006*progress:0;
 return {zoom, x:-(zoom-1)*w*horizontal+w*driftX*strength, y:-(zoom-1)*h*vertical+h*driftY*strength};
}

function oval(ctx, x, y, rx, ry, color) {
 ctx.fillStyle=color;
 ctx.beginPath();
 ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
 ctx.fill();
}

