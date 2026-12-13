import {AUDIO_DELAY} from './sceneAudio.js';
import {connectStyledVoice,voiceSpeed} from './voiceStyle.js';
const decode=async(ctx,url,label)=>{try{return await ctx.decodeAudioData(await(await fetch(url)).arrayBuffer())}catch{throw new Error(`Não foi possível ler ${label}. Gere a narração de novo ou use um arquivo WAV/MP3 válido.`)}};
/* Mixagem em um único grafo Web Audio: voz + trilha em loop com ducking automático e fade final. */
export async function buildMix(scenes,{voiceUrl,voiceStart=0,voiceBufferOffset=0,voiceDuration,musicUrl,musicVolume,total,monitor=false,offline=false}){
 const sampleRate=44100;
 const ctx=offline?new OfflineAudioContext(2,Math.ceil(total*sampleRate),sampleRate):new AudioContext();
 if(!offline)await ctx.resume();
 const dest=offline?ctx.destination:ctx.createMediaStreamDestination(),output=ctx.createGain(),sources=[];
 output.connect(dest);if(monitor&&!offline)output.connect(ctx.destination);
 try{
 const voiceBufs=[];let hasScene=false;for(const sc of scenes){if(sc.audioUrl){hasScene=true;voiceBufs.push(await decode(ctx,sc.audioUrl,'a narração de uma cena'))}else voiceBufs.push(null)}
 const globalVoice=voiceUrl?await decode(ctx,voiceUrl,'a narração'):null,voice=hasScene||globalVoice?true:null,music=musicUrl?await decode(ctx,musicUrl,'a música de fundo'):null;
 if(hasScene){
  let offset=0;
  voiceBufs.forEach((buffer,index)=>{
   const scene=scenes[index],duration=Math.max(1,Number(scene.duration)||5);
   const delay=scene.voiceDelay??AUDIO_DELAY;
   if(buffer&&delay<duration){
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;
    gain.gain.value=(scene.voiceGain??100)/100;
    const speed=voiceSpeed(scene);
    source.playbackRate.value=speed;
    connectStyledVoice(ctx,source,gain,scene);
    gain.connect(output);
    source.offset=offset+delay;
    source.clipDuration=Math.min(buffer.duration,(duration-delay)*speed);
    sources.push(source);
   }
   offset+=duration;
  });
 }
 if(globalVoice){
  const source=ctx.createBufferSource();source.buffer=globalVoice;source.connect(output);
  source.offset=Math.max(0,Number(voiceStart)||0);
  source.bufferOffset=Math.max(0,Number(voiceBufferOffset)||0);
  if(Number.isFinite(Number(voiceDuration)))source.clipDuration=Math.max(0,Math.min(Number(voiceDuration),globalVoice.duration-source.bufferOffset));
  if(!Number.isFinite(Number(voiceDuration))||source.clipDuration>0)sources.push(source);
 }
 if(music){const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=music;s.loop=true;s.connect(g);g.connect(output);sources.push(s);
  const base=Math.max(0,Math.min(1,Number(musicVolume)/100)),duck=base*.3,mid=voice?base*.6:base,timed=scenes.some(x=>x.speech);g.gain.value=voice&&!timed?duck:mid;
  sources.plan=at=>{g.gain.cancelScheduledValues(at);g.gain.setValueAtTime(voice&&!timed?duck:mid,at);let off=0;
   if(voice&&timed)for(const sc of scenes){if(sc.speech){g.gain.setTargetAtTime(duck,Math.max(at,at+off+sc.speech.start-.2),.2);g.gain.setTargetAtTime(mid,at+off+sc.speech.end+.1,.35)}off+=Number(sc.duration)||5}
   g.gain.setTargetAtTime(0,at+Math.max(0,total-2),.6)}}
 return{ctx,dest,sources,hasVoice:!!voice,hasMusic:!!music,voiceLen:globalVoice?.duration||0};
 }catch(error){if(!offline)await ctx.close();throw error}
}
export function startMix(mix, at){
 for(const source of mix.sources){
  const when=at+(source.offset||0);
  if(source.clipDuration)source.start(when,source.bufferOffset||0,source.clipDuration);
  else if(source.bufferOffset)source.start(when,source.bufferOffset);
  else source.start(when);
 }
 mix.sources.plan?.(at);
}
export async function exportVideo({scenes,canvas,title,caption,quality,aspectRatio='9:16',voiceUrl,voiceStart=0,musicUrl,musicVolume,mixAudio=true,onProgress,paintFrame}){
 if(!scenes.length)throw new Error('Adicione pelo menos uma cena.');if(!window.MediaRecorder||!canvas.captureStream)throw new Error('Use uma versão atual do Chrome ou Edge para exportar.');
 const size=Number(quality),[rw,rh]=String(aspectRatio).split(':').map(Number);let w,h;
 if(rw===16&&rh===9){w=size;h=Math.round(size*9/16/2)*2}else if(rw===1&&rh===1){w=size;h=size}else{w=Math.round(size*9/16/2)*2;h=size}
 canvas.width=w;canvas.height=h;
 const total=scenes.reduce((a,s)=>a+Math.max(1,Number(s.duration)||5),0),fps=size<=720?24:30,stream=canvas.captureStream(fps);let mix=null;
 try{if(mixAudio&&(voiceUrl||musicUrl||scenes.some(x=>x.audioUrl))){mix=await buildMix(scenes,{voiceUrl,voiceStart,musicUrl,musicVolume,total});mix.dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t))}}
 catch(err){stream.getTracks().forEach(t=>t.stop());if(mix?.ctx)await mix.ctx.close();throw err}
 const codecs=height<=720?['vp8','vp9']:['vp9','vp8'];
 const mime=[...codecs.map(codec=>`video/webm;codecs=${codec},opus`),'video/webm'].find(t=>MediaRecorder.isTypeSupported(t))||'';
 const frameContext=canvas.getContext('2d');
 const recorder=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:size>=1080?7000000:4500000,audioBitsPerSecond:192000}),chunks=[];
 recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};const stopped=new Promise(r=>recorder.onstop=r);
 try{
  const draw=(scene,index,elapsed)=>paintFrame(frameContext,scene,index,scenes,elapsed,{width:w,height:h,caption,title,transition:true,silent:!mixAudio});
  draw(scenes[0],0,0);
  recorder.start(250);const lead=.15,at=mix?mix.ctx.currentTime+lead:0;if(mix){startMix(mix,at)}
  const t0=performance.now()+lead*1000;let acc=0;
  for(let i=0;i<scenes.length;i++){
   const scene=scenes[i],dur=Math.max(1,Number(scene.duration)||5)*1000,base=t0+acc;
   await new Promise((resolve,reject)=>{
    let lastFrame=-1;
    const step=now=>{
     try{
      const t=Math.max(0,now-base),frame=Math.floor(t*fps/1000);
      if(frame!==lastFrame){
       lastFrame=frame;
       draw(scene,i,Math.min(t,dur)/1000);
       onProgress(Math.min(99,Math.round((acc+t)/1000/total*100)),`Renderizando cena ${i+1}/${scenes.length}`);
      }
      if(t<dur)requestAnimationFrame(step);else resolve();
     }catch(error){reject(error)}
    };
    requestAnimationFrame(step);
   });
   acc+=dur;
  }
  recorder.stop();await stopped;
  return{blob:new Blob(chunks,{type:recorder.mimeType||'video/webm'}),hasVoice:!!mix?.hasVoice,hasMusic:!!mix?.hasMusic,voiceLen:mix?.voiceLen||0,total};
 }finally{if(recorder.state!=='inactive')recorder.stop();try{mix?.sources.forEach(s=>{try{s.stop()}catch{}})}catch{}for(const scene of scenes)scene._video?.pause();stream.getTracks().forEach(t=>t.stop());if(mix?.ctx)await mix.ctx.close()}
}
/* Regrava o contêiner com ffmpeg (se instalado) para incluir duração e permitir avançar/voltar no player. */
export async function finalizeWebm(blob){try{const r=await fetch('/api/finalize',{method:'POST',body:blob});return r.ok?await r.blob():blob}catch{return blob}}
export function downloadBlob(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),20000)}

