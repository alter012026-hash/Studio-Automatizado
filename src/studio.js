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
function applyTheme(theme){
 const light=theme==='light';
 document.documentElement.dataset.theme=light?'light':'dark';
 document.documentElement.style.colorScheme=light?'light':'dark';
 const toggle=$('themeToggle');
 if(toggle){
  toggle.innerHTML=light?'☾ <span>Modo escuro</span>':'☀ <span>Modo claro</span>';
  toggle.setAttribute('aria-pressed',String(light));
  toggle.setAttribute('aria-label',light?'Ativar modo escuro':'Ativar modo claro');
 }
}
applyTheme(localStorage.getItem('fabric-theme')==='light'?'light':'dark');
$('themeToggle')?.addEventListener('click',()=>{
 const next=document.documentElement.dataset.theme==='light'?'dark':'light';
 localStorage.setItem('fabric-theme',next);
 applyTheme(next);
});
const canvas=$('screen'), ctx=canvas.getContext('2d');
const sceneFields={
 line:'text',credit:'credit',speaker:'speaker',partner:'partner',shot:'shot',motion:'cameraMove',focus:'cameraFocus',actorScale:'actorScale',groundLine:'groundLine',strength:'motionStrength',
 mood:'mood',depth:'depth',weather:'weather',weatherStrength:'weatherStrength',lighting:'lighting',entrance:'entrance',lipMode:'lipMode',color:'color',duration:'duration',lead:'voiceDelay',gain:'voiceGain',
 sensitivity:'sensitivity',rate:'rate',pitch:'voicePitch',tone:'voiceTone',energy:'voiceEnergy',
 puppet:'puppet',gesture:'gesture',expression:'expression',blink:'blink'
};
const numeric={strength:[0,100],actorScale:[55,135],groundLine:[52,84],depth:[0,100],weatherStrength:[0,100],duration:[1,120],lead:[0,3],gain:[0,100],sensitivity:[50,180],rate:[75,125],pitch:[-5,5],energy:[0,100]};
function readSeriesArchive(){
 try{const saved=JSON.parse(localStorage.getItem('stickman-studio-series-library')||'[]');return Array.isArray(saved)?saved.filter(item=>item&&typeof item==='object').slice(0,20):[]}catch{return[]}
}
let seriesArchive=readSeriesArchive();
function mergeSeriesLibraries(primary,incoming){
 const byId=new Map();
 for(const source of [primary,incoming])for(const item of Array.isArray(source)?source:[]){
  if(!item||typeof item.id!=='string')continue;
  const previous=byId.get(item.id),latest=Math.max(Number(previous?.latestEpisode)||0,Number(item.latestEpisode)||0);
  const episodes=new Map();
  for(const episode of [...(previous?.episodes||[]),...(item.episodes||[])])if(episode&&Number.isFinite(Number(episode.episode_number)))episodes.set(Number(episode.episode_number),episode);
  const newest=[...episodes.values()].sort((a,b)=>Number(b.episode_number)-Number(a.episode_number))[0];
  byId.set(item.id,{...previous,...item,latestEpisode:latest,summary:newest?.summary||item.summary||previous?.summary||'',openHook:newest?.final_hook||item.openHook||previous?.openHook||'',episodes:[...episodes.values()].sort((a,b)=>Number(a.episode_number)-Number(b.episode_number)).slice(-12)});
 }
 return [...byId.values()].slice(-20);
}
function persistSeriesArchive(){
 seriesArchive=mergeSeriesLibraries(seriesArchive,project.seriesLibrary||[]);
 project.seriesLibrary=seriesArchive.map(item=>({...item,episodes:(item.episodes||[]).map(ep=>({...ep}))}));
 try{localStorage.setItem('stickman-studio-series-library',JSON.stringify(seriesArchive))}catch{$('seriesStatus').textContent='Histórico no limite do navegador. Use Salvar projeto para guardar as séries neste arquivo.'}
}
function createOfficialProject(){
 const cast=officialCast();
 return {
  kind:'stickman-studio',version:1,cast,scenes:[{...newScene(),...officialProfile(cast[0]),puppet:'stick',shot:'solo'}],
  music:null,narration:null,musicLevel:22,quality:720,aspectRatio:'9:16',captions:true,captionStyle:'Karaokê',videoFormat:'webm',seriesLibrary:mergeSeriesLibraries([],seriesArchive),activeSeriesId:''
 };
}
let project=createOfficialProject();
let phoneticAvailable=false,mp4Available=false;
let selected=0,stage=null,stageVersion=0,playback=null,busy=false;
let cropArea=null, drag=null;
let timelineImageFile=null,timelineAudioFile=null,timelineTiles=[],timelineAudioDuration=0,timelineCaptions=[],timelineDurations=[],pendingSeriesEpisode=null;
const timelinePlan=()=>$('timelinePlan').value.split(/\r?\n/).map(line=>line.trim().replace(/^\d{1,2}\s*[).:\-–—]\s*/,'')).filter(Boolean).map(line=>{
 const [caption,description]=line.split(/\s*\|\s*/,2);return{caption:caption.trim(),description:(description||caption).trim()};
});

