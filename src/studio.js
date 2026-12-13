import {viralStyle} from './captions.js';
import {analyze, attachSceneAudio, clearSceneAudio, ensureAnalysis} from './sceneAudio.js';
import {synthesizeCharacterVoice,synthesizeNarration,synthesizeCartesia} from './narration.js';
import {isOfficialAsset,officialCast,officialIndex,officialPersonality,officialProfile} from './officialCast.js';
import {validPatch} from './illustration.js';
import {voiceSeconds} from './voiceStyle.js';
import {buildMix, convertToMp4, downloadBlob, exportFrames, exportVideo, finalizeWebm, startMix} from './exporter.js';
import {sceneAtmosphere} from './atmosphere.js';
import {cropFromDrag,insertDetail,normalizeCrop} from './crop.js';
import {locateScene, newScene, paintFrame, prepareStage, totalTime} from './stage.js';
import {cropStoryboard,getAudioDuration} from './narratedTimeline.js';
import {STYLE_PRESETS,getStylePreset} from './stylePresets.js';

const $=id=>document.getElementById(id);
const canvas=$('screen'), ctx=canvas.getContext('2d');
const sceneFields={
 line:'text',credit:'credit',speaker:'speaker',partner:'partner',shot:'shot',motion:'cameraMove',focus:'cameraFocus',actorScale:'actorScale',groundLine:'groundLine',strength:'motionStrength',
 mood:'mood',depth:'depth',weather:'weather',weatherStrength:'weatherStrength',lighting:'lighting',entrance:'entrance',lipMode:'lipMode',color:'color',duration:'duration',lead:'voiceDelay',gain:'voiceGain',
 sensitivity:'sensitivity',rate:'rate',pitch:'voicePitch',tone:'voiceTone',energy:'voiceEnergy',
 puppet:'puppet',gesture:'gesture',expression:'expression',blink:'blink'
};
const numeric={strength:[0,100],actorScale:[55,135],groundLine:[52,84],depth:[0,100],weatherStrength:[0,100],duration:[1,120],lead:[0,3],gain:[0,100],sensitivity:[50,180],rate:[75,125],pitch:[-5,5],energy:[0,100]};
function createOfficialProject(){
 const cast=officialCast();
 return {
  kind:'stickman-studio',version:1,cast,scenes:[{...newScene(),...officialProfile(cast[0]),puppet:'stick',shot:'solo'}],
  music:null,narration:null,musicLevel:22,quality:720,aspectRatio:'9:16',captions:true,captionStyle:'Karaokê',videoFormat:'webm'
 };
}
let project=createOfficialProject();
let phoneticAvailable=false,mp4Available=false;
let selected=0,stage=null,stageVersion=0,playback=null,busy=false;
let cropArea=null, drag=null;
let timelineImageFile=null,timelineAudioFile=null,timelineTiles=[],timelineAudioDuration=0,timelineCaptions=[],timelineDurations=[];
const SERIES_STORAGE_KEY='stickman-studio-series-v1';
let seriesArchive=[];
let groqDraft=null;
try{seriesArchive=JSON.parse(localStorage.getItem(SERIES_STORAGE_KEY)||'[]');if(!Array.isArray(seriesArchive))seriesArchive=[]}catch{seriesArchive=[]}
const timelinePlan=()=>$('timelinePlan').value.split(/\r?\n/).map(line=>line.trim().replace(/^\d{1,2}\s*[).:\-–—]\s*/,'')).filter(Boolean).map(line=>{
 const [caption,description]=line.split(/\s*\|\s*/,2);return{caption:caption.trim(),description:(description||caption).trim()};
});

function closeCrop(){
 drag=null;
 cropArea=null;
 for(const id of ['cropOverlay','cropBox','insertCrop','applyCrop','cancelCrop','cropHelp'])$(id).hidden=true;
}

function updateCropBox(){
 const box=$('cropBox');
 box.hidden=!cropArea;
 $('insertCrop').disabled=!cropArea;
 $('applyCrop').disabled=!cropArea;
 if(cropArea){
  box.style.left=`${cropArea.x*100}%`;
  box.style.top=`${cropArea.y*100}%`;
  box.style.width=box.style.height=`${cropArea.size*100}%`;
 }
}

function previewCrop(){
 if(!stage?.[selected])return;
 const scene={...stage[selected],shot:'background',cameraMove:'still'};
 paintFrame(ctx,scene,selected,stage,0,{width:canvas.width,height:canvas.height,ignoreCrop:true,caption:false});
}


function message(text='',error=false){
 $('status').textContent=text;
 $('status').dataset.error=String(error);
}

function dataUrl(blob){
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(reader.result);
  reader.onerror=()=>reject(new Error('Não foi possível ler o arquivo.'));
  reader.readAsDataURL(blob);
 });
}

async function imageData(file){
 const source=await dataUrl(file);
 const image=new Image();
 image.src=source;
 try{await image.decode()}catch{throw new Error('Escolha uma imagem PNG, JPEG ou WebP válida.')}
 const ratio=Math.min(1,960/Math.max(image.width,image.height));
 const reduced=document.createElement('canvas');
 reduced.width=Math.max(1,Math.round(image.width*ratio));
 reduced.height=Math.max(1,Math.round(image.height*ratio));
 reduced.getContext('2d').drawImage(image,0,0,reduced.width,reduced.height);
 return {source:reduced.toDataURL('image/webp',.91),width:image.width,height:image.height};
}

function stop(){
 if(!playback)return;
 cancelAnimationFrame(playback.frame);
 playback.mix?.ctx.close().catch(()=>{});
 playback=null;
 $('playScene').textContent='Ver cena';
 $('playAll').textContent='Ver sequência';
 $('voicePreview').textContent='Ouvir voz ajustada';
}

function invalidate(){
 closeCrop();
 stop();
 stage=null;
 const version=++stageVersion;
 prepareStage(project).then(result=>{
  if(version!==stageVersion)return;
  stage=result;
  if(!playback)paintSelected();
 }).catch(error=>{if(version===stageVersion)message(error.message,true)});
}

function paint(index,elapsed,scenes=stage){
 if(!scenes?.[index]){
  ctx.fillStyle='#0b1018';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  return;
 }
 paintFrame(ctx,scenes[index],index,scenes,elapsed,{width:canvas.width,height:canvas.height,caption:project.captions});
 const absolute=totalTime(project.scenes.slice(0,index))+elapsed;
 $('seek').value=String(absolute);
 $('info').textContent=`Cena ${index+1} de ${scenes.length} · ${absolute.toFixed(1)} / ${totalTime(scenes).toFixed(1)} s`;
}

function paintSelected(){paint(selected,0)}

function renderCast(){
 $('cast').replaceChildren(...project.cast.map((person,index)=>{
  const card=document.createElement('div');
  card.className='studio-person';
  card.innerHTML=`<img alt="" hidden><label class="field">Nome do personagem<input maxlength="36"></label><div class="studio-actions">
   <label class="btn">Enviar 1 ou 3 imagens<input type="file" accept="image/*" multiple hidden></label>
   <button class="btn ghost">Restaurar padrão</button></div><small class="studio-file"></small>`;
  const thumb=card.querySelector('img'),name=card.querySelector('input'),input=card.querySelector('[type=file]');
  if(person.frames[0]){thumb.hidden=false;thumb.src=person.frames[0]}
  name.value=person.name;
  name.onchange=()=>{person.name=name.value.trim()||`Personagem ${index+1}`;name.value=person.name;renderScenes()};
  card.querySelector('small').textContent=person.role|| (person.frames.length===3?'Fechada → entreaberta → aberta':person.frames.length===1?'Movimento corporal':'Personagem desenhado');
  const character=officialPersonality(person);
  if(character){
   const profile=document.createElement('details');
   profile.className='studio-personality';
   const title=document.createElement('summary');
   title.textContent=character.trait;
   const behavior=document.createElement('p');
   behavior.textContent=character.behavior;
   const delivery=document.createElement('p');
   delivery.textContent=character.delivery;
   const line=document.createElement('blockquote');
   line.textContent=character.line;
   profile.append(title,behavior,delivery,line);
   card.append(profile);
  }
  const reset=card.querySelector('button');
  reset.disabled=officialIndex(person)<0;
  reset.onclick=()=>{
   const original=officialIndex(person);
   if(original<0)return;
   project.cast[index]=officialCast()[original];
   renderCast();renderScenes();invalidate();
   message('Identidade visual oficial restaurada.');
  };
  input.onchange=()=>run(async()=>{
   const files=Array.from(input.files);
   if(![1,3].includes(files.length))throw new Error('Escolha uma imagem ou três imagens numeradas na ordem das bocas.');
   files.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
   const frames=[];
   for(const file of files)frames.push(await imageData(file));
   if(frames.some(frame=>frame.width!==frames[0].width||frame.height!==frames[0].height))throw new Error('As três imagens precisam ter as mesmas dimensões.');
   person.frames=frames.map(frame=>frame.source);
   for(const key of ['mouthPatch','mouthSource','blinkFrame','blinkPatch','blinkSource'])delete person[key];
   renderCast();invalidate();message('Personagem atualizado.');
  });
  return card;
 }));
}

