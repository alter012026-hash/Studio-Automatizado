import {sceneAtmosphere} from './atmosphere.js';
import {AUDIO_DELAY} from './sceneAudio.js';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export function normalizeCrop(crop){
 if(!crop||!Number.isFinite(crop.x)||!Number.isFinite(crop.y)||!Number.isFinite(crop.size))return null;
 const size=clamp(crop.size,.16,1);
 return {x:clamp(crop.x,0,1-size),y:clamp(crop.y,0,1-size),size};
}

export function cropFromDrag(a,b){
 const width=Math.abs(b.x-a.x),height=Math.abs(b.y-a.y);
 if(Math.max(width,height)<.025)return null;
 const size=clamp(Math.max(width,height),.16,1);
 return normalizeCrop({size,x:(a.x+b.x-size)/2,y:(a.y+b.y-size)/2});
}

export function insertDetail(scene,crop){
 return {
  duration:1.2,text:'',speaker:scene.speaker,shot:'background',cameraMove:'still',
  background:scene.background,bgName:scene.bgName,foreground:scene.foreground,fgName:scene.fgName,
  ...sceneAtmosphere(scene),color:scene.color,depth:scene.depth,crop,voiceDelay:AUDIO_DELAY,
  voiceGain:100,sensitivity:100,rate:100,mood:'calm',motionStrength:0,entrance:'none',lipMode:'volume',label:'Detalhe · área marcada'
 };
}
