const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

function openImage(file){
 return new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>reject(new Error('Não foi possível abrir a imagem da timeline. Use PNG, JPEG ou WebP.'));
  image.src=URL.createObjectURL(file);
 });
}

/** Recorta uma grade numerada em ordem de leitura, retirando título e gutters. */
export async function cropStoryboard(file,{columns=3,rows=2,headerPct=7,gutterPct=1,aspectRatio='9:16'}={}){
 const image=await openImage(file);
 try{
  const cols=clamp(Math.round(Number(columns)||3),1,6),lines=clamp(Math.round(Number(rows)||2),1,8);
  const header=clamp(Number(headerPct)||0,0,35)/100;
  const gutter=clamp(Number(gutterPct)||0,0,5)/100;
  const [ratioW,ratioH]=String(aspectRatio).split(':').map(Number);
  const targetAspect=ratioW>0&&ratioH>0?ratioW/ratioH:9/16;
  const top=image.height*header,cellW=image.width/cols,cellH=(image.height-top)/lines;
  const tiles=[];
  for(let row=0;row<lines;row++)for(let col=0;col<cols;col++){
   const insetX=cellW*gutter/2,insetY=cellH*gutter/2;
   const cellX=col*cellW+insetX,cellY=top+row*cellH+insetY;
   const cellRight=(col===cols-1?image.width:(col+1)*cellW)-insetX;
   const cellBottom=(row===lines-1?image.height:top+(row+1)*cellH)-insetY;
   const cellWidth=Math.max(1,cellRight-cellX),cellHeight=Math.max(1,cellBottom-cellY);
   // Fill the selected video format without stretching. Crop the excess inside each panel.
   const panelAspect=cellWidth/cellHeight;
   let sw=cellWidth,sh=cellHeight;
   if(panelAspect>targetAspect)sw=cellHeight*targetAspect;
   else sh=cellWidth/targetAspect;
   const sx=Math.round(cellX+(cellWidth-sw)*.5),sy=Math.round(cellY+(cellHeight-sh)*.48);
   sw=Math.max(1,Math.round(sw));sh=Math.max(1,Math.round(sh));
   const scale=Math.min(1,960/Math.max(sw,sh));
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));
   canvas.getContext('2d').drawImage(image,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
   tiles.push({src:canvas.toDataURL('image/webp',.9),index:tiles.length+1,aspect:targetAspect});
  }
  return tiles;
 }finally{URL.revokeObjectURL(image.src)}
}

export async function getAudioDuration(file){
 const AudioCtx=window.AudioContext||window.webkitAudioContext;
 if(!AudioCtx)throw new Error('Este navegador não oferece suporte para ler áudio. Abra o Estúdio no Chrome ou Edge.');
 const ctx=new AudioCtx();
 try{return (await ctx.decodeAudioData(await file.arrayBuffer())).duration}
 catch{throw new Error('Não foi possível ler a narração. Use MP3, WAV, M4A ou OGG.')}
 finally{await ctx.close()}
}