function renderScenes(){
 $('scenes').replaceChildren(...project.scenes.map((scene,index)=>{
  const button=document.createElement('button');
  button.className='btn';
  button.setAttribute('aria-current',index===selected?'true':'false');
  button.title=scene.text;
  button.textContent=`${index+1}. ${scene.label||project.cast[scene.speaker].name} · ${scene.duration.toFixed(1)} s`;
  button.onclick=()=>{selected=index;closeCrop();stop();renderScenes();paintSelected()};
  return button;
 }));
 const scene=project.scenes[selected];
 $('edit').hidden=!scene;
 $('emptySceneHint').hidden=!!scene;
 for(const panel of document.querySelectorAll('[data-needs-scene]'))panel.hidden=!scene;
 $('seek').max=totalTime(project.scenes)||1;
 for(const id of ['playScene','playAll','render','markCrop','voicePreview'])$(id).disabled=!scene;
 $('resetCrop').hidden=!scene?.crop;
 if(!scene)return;
 $('speaker').replaceChildren(...project.cast.map((person,index)=>new Option(person.name,index)));
 $('partner').replaceChildren(new Option('Automático',-1),...project.cast
  .map((person,index)=>index===scene.speaker?null:new Option(person.name,index)).filter(Boolean));
 $('partnerField').hidden=scene.shot!=='duo'||project.cast.length<2;
 for(const [id,key] of Object.entries(sceneFields)){
  if($(id).type==='checkbox')$(id).checked=scene[key]??true;
  else $(id).value=scene[key]??newScene()[key]??'';
 }
 const articulated=scene.puppet==='stick'||scene.puppet==='illustrated';
 for(const id of ['gesture','expression','blink'])$(id).disabled=!articulated;
 $('voicePreview').disabled=!scene.audioUrl&&!project.narration?.url;
 $('gesture').title=articulated?'':'Selecione um modo articulado.';
 const speaker=project.cast[scene.speaker];
 $('voiceIdentity').textContent=`Voz de ${speaker.name}`;
 const character=officialPersonality(speaker);
 $('writingHint').hidden=!character||scene.shot==='background';
 $('writingHint').textContent=character?`${character.trait}. ${character.delivery} Frase típica: “${character.line}”`:'';
 $('up').disabled=selected===0;
 $('down').disabled=selected===project.scenes.length-1;
 $('clearBg').disabled=!scene.background;
 $('clearFg').disabled=!scene.foreground;
 $('fgName').textContent=scene.fgName||'Sem primeiro plano';
 $('phonetic').disabled=!scene.audioUrl||!phoneticAvailable;
 $('lipMode').options[1].disabled=!scene.mouthCues?.length;
 $('lipStatus').textContent=scene.mouthCues?.length?'Análise disponível':phoneticAvailable?'Envie uma fala para analisar':'Rhubarb e FFmpeg necessários para analisar';
 $('clearVoice').disabled=!scene.audioUrl;
 $('bgName').textContent=scene.bgName||'Fundo por cor';
 $('voiceName').textContent=scene.audioUrl?`${scene.audioName} · ${scene.audioLen.toFixed(1)} s`:'Sem fala';
 updateOutputs();
}

function updateOutputs(){
 const pitch=Number($('pitch').value);
 $('pitchValue').textContent=pitch?`${pitch>0?'+':''}${pitch} semitons`:'Original';
 for(const id of ['gain','sensitivity','rate','musicLevel','depth','energy','weatherStrength','actorScale','groundLine'])$(`${id}Value`).textContent=`${$(id).value}%`;
}

function renderAll(){
 renderCast();renderScenes();
 $('musicName').textContent=project.music?.name||'Sem trilha';
 $('clearMusic').disabled=!project.music;
 for(const key of ['musicLevel','quality'])$(key).value=project[key];
 $('aspectRatio').value=project.aspectRatio||'9:16';
 $('productionFormat').value=project.aspectRatio||'9:16';
 $('captions').checked=project.captions;
 $('captionStyle').value=project.captionStyle;
 updateViral();
 $('videoFormat').value=project.videoFormat||'webm';
 if(project.narration?.url){
  $('timelineAudioName').textContent=`Faixa no projeto: ${project.narration.name||'Narração'}`;
  $('timelineDuration').textContent=`Narração salva · ${Number(project.narration.duration||0).toFixed(1)} s`;
 }else if(!timelineAudioFile){
  $('timelineAudioName').textContent='Nenhuma narração selecionada';
  $('timelineDuration').textContent='';
 }
 updateFormat();
 updateOutputs();invalidate();
}

function timelineHint(text,error=false){
 $('timelineHint').textContent=text;
 $('timelineHint').dataset.error=String(error);
}

const productionStageNames=['ESCOLHA O ESTILO','ROBÔ GUIADO','MONTE O PROMPT','TIMELINE E VÍDEO'];
function showProductionStage(value,scroll=false){
 const stage=Math.max(1,Math.min(4,Number(value)||1));
 for(const panel of document.querySelectorAll('[data-production-panel]'))panel.hidden=Number(panel.dataset.productionPanel)!==stage;
 for(const link of document.querySelectorAll('[data-production-stage]')){
  if(Number(link.dataset.productionStage)===stage)link.setAttribute('aria-current','step');
  else link.removeAttribute('aria-current');
 }
 $('productionStepLabel').textContent=`ETAPA ${stage} DE 4 · ${productionStageNames[stage-1]}`;
 const progress=$('.production-progress [role="progressbar"]');
 progress.setAttribute('aria-valuenow',String(stage));
 $('productionStepProgress').style.width=`${stage*25}%`;
 if(scroll){
  const target=document.querySelector(`[data-production-panel="${stage}"]`);
  target?.scrollIntoView({behavior:'smooth',block:'start'});
 }
}
function applyVisualPreset(id){
 const preset=getStylePreset(id);
 if(preset.id==='custom'){
  $('productionStyleDescription').textContent='Direção personalizada. Edite o nome e as instruções de arte abaixo.';
  return;
 }
 $('productionStyle').value=preset.name;
 $('productionStyleNotes').value=preset.direction;
 $('productionStyleDescription').textContent=`${preset.summary} · ${preset.engine}. Este preset orienta o roteiro e os prompts; a montagem e a animação continuam no motor local do Estúdio.`;
}
const styleSelect=$('productionStylePreset');
styleSelect.replaceChildren(
 new Option('Escolha um estilo visual',''),
 ...['A · Direção para vídeo e imagem','B · Direção para animação local'].map((label,groupIndex)=>{
  const group=document.createElement('optgroup');group.label=label;
  for(const style of STYLE_PRESETS.filter(item=>item.id.startsWith(groupIndex===0?'a':'b')))group.append(new Option(style.name,style.id));
  return group;
 }),
 new Option('Personalizado','custom')
);
styleSelect.value='b4';applyVisualPreset('b4');
styleSelect.onchange=()=>applyVisualPreset(styleSelect.value);
$('productionStyle').oninput=()=>{styleSelect.value='custom';applyVisualPreset('custom')};
document.querySelectorAll('[data-production-stage]').forEach(link=>link.onclick=event=>{
 event.preventDefault();showProductionStage(link.dataset.productionStage,true);
});
document.querySelectorAll('[data-stage-next],[data-stage-prev]').forEach(button=>button.onclick=()=>{
 showProductionStage(button.dataset.stageNext||button.dataset.stagePrev,true);
});
showProductionStage(1);

function renderTimelineRows(){
 const preview=$('timelinePreview');
 preview.hidden=!timelineTiles.length;
 preview.replaceChildren(...timelineTiles.map((tile,index)=>{
  const card=document.createElement('div');card.className='timeline-take';
  const image=document.createElement('img');image.src=tile.src;image.alt=`Prévia do take ${String(index+1).padStart(2,'0')}`;
  image.style.aspectRatio=String(tile.aspect||9/16).replace(':',' / ');
  const number=document.createElement('strong');number.textContent=`Take ${String(index+1).padStart(2,'0')}`;
  const captionLabel=document.createElement('label');captionLabel.className='field';captionLabel.textContent='Legenda curta';
  const caption=document.createElement('input');caption.type='text';caption.maxLength=120;caption.value=timelineCaptions[index]||'';caption.placeholder='Uma linha por take';
  caption.oninput=()=>{timelineCaptions[index]=caption.value};captionLabel.append(caption);
  const durationLabel=document.createElement('label');durationLabel.className='field';durationLabel.textContent=index===timelineTiles.length-1?'Duração (s) · restante':'Duração (s)';
  const duration=document.createElement('input');duration.type='number';duration.min='1';duration.max='120';duration.step='.1';duration.value=(timelineDurations[index]||4).toFixed(1);
  duration.disabled=index===timelineTiles.length-1;
  duration.onchange=()=>{
   const fixed=timelineDurations.slice(0,-1).reduce((sum,value,i)=>sum+(i===index?0:value),0);
   const max=Math.max(1,timelineAudioDuration-fixed-1);
   timelineDurations[index]=Math.min(max,Math.max(1,Number(duration.value)||1));
   timelineDurations[timelineDurations.length-1]=Math.max(1,timelineAudioDuration-timelineDurations.slice(0,-1).reduce((sum,value)=>sum+value,0));
   renderTimelineRows();
  };
  durationLabel.append(duration);
  card.append(image,number,captionLabel,durationLabel);return card;
 }));
 const sum=timelineDurations.reduce((a,b)=>a+b,0);
 $('timelineDuration').textContent=timelineAudioDuration?`Narração ${timelineAudioDuration.toFixed(1)} s · takes ${sum.toFixed(1)} s · o último take fecha a duração.`:'';
 $('importTimeline').disabled=!(timelineTiles.length&&timelineAudioFile&&timelineAudioDuration>0);
 $('copyTimelinePrompt').disabled=!(timelineTiles.length||$('timelineStory').value.trim()||timelinePlan().length);
}

