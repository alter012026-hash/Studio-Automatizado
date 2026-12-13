import ESpeakNG from '../tools/espeak-ng/espeak-ng.js';
import {polishSpeech} from './voiceDsp.js';

// voz eSpeak, velocidade, altura, variação de tom, pausa (ms), pausa de vírgula (ms)
// formant: timbre (>1 = menor e mais aguda, <1 = maior e mais grave)
// jitter: quanto a entonação muda de frase para frase (%)
const presets={};
const neutral={base:['pt-br',141,48,38,140,80],formant:1,jitter:5,phase:0,eq:[]};

const escapeXml=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const hash=text=>{let h=2166136261;for(const c of text){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0)/4294967295};
const percent=value=>`${value>=0?'+':''}${Math.round(value)}%`;

// Palavras entre *asteriscos* ou em MAIÚSCULAS ganham ênfase.
function emphasize(text){
 return text.replace(/\*([^*]+)\*/g,'<emphasis level="strong">$1</emphasis>')
  .replace(/\b(\p{Lu}{3,})\b/gu,(_,word)=>`<emphasis level="strong">${word.toLowerCase()}</emphasis>`);
}

// Cada frase recebe seu próprio contorno: perguntas sobem no final, exclamações
// abrem a faixa de tom, reticências caem. Sem isso, o texto sai monótono.
export function buildScript(text,preset,seed=''){
 const [, , , range,pause,comma]=preset.base;
 const sentences=text.trim().split(/\n+|(?<=[.!?…])\s+(?=\S)/u).map(s=>s.trim()).filter(Boolean);
 return sentences.map((sentence,index)=>{
  const mark=sentence.match(/(\?|!|…|\.{3}|\.)\s*$/u)?.[1]||'.';
  const random=hash(`${seed}${index}${sentence}`)*2-1;
  const lead=random*preset.jitter+(index===0?4:0);
  const pitch=lead+(mark==='?'?5:mark==='!'?8:/…|\.{3}/.test(mark)?-7:0);
  const spread=preset.base[3]*(mark==='!'?1.25:mark==='?'?1.12:.95);
  const rate=100+random*4+(mark==='!'?5:/…|\.{3}/.test(mark)?-8:0);
  let body=escapeXml(sentence).replace(/(?:\.{3}|…)/g,`<break time="${pause+200}ms"/>`);
  const clauses=body.split(/([,;:])\s+/u);
  body=clauses.map((part,i)=>/^[,;:]$/.test(part)?`${part}<break time="${comma}ms"/>`:part).join(' ');
  body=emphasize(body);
  // Última palavra: sobe na pergunta, desce na afirmação.
  body=body.replace(/(\p{L}+)([?!.]*)\s*$/u,(all,word,end)=>
   `<prosody pitch="${mark==='?'?'+22%':mark==='!'?'+6%':'-10%'}">${word}</prosody>${end}`);
  return `<prosody pitch="${percent(pitch)}" rate="${Math.round(rate)}%" range="${Math.round(spread)}%">${body}</prosody>`;
 }).join(`<break time="${pause}ms"/>`);
}

export async function renderSpeech(text,character,rate,wasmBinary){
 const preset=presets[character]||neutral;
 const [voice,speed,pitch]=preset.base;
 const factor=Math.max(.8,Math.min(1.2,Number(rate)||1));
 // O timbre é alterado depois por reamostragem, que encurta ou alonga o áudio: compensa aqui.
 const tempo=Math.round(speed*factor/preset.formant);
 const script=buildScript(text,preset,character||'');
 const engine=await ESpeakNG({wasmBinary,arguments:['-m','-v',voice,'-s',String(tempo),
  '-p',String(pitch),'-k','0','-w','speech.wav',`<speak>${script}</speak>`]});
 return polishSpeech(engine.FS.readFile('speech.wav'),preset);
}