export async function convertToMp4(blob){
 const response=await fetch('/api/convert-mp4',{method:'POST',body:blob});
 if(!response.ok){
  const error=await response.json().catch(()=>({}));
  throw new Error(error.error||'Não foi possível converter o vídeo para MP4.');
 }
 return response.blob();
}

async function postRender(action,body,headers){
 const response=await fetch('/api/render/'+action,{method:'POST',body,headers});
 if(!response.ok){
  const detail=await response.json().catch(()=>({}));
  throw new Error(detail.error||'Falha na exportação quadro a quadro.');
 }
 return response;
}

function pcmWave(buffer){
 const frames=buffer.length,bytes=frames*4;
 const header=new DataView(new ArrayBuffer(44));
 for(const [offset,text] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']]){
  for(let i=0;i<text.length;i++)header.setUint8(offset+i,text.charCodeAt(i));
 }
 header.setUint32(4,36+bytes,true);
 header.setUint32(16,16,true);
 header.setUint16(20,1,true);
 header.setUint16(22,2,true);
 header.setUint32(24,buffer.sampleRate,true);
 header.setUint32(28,buffer.sampleRate*4,true);
 header.setUint16(32,4,true);
 header.setUint16(34,16,true);
 header.setUint32(40,bytes,true);
 const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
 const data=new DataView(new ArrayBuffer(bytes));
 const sample=value=>Math.round(Math.max(-1,Math.min(1,value))*32767);
 for(let i=0;i<frames;i++){
  data.setInt16(i*4,sample(left[i]),true);
  data.setInt16(i*4+2,sample(right[i]),true);
 }
 return new Blob([header,data],{type:'audio/wav'});
}