async function rebuildTimelineCropForFormat(){
 if(!timelineImageFile||!timelineTiles.length)return false;
 timelineTiles=await cropStoryboard(timelineImageFile,{columns:$('timelineColumns').value,rows:$('timelineRows').value,headerPct:$('timelineHeader').value,gutterPct:$('timelineGutter').value,aspectRatio:project.aspectRatio});
 renderTimelineRows();
 timelineHint(`Prévia refeita para o formato ${project.aspectRatio}. Confira o enquadramento dos takes.`);
 return true;
}

function setTimelineDurations(){
 const n=timelineTiles.length;if(!n)return;
 if(timelineAudioDuration>0){
  const per=timelineAudioDuration/n;
  timelineDurations=Array.from({length:n},(_,i)=>i===n-1?timelineAudioDuration-per*(n-1):per);
 }else timelineDurations=Array(n).fill(4);
 renderTimelineRows();
}

function productionBrief(){
 return [
  `Tema: ${$('productionTitle').value.trim()||'definir título'}`,
  `Protagonista: ${$('productionHero').value.trim()||$('productionCharacter').value.trim()}`,
  `Local: ${$('productionPlace').value.trim()||'definir local'}`,
  `Conflito: ${$('productionConflict').value.trim()||'definir conflito'}`,
  `Virada: ${$('productionTurn').value.trim()||'sem virada especificada'}`,
  `Final: ${$('productionEnding').value.trim()||'definir final'}`
 ].join('\n');
}

function persistSeriesArchive(){
 try{localStorage.setItem(SERIES_STORAGE_KEY,JSON.stringify(seriesArchive))}
 catch{throw new Error('Não foi possível salvar a playlist no armazenamento deste navegador. Libere espaço e tente novamente.')}
}
function findSeries(id){return seriesArchive.find(item=>item.id===id)}
function refreshSeriesSelect(selectedId=$('seriesSelect').value){
 const select=$('seriesSelect');
 select.replaceChildren(new Option('Nova série',''),...seriesArchive.map(item=>{
  const last=item.episodes?.at(-1)?.number||0;
  return new Option(`${item.title||'Série sem título'} · último ep. ${last}`,item.id);
 }));
 select.value=selectedId&&findSeries(selectedId)?selectedId:'';
}
function selectSeries(id){
 const item=findSeries(id);
 if(!item){
  $('seriesEpisode').value='1';$('seriesContinuity').value='';
  $('seriesStatus').textContent='Nova série: o primeiro roteiro será salvo como episódio 1.';
  $('generateGroqScript').textContent='Gerar roteiro do episódio 1';
  return;
 }
 $('productionTitle').value=item.title||'';$('productionHero').value=item.hero||'';
 $('productionPlace').value=item.place||'';$('productionConflict').value=item.conflict||'';
 $('productionTurn').value=item.turn||'';$('productionEnding').value=item.ending||'';
 $('productionTone').value=item.tone||'Suspense / sobrevivência';
 if(item.duration)$('productionLength').value=String(item.duration);
 if(item.style){$('productionStyle').value=item.style;styleSelect.value='custom';applyVisualPreset('custom')}
 if(item.artDirection)$('productionStyleNotes').value=item.artDirection;
 if(item.fixedCharacter)$('productionCharacter').value=item.fixedCharacter;
 const episodes=item.episodes||[],last=episodes.at(-1),nextNumber=(last?.number||0)+1;
 $('seriesEpisode').value=String(nextNumber);
 const recent=episodes.slice(-5).map(ep=>`EPISÓDIO ${ep.number} — ${ep.title}\nResumo: ${ep.summary}\nGancho deixado: ${ep.nextEpisodeHook||'não informado'}\nFios em aberto: ${(ep.unresolvedThreads||[]).join('; ')||'nenhum registrado'}`).join('\n\n');
 $('seriesContinuity').value=[item.continuityBible?`Bíblia de continuidade: ${item.continuityBible}`:'',recent?`Histórico recente:\n${recent}`:''].filter(Boolean).join('\n\n').slice(0,3000);
 $('seriesStatus').textContent=`Você está na série “${item.title}”, com ${episodes.length} episódio(s). O próximo é o episódio ${nextNumber}; o roteiro manterá o gancho e os elementos registrados.`;
 $('generateGroqScript').textContent=`Gerar roteiro do episódio ${nextNumber}`;
}
refreshSeriesSelect('');
$('seriesSelect').onchange=()=>{groqDraft=null;$('applyGroqScript').disabled=true;selectSeries($('seriesSelect').value)};
$('seriesEpisode').oninput=()=>{
 const number=Math.max(1,Number($('seriesEpisode').value)||1);
 $('generateGroqScript').textContent=`Gerar roteiro do episódio ${number}`;
 if(!$('seriesSelect').value&&number>1)$('seriesStatus').textContent=`Série existente: o episódio ${number} será cadastrado agora. Resuma os episódios anteriores no campo de continuidade para orientar o Groq.`;
 else if(!$('seriesSelect').value)$('seriesStatus').textContent='Nova série: o primeiro roteiro será salvo como episódio 1.';
};

function parseGroqDraft(raw){
 let text=String(raw||'').trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
 let draft;
 try{draft=JSON.parse(text)}catch{
  const start=text.indexOf('{'),end=text.lastIndexOf('}');
  if(start<0||end<=start)throw new Error('A resposta do Groq não veio no formato esperado. Tente gerar novamente.');
  try{draft=JSON.parse(text.slice(start,end+1))}catch{throw new Error('O roteiro veio incompleto ou inválido. Tente gerar novamente.')}
 }
 if(typeof draft.narration!=='string'||!draft.narration.trim()||!Array.isArray(draft.storyboard)||!draft.storyboard.length){
  throw new Error('A resposta não trouxe narração e storyboard completos. Tente gerar novamente.');
 }
 draft.storyboard=draft.storyboard.filter(take=>take&&typeof take==='object').map((take,index)=>({
  caption:String(take.caption||`Take ${index+1}`).trim(),visual:String(take.visual||take.description||take.caption||'').trim(),
  shot:String(take.shot||'').trim(),camera:String(take.camera||'').trim()
 }));
 if(!draft.storyboard.length)throw new Error('O storyboard retornado não contém takes válidos.');
 draft.unresolved_threads=Array.isArray(draft.unresolved_threads)?draft.unresolved_threads.map(String):[];
 return draft;
}
function formatGroqDraft(draft,seriesTitle,episodeNumber){
 const title=String(draft.episode_title||`Episódio ${episodeNumber}`).trim();
 const takes=draft.storyboard.map((take,index)=>`${String(index+1).padStart(2,'0')} · ${take.caption}\n${take.visual}${take.shot?`\nEnquadramento: ${take.shot}`:''}${take.camera?`\nCâmera: ${take.camera}`:''}`).join('\n\n');
 return `SÉRIE: ${seriesTitle} · EPISÓDIO ${episodeNumber}: ${title}\n\nGANCHO DE ABERTURA\n${draft.opening_hook||''}\n\nNARRAÇÃO\n${draft.narration}\n\nPLANO DE ÁUDIO\n${draft.audio_plan||'Trilha e efeitos alinhados aos momentos de tensão e virada.'}\n\nSTORYBOARD\n${takes}\n\nRESUMO DO EPISÓDIO\n${draft.episode_summary||''}\n\nFIOS EM ABERTO\n${draft.unresolved_threads.join('\n')||'Nenhum.'}\n\nGANCHO PARA O PRÓXIMO EPISÓDIO\n${draft.next_episode_hook||''}\n\nBÍBLIA DE CONTINUIDADE\n${draft.continuity_bible||''}`;
}

