import {buildTimeline} from './captions.js';
import {AUDIO_DELAY} from './sceneAudio.js';
import {sourceVoiceTime} from './voiceStyle.js';

const between=(n,a,b)=>Math.max(a,Math.min(b,n));

export function actingPose(scene,active,time,slot,silent=false){
 const sample=sourceVoiceTime(scene,time,AUDIO_DELAY);
 const levels=scene.mouthLevels??[];
 const index=Math.floor(sample*25);
 const voice=active&&!silent&&scene.audioUrl&&sample>=0?levels[index]||0:0;
 const intensity=between(Number(scene.voiceEnergy??50),0,100)/100;
 const pulse=voice*(.35+.65*intensity);
 const words=active&&scene.text?buildTimeline(scene).words:[];
 const word=words.find(item=>time>=item.s-.1&&time<item.e+.22);
 const question=word?/\?$/.test(word.t):false, excited=word?/!$/.test(word.t):false;
 const emotion=!active||!scene.expression||scene.expression==='auto'
  ?(active&&question?'curious':active&&excited?'happy':active&&scene.mood==='dramatic'?'surprised':'calm')
  :scene.expression;
 const gesture=active?(scene.gesture||'auto'):'still';
 const phase=time*9+slot;
 const stride=gesture==='walk'?Math.sin(phase)*11:0;
 const wave=gesture==='wave'?Math.sin(phase)*10:0;
 const arm=gesture==='wave'?-24:gesture==='point'?-13:gesture==='auto'?-16*pulse:0;
 const blink=scene.blink!==false&&(time+slot*.94)%3.25>3.09;
 return {blink,emotion,pulse,stride,wave,arm,gesture};
}

function ellipse(ctx,x,y,rx,ry,color){
 ctx.fillStyle=color;
 ctx.beginPath();
 ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
 ctx.fill();
}
function limb(ctx,points,color,width){
 ctx.strokeStyle=color;ctx.lineWidth=width;
 ctx.lineJoin='round';ctx.lineCap='round';
 ctx.beginPath();ctx.moveTo(...points[0]);
 for(const point of points.slice(1))ctx.lineTo(...point);
 ctx.stroke();
}

function body(ctx,slot,stick){
 if(stick){
  limb(ctx,[[0,-7],[0,24]],'#263127',4);
  ellipse(ctx,0,-24,22,23,'#f0d3a4');
  ctx.fillStyle='#bb3655';ctx.fillRect(-22,-43,44,7);
  ctx.fillStyle='#a8e0c6';ctx.fillRect(-16,-4,32,27);
 }else{
  ellipse(ctx,0,-6,23,31,'#a8e0c6');
  ellipse(ctx,0,-31,22,22,'#f0d3a4');
 }
}

function face(ctx,slot,stick,pose,mouth){
 const y=stick?-27:-31;
 const dark='#291d31';
 const look=slot===0?1:-1;
 const emotion=pose.emotion, surprised=emotion==='surprised', happy=emotion==='happy';
 for(const direction of [-1,1]){
  const x=direction*(stick?7:10);
  if(pose.blink)limb(ctx,[[x-4,y],[x+4,y]],dark,1.8);
  else{
   ellipse(ctx,x,y,stick?4.5:6.5,surprised?10:7,'#fff8e7');
   ellipse(ctx,x+look*1.45,y+(happy?1:0),2.5,3.8,dark);
  }
  const tilt=emotion==='curious'?direction*2:happy?0:direction*.75;
  limb(ctx,[[x-4,y-10+tilt],[x+4,y-11-tilt]],dark,1.7);
 }
 const mouthY=y+13;
 if(mouth>0||surprised){
  ellipse(ctx,0,mouthY,5+mouth*.9,1.6+mouth*2.1+(surprised?1:0),dark);
  if(mouth===2)ellipse(ctx,0,mouthY+2,3.4,1.6,'#ff8b9f');
 }else{
  ctx.beginPath();ctx.moveTo(-5,mouthY);ctx.quadraticCurveTo(0,mouthY+(happy?6:2),5,mouthY);
  ctx.strokeStyle=dark;ctx.lineWidth=1.5;ctx.stroke();
 }
}

export function drawArticulated(ctx,scene,x,y,size,active,mouth,time,slot,silent){
 const pose=actingPose(scene,active,time,slot,silent);
 const stick=scene.puppet==='stick',color=stick?'#263127':'#53664f';
 const scale=size/108;
 ctx.save();
 ctx.translate(x,y);
 ctx.scale(scale,scale);
 ellipse(ctx,0,48,30,5,'#2e1e3f55');
 for(const side of [-1,1]){
  const footX=side*13+pose.stride*side;
  const lift=pose.gesture==='walk'?Math.max(0,side*pose.stride)*.5:0;
  limb(ctx,[[side*8,19],[side*(12+pose.pulse*2)+pose.stride*side*.62,33-lift],[footX,44-lift]],color,stick?3:6);
  ellipse(ctx,footX+side*2,46-lift,stick?6:10,4,stick?'#251f31':(['#be2949','#427a55','#278e87','#2e81ac'][slot]||'#be2949'));
 }
 const bob=Math.sin(time*4+slot)*(1+pose.pulse*2);
 ctx.translate(0,bob);
 body(ctx,slot,stick);
 for(const side of [-1,1]){
  const front=side===(slot%2===0?1:-1);
  const arm=front?pose.arm:pose.arm*.16;
  const extension=front&&pose.gesture==='point'?13:0;
  const wave=front?pose.wave:0;
  const root=stick?1:24;
  const wrist=[side*(root+13+extension),15+arm+wave];
  limb(ctx,[[side*root,0],[side*(root+8),9+arm*.4],wrist],color,stick?3:5);
  if(!stick)ellipse(ctx,wrist[0],wrist[1],5.3,5,'#f0d3a4');
 }
 face(ctx,slot,stick,pose,mouth);
 ctx.restore();
}
