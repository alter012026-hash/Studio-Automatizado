export async function synthesizeNarration({text,voice,rate,character}){
 const response=await fetch('/api/narrate',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({text,voice,rate,character})
 });
 if(!response.ok){
  const body=await response.json().catch(()=>({}));
  throw new Error(body.error||`Falha na narração (HTTP ${response.status}).`);
 }
 return response.blob();
}

export async function synthesizeCartesia({text,apiKey,voiceId,modelId,language,rate,emotion}){
 const response=await fetch('/api/cartesia/tts',{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({text,apiKey,voiceId,modelId,language,rate,emotion})
 });
 if(!response.ok){
  const body=await response.json().catch(()=>({}));
  throw new Error(body.error||`Falha na Cartesia (HTTP ${response.status}).`);
 }
 return response.blob();
}

// Executa a síntese fora da interface e libera a memória quando termina.
export function synthesizeCharacterVoice({text,character,rate}){
 return new Promise((resolve,reject)=>{
  if(text.length>15000){reject(new Error('A fala deve ter até 15.000 caracteres.'));return}
  const worker=new Worker(new URL('./speechWorker.js',import.meta.url),{type:'module'});
  const finish=(error,bytes)=>{
   clearTimeout(timeout);
   worker.terminate();
   if(error)reject(new Error(error));
   else resolve(new Blob([bytes],{type:'audio/wav'}));
  };
  const timeout=setTimeout(()=>finish('A síntese excedeu o tempo. Divida a fala em trechos menores.'),90000);
  worker.onmessage=({data})=>finish(data.error,data);
  worker.onerror=()=>finish('O motor de voz não iniciou. Abra o Estúdio pelo arquivo de inicialização.');
  worker.postMessage({text,character,rate});
 });
}