function closeCrop(){
 drag=null;
 cropArea=null;
 for(const id of ['cropOverlay','cropBox','insertCrop','applyCrop','cancelCrop','cropHelp','manualFrame'])$(id).hidden=true;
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
 const scene={...stage[selected],crop:cropArea,shot:'background',cameraMove:'still'};
 paintFrame(ctx,scene,selected,stage,0,{width:canvas.width,height:canvas.height,caption:false});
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
 if($('timelineCameraMove')){
  $('timelineCameraMove').value=['in','out','left','right','push','reveal','still'].includes(scene.cameraMove)?scene.cameraMove:'in';
  $('timelineCameraStrength').value=Math.max(25,Math.min(90,Number(scene.motionStrength??65)));
  $('timelineCameraStrengthValue').textContent=`${$('timelineCameraStrength').value}%`;
 }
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
 renderCast();renderScenes();renderSeriesLibrary();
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
 const progress=document.querySelector('.production-progress [role="progressbar"]');
 progress?.setAttribute('aria-valuenow',String(stage));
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
let carouselSlides=[
 {position:'0% 0%',eyebrow:'TAKE 01 · A JORNADA',title:'Uma queda. Uma missão.',caption:'A história começa nos destroços da Amazônia.',alt:'Protagonista diante de um avião em chamas na selva.'},
 {position:'100% 0%',eyebrow:'TAKE 02 · A AMEAÇA',title:'O perigo está perto.',caption:'Um par de olhos rompe a superfície do rio.',alt:'O protagonista encara olhos de jacaré na água escura.'},
 {position:'0% 100%',eyebrow:'TAKE 03 · SOBREVIVÊNCIA',title:'A mata não dá trégua.',caption:'Chuva, lama e cada passo em risco.',alt:'O protagonista avança sob chuva forte com uma faca.'},
 {position:'100% 100%',eyebrow:'TAKE 04 · O CAMINHO',title:'Ainda há um caminho.',caption:'O rio conduz à próxima parte da jornada.',alt:'O protagonista segue o curso do rio ao entardecer.'}
];
let adminSettings={
 brandName:'Fábrica de Animações',carouselAutoplay:true,carouselInterval:5,
 carousel:carouselSlides.map((slide,index)=>({id:`slide-${index+1}`,title:slide.title,caption:slide.caption,alt:slide.alt,image:'assets/series-carousel-sprite.png',position:slide.position,active:true})),
 defaults:{aspectRatio:'9:16',durationSeconds:30,captions:'palavra',cameraMove:'cinematic',groqModel:'llama-3.3-70b-versatile'},
 channels:[{id:'youtube',name:'YouTube',enabled:true,destination:''},{id:'tiktok',name:'TikTok',enabled:true,destination:''},{id:'facebook',name:'Facebook',enabled:true,destination:''}]
};
let adminToken='',adminSetupRequired=false;
let userToken=localStorage.getItem('stickmanUserToken')||'',accountSignupMode=false;
let carouselIndex=0,carouselPaused=false,carouselTimer=null;
function showCarouselSlide(index){
 if(!carouselSlides.length)return;
 carouselIndex=(index+carouselSlides.length)%carouselSlides.length;
 const slide=carouselSlides[carouselIndex],image=$('heroCarouselImage');
 if(!image)return;
 image.style.backgroundImage=`url("${slide.image||'assets/series-carousel-sprite.png'}")`;
 image.style.backgroundSize=slide.image?.startsWith('data:image/')?'cover':slide.image?.includes('series-carousel-sprite')?'200% auto':'cover';
 image.style.backgroundPosition=slide.position||'50% 50%';image.setAttribute('aria-label',slide.alt||slide.title||'Cena do estúdio');
 $('heroCarouselEyebrow').textContent=slide.eyebrow||`CENA ${String(carouselIndex+1).padStart(2,'0')}`;$('heroCarouselTitle').textContent=slide.title||'';$('heroCarouselCaption').textContent=slide.caption||'';
 $('heroCarouselCount').textContent=`${String(carouselIndex+1).padStart(2,'0')} / ${String(carouselSlides.length).padStart(2,'0')}`;
 const dots=document.querySelector('.hero-carousel-dots');
 if(dots)dots.replaceChildren(...carouselSlides.map((item,i)=>{const dot=document.createElement('button');dot.type='button';dot.setAttribute('aria-label',`Cena ${i+1}`);if(i===carouselIndex)dot.setAttribute('aria-current','true');dot.onclick=()=>{showCarouselSlide(i);resetCarouselTimer()};return dot}));
}
function resetCarouselTimer(){clearInterval(carouselTimer);if(!carouselPaused&&adminSettings.carouselAutoplay&&!matchMedia('(prefers-reduced-motion: reduce)').matches)carouselTimer=setInterval(()=>showCarouselSlide(carouselIndex+1),Number(adminSettings.carouselInterval||5)*1000)}
$('heroCarouselPrev').onclick=()=>{showCarouselSlide(carouselIndex-1);resetCarouselTimer()};
$('heroCarouselNext').onclick=()=>{showCarouselSlide(carouselIndex+1);resetCarouselTimer()};
$('heroCarouselToggle').onclick=()=>{
 carouselPaused=!carouselPaused;$('heroCarouselToggle').innerHTML=carouselPaused?'<span aria-hidden="true">▶</span> Reproduzir':'<span aria-hidden="true">Ⅱ</span> Pausar';
 $('heroCarouselToggle').setAttribute('aria-label',carouselPaused?'Retomar reprodução automática':'Pausar reprodução automática');resetCarouselTimer();
};
const carousel=document.querySelector('.studio-hero-preview');
if(carousel){carousel.addEventListener('mouseenter',()=>clearInterval(carouselTimer));carousel.addEventListener('mouseleave',resetCarouselTimer);carousel.addEventListener('focusin',()=>clearInterval(carouselTimer));carousel.addEventListener('focusout',resetCarouselTimer)}
showCarouselSlide(0);resetCarouselTimer();
function applyStudioConfig(config){
 if(!config||typeof config!=='object')return;
 adminSettings={...adminSettings,...config,defaults:{...adminSettings.defaults,...config.defaults},channels:Array.isArray(config.channels)?config.channels:adminSettings.channels};
 $('studioBrandName').textContent=adminSettings.brandName||'Stickman Studio';document.title=`${adminSettings.brandName||'Stickman Studio'} · Roteiro e vídeo`;
 const active=(Array.isArray(adminSettings.carousel)?adminSettings.carousel:[]).filter(slide=>slide.active!==false);
 if(active.length)carouselSlides=active.map((slide,index)=>({...slide,eyebrow:`CENA ${String(index+1).padStart(2,'0')} · ${adminSettings.brandName||'STICKMAN STUDIO'}`}));
 carouselIndex=0;carouselPaused=!adminSettings.carouselAutoplay;showCarouselSlide(0);
 $('heroCarouselToggle').innerHTML=carouselPaused?'<span aria-hidden="true">▶</span> Reproduzir':'<span aria-hidden="true">Ⅱ</span> Pausar';
 $('heroCarouselToggle').setAttribute('aria-label',carouselPaused?'Retomar reprodução automática':'Pausar reprodução automática');resetCarouselTimer();
 const defaults=adminSettings.defaults;
 $('productionFormat').value=defaults.aspectRatio||'9:16';$('productionLength').value=String(defaults.durationSeconds||30);
 $('productionCaption').value=defaults.captions||'palavra';$('seriesGroqModel').value=defaults.groqModel||'llama-3.3-70b-versatile';
 if(project.scenes.length===1&&!project.scenes[0].text&&!project.scenes[0].background){
  project.aspectRatio=defaults.aspectRatio||'9:16';project.captions=defaults.captions!=='nenhuma';
  project.captionStyle=defaults.captions==='cena'?'Clássico':'Karaokê';
  $('aspectRatio').value=project.aspectRatio;$('captions').checked=project.captions;$('captionStyle').value=project.captionStyle;
  updateFormat();
 }
}
fetch('/api/public-config').then(response=>response.ok?response.json():null).then(applyStudioConfig).catch(()=>{});
async function accountRequest(path,{method='GET',body}={}){
 const response=await fetch(path,{method,headers:{'Content-Type':'application/json',...(userToken?{'X-User-Token':userToken}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||`Falha na conta (HTTP ${response.status}).`);
 return data;
}
function setAccountMode(signup){
 accountSignupMode=signup;
 $('accountSignupFields').hidden=!signup;
 $('accountConfirmField').hidden=!signup;
 $('accountDialogTitle').textContent=signup?'Criar conta':'Entrar';
 $('accountSubmit').textContent=signup?'Criar conta':'Entrar';
 $('accountModeToggle').textContent=signup?'Já tenho uma conta':'Criar uma conta';
 $('accountPassword').autocomplete=signup?'new-password':'current-password';
 $('accountStatus').textContent='';
}
async function refreshAccountButton(){
 try{
  if(!userToken){$('accountOpen').textContent='Entrar';return}
  const status=await accountRequest('/api/account/status');
  if(status.authenticated){$('accountOpen').textContent=status.user.name||'Minha conta'}
  else{userToken='';localStorage.removeItem('stickmanUserToken');$('accountOpen').textContent='Entrar'}
 }catch(_error){$('accountOpen').textContent='Entrar'}
}
$('accountOpen').onclick=async()=>{
 if(! $('accountDialog').open)$('accountDialog').showModal();
 try{
  if(userToken){
   const status=await accountRequest('/api/account/status');
   if(status.authenticated){
    $('accountDialogTitle').textContent=`Conta de ${status.user.name}`;
    $('accountSignupFields').hidden=true;$('accountConfirmField').hidden=true;
    $('accountEmail').closest('.field').hidden=true;$('accountPassword').closest('.field').hidden=true;
    $('accountSubmit').hidden=true;$('accountModeToggle').hidden=true;$('accountLogout').hidden=false;
    $('accountStatus').textContent=status.user.email;
    return;
   }
  }
 }catch(_error){}
 $('accountEmail').closest('.field').hidden=false;$('accountPassword').closest('.field').hidden=false;
 $('accountSubmit').hidden=false;$('accountModeToggle').hidden=false;$('accountLogout').hidden=true;
 setAccountMode(false);
};
$('accountClose').onclick=()=>$('accountDialog').close();
$('accountModeToggle').onclick=()=>setAccountMode(!accountSignupMode);
$('accountLogout').onclick=async()=>{
 await logoutAccount();
 $('accountDialog').close();
};
$('accountForm').onsubmit=async event=>{
 event.preventDefault();
 const email=$('accountEmail').value.trim();
 const password=$('accountPassword').value;
 try{
  const path=accountSignupMode?'/api/account/signup':'/api/account/login';
  const body=accountSignupMode?{name:$('accountName').value,password,confirmPassword:$('accountConfirmPassword').value,email}:{email,password};
  const result=await accountRequest(path,{method:'POST',body});
  userToken=result.token;
  localStorage.setItem('stickmanUserToken',userToken);
  $('accountPassword').value='';
  $('accountConfirmPassword').value='';
  $('accountStatus').textContent=`Olá, ${result.user.name}.`;
  await refreshAccountButton();
  setTimeout(()=>$('accountDialog').close(),450);
 }catch(error){$('accountStatus').textContent=error.message;$('accountStatus').dataset.error='true'}
};
async function logoutAccount(){
 try{await accountRequest('/api/account/logout',{method:'POST',body:{}})}catch(_error){}
 userToken='';localStorage.removeItem('stickmanUserToken');await refreshAccountButton();
}
refreshAccountButton();
async function adminRequest(path,{method='GET',body}={}){
 const response=await fetch(path,{method,headers:{'Content-Type':'application/json',...(adminToken?{'X-Admin-Token':adminToken}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.error||`Falha ao acessar a administração (HTTP ${response.status}).`);
 return data;
}
function adminMessage(text,error=false){$('adminSaveStatus').textContent=text;$('adminSaveStatus').dataset.error=String(error)}
function setAdminAuthMode(setup){
 adminSetupRequired=setup;
 $('adminAuth').hidden=false;$('adminEditor').hidden=true;
 $('adminAuthTitle').textContent=setup?'Configurar acesso administrativo':'Entrar na administração';
 $('adminAuthHelp').textContent=setup?'Defina uma senha forte. O código de primeira configuração está no terminal que iniciou o servidor.':'Use a senha administrativa criada para esta instalação.';
 $('adminPasswordConfirmField').hidden=!setup;$('adminBootstrapField').hidden=!setup;
 $('adminAuthSubmit').textContent=setup?'Criar senha e entrar':'Entrar';
 $('adminPassword').autocomplete=setup?'new-password':'current-password';$('adminAuthStatus').textContent='';
}
async function openAdmin(){
 if(!$('adminDialog').open)$('adminDialog').showModal();
 try{
  const status=await adminRequest('/api/admin/status');
  if(adminToken&&status.authenticated){await loadAdminSettings();return}
  adminToken='';setAdminAuthMode(status.setupRequired);
 }catch(error){$('adminAuthStatus').textContent=error.message}
}
async function loadAdminSettings(){
 const config=await adminRequest('/api/admin/settings');
 adminSettings=config;$('adminAuth').hidden=true;$('adminEditor').hidden=false;
 $('adminBrandName').value=config.brandName||'';$('adminCarouselInterval').value=config.carouselInterval||5;$('adminCarouselAutoplay').checked=!!config.carouselAutoplay;
 $('adminDefaultAspect').value=config.defaults.aspectRatio;$('adminDefaultDuration').value=String(config.defaults.durationSeconds);$('adminDefaultCaptions').value=config.defaults.captions;$('adminDefaultCamera').value=config.defaults.cameraMove;$('adminDefaultGroq').value=config.defaults.groqModel;
 renderAdminCarousel();renderAdminChannels();updateAdminSeriesSummary();adminMessage('Configurações administrativas carregadas.');
}
$('adminOpen').onclick=openAdmin;$('adminClose').onclick=async()=>{if(adminToken)try{await adminRequest('/api/admin/logout',{method:'POST',body:{}})}catch{}adminToken='';$('adminDialog').close()};
$('adminAuthSubmit').onclick=async()=>{
 const password=$('adminPassword').value;
 try{
  const path=adminSetupRequired?'/api/admin/setup':'/api/admin/login';
  const body=adminSetupRequired?{password,confirmPassword:$('adminPasswordConfirm').value,bootstrapCode:$('adminBootstrapCode').value}:{password};
  const result=await adminRequest(path,{method:'POST',body});adminToken=result.token;
  $('adminPassword').value='';$('adminPasswordConfirm').value='';$('adminBootstrapCode').value='';
  await loadAdminSettings();
 }catch(error){$('adminAuthStatus').textContent=error.message}
};
document.querySelectorAll('[data-admin-tab]').forEach(button=>button.onclick=()=>{
 document.querySelectorAll('[data-admin-tab]').forEach(tab=>tab.removeAttribute('aria-current'));button.setAttribute('aria-current','page');
 document.querySelectorAll('[data-admin-panel]').forEach(panel=>panel.hidden=panel.dataset.adminPanel!==button.dataset.adminTab);
});
function renderAdminCarousel(){
 const root=$('adminCarouselItems');root.replaceChildren();
 adminSettings.carousel.forEach((slide,index)=>{
  const card=document.createElement('article');card.className='admin-carousel-item';
  const thumb=document.createElement('div');thumb.className='admin-carousel-thumb';thumb.style.backgroundImage=`url("${slide.image}")`;thumb.style.backgroundPosition=slide.position||'50% 50%';thumb.style.backgroundSize=slide.image==='assets/series-carousel-sprite.png'?'200% auto':'cover';
  const fields=document.createElement('div');fields.className='admin-carousel-fields';
  const field=(label,key,max)=>{const wrap=document.createElement('label');wrap.className='field';wrap.textContent=label;const input=document.createElement('input');input.value=slide[key]||'';input.maxLength=max;input.oninput=()=>slide[key]=input.value;wrap.append(input);return wrap};
  fields.append(field('Título','title',100),field('Descrição','caption',200),field('Texto alternativo','alt',240));
  const controls=document.createElement('div');controls.className='admin-carousel-item-controls';
  const activeLabel=document.createElement('label');activeLabel.className='check';const active=document.createElement('input');active.type='checkbox';active.checked=slide.active!==false;active.onchange=()=>slide.active=active.checked;activeLabel.append(active,document.createTextNode(' Exibir'));
  const move=(text,delta,label)=>{const b=document.createElement('button');b.type='button';b.className='btn ghost';b.textContent=text;b.setAttribute('aria-label',label);b.disabled=index+delta<0||index+delta>=adminSettings.carousel.length;b.onclick=()=>{const [item]=adminSettings.carousel.splice(index,1);adminSettings.carousel.splice(index+delta,0,item);renderAdminCarousel()};return b};
  const remove=document.createElement('button');remove.type='button';remove.className='btn ghost';remove.textContent='Remover';remove.disabled=adminSettings.carousel.length<=1;remove.onclick=()=>{adminSettings.carousel.splice(index,1);renderAdminCarousel()};
  controls.append(activeLabel,move('↑',-1,'Mover imagem para cima'),move('↓',1,'Mover imagem para baixo'),remove);
  card.append(thumb,fields,controls);root.append(card);
 });
}
$('adminCarouselFiles').onchange=async()=>{
 const files=[...$('adminCarouselFiles').files];$('adminCarouselFiles').value='';
 if(adminSettings.carousel.length+files.length>12){adminMessage('O carrossel aceita até 12 imagens.',true);return}
 try{for(const file of files){const image=await imageData(file);adminSettings.carousel.push({id:`upload-${crypto.randomUUID?.()||Date.now()}`,title:file.name.replace(/\.[^.]+$/,'').slice(0,100),caption:'',alt:file.name,position:'50% 50%',image:image.source,active:true})}renderAdminCarousel();adminMessage(`${files.length} imagem(ns) preparada(s). Salve as configurações para aplicar.`)}catch(error){adminMessage(error.message,true)}
};
function renderAdminChannels(){
 const root=$('adminChannels');root.replaceChildren();
 for(const channel of adminSettings.channels){
  const card=document.createElement('article');card.className='admin-channel-card';
  const header=document.createElement('div');header.className='admin-channel-header';const title=document.createElement('strong');title.textContent=channel.name;const enabled=document.createElement('label');enabled.className='check';const toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=!!channel.enabled;toggle.onchange=()=>channel.enabled=toggle.checked;enabled.append(toggle,document.createTextNode(' Usar'));header.append(title,enabled);
  const field=document.createElement('label');field.className='field';field.textContent='Link ou @nome da página';const input=document.createElement('input');input.value=channel.destination||'';input.maxLength=300;input.placeholder='https://… ou @seuperfil';input.oninput=()=>channel.destination=input.value;field.append(input);
  const note=document.createElement('small');note.textContent='Organização de conteúdo · postagem manual';card.append(header,field,note);root.append(card);
 }
}
function updateAdminSeriesSummary(){
 const series=mergeSeriesLibraries(seriesArchive,project.seriesLibrary||[]);const episodes=series.reduce((sum,item)=>sum+(item.episodes?.length||0),0);
 $('adminSeriesCount').textContent=`${series.length} série(s) · ${episodes} episódio(s) no histórico deste navegador/projeto`;
}
$('adminSave').onclick=async()=>{
 adminSettings.brandName=$('adminBrandName').value.trim()||'Stickman Studio';adminSettings.carouselInterval=Number($('adminCarouselInterval').value)||5;adminSettings.carouselAutoplay=$('adminCarouselAutoplay').checked;
 adminSettings.defaults={aspectRatio:$('adminDefaultAspect').value,durationSeconds:Number($('adminDefaultDuration').value),captions:$('adminDefaultCaptions').value,cameraMove:$('adminDefaultCamera').value,groqModel:$('adminDefaultGroq').value};
 try{const result=await adminRequest('/api/admin/settings',{method:'POST',body:{settings:adminSettings}});adminSettings=result.settings;applyStudioConfig(adminSettings);renderAdminCarousel();adminMessage('Configurações salvas no servidor local.');message('Preferências administrativas atualizadas.')}catch(error){adminMessage(error.message,true)}
};
$('adminLogout').onclick=async()=>{try{await adminRequest('/api/admin/logout',{method:'POST',body:{}})}catch{}adminToken='';$('adminEditor').hidden=true;setAdminAuthMode(false)};
$('adminChangePassword').onclick=async()=>{
 try{const result=await adminRequest('/api/admin/password',{method:'POST',body:{oldPassword:$('adminOldPassword').value,newPassword:$('adminNewPassword').value}});adminToken=result.token;$('adminOldPassword').value='';$('adminNewPassword').value='';$('adminPasswordStatus').textContent='Senha atualizada.'}catch(error){$('adminPasswordStatus').textContent=error.message}
};
$('adminExport').onclick=()=>{
 const backup={kind:'stickman-admin-backup',version:1,settings:adminSettings,seriesLibrary:mergeSeriesLibraries(seriesArchive,project.seriesLibrary||[]),createdAt:new Date().toISOString()};
 downloadBlob(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'}),'stickman-backup-administrativo.json');$('adminBackupStatus').textContent='Backup baixado com configurações e histórico de séries.';
};
$('adminImport').onchange=async()=>{
 const file=$('adminImport').files[0];$('adminImport').value='';if(!file)return;
 try{const backup=JSON.parse(await file.text());if(backup.kind!=='stickman-admin-backup'||!backup.settings)throw new Error('Arquivo de backup administrativo inválido.');
  const result=await adminRequest('/api/admin/settings',{method:'POST',body:{settings:backup.settings}});adminSettings=result.settings;
  if(Array.isArray(backup.seriesLibrary)){seriesArchive=mergeSeriesLibraries(seriesArchive,backup.seriesLibrary);project.seriesLibrary=mergeSeriesLibraries(project.seriesLibrary,seriesArchive);localStorage.setItem('stickman-studio-series-library',JSON.stringify(seriesArchive));renderSeriesLibrary()}
  await loadAdminSettings();applyStudioConfig(adminSettings);$('adminBackupStatus').textContent='Backup restaurado.';
 }catch(error){$('adminBackupStatus').textContent=error.message}
};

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

function renderSeriesLibrary(){
 const select=$('seriesLibrarySelect');if(!select)return;
 const current=project.seriesLibrary.find(item=>item.id===project.activeSeriesId)?.id||'__new';
 select.replaceChildren(new Option('Nova série','__new'),...project.seriesLibrary.map(item=>new Option(`${item.title} · ep. ${item.latestEpisode||0}`,item.id)));
 select.value=current;
}
function loadSeriesFields(series){
 $('seriesName').value=series?.title||'';
 $('seriesLatestEpisode').value=series?.latestEpisode||0;
 $('seriesPreviousSummary').value=series?.summary||'';
 $('seriesOpenHook').value=series?.openHook||'';
 $('seriesGenerated').hidden=true;pendingSeriesEpisode=null;
}
$('seriesLibrarySelect').onchange=()=>{
 const id=$('seriesLibrarySelect').value;
 project.activeSeriesId=id==='__new'?'':id;
 loadSeriesFields(project.seriesLibrary.find(item=>item.id===id));
};
$('newSeriesButton').onclick=()=>{
 project.activeSeriesId='';$('seriesLibrarySelect').value='__new';loadSeriesFields(null);$('seriesNextDirection').value='';$('seriesName').focus();
};
function serializeSeriesTakes(takes){
 return (Array.isArray(takes)?takes:[]).map((take,index)=>`${String(index+1).padStart(2,'0')}: ${take.caption||`Take ${index+1}`} | ${take.visual||take.caption||''}`).join('\n');
}
$('seriesGroqApiKey').onblur=async()=>{
 const apiKey=$('seriesGroqApiKey').value.trim();
 if(!apiKey)return;
 try{
  const response=await fetch('/api/groq/models',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey})});
  const result=await response.json();
  if(!response.ok)throw new Error(result.error||`Groq respondeu HTTP ${response.status}.`);
  const chatModels=result.models.filter(id=>/llama|qwen|gpt-oss|muse|mini|max|oss/i.test(id)&&!/whisper|guard|safety/i.test(id));
  if(!chatModels.length){$('seriesStatus').textContent='Nenhum modelo de texto ativo foi retornado pela conta.';return}
  const select=$('seriesGroqModel');
  select.replaceChildren();
  chatModels.forEach(id=>{
   const option=document.createElement('option');
   option.value=id;
   option.textContent=id;
   select.append(option);
  });
  $('seriesStatus').textContent=`${chatModels.length} modelo(s) de texto ativo(s) carregado(s) pela conta.`;
 }catch(error){$('seriesStatus').textContent=error.message}
};
$('generateSeriesEpisode').onclick=()=>run(async()=>{
 const title=$('seriesName').value.trim(),apiKey=$('seriesGroqApiKey').value.trim();
 if(!title)throw new Error('Dê um nome à série antes de gerar o próximo episódio.');
 if(!apiKey)throw new Error('Informe a chave API Groq para gerar o episódio.');
 $('seriesStatus').textContent='Groq está construindo a continuação e preservando o gancho…';
 $('generateSeriesEpisode').disabled=true;
 try{
  const response=await fetch('/api/groq/continue',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
   apiKey,model:$('seriesGroqModel').value,seriesTitle:title,latestEpisode:$('seriesLatestEpisode').value,
   previousSummary:$('seriesPreviousSummary').value,openHook:$('seriesOpenHook').value,nextDirection:$('seriesNextDirection').value,
   protagonist:$('productionHero').value||$('productionCharacter').value,setting:$('productionPlace').value,
   tone:$('productionTone').value,durationSeconds:$('productionLength').value
  })});
  const result=await response.json();if(!response.ok)throw new Error(result.error||`Groq respondeu HTTP ${response.status}.`);
  const episode=result.episode;
  pendingSeriesEpisode={...episode,model:result.model,createdAt:new Date().toISOString()};
  $('seriesGeneratedHeading').textContent=`EPISÓDIO ${episode.episode_number} · ${episode.title}`;
  $('seriesGeneratedModel').textContent=result.model;
  $('seriesGeneratedTitle').value=episode.title||'';
  $('seriesGeneratedNarration').value=episode.narration||'';
  $('seriesGeneratedSummary').value=episode.summary||'';
  $('seriesGeneratedHook').value=episode.final_hook||'';
  $('seriesGeneratedTakes').value=serializeSeriesTakes(episode.takes);
  $('seriesGenerated').hidden=false;
  $('seriesStatus').textContent=`Episódio ${episode.episode_number} pronto. Revise o texto e salve para registrar a continuidade.`;
 }catch(error){$('seriesStatus').textContent=error.message;throw error}
 finally{$('generateSeriesEpisode').disabled=false}
});
$('saveSeriesEpisode').onclick=()=>{
 const title=$('seriesName').value.trim();
 if(!pendingSeriesEpisode||!title){$('seriesStatus').textContent='Gere um episódio antes de salvar.';return}
 const id=$('seriesLibrarySelect').value==='__new'||!project.activeSeriesId?`series-${crypto.randomUUID?.()||Date.now()}`:project.activeSeriesId;
 let series=project.seriesLibrary.find(item=>item.id===id);
 if(!series){series={id,title,latestEpisode:0,summary:'',openHook:'',episodes:[]};project.seriesLibrary.push(series)}
 const narration=$('seriesGeneratedNarration').value.trim();
 const saved={...pendingSeriesEpisode,title:$('seriesGeneratedTitle').value.trim()||pendingSeriesEpisode.title,
  summary:$('seriesGeneratedSummary').value.trim(),final_hook:$('seriesGeneratedHook').value.trim(),
  narration,takes:$('seriesGeneratedTakes').value.split(/\r?\n/).map(line=>{const [caption,visual]=line.split(/\s*\|\s*/,2);return{caption:(caption||'').replace(/^\d{1,2}\s*[:.)-]\s*/,''),visual:visual||caption||''}}).filter(t=>t.caption||t.visual)};
 series.title=title;series.latestEpisode=saved.episode_number;series.summary=saved.summary;series.openHook=saved.final_hook;
 series.episodes=Array.isArray(series.episodes)?series.episodes.filter(item=>item.episode_number!==saved.episode_number):[];
 series.episodes.push(saved);series.episodes=series.episodes.slice(-40);project.activeSeriesId=id;
 $('productionTitle').value=`${title} · Episódio ${saved.episode_number}`;
 $('productionStoryPrompt').value=`SÉRIE: ${title}\nEPISÓDIO ${saved.episode_number}: ${saved.title}\n\nRESUMO PARA CONTINUIDADE\n${saved.summary}\n\nNARRAÇÃO\n${narration}\n\nGANCHO FINAL\n${saved.final_hook}\n\nPLANO DE TAKES\n${$('seriesGeneratedTakes').value}`;
 $('copyStoryPrompt').disabled=false;
 $('timelineTitle').value=`${title} · Episódio ${saved.episode_number}`;
 $('timelineStory').value=narration;
 $('timelinePlan').value=$('seriesGeneratedTakes').value;
 $('timelineStory').dispatchEvent(new Event('input',{bubbles:true}));
 $('timelinePlan').dispatchEvent(new Event('input',{bubbles:true}));
 $('seriesLatestEpisode').value=saved.episode_number;$('seriesPreviousSummary').value=saved.summary;$('seriesOpenHook').value=saved.final_hook;
 persistSeriesArchive();renderSeriesLibrary();$('seriesLibrarySelect').value=id;
 $('seriesStatus').textContent=`Episódio ${saved.episode_number} salvo no projeto. O resumo e o gancho já alimentam o próximo episódio.`;
 pendingSeriesEpisode=null;showProductionStage(3,true);message('Continuação Groq salva. Confira o acabamento e siga para a montagem dos takes.');
};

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

$('buildStoryPrompt').onclick=()=>{
 const seconds=Number($('productionLength').value)||30,words=Math.round(seconds*2.45);
 const prompt=`Escreva uma narração original em português do Brasil para um vídeo de aproximadamente ${seconds} segundos (cerca de ${words} palavras), com tom ${$('productionTone').value.toLowerCase()}.\n\n${productionBrief()}\n\nDireção visual: ${$('productionStyle').value}. ${$('productionStyleNotes').value.trim()}\nPersonagem constante: ${$('productionCharacter').value.trim()}\n\nEntregue em blocos fáceis de revisar: (1) ideia central e progressão em 3 atos; (2) narração final com frases curtas e gancho inicial; (3) plano de áudio com emoção da voz, trilha, ambiente e efeitos pontuais; (4) storyboard numerado com uma ação por take, legenda curta, enquadramento e movimento de câmera. Considere uma amostra inicial de 20 segundos antes da sequência completa. Não inclua instruções de áudio ou câmera no texto falado. Mantenha personagem, roupa, proporção e estilo consistentes; encerre com uma frase conclusiva.`;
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

const cameraSequence=[
 {move:'in',focus:'center',factor:1.05},{move:'left',focus:'left',factor:.95},
 {move:'push',focus:'right',factor:1.02},{move:'right',focus:'right',factor:.95},
 {move:'reveal',focus:'center',factor:.98},{move:'out',focus:'center',factor:.9}
];
function updateSelectedCamera(){
 const scene=project.scenes[selected];if(!scene)return;
 scene.cameraMove=$('timelineCameraMove').value;
 scene.motionStrength=Number($('timelineCameraStrength').value);
 $('timelineCameraStrengthValue').textContent=`${scene.motionStrength}%`;
 $('cameraWorkflowStatus').textContent=`Movimento atualizado no take ${String(selected+1).padStart(2,'0')}.`;
 renderScenes();invalidate();paintSelected();
}
$('timelineCameraMove').onchange=updateSelectedCamera;
$('timelineCameraStrength').oninput=()=>{
 $('timelineCameraStrengthValue').textContent=`${$('timelineCameraStrength').value}%`;
};
$('timelineCameraStrength').onchange=updateSelectedCamera;
$('applyCameraSequence').onclick=()=>{
 if(!project.scenes.length)return;
 const base=Number($('timelineCameraStrength').value)||65;
 project.scenes.forEach((scene,index)=>{
  const plan=cameraSequence[index%cameraSequence.length];
  scene.cameraMove=plan.move;scene.cameraFocus=plan.focus;
  scene.motionStrength=Math.max(25,Math.min(90,Math.round(base*plan.factor)));
 });
 $('cameraWorkflowStatus').textContent=`Sequência cinematográfica aplicada aos ${project.scenes.length} takes.`;
 renderScenes();invalidate();paintSelected();message('Movimentos variados aplicados a todos os takes.');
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
  const cameraPlan=adminSettings.defaults.cameraMove==='cinematic'?[{move:'in',focus:'center',strength:68},{move:'left',focus:'left',strength:62},{move:'push',focus:'right',strength:66},{move:'right',focus:'right',strength:62},{move:'reveal',focus:'center',strength:64},{move:'out',focus:'center',strength:58}][index%6]:{move:adminSettings.defaults.cameraMove,focus:'center',strength:62};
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
 showProductionStage(4,true);
 $('cameraWorkflowStatus').textContent=`${newScenes.length} takes prontos com movimentos variados. Escolha um take para ajustar ou aplique outra sequência.`;
 message(`${newScenes.length} takes adicionados com movimentos cinematográficos. Revise a prévia e exporte o vídeo.`);
 timelineHint('Takes integrados. Ajuste a câmera nesta etapa e confira o resultado na prévia.');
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
 project=createOfficialProject();selected=0;project.aspectRatio=adminSettings.defaults.aspectRatio||'9:16';project.captions=adminSettings.defaults.captions!=='nenhuma';project.captionStyle=adminSettings.defaults.captions==='cena'?'Clássico':'Karaokê';$('productionLength').value=String(adminSettings.defaults.durationSeconds||30);$('productionFormat').value=project.aspectRatio;$('productionCaption').value=adminSettings.defaults.captions||'palavra';$('seriesGroqModel').value=adminSettings.defaults.groqModel||'llama-3.3-70b-versatile';renderAll();
 message('Nova produção pronta. Defina o roteiro e importe a timeline.');
};

const cropOverlay=$('cropOverlay');
function pointerPoint(event){
 const rect=cropOverlay.getBoundingClientRect();
 const unit=value=>Math.max(0,Math.min(1,value));
 return {x:unit((event.clientX-rect.left)/rect.width),y:unit((event.clientY-rect.top)/rect.height)};
}
function syncManualFrame(){
 if(!cropArea)return;
 const zoom=Math.round(100/cropArea.size/5)*5;
 $('frameZoom').value=String(Math.max(100,Math.min(300,zoom)));
 $('frameX').value=String(Math.round((cropArea.x+cropArea.size/2)*100));
 $('frameY').value=String(Math.round((cropArea.y+cropArea.size/2)*100));
 $('frameZoomValue').textContent=`${$('frameZoom').value}%`;
 $('frameXValue').textContent=`${$('frameX').value}%`;
 $('frameYValue').textContent=`${$('frameY').value}%`;
}
function updateManualFrame(){
 const zoom=Math.max(100,Math.min(300,Number($('frameZoom').value)||100));
 const size=1/(zoom/100);
 const positionX=(Number($('frameX').value)||50)/100;
 const positionY=(Number($('frameY').value)||50)/100;
 cropArea=normalizeCrop({
  size,
  x:positionX*(1-size),
  y:positionY*(1-size)
 });
 $('frameZoomValue').textContent=`${zoom}%`;
 $('frameXValue').textContent=`${$('frameX').value}%`;
 $('frameYValue').textContent=`${$('frameY').value}%`;
 updateCropBox();
 previewCrop();
}
for(const id of ['frameX','frameY','frameZoom'])$(id).addEventListener('input',updateManualFrame);
$('markCrop').onclick=()=>{
 if(!stage?.[selected]||busy)return;
 stop();closeCrop();
 cropArea=normalizeCrop(project.scenes[selected].crop);
 if(!cropArea)cropArea={x:.1,y:.1,size:.8};
 for(const id of ['cropOverlay','insertCrop','applyCrop','cancelCrop','cropHelp','manualFrame'])$(id).hidden=false;
 syncManualFrame();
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
 if(cropArea){syncManualFrame();previewCrop();}
};
cropOverlay.onpointerup=event=>{
 if(drag?.id!==event.pointerId)return;
 cropArea=cropFromDrag(drag.start,pointerPoint(event))||drag.previous;
 drag=null;updateCropBox();
 if(cropArea){syncManualFrame();previewCrop();}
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
 if($('previewFormat'))$('previewFormat').textContent=project.aspectRatio||'9:16';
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
  seriesLibrary:(Array.isArray(data.seriesLibrary)?data.seriesLibrary:[]).filter(item=>item&&typeof item==='object').slice(0,30).map(item=>({
   id:String(item.id||`series-${Date.now()}`),title:String(item.title||'Série sem título').slice(0,100),
   latestEpisode:Math.max(0,Math.min(999,Number(item.latestEpisode)||0)),summary:String(item.summary||'').slice(0,3000),
   openHook:String(item.openHook||'').slice(0,1000),
   episodes:(Array.isArray(item.episodes)?item.episodes:[]).filter(ep=>ep&&typeof ep==='object').slice(-40).map(ep=>({
    ...ep,episode_number:Math.max(1,Math.min(1000,Number(ep.episode_number)||1)),title:String(ep.title||'').slice(0,140),
    summary:String(ep.summary||'').slice(0,3000),final_hook:String(ep.final_hook||'').slice(0,1000),narration:String(ep.narration||'').slice(0,18000),
    takes:Array.isArray(ep.takes)?ep.takes.slice(0,8).map(take=>({caption:String(take.caption||'').slice(0,160),visual:String(take.visual||'').slice(0,500)})):[]
   }))
  })),
  activeSeriesId:typeof data.activeSeriesId==='string'?data.activeSeriesId:'',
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
 candidate.seriesLibrary=mergeSeriesLibraries(seriesArchive,candidate.seriesLibrary);
 seriesArchive=mergeSeriesLibraries(seriesArchive,candidate.seriesLibrary);
 if(!candidate.seriesLibrary.some(item=>item.id===candidate.activeSeriesId))candidate.activeSeriesId='';
 if(candidate.music&&!/^data:(audio\/|application\/octet-stream)/.test(candidate.music.url||''))candidate.music=null;
 await prepareStage(candidate);
 project=candidate;selected=0;persistSeriesArchive();renderAll();
 message('Projeto aberto.');
});
renderAll();

fetch('/api/local-media').then(response=>response.ok?response.json():{}).then(features=>{
 phoneticAvailable=!!features.phonetic;
 mp4Available=!!features.videoMp4;
 updateFormat();
 if(!busy)renderScenes();
}).catch(()=>{});

// A interface usa o fluxo guiado como navegação única. Os controles legados permanecem no DOM apenas para compatibilidade com projetos antigos.