export async function exportFrames({scenes,canvas,caption,quality,aspectRatio='9:16',voiceUrl,voiceStart=0,musicUrl,musicVolume,onProgress,paintFrame,locateScene,format}){
 const size=Number(quality),[rw,rh]=String(aspectRatio).split(':').map(Number);let width,height;
 if(rw===16&&rh===9){width=size;height=Math.round(size*9/16/2)*2}else if(rw===1&&rh===1){width=height=size}else{width=Math.round(size*9/16/2)*2;height=size}
 const fps=size<=720?24:30;
 canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d',{alpha:false});
 const total=scenes.reduce((sum,scene)=>sum+scene.duration,0);
 const count=Math.ceil(total*fps-1e-8);
 const {id}=await (await postRender('start')).json();
 let finished=false;
 try{
  for(let start=0;start<count;start+=12){
   const batch=[];
   for(let frame=start;frame<Math.min(count,start+12);frame++){
    const {index,elapsed}=locateScene(scenes,frame/fps);
    paintFrame(ctx,scenes[index],index,scenes,elapsed,{width,height,caption});
    const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94));
    if(!image)throw new Error('Falha ao desenhar um quadro.');
    batch.push(image);
   }
   await postRender('frames/'+id,new Blob(batch));
   onProgress(Math.min(94,Math.round((start+batch.length)/count*94)),`Renderizando quadros ${start+batch.length}/${count}`);
  }
  onProgress(95,'Mixando áudio e finalizando vídeo…');
  let audio=null;
  if(voiceUrl||musicUrl||scenes.some(scene=>scene.audioUrl)){
   const mix=await buildMix(scenes,{voiceUrl,voiceStart,musicUrl,musicVolume,total:count/fps,offline:true});
   startMix(mix,0);
   audio=pcmWave(await mix.ctx.startRendering());
  }
  const response=await postRender(format+'/'+id,audio,{'X-Frame-Rate':String(fps)});
  const video=await response.blob();
  finished=true;
  return video;
 }finally{
  if(!finished)await postRender('cancel/'+id).catch(()=>{});
 }
}
