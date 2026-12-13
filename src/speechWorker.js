import {renderSpeech} from './localSpeech.js';

self.onmessage=async ({data:{text,character,rate}})=>{
 try{
  const response=await fetch(new URL('../tools/espeak-ng/espeak-ng.wasm',import.meta.url));
  if(!response.ok)throw new Error('Motor de voz ausente.');
  const data=await renderSpeech(text,character,rate,await response.arrayBuffer());
  self.postMessage(data,[data.buffer]);
 }catch{
  self.postMessage({error:'Falha ao gerar a voz leve. Abra o Estúdio pelo arquivo de inicialização e tente de novo.'});
 }
};
