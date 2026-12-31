// Original, short procedural non-musical sound effects matching the native cues.
export const CUES={charge:.22,ready:.14,strike:.24,contact:.12};
export function samples(cue,rate=22050){
 const duration=CUES[cue];if(!duration)throw Error('Unknown cue');
 const a=new Float32Array(Math.floor(rate*duration));let seed=0x7f43b029,filtered=0;
 for(let i=0;i<a.length;i++){
  const t=i/rate,progress=t/duration;seed=(Math.imul(seed,1664525)+1013904223)>>>0;const noise=(seed>>>8)/8388607.5-1;filtered+=(noise-filtered)*.14;
  const attack=Math.min(1,t/.004),fade=Math.min(1,Math.max(0,(duration-t)/.025));let sample=0;
  if(cue==='charge')sample=(.32*filtered+.13*Math.sin(2*Math.PI*(92*t+340*t*t)))*Math.sin(Math.PI*progress);
  if(cue==='ready')sample=(.28*noise+.25*Math.sin(2*Math.PI*168*t)*Math.exp(-t*16))*Math.exp(-t*22);
  if(cue==='strike')sample=.55*Math.sin(2*Math.PI*(104*t-135*t*t))*Math.exp(-t*17)+.26*filtered*Math.exp(-t*13)+.15*noise*Math.exp(-t*35);
  if(cue==='contact')sample=.36*Math.sin(2*Math.PI*690*t)*Math.exp(-t*48)+.16*Math.sin(2*Math.PI*1110*t)*Math.exp(-t*67)+.25*noise*Math.exp(-t*60);
  a[i]=Math.max(-.92,Math.min(.92,sample*attack*fade));
 }
 return a;
}
export class SoundPlayer {
 constructor(){this.enabled=false;this.context=null;this.buffers=new Map();this.playing=[]}
 unlock(){
  if(!this.enabled)return;
  try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;this.context??=new AC();if(this.context.state==='suspended')this.context.resume().catch(()=>{})}catch{}
 }
 set(enabled){this.enabled=enabled;if(!enabled)this.stop()}
 emit(cue,intensity){
  if(!this.enabled||!Number.isFinite(intensity)||this.context?.state!=='running')return;
  const volume=Math.max(0,Math.min(.65,intensity*.55));if(volume<=0)return;
  try{
   if(!this.buffers.has(cue)){const data=samples(cue),buffer=this.context.createBuffer(1,data.length,22050);buffer.copyToChannel(data,0);this.buffers.set(cue,buffer)}
   if(this.playing.length>=8){try{this.playing.shift().stop()}catch{}}
   const source=this.context.createBufferSource(),gain=this.context.createGain();source.buffer=this.buffers.get(cue);gain.gain.value=volume;source.connect(gain);gain.connect(this.context.destination);this.playing.push(source);
   source.onended=()=>{this.playing=this.playing.filter(x=>x!==source);source.disconnect();gain.disconnect()};source.start();
  }catch{}
 }
 stop(){for(const s of this.playing){try{s.stop()}catch{}}this.playing=[]}
}
