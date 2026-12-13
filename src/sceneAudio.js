/* Narração por cena: guarda o áudio na própria cena e deriva duração + janela de fala (usada pelas legendas). */
import {synthesizeNarration} from './narration.js';
export const AUDIO_DELAY=.15,AUDIO_TAIL=.45;
let current=null;
const analysisJobs=new WeakMap();
const toDataURL=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(new Error('Não foi possível ler o áudio.'));r.readAsDataURL(blob)});
/* Analisa amostras PCM (mono): devolve duração, janela de fala e mapa de trechos com voz. minGap = pausa mínima, em quadros de ~10 ms. */
export function analyzeSamples(d,sr,minGap=15){
 const fr=Math.max(1,Math.round(sr*.01)),fd=fr/sr,n=Math.floor(d.length/fr),rms=new Float32Array(n),duration=d.length/sr;
 for(let i=0;i<n;i++){let t=0;for(let j=0,o=i*fr;j<fr;j++){const v=d[o+j];t+=v*v}rms[i]=Math.sqrt(t/fr)}
 const sorted=Float32Array.from(rms).sort(),p90=sorted[Math.floor(n*.9)]||0,thr=Math.max(.006,p90*.1),raw=[];let cur=null,last=-1;
 for(let i=0;i<n;i++){if(rms[i]>thr){if(!cur)cur=[i,i];else cur[1]=i;last=i}else if(cur&&i-last>=minGap){raw.push(cur);cur=null}}if(cur)raw.push(cur);
 const voiced=raw.map(([a,z])=>[a*fd,(z+1)*fd+.02]).filter(([a,z])=>z-a>=.06);
 if(!voiced.length)voiced.push([0,duration]);
 const mouthLevels=[];
 for(let i=0;i<duration*25;i++){
  const start=Math.floor(i/(25*fd)),end=Math.ceil((i+1)/(25*fd));
  let peak=0;
  for(let j=start;j<end;j++)peak=Math.max(peak,rms[j]||0);
  mouthLevels.push(Math.round(100*Math.min(1,Math.max(0,(peak-thr)/Math.max(.012,p90-thr))))/100);
 }
 return{mouthLevels,duration,start:voiced[0][0],end:Math.max(voiced[0][0]+.2,voiced[voiced.length-1][1]),voiced};
}
export async function analyze(blob){
 const ac=new(window.AudioContext||window.webkitAudioContext)();
 try{const buf=await ac.decodeAudioData(await blob.arrayBuffer());return analyzeSamples(buf.getChannelData(0),buf.sampleRate)}
 catch{throw new Error('Formato de áudio não suportado. Use WAV, MP3, M4A ou OGG.')}finally{await ac.close()}
}
const applyInfo=(scene,info)=>{scene.mouthLevels=info.mouthLevels;scene.speech={start:AUDIO_DELAY+info.start,end:AUDIO_DELAY+info.end};scene.voiced=info.voiced.map(([a,z])=>[AUDIO_DELAY+a,AUDIO_DELAY+z])};
/* Reanalisa cenas antigas (sem mapa de pausas) para melhorar a sincronia das legendas. */
export async function ensureAnalysis(scenes){
 let changed=false;
 for(const scene of scenes){
  const url=scene.audioUrl;
  const talking=scene.talkingActor && scene.talkingActor!=='none';
  if(!url||(scene.voiced&&(!talking||Array.isArray(scene.mouthLevels))))continue;
  let job=analysisJobs.get(scene);
  if(job?.url!==url){
   const pending=fetch(url).then(r=>r.blob()).then(analyze);
   job={url,pending};
   analysisJobs.set(scene,job);
  }
  try{
   const info=await job.pending;
   if(scene.audioUrl===url){applyInfo(scene,info);changed=true}
  }catch{
   // A broken attachment remains available for the user to replace.
  }
 }
 return changed;
}
export async function attachSceneAudio(scene,blob,source='upload',name=''){
 const info=await analyze(blob);scene.audioUrl=await toDataURL(blob);scene.audioSource=source;scene.audioName=name||(source==='tts'?'Voz gerada':'Áudio enviado');scene.audioText=scene.text;scene.audioLen=info.duration;
 applyInfo(scene,info);scene.duration=Math.round((AUDIO_DELAY+info.duration+AUDIO_TAIL)*100)/100;return scene;
}
export function clearSceneAudio(scene){if(!scene)return;for(const k of['audioUrl','audioSource','audioName','audioText','audioLen','speech','voiced','mouthLevels'])delete scene[k]}
export const isStale=s=>!!s.audioUrl&&s.audioSource==='tts'&&s.audioText!==s.text;
export async function generateForScenes(scenes,{voice,rate,onProgress=()=>{}}){
 for(let i=0;i<scenes.length;i++){onProgress(i+1,scenes.length);const blob=await synthesizeNarration({text:scenes[i].text.trim(),voice,rate});await attachSceneAudio(scenes[i],blob,'tts')}
}
export function stopSceneAudio(){if(current){current.onended=null;current.pause();current=null}}
export function playSceneAudio(scene,delay=0){stopSceneAudio();if(!scene?.audioUrl)return;const a=new Audio(scene.audioUrl);current=a;setTimeout(()=>{if(current===a)a.play().catch(()=>{})},delay*1000)}
export function playChain(scenes,fallbackUrl,done){stopSceneAudio();const urls=scenes?scenes.map(s=>s.audioUrl):[fallbackUrl];let i=0;const next=()=>{if(i>=urls.length){current=null;done();return}const a=new Audio(urls[i++]);current=a;a.onended=next;a.onerror=next;a.play().catch(next)};next()}