$('generateGroqScript').onclick=()=>run(async()=>{
 const apiKey=$('groqApiKey').value.trim();
 if(!apiKey)throw new Error('Informe a chave da API Groq para gerar o roteiro.');
 const seriesTitle=$('productionTitle').value.trim();
 if(!seriesTitle)throw new Error('Informe o título da série ou tema.');
 const existing=findSeries($('seriesSelect').value),episodeNumber=Math.max(1,Number($('seriesEpisode').value)||1);
 if(existing&&episodeNumber<=(existing.episodes?.at(-1)?.number||0))throw new Error(`O próximo episódio desta série é ${(existing.episodes?.at(-1)?.number||0)+1}. Selecione esse número para manter a sequência.`);
 const seconds=Number($('productionLength').value)||30,wordCount=Math.round(seconds*2.45);
 const takeCount=Math.max(5,Math.min(24,Math.round(seconds/12)));
 const brief={series:seriesTitle,episode:episodeNumber,protagonist:$('productionHero').value.trim(),place:$('productionPlace').value.trim(),conflict:$('productionConflict').value.trim(),turn:$('productionTurn').value.trim(),ending:$('productionEnding').value.trim(),tone:$('productionTone').value,duration_seconds:seconds,target_words:wordCount,take_count:takeCount,visual_style:$('productionStyle').value,art_direction:$('productionStyleNotes').value.trim(),fixed_character:$('productionCharacter').value.trim(),continuity_notes:$('seriesContinuity').value.trim()};
 const system=`Você é roteirista e supervisor de continuidade de séries curtas em vídeo. Escreva em português brasileiro, com ritmo cinematográfico, frases claras e ganchos fortes. Responda SOMENTE com um objeto JSON válido, sem markdown e sem texto fora do JSON. Use estas chaves: series_title (string), episode_number (number), episode_title (string), opening_hook (string), narration (string), audio_plan (string), storyboard (array de ${takeCount} objetos com caption, visual, shot e camera), episode_summary (string), unresolved_threads (array de strings), next_episode_hook (string) e continuity_bible (string). A narração deve ter aproximadamente ${wordCount} palavras, compatível com ${seconds} segundos; pode marcar brevemente a intenção vocal com [serio], [tenso], [confiante] etc. Comece com um gancho nos primeiros segundos, avance sem recapitulação longa, respeite fatos e continuidade já estabelecidos, não contradiga o personagem nem resolva mistérios em aberto sem motivo. O storyboard deve seguir a ordem exata da narração; cada take precisa ter legenda curta em português e descrição visual concreta, com planos variados. Termine este episódio com uma consequência ou pergunta dramática e deixe um gancho específico para o seguinte. A bíblia de continuidade deve registrar protagonista, cenário, ferimentos/objetos, fatos confirmados e regras que não podem mudar.`;
 const user=`BRIEFING DO EPISÓDIO:\n${JSON.stringify(brief,null,2)}\n\nPara série já existente, mantenha os pontos abaixo e faça o próximo episódio avançar a história, sem repetir cenas já usadas. Para série nova, estabeleça uma base consistente que permita continuar depois.\n\nO storyboard precisa ter exatamente ${takeCount} takes. O campo narration contém somente o texto falado, sem instruções de câmera, música ou efeitos.`;
 $('groqStatus').textContent=`Gerando episódio ${episodeNumber} com ${$('groqModel').value.trim()||'llama-3.3-70b-versatile'}…`;
 const response=await fetch('/api/groq/script',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey,model:$('groqModel').value.trim(),messages:[{role:'system',content:system},{role:'user',content:user}]})});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error||`Falha na API Groq (HTTP ${response.status}).`);
 const draft=parseGroqDraft(result.text),record=existing||{id:`series-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,title:seriesTitle,episodes:[]};
 record.title=seriesTitle;record.hero=brief.protagonist;record.place=brief.place;record.conflict=brief.conflict;record.turn=brief.turn;record.ending=brief.ending;record.tone=brief.tone;record.duration=seconds;record.style=brief.visual_style;record.artDirection=brief.art_direction;record.fixedCharacter=brief.fixed_character;
 record.continuityBible=String(draft.continuity_bible||'').slice(0,5000);record.updatedAt=new Date().toISOString();record.episodes=record.episodes||[];
 const episode={number:episodeNumber,title:String(draft.episode_title||`Episódio ${episodeNumber}`),openingHook:String(draft.opening_hook||''),summary:String(draft.episode_summary||''),unresolvedThreads:draft.unresolved_threads,nextEpisodeHook:String(draft.next_episode_hook||''),continuityBible:record.continuityBible,narration:draft.narration,storyboard:draft.storyboard};
 record.episodes=record.episodes.filter(item=>item.number!==episodeNumber);record.episodes.push(episode);record.episodes.sort((a,b)=>a.number-b.number);
 if(!existing)seriesArchive.push(record);
 persistSeriesArchive();
 groqDraft={draft,seriesTitle,episodeNumber,seriesId:record.id};
 $('groqScriptOutput').value=formatGroqDraft(draft,seriesTitle,episodeNumber);
 $('applyGroqScript').disabled=false;$('groqStatus').textContent=`Episódio ${episodeNumber} salvo na playlist “${seriesTitle}”. Próximo: episódio ${episodeNumber+1}.`;
 refreshSeriesSelect(record.id);selectSeries(record.id);$('seriesEpisode').value=String(episodeNumber+1);
 $('generateGroqScript').textContent=`Gerar roteiro do episódio ${episodeNumber+1}`;
});
$('applyGroqScript').onclick=()=>{
 if(!groqDraft)return;
 const {draft,seriesTitle,episodeNumber}=groqDraft;
 $('timelineTitle').value=`${seriesTitle} — Ep. ${episodeNumber}: ${draft.episode_title||`Episódio ${episodeNumber}`}`;
 $('timelineStory').value=draft.narration;
 $('timelinePlan').value=draft.storyboard.map((take,index)=>`${String(index+1).padStart(2,'0')}: ${take.caption} | ${take.visual}${take.shot?` · ${take.shot}`:''}${take.camera?` · Câmera: ${take.camera}`:''}`).join('\n');
 $('timelineCharacter').value=`${$('productionCharacter').value.trim()}. Protagonista: ${$('productionHero').value.trim()}. Estilo: ${$('productionStyle').value.trim()}. ${$('productionStyleNotes').value.trim()}`.trim();
 $('timelineStory').dispatchEvent(new Event('input',{bubbles:true}));$('timelinePlan').dispatchEvent(new Event('input',{bubbles:true}));
 showProductionStage(4,true);$('groqStatus').textContent='Roteiro e storyboard enviados para a etapa de timeline. Confira as informações antes de montar o vídeo.';
};

$('buildStoryPrompt').onclick=()=>{
 const seconds=Number($('productionLength').value)||30,words=Math.round(seconds*2.45);
 const currentSeries=findSeries($('seriesSelect').value),episodeNumber=Math.max(1,Number($('seriesEpisode').value)||1);
 const prompt=`Escreva uma narração original em português do Brasil para um vídeo de aproximadamente ${seconds} segundos (cerca de ${words} palavras), com tom ${$('productionTone').value.toLowerCase()}.\n\n${productionBrief()}\n\n${currentSeries?`Série: ${currentSeries.title}. Gere o episódio ${episodeNumber}, continuando o histórico e os ganchos abaixo sem contradizer a continuidade.\n${$('seriesContinuity').value.trim()}\n\n`:''}Direção visual: ${$('productionStyle').value}. ${$('productionStyleNotes').value.trim()}\nPersonagem constante: ${$('productionCharacter').value.trim()}\n\nEntregue em blocos fáceis de revisar: (1) ideia central e progressão em 3 atos; (2) narração final com frases curtas e gancho inicial; (3) plano de áudio com emoção da voz, trilha, ambiente e efeitos pontuais; (4) storyboard numerado com uma ação por take, legenda curta, enquadramento e movimento de câmera. Considere uma amostra inicial de 20 segundos antes da sequência completa. Não inclua instruções de áudio ou câmera no texto falado. Mantenha personagem, roupa, proporção e estilo consistentes; encerre com uma frase conclusiva e indique um gancho concreto para o próximo episódio.`;
 $('productionStoryPrompt').value=prompt;
 $('copyStoryPrompt').disabled=false;
 message('Briefing organizado. Gere o texto no serviço de IA que preferir e cole a narração no campo da timeline.');
};
$('copyStoryPrompt').onclick=()=>run(async()=>{
 const prompt=$('productionStoryPrompt').value.trim();
 if(!prompt)throw new Error('Prepare primeiro o prompt do roteiro.');
 await navigator.clipboard.writeText(prompt);
 message('Prompt do roteiro copiado.');
});
$('applyProductionBrief').onclick=()=>{
 $('timelineTitle').value=$('productionTitle').value.trim();
 $('timelineStory').value=productionBrief();
 $('timelineCharacter').value=`${$('productionCharacter').value.trim()}. Estilo: ${$('productionStyle').value.trim()}. ${$('productionStyleNotes').value.trim()}`;
 $('timelineStory').dispatchEvent(new Event('input',{bubbles:true}));
 $('timelineCharacter').dispatchEvent(new Event('input',{bubbles:true}));
 $('aspectRatio').value=$('productionFormat').value;
 project.aspectRatio=$('productionFormat').value;updateFormat();invalidate();
 if($('productionCaption').value==='nenhuma')project.captions=false;
 else{project.captions=true;project.captionStyle=$('productionCaption').value==='cena'?'Clássico':'Karaokê';}
 $('captions').checked=project.captions;$('captionStyle').value=project.captionStyle;
 showProductionStage(3,true);
 message('Briefing aplicado. Revise formato e acabamento nesta etapa.');
};

$('timelineImage').onchange=()=>{
 timelineImageFile=$('timelineImage').files[0]||null;
 $('timelineImage').value='';
 $('timelineImageName').textContent=timelineImageFile?.name||'Nenhuma grade selecionada';
 $('previewTimeline').disabled=!timelineImageFile;
 timelineTiles=[];timelineDurations=[];renderTimelineRows();
 if(!timelineImageFile){timelineCaptions=[];renderTimelineRows();return}
 timelineHint('Clique em “Separar e pré-visualizar takes” para revisar os quadros.');
};
$('previewTimeline').onclick=()=>run(async()=>{
 if(!timelineImageFile)throw new Error('Escolha primeiro uma imagem da timeline.');
 message('Separando os quadros da grade…');
 const next=await cropStoryboard(timelineImageFile,{columns:$('timelineColumns').value,rows:$('timelineRows').value,headerPct:$('timelineHeader').value,gutterPct:$('timelineGutter').value,aspectRatio:$('productionFormat').value});
 timelineTiles=next;
 const plan=timelinePlan();
 timelineCaptions=next.map((_,i)=>plan[i]?.caption||timelineCaptions[i]||`Take ${String(i+1).padStart(2,'0')}`);
 setTimelineDurations();
 timelineHint(`${next.length} quadros separados na ordem da grade. Revise as legendas e os tempos antes de importar.`);
 message('Prévia da timeline pronta.');
});
for(const id of ['timelineColumns','timelineRows','timelineHeader','timelineGutter'])$(id).onchange=()=>{
 timelineTiles=[];timelineDurations=[];renderTimelineRows();
 timelineHint('A configuração da grade mudou. Separe os takes novamente para atualizar a prévia.');
 $('copyTimelinePrompt').disabled=!(timelineTiles.length||$('timelineStory').value.trim()||timelinePlan().length);
};
$('timelineAudio').onchange=()=>run(async()=>{
 const file=$('timelineAudio').files[0];$('timelineAudio').value='';if(!file)return;
 message('Lendo a duração da narração…');
 const duration=await getAudioDuration(file);
 timelineAudioFile=file;timelineAudioDuration=duration;
 $('timelineAudioName').textContent=file.name;
 if(timelineTiles.length)setTimelineDurations();else renderTimelineRows();
 timelineHint(timelineTiles.length?'Confira a divisão da duração e ajuste os limites dos takes.':'Envie a grade da timeline e separe os quadros.');
 message(`Narração carregada · ${duration.toFixed(1)} s.`);
});
$('timelineCartesiaVoice').onclick=()=>run(async()=>{
 const text=$('timelineStory').value.trim(),apiKey=$('cartesiaApiKey').value.trim(),voiceId=$('cartesiaVoice').value;
 if(!text)throw new Error('Cole a narração final no campo “Resumo ou texto da narração”.');
 if(!apiKey||!voiceId)throw new Error('Na aba Áudio, selecione Cartesia, informe a chave API e busque uma voz.');
 message('Gerando a narração da timeline na Cartesia…');
 const blob=await synthesizeCartesia({text,apiKey,voiceId,modelId:$('cartesiaModel').value,language:$('cartesiaLanguage').value,rate:1,emotion:$('cartesiaEmotion').value});
 const file=new File([blob],`narracao-cartesia-${Date.now()}.wav`,{type:'audio/wav'});
 const duration=await getAudioDuration(file);
 timelineAudioFile=file;timelineAudioDuration=duration;
 $('timelineAudioName').textContent=`${file.name} · Cartesia`;
 if(timelineTiles.length)setTimelineDurations();else renderTimelineRows();
 timelineHint(timelineTiles.length?'Narração Cartesia pronta. Revise a divisão dos tempos.':'Narração Cartesia pronta. Agora envie a grade da timeline.');
 message(`Narração Cartesia pronta · ${duration.toFixed(1)} s.`);
});

$('copyTimelinePrompt').onclick=()=>run(async()=>{
 const title=$('timelineTitle').value.trim()||'NOVA HISTÓRIA';
 const story=$('timelineStory').value.trim();
 const description=$('timelineCharacter').value.trim()||'o mesmo protagonista em todos os quadros';
 const captionMode=$('productionCaption').value==='nenhuma'?'sem texto sobre a imagem':$('productionCaption').value==='cena'?'legendas curtas por take':'legendas curtas para montagem com destaque palavra a palavra';
 const productionNotes=`\nDireção de arte: ${$('productionStyle').value}. ${$('productionStyleNotes').value}\nFormato final do vídeo: ${$('productionFormat').value}.\nLegenda: ${captionMode}; cor de destaque ${$('productionHighlight').value}.\nTrilha desejada: ${$('productionMusic').value}. Efeitos sonoros: ${$('productionSfx').checked?'sim, nos momentos indicados pela ação':'não'}.`;
 const columns=Math.max(1,Number($('timelineColumns').value)||3),rows=Math.max(1,Number($('timelineRows').value)||2),count=columns*rows,plan=timelinePlan();
 const panels=Array.from({length:count},(_,i)=>{
  const fallback=timelineCaptions[i]||`Take ${i+1}`,label=plan[i]?.caption||fallback,visual=plan[i]?.description||label;
  return`${String(i+1).padStart(2,'0')} legenda “${label}”: ${visual}. Mantenha o personagem consistente e varie o enquadramento como num filme.`;
 }).join('\n');
 const prompt=`Crie uma única imagem storyboard horizontal 3:2 intitulada “TIMELINE DE TAKES — ${title.toLocaleUpperCase('pt-BR')}”. Use uma grade exata de ${columns} colunas por ${rows} linhas, numerada em ordem de leitura. Anexei uma referência visual: use-a somente para traço, cores, luz e layout, sem copiar a história. Ilustração 2D de quadrinhos cinematográficos, traço expressivo, luz dramática e paleta coerente. Personagem consistente: ${description}.${story?`\nHistória/narração: ${story}`:''}${productionNotes}\nLegendas curtas em português, exatamente como fornecidas.\n${panels}\nNa montagem, use câmera lenta e suave no estilo Ken Burns: alternar aproximações discretas, panorâmicas curtas e planos de respiro, com cortes secos entre takes; sem tremor nem zoom brusco.\nNão adicione quadros, palavras ou números extras.`;
 try{await navigator.clipboard.writeText(prompt);timelineHint('Prompt copiado. Cole-o na ferramenta de imagem que você usa na nuvem.');message('Prompt da timeline copiado.');}
 catch{throw new Error('O navegador não permitiu copiar o prompt. Verifique as permissões de área de transferência.');}
});
$('copyPublishingKit').onclick=()=>run(async()=>{
 const title=$('timelineTitle').value.trim()||$('productionTitle').value.trim()||'Vídeo Stickman';
 const story=$('timelineStory').value.trim()||productionBrief();
 const shots=timelinePlan().map((item,index)=>`${String(index+1).padStart(2,'0')}. ${item.caption} — ${item.description}`).join('\n');
 const prompt=`Prepare o kit de publicação para o vídeo “${title}”, em português do Brasil.\n\nHistória/narração:\n${story}\n\nDireção visual: ${$('productionStyle').value}. ${$('productionStyleNotes').value.trim()}\nFormato final: ${$('productionFormat').value}.\nTakes:\n${shots||'Use os acontecimentos principais da narração.'}\n\nEntregue: (1) três opções de título para YouTube; (2) descrição do YouTube com chamada clara e hashtags relevantes; (3) uma legenda curta com hashtags para TikTok; (4) uma legenda adaptada para Facebook; (5) comentário fixado para YouTube; (6) prompt de miniatura coerente com o estilo, no formato adequado à plataforma. Não invente fatos, mantenha o tom da história e deixe todo o texto pronto para edição antes da postagem.`;
 await navigator.clipboard.writeText(prompt);
 $('publishingKitStatus').textContent='Prompt copiado. Revise e edite os textos antes de publicar.';
 message('Prompt do kit de publicação copiado.');
});
for(const id of ['timelineTitle','timelineStory','timelinePlan','timelineCharacter'])$(id).oninput=()=>{
 $('copyTimelinePrompt').disabled=!(timelineTiles.length||$('timelineStory').value.trim()||timelinePlan().length);
};

$('importTimeline').onclick=()=>run(async()=>{
 if(!timelineTiles.length||!timelineAudioFile)throw new Error('Envie a grade e a narração antes de importar.');
 if(timelineAudioDuration<timelineTiles.length)throw new Error('A narração precisa ter pelo menos um segundo por take. Reduza a grade ou envie uma narração mais longa.');
 if(project.narration?.url&&!confirm('Este projeto já tem uma narração de timeline. Substituir essa faixa pela nova?'))return;
 const oldScenes=project.scenes;
 const empty=oldScenes.length===1&&!oldScenes[0].text&&!oldScenes[0].background&&!oldScenes[0].audioUrl;
 if(!empty&&oldScenes.length&&!confirm('Os takes serão adicionados ao final da sequência atual. Continuar?'))return;
 const narrationUrl=await dataUrl(timelineAudioFile);
 const start=empty?0:totalTime(oldScenes);
 const newScenes=timelineTiles.map((tile,index)=>{
  const duration=timelineDurations[index]||timelineAudioDuration/timelineTiles.length;
  const cameraPlan=[
   {move:'in',focus:'center',strength:38},{move:'left',focus:'left',strength:34},
   {move:'push',focus:'right',strength:32},{move:'right',focus:'right',strength:34},
   {move:'in',focus:'left',strength:38},{move:'out',focus:'center',strength:30}
  ][index%6];
  return {...newScene(timelineCaptions[index]||''),...(officialProfile(project.cast[0])||{}),speaker:0,partner:-1,shot:'background',cameraMove:cameraPlan.move,cameraFocus:cameraPlan.focus,motionStrength:cameraPlan.strength,background:tile.src,bgName:`Take ${String(index+1).padStart(2,'0')}`,duration,speech:{start:0,end:duration}};
 });
 project.scenes=empty?newScenes:[...oldScenes,...newScenes];
 project.narration={url:narrationUrl,name:timelineAudioFile.name,duration:timelineAudioDuration,start};
 project.aspectRatio=$('productionFormat').value||project.aspectRatio||'9:16';
 project.captions=$('productionCaption').value!=='nenhuma';
 project.captionStyle=$('productionCaption').value==='cena'?'Clássico':'Karaokê';
 $('aspectRatio').value=project.aspectRatio;$('captions').checked=project.captions;$('captionStyle').value=project.captionStyle;
 selected=empty?0:oldScenes.length;
 renderAll();
 const tab=$('tab-scene');selectSettingsTab(tab);
 message(`${newScenes.length} takes adicionados. Revise a ordem e o movimento, depois exporte o vídeo.`);
 timelineHint('Timeline integrada à sequência. Você pode continuar ajustando cada cena no painel Cenas.');
});

async function run(action){
 if(busy)return;
 busy=true;stop();
 const locked=[...document.querySelectorAll('.studio-nav,.studio-hero,.studio-controls,.studio-monitor .studio-actions,#seek')];
 locked.forEach(element=>element.inert=true);
 try{await action()}catch(error){message(error.message,true)}
 finally{busy=false;locked.forEach(element=>element.inert=false)}
}

function changeSceneList(){
 renderScenes();invalidate();
}

function append(scenes){
 selected=project.scenes.length;
 project.scenes.push(...scenes);
 changeSceneList();
}

for(const [id,key] of Object.entries(sceneFields)){
 const input=$(id);
 input.oninput=()=>{if(['gain','sensitivity','rate','depth','pitch','energy','weatherStrength','actorScale','groundLine'].includes(id))updateOutputs()};
 input.onchange=()=>{
  const scene=project.scenes[selected],limits=numeric[id];
  if(!scene)return;
  const value=id==='speaker'||id==='partner'?Number(input.value):input.type==='checkbox'?input.checked:
   limits?Math.min(limits[1],Math.max(limits[0],Number(input.value)||0)):input.value;
  scene[key]=value;
  if(scene.partner===scene.speaker)scene.partner=-1;
  if(id==='speaker'&&!scene.audioUrl){
   const profile=officialProfile(project.cast[scene.speaker]);
   if(profile)Object.assign(scene,profile);
  }
  if(id==='lead'||id==='pitch')fitVoice(scene);
  renderScenes();invalidate();
 };
}

$('add').onclick=()=>{
 const current=project.scenes[selected];
 const speaker=current?.speaker??0;
 const scene={
  ...newScene(),...(officialProfile(project.cast[speaker])||{}),...sceneAtmosphere(current||{}),speaker,
  shot:'solo',background:current?.background||'',bgName:current?.bgName||'',color:current?.color||'#80485f',
  foreground:current?.foreground||'',fgName:current?.fgName||'',depth:current?.depth??65
 };
 append([scene]);
};

$('newStory').onclick=()=>{
 if(busy)return;
 if(project.scenes.some(scene=>scene.text||scene.background||scene.audioUrl)
  &&!confirm('Iniciar uma nova produção? Salve a atual antes de trocar se quiser continuar depois.'))return;
 project=createOfficialProject();selected=0;renderAll();
 message('Nova produção pronta. Defina o roteiro e importe a timeline.');
};

const cropOverlay=$('cropOverlay');
function pointerPoint(event){
 const rect=cropOverlay.getBoundingClientRect();
 const unit=value=>Math.max(0,Math.min(1,value));
 return {x:unit((event.clientX-rect.left)/rect.width),y:unit((event.clientY-rect.top)/rect.height)};
}
$('markCrop').onclick=()=>{
 if(!stage?.[selected]||busy)return;
 stop();closeCrop();
 cropArea=normalizeCrop(project.scenes[selected].crop);
 for(const id of ['cropOverlay','insertCrop','applyCrop','cancelCrop','cropHelp'])$(id).hidden=false;
 previewCrop();updateCropBox();
};
cropOverlay.onpointerdown=event=>{
 if(!event.isPrimary||event.button!==0)return;
 drag={start:pointerPoint(event),id:event.pointerId,previous:cropArea};
 cropOverlay.setPointerCapture(event.pointerId);
};
cropOverlay.onpointermove=event=>{
 if(drag?.id!==event.pointerId)return;
 cropArea=cropFromDrag(drag.start,pointerPoint(event));
 updateCropBox();
};
cropOverlay.onpointerup=event=>{
 if(drag?.id!==event.pointerId)return;
 cropArea=cropFromDrag(drag.start,pointerPoint(event))||drag.previous;
 drag=null;updateCropBox();
};
cropOverlay.onpointercancel=()=>{
 cropArea=drag?.previous||null;
 drag=null;updateCropBox();
};
$('cancelCrop').onclick=()=>{closeCrop();paintSelected()};
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!cropOverlay.hidden){closeCrop();paintSelected()}
});
$('resetCrop').onclick=()=>{
 delete project.scenes[selected].crop;
 changeSceneList();
};
$('applyCrop').onclick=()=>{
 if(!cropArea)return;
 const scene=project.scenes[selected];
 scene.crop=cropArea;
 scene.cameraMove='still';
 changeSceneList();
 message('Recorte aplicado à cena.');
};
$('insertCrop').onclick=()=>{
 if(!cropArea)return;
 const scene=project.scenes[selected];
 project.scenes.splice(selected+1,0,insertDetail(scene,cropArea));
 selected++;changeSceneList();
 message('Corte de detalhe inserido. Ajuste a duração na cena, se quiser.');
};

$('duplicate').onclick=()=>{
 project.scenes.splice(selected+1,0,structuredClone(project.scenes[selected]));
 selected++;changeSceneList();
};
$('remove').onclick=()=>{project.scenes.splice(selected,1);selected=Math.max(0,Math.min(selected,project.scenes.length-1));changeSceneList()};
for(const [id,delta] of [['up',-1],['down',1]])$(id).onclick=()=>{
 const target=selected+delta;
 [project.scenes[target],project.scenes[selected]]=[project.scenes[selected],project.scenes[target]];
 selected=target;changeSceneList();
};

function withFile(id,action){
 $(id).onchange=()=>{
  const file=$(id).files[0];
  $(id).value='';
  if(file)run(()=>action(file));
 };
}

withFile('background',async file=>{
 const scene=project.scenes[selected];
 scene.background=(await imageData(file)).source;
 scene.bgName=file.name;
 changeSceneList();
});
$('clearBg').onclick=()=>{
 const scene=project.scenes[selected];
 scene.background='';scene.bgName='';
 changeSceneList();
};

withFile('foreground',async file=>{
 const scene=project.scenes[selected];
 scene.foreground=(await imageData(file)).source;
 scene.fgName=file.name;
 changeSceneList();
});
$('clearFg').onclick=()=>{
 const scene=project.scenes[selected];
 scene.foreground='';scene.fgName='';
 changeSceneList();
};

$('phonetic').onclick=()=>run(async()=>{
 const scene=project.scenes[selected];
 if(!scene?.audioUrl)return;
 message('Analisando os sons da fala…');
 const audio=await (await fetch(scene.audioUrl)).blob();
 const response=await fetch('/api/phonetic',{method:'POST',body:audio});
 const result=await response.json();
 if(!response.ok)throw new Error(result.error);
 if(!result.cues?.length)throw new Error('A análise não encontrou poses de boca.');
 scene.mouthCues=result.cues;
 scene.lipMode='phonetic';
 changeSceneList();
 message('Sincronia fonética aplicada. Alterne entre Fonética e Por volume para comparar.');
});

function fitVoice(scene){
 if(scene.audioUrl){
  const required=Math.ceil((voiceSeconds(scene)+scene.voiceDelay+.35)*10)/10;
  scene.duration=Math.max(scene.duration,required);
 }
}

$('voiceIdentity').onclick=()=>{
 const scene=project.scenes[selected];
 const profiles=[
  {voicePitch:2,voiceTone:'clear',voiceEnergy:72},{voicePitch:-2,voiceTone:'warm',voiceEnergy:38},
  {voicePitch:1,voiceTone:'clear',voiceEnergy:62},{voicePitch:-1,voiceTone:'natural',voiceEnergy:56}
 ];
 const style=officialProfile(project.cast[scene.speaker])||profiles[scene.speaker]||profiles[0];
 Object.assign(scene,style);
 fitVoice(scene);changeSceneList();
 message('Voz do personagem aplicada. Clique em Ouvir voz ajustada.');
};

$('applyIdentity').onclick=()=>{
 const scene=project.scenes[selected];
 for(const target of project.scenes){
  if(target.speaker!==scene.speaker||target.shot==='background')continue;
  for(const key of ['voicePitch','voiceTone','voiceEnergy','voiceGain','rate'])target[key]=scene[key]??newScene()[key];
  fitVoice(target);
 }
 changeSceneList();
 message('Ajustes copiados para as cenas deste personagem.');
};

async function loadVoice(blob,source,name,minimumDuration=0){
 const scene=project.scenes[selected];
 await attachSceneAudio(scene,blob,source,name);
 delete scene.mouthCues;scene.lipMode='volume';
 scene.duration=Math.max(1,minimumDuration,Math.ceil((voiceSeconds(scene)+scene.voiceDelay+.35)*10)/10);
 changeSceneList();
 message('Fala sincronizada. Confira na prévia.');
}
withFile('voiceFile',file=>loadVoice(file,'upload',file.name));
$('localVoice').onclick=()=>run(async()=>{
 const scene=project.scenes[selected];
 if(!scene.text.trim())throw new Error('Escreva o diálogo primeiro.');
 message('Gerando voz local…');
 const character=project.cast[scene.speaker];
 const identity=officialIndex(character);
 const characterId=identity<0?null:officialCast()[identity].officialId;
 const engine=$('voiceEngine').value;
 let blob;
 if(engine==='cartesia'){
  const apiKey=$('cartesiaApiKey').value.trim();
  const voiceId=$('cartesiaVoice').value;
  if(!apiKey)throw new Error('Informe sua chave de API Cartesia.');
  if(!voiceId)throw new Error('Clique em Buscar vozes e selecione uma voz Cartesia.');
  message('Gerando voz na Cartesia…');
  blob=await synthesizeCartesia({text:scene.text,apiKey,voiceId,modelId:$('cartesiaModel').value,language:$('cartesiaLanguage').value,rate:scene.rate/100,emotion:$('cartesiaEmotion').value});
 }else if(engine==='neural'){
  blob=await synthesizeNarration({text:scene.text,character:characterId,rate:scene.rate/100});
 }else{
  blob=await synthesizeCharacterVoice({text:scene.text,character:characterId,rate:scene.rate/100});
 }
 const previousDuration=scene.duration;
 const engineName=engine==='cartesia'?'Cartesia':engine==='neural'?'voz neural':'voz local';
 await loadVoice(blob,'tts',`${engineName} · ${character?.name||'personagem'}`,previousDuration);
});
function updateCartesiaEmotionControl(){
 const supportsEmotion=$('cartesiaLanguage').value==='en';
 $('cartesiaEmotion').disabled=!supportsEmotion;
 $('cartesiaEmotionField').title=supportsEmotion?'A emoção por parâmetro está disponível em inglês.':'Em português, a API interpreta a emoção pelo texto e pela pontuação.';
}
$('voiceEngine').onchange=()=>{$('cartesiaControls').hidden=$('voiceEngine').value!=='cartesia'};
$('cartesiaFindVoices').onclick=()=>run(async()=>{
 const apiKey=$('cartesiaApiKey').value.trim();
 if(!apiKey)throw new Error('Informe sua chave de API Cartesia.');
 $('cartesiaStatus').textContent='Buscando vozes…';
 const response=await fetch('/api/cartesia/voices',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey,language:$('cartesiaLanguage').value})});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result.error||`Falha ao buscar vozes (HTTP ${response.status}).`);
 const select=$('cartesiaVoice');select.replaceChildren(new Option('Selecione uma voz',''));
 for(const voice of result.voices||[])select.add(new Option(voice.name,voice.id));
 $('cartesiaStatus').textContent=`${(result.voices||[]).length} vozes disponíveis`;
 if(!result.voices?.length)throw new Error('A Cartesia não retornou vozes para esse idioma.');
});
$('cartesiaLanguage').onchange=()=>{$('cartesiaVoice').replaceChildren(new Option('Busque vozes disponíveis',''));$('cartesiaStatus').textContent='';updateCartesiaEmotionControl()};
updateCartesiaEmotionControl();
$('clearVoice').onclick=()=>{clearSceneAudio(project.scenes[selected]);delete project.scenes[selected].mouthCues;project.scenes[selected].lipMode='volume';changeSceneList()};

withFile('music',async file=>{
 await analyze(file);
 project.music={name:file.name,url:await dataUrl(file)};
 renderAll();
});
$('clearMusic').onclick=()=>{project.music=null;renderAll()};
$('musicLevel').oninput=()=>{project.musicLevel=Number($('musicLevel').value);updateOutputs()};
$('quality').onchange=()=>project.quality=Number($('quality').value);
const viralFields={viralSize:'sizePct',viralWords:'maxWords',viralPosition:'pos',viralText:'color',viralHighlight:'hi',viralOutline:'strokeW',viralSync:'syncMs'};
function updateViral(){
 $('viralSettings').hidden=project.captionStyle!=='Viral';
 const style=viralStyle(project.viralCaption);
 for(const [id,key] of Object.entries(viralFields))$(id).value=style[key];
}
for(const [id,key] of Object.entries(viralFields))$(id).oninput=()=>{
 const field=$(id);
 if(field.value==='')return;
 project.viralCaption=viralStyle({...project.viralCaption,[key]:field.value});
 invalidate();
};
$('resetViral').onclick=()=>{delete project.viralCaption;updateViral();invalidate()};
$('captionStyle').onchange=()=>{project.captionStyle=$('captionStyle').value;updateViral();invalidate()};
$('captions').onchange=()=>{project.captions=$('captions').checked;invalidate()};
$('seek').oninput=()=>{
 closeCrop();
 stop();
 const point=locateScene(project.scenes,Number($('seek').value));
 paint(point.index,point.elapsed);
};

async function play(scope){
 closeCrop();
 if(playback){stop();return}
 const current={frame:0,mix:null};
 playback=current;
 const button=$(scope==='all'?'playAll':scope==='voice'?'voicePreview':'playScene');
 const music=scope==='voice'?null:project.music;
 button.textContent='Parar';
 try{
  const changed=await ensureAnalysis(project.scenes);
  const prepared=(!changed&&stage)||await prepareStage(project);
  const range=scope==='all'?prepared:prepared.slice(selected,selected+1);
  const total=totalTime(range);
  const narration=project.narration?.url?project.narration:null;
  const sceneStart=totalTime(project.scenes.slice(0,selected));
  let voiceUrl=null,voiceStart=0,voiceBufferOffset=0,voiceDuration;
  if(narration){
   const start=Number(narration.start)||0,duration=Number(narration.duration)||0;
   if(scope==='all'){
    voiceUrl=narration.url;voiceStart=start;voiceDuration=duration;
   }else{
    const overlapStart=Math.max(sceneStart,start),overlapEnd=Math.min(sceneStart+project.scenes[selected].duration,start+duration);
    if(overlapEnd>overlapStart){
     voiceUrl=narration.url;voiceStart=overlapStart-sceneStart;voiceBufferOffset=overlapStart-start;voiceDuration=overlapEnd-overlapStart;
    }
   }
  }
  if(playback!==current)return;
  if(music||voiceUrl||range.some(scene=>scene.audioUrl)){
   const mix=await buildMix(range,{voiceUrl,voiceStart,voiceBufferOffset,voiceDuration,musicUrl:music?.url,musicVolume:project.musicLevel,total,monitor:true});
   if(playback!==current){await mix.ctx.close();return}
   current.mix=mix;
   current.audioStart=mix.ctx.currentTime+.04;
   startMix(mix,current.audioStart);
  }
  const started=performance.now();
  const tick=now=>{
   if(playback!==current)return;
   const elapsed=Math.max(0,current.mix?current.mix.ctx.currentTime-current.audioStart:(now-started)/1000);
   const point=locateScene(range,elapsed);
   paint(scope==='all'?point.index:selected,point.elapsed,prepared);
   if(elapsed<total)current.frame=requestAnimationFrame(tick);
   else stop();
  };
  current.frame=requestAnimationFrame(tick);
 }catch(error){if(playback===current){stop();message(error.message,true)}}
}

$('playScene').onclick=()=>play('scene');
$('voicePreview').onclick=()=>play('voice');
$('playAll').onclick=()=>play('all');
function updateFormat(){
 $('videoFormat').options[1].disabled=!mp4Available;
 $('mp4Status').textContent=mp4Available?'FFmpeg disponível':'MP4 requer FFmpeg com libx264';
 $('render').textContent=project.videoFormat==='mp4'?'Exportar MP4':'Exportar WebM';
 const [rw,rh]=String(project.aspectRatio||'9:16').split(':').map(Number);
 canvas.style.aspectRatio=`${rw}/${rh}`;
 canvas.parentElement.style.aspectRatio=`${rw}/${rh}`;
 if(rw===16&&rh===9){canvas.width=360;canvas.height=202}else if(rw===1&&rh===1){canvas.width=360;canvas.height=360}else{canvas.width=202;canvas.height=360}
}
$('aspectRatio').onchange=()=>run(async()=>{
 project.aspectRatio=$('aspectRatio').value;$('productionFormat').value=project.aspectRatio;updateFormat();invalidate();
 if(await rebuildTimelineCropForFormat())message('Enquadramentos atualizados para o novo formato.');
});
$('productionFormat').onchange=()=>run(async()=>{
 project.aspectRatio=$('productionFormat').value;
 $('aspectRatio').value=project.aspectRatio;updateFormat();invalidate();
 if(!timelineImageFile||!timelineTiles.length)return;
 message('Ajustando os quadros ao novo formato…');
 await rebuildTimelineCropForFormat();
 message('Enquadramentos atualizados.');
});
$('videoFormat').onchange=()=>{
 project.videoFormat=$('videoFormat').value;
 updateFormat();
};
withFile('externalWebm',async file=>{
 message('Convertendo o WebM…');
 const output=await convertToMp4(file);
 downloadBlob(output,file.name.replace(/\.webm$/i,'')+'.mp4');
 message('MP4 pronto.');
});

$('render').onclick=()=>run(async()=>{
 const format=project.videoFormat==='mp4'?'mp4':'webm';
 if(format==='mp4'&&!mp4Available)throw new Error('Instale o FFmpeg com libx264 ou escolha WebM.');
 if(!project.scenes.length)throw new Error('Adicione uma cena.');
 await ensureAnalysis(project.scenes);
 message('Preparando cenas e áudio…');
 const scenes=await prepareStage(project);
 const progress=$('progress');
 progress.hidden=false;
 progress.value=0;
 const options={
  scenes,canvas:document.createElement('canvas'),caption:project.captions,
  quality:project.quality,aspectRatio:project.aspectRatio||'9:16',voiceUrl:project.narration?.url,voiceStart:project.narration?.start||0,musicUrl:project.music?.url,musicVolume:project.musicLevel,paintFrame:paintFrame,
  onProgress:(percent,label)=>{progress.value=percent;message(label)}
 };
 if(mp4Available){
  const video=await exportFrames({...options,format,locateScene});
  downloadBlob(video,`animacao.${format}`);
  progress.value=100;
  message(`${format.toUpperCase()} exportado quadro a quadro.`);
  return;
 }
 message('Exportando WebM em tempo real. O modo quadro a quadro requer FFmpeg.');
 const result=await exportVideo(options);
 if(!result.blob.size)throw new Error('O navegador não conseguiu gravar o vídeo.');
 message(format==='mp4'?'Convertendo para MP4…':'Finalizando vídeo…');
 try{
  const finished=format==='mp4'?await convertToMp4(result.blob):await finalizeWebm(result.blob);
  downloadBlob(finished,`animacao.${format}`);
  progress.value=100;
  message(`${format.toUpperCase()} ${result.hasVoice?'com falas ':''}exportado.`);
 }catch(error){
  downloadBlob(result.blob,'animacao.webm');
  throw new Error(`${error.message} Uma cópia em WebM foi baixada.`);
 }
});

$('save').onclick=()=>{
 if(busy)return;
 downloadBlob(new Blob([JSON.stringify(project)],{type:'application/json'}),'stickman-studio-projeto.json');
 message('Projeto salvo com imagens, falas e trilha.');
};
withFile('open',async file=>{
 let data;
 try{
  data=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
 }catch{
  throw new Error('Este arquivo não é um JSON de projeto legível. Extraia o ZIP e selecione o arquivo .json da apresentação.');
 }
 if(data?.kind!=='stickman-studio')throw new Error('Selecione um projeto JSON do Stickman Studio.');
 if(data.version!==1||!Array.isArray(data.cast)||data.cast.length<1||data.cast.length>6||!Array.isArray(data.scenes)){
  throw new Error('Projeto incompatível ou incompleto. O projeto precisa ter de um a seis personagens.');
 }
 const candidate={
  ...data,
  aspectRatio:['9:16','16:9','1:1'].includes(data.aspectRatio)?data.aspectRatio:'9:16',
  cast:data.cast.map((person,index)=>({
   name:String(person?.name||`Personagem ${index+1}`),
   officialId:typeof person?.officialId==='string'?person.officialId:'',
   role:typeof person?.role==='string'?person.role:'',
   personality:officialPersonality(person),
   mouthPatch:validPatch(person?.mouthPatch),mouthSource:validPatch(person?.mouthSource),
   blinkPatch:validPatch(person?.blinkPatch),blinkSource:validPatch(person?.blinkSource),
   blinkFrame:typeof person?.blinkFrame==='string'&&(person.blinkFrame.startsWith('data:image/')||isOfficialAsset(person.blinkFrame))?person.blinkFrame:'',
   frames:(Array.isArray(person?.frames)?person.frames:[]).filter(src=>typeof src==='string'&&src.startsWith('data:image/')).slice(0,3)
  })),
  scenes:data.scenes.map(saved=>{
   const scene={...newScene(),...saved,...sceneAtmosphere(saved||{})};
   scene.speaker=Number.isInteger(scene.speaker)&&scene.speaker>=0&&scene.speaker<data.cast.length?scene.speaker:0;
   scene.partner=Number.isInteger(scene.partner)&&scene.partner>=0&&scene.partner<data.cast.length&&scene.partner!==scene.speaker?scene.partner:-1;
   scene.duration=Math.max(1,Number(scene.duration)||4);
   scene.voiceDelay=Math.max(0,Number(scene.voiceDelay)||0);
   scene.audioLen=Number(scene.audioLen)||0;
   for(const key of ['background','foreground']){
    if(typeof scene[key]!=='string'||!scene[key].startsWith('data:image/'))scene[key]='';
   }
   for(const key of ['actorScale','groundLine']){
    const [min,max]=numeric[key];
    const parsed=Number(scene[key]);
    scene[key]=Number.isFinite(parsed)?Math.max(min,Math.min(max,parsed)):newScene()[key];
   }
   scene.cameraFocus=['left','center','right'].includes(scene.cameraFocus)?scene.cameraFocus:'center';
   scene.depth=Number.isFinite(Number(scene.depth))?Math.max(0,Math.min(100,Number(scene.depth))):65;
   scene.mouthCues=Array.isArray(scene.mouthCues)?scene.mouthCues.filter(cue=>
    Array.isArray(cue)&&cue.length===3&&Number.isFinite(cue[0])&&Number.isFinite(cue[1])&&
    cue[0]>=0&&cue[1]>cue[0]&&/^[A-HX]$/.test(cue[2])
   ):[];
   scene.crop=normalizeCrop(scene.crop);
   scene.lipMode=scene.mouthCues.length&&scene.lipMode==='phonetic'?'phonetic':'volume';
   if(scene.audioUrl&&!/^data:(audio\/|application\/octet-stream)/.test(scene.audioUrl))clearSceneAudio(scene);
   return scene;
  }),
  quality:[540,720,1080].includes(data.quality)?data.quality:720,
  narration:data.narration&&typeof data.narration.url==='string'&&/^data:(audio\/|application\/octet-stream)/.test(data.narration.url)?{
   url:data.narration.url,name:String(data.narration.name||'Narração'),duration:Math.max(0,Number(data.narration.duration)||0),start:Math.max(0,Number(data.narration.start)||0)
  }:null,
  videoFormat:data.videoFormat==='mp4'?'mp4':'webm',
  captionStyle:['Karaokê','Cinema','Clássico','Viral'].includes(data.captionStyle)?data.captionStyle:'Karaokê'
 };
 if(candidate.music&&!/^data:(audio\/|application\/octet-stream)/.test(candidate.music.url||''))candidate.music=null;
 await prepareStage(candidate);
 project=candidate;selected=0;renderAll();
 message('Projeto aberto.');
});
renderAll();

fetch('/api/local-media').then(response=>response.ok?response.json():{}).then(features=>{
 phoneticAvailable=!!features.phonetic;
 mp4Available=!!features.videoMp4;
 updateFormat();
 if(!busy)renderScenes();
}).catch(()=>{});

const settingsTabs=[...document.querySelectorAll('.settings-tabs [role=tab]')];
function selectSettingsTab(tab,focus=false){
 for(const candidate of settingsTabs){
  const current=candidate===tab;
  candidate.setAttribute('aria-selected',String(current));
  candidate.tabIndex=current?0:-1;
  $(candidate.getAttribute('aria-controls')).hidden=!current;
 }
 if(focus)tab.focus();
}
const setHeaderNav=tab=>{
 $('navProduction').setAttribute('aria-current',tab.id==='tab-timeline'?'page':'false');
 $('navEditor').setAttribute('aria-current',tab.id==='tab-scene'?'page':'false');
};
$('navProduction').onclick=()=>{selectSettingsTab($('tab-timeline'));setHeaderNav($('tab-timeline'));};
$('navEditor').onclick=()=>{selectSettingsTab($('tab-scene'));setHeaderNav($('tab-scene'));};
for(const [index,tab] of settingsTabs.entries()){
 tab.onclick=()=>{selectSettingsTab(tab);setHeaderNav(tab);};
 tab.onkeydown=event=>{
  const moves={ArrowLeft:(index-1+settingsTabs.length)%settingsTabs.length,ArrowRight:(index+1)%settingsTabs.length,Home:0,End:settingsTabs.length-1};
  if(!(event.key in moves))return;
  event.preventDefault();
  selectSettingsTab(settingsTabs[moves[event.key]],true);setHeaderNav(settingsTabs[moves[event.key]]);
 };
}

document.addEventListener('keydown',event=>{
 if(event.key!=='Enter'&&event.key!==' ')return;
 const input=event.target.closest?.('label.btn')?.querySelector('input[type=file]');
 if(input&&!input.disabled){
  event.preventDefault();
  input.click();
 }
});
for(const label of document.querySelectorAll('label.btn')){
 if(label.querySelector('input[type=file]'))label.tabIndex=0;
}
