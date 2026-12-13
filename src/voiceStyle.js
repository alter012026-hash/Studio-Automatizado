// Valores compartilhados entre o áudio, as legendas e o movimento da boca.
const limit=(value,min,max)=>Math.max(min,Math.min(max,value));
export function voiceSpeed(scene){
 const semitones=Number(scene.voicePitch)||0;
 return 2**(limit(semitones,-5,5)/12);
}
export function voiceSeconds(scene){
 return (Number(scene.audioLen)||0)/voiceSpeed(scene);
}
export function sourceVoiceTime(scene,elapsed,defaultDelay){
 return (elapsed-(scene.voiceDelay??defaultDelay))*voiceSpeed(scene);
}

const tint={warm:[4,-3],clear:[-2,4],natural:[0,0]};
export function connectStyledVoice(ctx,source,gain,scene){
 const style=scene.voiceTone;
 const [lowDb,highDb]=tint[style]??tint.natural;
 const intensity=limit(Number(scene.voiceEnergy??50)||0,0,100);
 if((!style||style==='natural')&&intensity===50){
  source.connect(gain);return;
 }
 const low=ctx.createBiquadFilter(),high=ctx.createBiquadFilter(),dynamics=ctx.createDynamicsCompressor();
 low.type='lowshelf';low.frequency.value=240;low.gain.value=lowDb;
 high.type='highshelf';high.frequency.value=2200;high.gain.value=highDb+(intensity-50)*.045;
 dynamics.threshold.value=-16-intensity*.13;
 dynamics.ratio.value=1.25+intensity*.023;
 dynamics.attack.value=.008;
 dynamics.release.value=.18;
 source.connect(low).connect(high).connect(dynamics).connect(gain);
}
