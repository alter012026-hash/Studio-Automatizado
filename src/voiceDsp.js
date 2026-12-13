// Pós-processamento de voz em JavaScript puro (roda no Worker e no Node, sem AudioContext).
// Objetivo: tirar o "zumbido" do sintetizador e dar a cada personagem um timbre próprio.
const TAU=Math.PI*2;

export function parseWav(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let offset=12,rate=22050,channels=1,bits=16,data=null;
 while(offset+8<=bytes.byteLength){
  const id=String.fromCharCode(...bytes.subarray(offset,offset+4)),size=view.getUint32(offset+4,true);
  if(id==='fmt '){channels=view.getUint16(offset+10,true);rate=view.getUint32(offset+12,true);bits=view.getUint16(offset+22,true)}
  if(id==='data'){data=[offset+8,Math.min(size,bytes.byteLength-offset-8)];break}
  offset+=8+size+(size&1);
 }
 if(!data||bits!==16)throw new Error('WAV inesperado.');
 const count=Math.floor(data[1]/2/channels),samples=new Float32Array(count);
 for(let i=0;i<count;i++)samples[i]=view.getInt16(data[0]+i*2*channels,true)/32768;
 return {samples,rate};
}

export function encodeWav(samples,rate){
 const out=new Uint8Array(44+samples.length*2),view=new DataView(out.buffer);
 const text=(at,value)=>[...value].forEach((c,i)=>out[at+i]=c.charCodeAt(0));
 text(0,'RIFF');view.setUint32(4,36+samples.length*2,true);text(8,'WAVEfmt ');
 view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
 view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
 text(36,'data');view.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++)view.setInt16(44+i*2,Math.max(-1,Math.min(1,samples[i]))*32767,true);
 return out;
}

// Filtros biquad (receitas RBJ). Tipos: peak, lowshelf, highshelf, lowpass, highpass.
function biquad(type,freq,q,gainDb,rate){
 const w=TAU*Math.min(freq,rate*.45)/rate,cos=Math.cos(w),sin=Math.sin(w),A=10**(gainDb/40),alpha=sin/(2*q);
 let b0,b1,b2,a0,a1,a2;
 if(type==='peak'){b0=1+alpha*A;b1=-2*cos;b2=1-alpha*A;a0=1+alpha/A;a1=-2*cos;a2=1-alpha/A}
 else if(type==='lowpass'){b0=(1-cos)/2;b1=1-cos;b2=b0;a0=1+alpha;a1=-2*cos;a2=1-alpha}
 else if(type==='highpass'){b0=(1+cos)/2;b1=-(1+cos);b2=b0;a0=1+alpha;a1=-2*cos;a2=1-alpha}
 else{
  const s=2*Math.sqrt(A)*alpha,hi=type==='highshelf',sg=hi?1:-1;
  b0=A*((A+1)+sg*(A-1)*cos+s);
  b1=hi?-2*A*((A-1)+(A+1)*cos):2*A*((A-1)-(A+1)*cos);
  b2=A*((A+1)+sg*(A-1)*cos-s);
  a0=(A+1)-sg*(A-1)*cos+s;a1=hi?2*((A-1)-(A+1)*cos):-2*((A-1)+(A+1)*cos);a2=(A+1)-sg*(A-1)*cos-s;
 }
 return [b0/a0,b1/a0,b2/a0,a1/a0,a2/a0];
}
function filter(x,[b0,b1,b2,a1,a2]){
 let x1=0,x2=0,y1=0,y2=0;
 for(let i=0;i<x.length;i++){
  const v=x[i],y=b0*v+b1*x1+b2*x2-a1*y1-a2*y2;
  x2=x1;x1=v;y2=y1;y1=y;x[i]=y;
 }
}

// Leitura em velocidade variável (interpolação cúbica): muda o timbre (fator) e adiciona
// deriva lenta e vibrato mínimo, como a afinação de uma pessoa de verdade.
function warp(x,rate,factor,drift,vibrato,phase){
 const out=new Float32Array(Math.ceil(x.length/(factor*(1-drift-vibrato)))+4);
 let pos=0,n=0;
 while(pos<x.length-3&&n<out.length){
  const t=n/rate,step=factor*(1+drift*Math.sin(TAU*.37*t+phase)+vibrato*Math.sin(TAU*5.1*t+phase*2));
  const i=Math.floor(pos),f=pos-i,p0=x[Math.max(0,i-1)],p1=x[i],p2=x[i+1],p3=x[i+2];
  out[n++]=p1+.5*f*(p2-p0+f*(2*p0-5*p1+4*p2-p3+f*(3*(p1-p2)+p3-p0)));
  pos+=step;
 }
 return out.subarray(0,n);
}

function reflections(x,rate,taps){
 const copy=Float32Array.from(x);
 for(const [ms,gain] of taps){
  const d=Math.round(rate*ms/1000);
  for(let i=d;i<x.length;i++)x[i]+=copy[i-d]*gain;
 }
}

const fallback={formant:1,drift:.010,vibrato:.0035,phase:0,eq:[],lowpass:7000,warmth:1.2,room:[[19,.07],[41,.045]]};

export function polishSpeech(wavBytes,profile={}){
 const p={...fallback,...profile},{samples,rate}=parseWav(wavBytes);
 let x=warp(samples,rate,p.formant,p.drift,p.vibrato,p.phase);
 filter(x,biquad('highpass',70,.7,0,rate));
 for(const [type,freq,q,gain] of p.eq)filter(x,biquad(type,freq,q,gain,rate));
 filter(x,biquad('lowpass',p.lowpass,.6,0,rate));
 // Saturação suave: arredonda as pontas duras do sintetizador.
 for(let i=0;i<x.length;i++)x[i]=Math.tanh(x[i]*p.warmth)/Math.tanh(p.warmth);
 reflections(x,rate,p.room);
 let peak=0;for(const v of x)peak=Math.max(peak,Math.abs(v));
 const gain=peak?.89/peak:1;
 for(let i=0;i<x.length;i++)x[i]*=gain;
 return encodeWav(x,rate);
}
