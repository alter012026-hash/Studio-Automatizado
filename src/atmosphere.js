const limit=(n,min,max)=>Math.max(min,Math.min(max,n));
const wrap=(n,length)=>((n%length)+length)%length;
const seed=n=>wrap(Math.sin(n*78.233+31.79)*43758.5453,1);
const weatherModes=['still','clouds','wind','rain','mist'];
const lightingModes=['day','sunset','night'];

export function sceneAtmosphere(scene){
 const weather=weatherModes.includes(scene.weather)?scene.weather:'still';
 const lighting=lightingModes.includes(scene.lighting)?scene.lighting:'day';
 const amount=Number(scene.weatherStrength??50);
 const strength=Number.isFinite(amount)?limit(amount,0,100):50;
 return {weather,lighting,weatherStrength:strength};
}

export function atmosphereAt(scene,time){
 const {weather,lighting,weatherStrength}=sceneAtmosphere(scene);
 const power=weatherStrength/100;
 const breeze=weather==='wind'?1:weather==='rain'?.58:weather==='clouds'?.16:0;
 return {
  weather,lighting,power,time:Math.max(0,Number(time)||0),
  sway:Math.sin(time*1.16)*breeze*power,
  lift:Math.sin(time*.74+.5)*breeze*power
 };
}

function ellipse(ctx,x,y,rx,ry){
 ctx.beginPath();
 ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
 ctx.fill();
}

export function drawSky(ctx,state,w,h){
 const {weather,lighting,power,time}=state;
 if(lighting==='night'){
  ctx.save();
  ctx.fillStyle='#f8eabd';
  for(let i=0;i<11;i++){
   const x=w*(.10+.8*seed(i+20)),y=h*(.025+.20*seed(i+35));
   ctx.globalAlpha=.25+.24*Math.sin(time*.9+i);
   ellipse(ctx,x,y,w*(.001+seed(i+90)*.0014),w*(.001+seed(i+90)*.0014));
  }
  ctx.restore();
 }
 if(!power||!['clouds','wind','rain'].includes(weather))return;
 ctx.save();
 ctx.fillStyle=lighting==='night'?'#353e63':weather==='rain'?'#747d92':'#fff7e3';
 ctx.globalAlpha=power*(weather==='rain'?.24:.17);
 const velocity=weather==='wind'?.028:weather==='rain'?.020:.012;
 for(let i=0;i<3;i++){
  const x=w*(wrap(.14+i*.39+time*velocity*(1+i*.18),1.48)-.24);
  const y=h*(.075+i*.055),r=w*(.103+i*.019);
  ellipse(ctx,x,y,r,r*.31);
  ellipse(ctx,x-r*.45,y-r*.09,r*.51,r*.31);
  ellipse(ctx,x+r*.27,y-r*.20,r*.53,r*.39);
 }
 ctx.restore();
}

export function lightBackground(ctx,state,w,h){
 if(state.lighting==='day'&&state.weather!=='rain')return;
 const night=state.lighting==='night',sunset=state.lighting==='sunset';
 const tone=ctx.createLinearGradient(0,0,0,h);
 tone.addColorStop(0,night?'#15264c9c':sunset?'#ea855151':'#37445b36');
 tone.addColorStop(1,night?'#121d38a9':sunset?'#87455752':'#37445b30');
 ctx.fillStyle=tone;
 ctx.fillRect(0,0,w,h);
}

function drawLeaves(ctx,state,w,h){
 const {power,time}=state;
 for(let i=0;i<Math.ceil(8*power);i++){
  const x=w*(wrap(seed(i+60)+time*(.045+.043*seed(i+84)),1.2)-.1);
  const y=h*(.22+.61*wrap(seed(i+100)+time*.024,1)) + Math.sin(i+time*1.8)*h*.035;
  const r=w*(.0038+.0044*seed(i+28));
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(i+time*(.9+i*.1));
  ctx.globalAlpha=.48+power*.19;
  ctx.fillStyle=i%3===0?'#b67b29':'#758232';
  ctx.beginPath();
  ctx.moveTo(-r,0);
  ctx.quadraticCurveTo(0,-r*1.3,r,0);
  ctx.quadraticCurveTo(0,r*1.3,-r,0);
  ctx.fill();
  ctx.restore();
 }
}

function drawRain(ctx,state,w,h){
 const {power,time,lighting}=state;
 for(let band=0;band<2;band++){
  ctx.beginPath();
  ctx.lineWidth=w*(band?.002:.0012);
  ctx.strokeStyle=lighting==='night'?'#bfd5ff':'#d6e8fa';
  ctx.globalAlpha=(band?.37:.24)*power;
  const speed=.46+band*.34, length=h*(.024+band*.018);
  for(let i=0;i<Math.ceil((band?24:32)*power);i++){
   const offset=i+band*80;
   const x=w*(wrap(seed(offset+31)-time*.056,1.16)-.08);
   const y=h*(wrap(seed(offset+76)+time*speed,1.20)-.1);
   ctx.moveTo(x,y);
   ctx.lineTo(x-w*(band?.021:.013),y+length);
  }
  ctx.stroke();
 }
}

export function drawAir(ctx,state,w,h){
 const {weather,lighting,time,power}=state;
 ctx.save();
 if(power&&weather==='wind')drawLeaves(ctx,state,w,h);
 if(power&&weather==='rain')drawRain(ctx,state,w,h);
 if(power&&weather==='mist'){
  const haze=ctx.createLinearGradient(0,h*.42,0,h);
  haze.addColorStop(0,'#ebedf800');
  haze.addColorStop(.61,'#edf3f779');
  haze.addColorStop(1,'#f2f0df62');
  ctx.globalAlpha=power*(.58+.10*Math.sin(time*1.7));
  ctx.fillStyle=haze;
  ctx.fillRect(0,h*.42,w,h*.58);
 }
 if(lighting==='night'&&weather!=='rain'){
  ctx.fillStyle='#ffe999';
  for(let i=0;i<7;i++){
   const x=w*(.08+.85*seed(i+130))+w*.014*Math.cos(time+i*3);
   const y=h*(.47+.45*seed(i+143))+h*.018*Math.sin(time*1.4+i);
   ctx.globalAlpha=.20+.28*(.5+.5*Math.sin(time*1.8+i));
   ellipse(ctx,x,y,w*.0033,w*.0033);
  }
 }
 ctx.restore();
}
