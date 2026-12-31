import * as T from './vendor/three.module.js';
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const v=(...a)=>new T.Vector3(...a),mix=(a,b,t)=>a+(b-a)*t;
export const RUN_KEYS=[
[206.2,191.8,0,-4.3,14,65.3,54,18.5,42.2,-118.4,11.6,-66.4,11.6],
[205.8,181.6,-5.9,-5.4,8.1,104.9,53.5,53,52.4,-165.6,11.6,-113.6,11.6],
[207.1,176.3,-10,-6.9,4,140.9,44.8,92.4,54.6,-212.9,11.6,-160.9,11.6],
[212,179.7,-10.9,-8.3,3.1,166.9,29.6,130.2,48.4,-253.3,14.3,-208.2,11.6],
[217.8,189.8,-8.3,-8.8,5.7,174.5,11.6,160.1,35,-240.4,32.7,-253.5,12.4],
[219.5,200,-3.1,-8.2,10.9,127.2,11.6,175.5,17,-212.2,46.9,-242.5,30.9],
[214.9,205.6,3.1,-6.8,17.1,80,11.6,142.4,11.6,-175.1,54.2,-215.5,45.7],
[207.3,206.6,8.3,-5.4,22.3,37.2,18.4,95.1,11.6,-135.5,53.2,-179,53.8],
[202.4,206,10.9,-4.4,24.9,13.1,36.8,47.9,11.8,-99.9,44,-139.4,53.7],
[202.6,204.7,10,-3.9,24,2.1,32.8,19.8,32.5,-74.8,28.5,-103.1,45.2],
[205.1,200.5,5.9,-3.8,20,28.6,46.2,3.1,33.6,-71.1,11.6,-76.6,30.3]
];
export function runValue(phase,column){let i=Math.floor(phase)%11,f=phase-Math.floor(phase);return mix(RUN_KEYS[i][column],RUN_KEYS[(i+1)%11][column],f)}
export function listeningEars(coat,time){
 const t=time%15.7,turn=(start,rise,fall)=>{const age=t-start;return age<=0||age>=rise+fall?0:age<rise?smooth(age/rise):smooth((rise+fall-age)/fall)};
 if(coat==='black')return [.11*turn(9.7,.19,.30),.19*turn(2.16,.16,.32)];
 if(coat==='cream')return [.14*turn(2.05,.28,.52),.10*turn(11.4,.25,.46)];
 return [.13*turn(2.39,.17,.30),.18*turn(2.12,.14,.28)+.11*turn(8.3,.16,.28)];
}
function plant(anchor){return {anchor:anchor.clone(),from:anchor.clone(),target:anchor.clone(),progress:1,duration:.15,lift:.02,swinging:false,braking:false}}
export class Locomotion {
 constructor(neutral){this.neutral=neutral.map(x=>x.clone());this.lastLocal=neutral.map(x=>x.clone());this.reset()}
 reset(){this.plants=[];this.previous=null;this.previousOrientation=null;this.previousDirection=null;this.strideBlend=this.stepPhase=this.runPhase=this.runWeight=this.runPoleWeight=0;this.runRecovery=false;this.runLocks=Array(4).fill(null);this.order=0;this.lastLocal=this.neutral.map(x=>x.clone())}
 remember(positions){this.lastLocal=positions.map(x=>x.clone())}
 sample(root,q,dt,hop=0){
  dt=clamp(dt,.001,.1);const forward=v(1,0,0).applyQuaternion(q),previous=this.previous??root,oldDirection=this.previousDirection??forward,oldQ=this.previousOrientation??q;
  const velocity=root.clone().sub(previous).divideScalar(dt);velocity.y=0;const speed=velocity.length(),turn=forward.distanceTo(oldDirection)/dt,drive=Math.max(speed,turn*.085),dist=speed*dt;
  this.previous=root.clone();this.previousDirection=forward.clone();this.previousOrientation=q.clone();
  const d=clamp((speed-.40)/.95);this.strideBlend+=(Math.min(1,drive/.18)-this.strideBlend)*Math.min(1,dt*9);
  const dash=d*this.strideBlend,stride=.058+.08*dash,duty=.69-.36*dash,rate=clamp(drive/stride,.4,10);
  this.stepPhase=(this.stepPhase+dt*rate)%1;
  const walk=[0,.5,.26,.76],run=[0,.22,.56,.78],still=[2,0,3,1];
  const restWorld=this.neutral.map(p=>{const w=p.clone().applyQuaternion(q).add(root);w.y=p.y;return w});
  if(this.plants.length!==4)this.plants=restWorld.map(plant);
  const moving=drive>.025,sprint=speed>.76;if(sprint)this.runRecovery=true;
  const pole=this.runRecovery?smooth(speed/.2):0;this.runPoleWeight+=(pole-this.runPoleWeight)*Math.min(1,dt*16);if(speed<.025&&this.runPoleWeight<.001){this.runPoleWeight=0;this.runRecovery=false}
  const braking=this.runRecovery&&!sprint&&this.runWeight===0&&speed>.25,allowed=moving?sprint?4:2:1,threshold=.021+.028*dash,existing=this.plants.filter(p=>p.swinging).length;
  const candidates=[];
  if(moving){for(let i=0;i<4;i++){if(this.plants[i].swinging)continue;const phase=(this.stepPhase+mix(walk[i],run[i],dash))%1,need=restWorld[i].distanceTo(this.plants[i].anchor),swing=phase>=duty;if(swing&&need>.008||need>threshold)candidates.push([i,need/threshold+(swing?.25:0)])}candidates.sort((a,b)=>b[1]-a[1])}
  else if(existing===0){for(let j=0;j<4;j++){const index=(this.order+j)%4,i=still[index];if(restWorld[i].distanceTo(this.plants[i].anchor)>.008){candidates.push([i,1]);this.order=(index+1)%4;break}}}
  const chosen=new Set(candidates.slice(0,Math.max(0,allowed-existing)).map(x=>x[0])),qInv=q.clone().invert(),targets=[];
  for(let i=0;i<4;i++){const p=this.plants[i];
   if(chosen.has(i)){const duration=moving?(sprint?clamp((1-duty)/rate,.065,.22):clamp((1-duty)/rate,.055,.19)):.15,target=restWorld[i].clone();
    if(moving){const lead=duration+Math.min(.125,duty/Math.max(.8,rate))*.5;target.addScaledVector(velocity,lead);const off=target.clone().sub(restWorld[i]),limit=.030+.047*dash;if(off.length()>limit)target.copy(restWorld[i]).add(off.setLength(limit));if(i>=2){const lead=target.clone().sub(restWorld[i]).dot(forward);if(lead>.020)target.addScaledVector(forward,.020-lead)}}
    target.y=restWorld[i].y;p.from.copy(p.anchor);p.target.copy(target);p.progress=0;p.duration=duration;p.braking=braking;p.lift=braking?.007+.009*dash:moving?.014+.021*dash:.010;p.swinging=true;
   }
   let paw=p.anchor.clone();if(p.swinging){p.progress=Math.min(1,p.progress+dt/p.duration);const k=p.progress,f=p.braking?.55*k+.45*smooth(k):smooth(k);paw.copy(p.from).lerp(p.target,f);paw.y+=p.lift*Math.sin(Math.PI*k);if(k>=1){p.anchor.copy(p.target);p.swinging=false;paw.copy(p.anchor)}}
   let actual=paw.sub(root).applyQuaternion(qInv);if(hop>.001)actual=this.neutral[i].clone().add(v(i<2?-.009*hop:.015*hop,.013*hop,0));targets.push(actual)
  }
  const weight=sprint?smooth((speed-.78)/.35):0;
  if(weight===0){
   if(this.runWeight>0){for(let i=0;i<4;i++){const prior=this.lastLocal[i].clone().applyQuaternion(oldQ).add(previous),anchor=this.runLocks[i]??prior;targets[i]=anchor.clone().sub(root).applyQuaternion(qInv);
    if(anchor.y<=this.neutral[i].y+.001)this.plants[i]=plant(anchor);
    else{const duration=clamp(.035*dt/Math.max(dist,.0001),.05,.14),lead=root.clone().sub(previous).multiplyScalar(duration/dt);lead.y=0;if(lead.length()>.045)lead.setLength(.045);const landing=this.neutral[i].clone().applyQuaternion(q).add(root).add(lead);landing.y=this.neutral[i].y;this.plants[i]={...plant(anchor),target:landing,progress:0,duration,lift:.003,swinging:true}}
   }this.runPhase=0;this.runLocks=Array(4).fill(null)}
   this.runWeight=0;
  }else{
   this.runWeight=weight;this.runPhase=(this.runPhase+dist/.023625)%11;
   for(let i=0;i<4;i++){const forward=(runValue(this.runPhase,5+2*i)-(i<2?94:-160))*.00043,lift=Math.max(0,runValue(this.runPhase,6+2*i)-12.5)*.00044,old=targets[i].clone().sub(this.neutral[i]);
    let local=this.neutral[i].clone().add(old.clone().lerp(v(forward,lift,0),weight));if(i>=2&&!this.runLocks[i])local.x=Math.min(local.x,this.neutral[i].x+.020);const supporting=weight<.5?old.y<=.001:lift<=.001;
    if(!this.runLocks[i]||!supporting){const prior=this.lastLocal[i].clone().applyQuaternion(oldQ).add(previous),next=local.clone().applyQuaternion(q).add(root),delta=next.sub(prior),limit=dt*(.72+1.30*speed);if(delta.length()>limit)delta.setLength(limit);local=prior.add(delta).sub(root).applyQuaternion(qInv)}
    if(supporting||local.y<=this.neutral[i].y+.001){if(this.runLocks[i])local=this.runLocks[i].clone().sub(root).applyQuaternion(qInv);else{local.y=this.neutral[i].y;this.runLocks[i]=local.clone().applyQuaternion(q).add(root)}}else this.runLocks[i]=null;targets[i]=local;
   }
  }
  if(hop>.001)this.reset();
  return {targets,gait:this.strideBlend,dash,speed,runWeight:this.runWeight,runPhase:this.runPhase,poleWeight:this.runPoleWeight};
 }
}
export class WalkPath {
 constructor(nodes){this.points=[nodes[0].clone()];this.distances=[0];for(let i=0;i<nodes.length-1;i++){const a=nodes[i],b=nodes[i+1],ta=nodes[Math.min(nodes.length-1,i+1)].clone().sub(nodes[Math.max(0,i-1)]).multiplyScalar(.38),tb=nodes[Math.min(nodes.length-1,i+2)].clone().sub(nodes[i]).multiplyScalar(.38),limit=b.distanceTo(a)*.85;if(ta.length()>limit)ta.setLength(limit);if(tb.length()>limit)tb.setLength(limit);for(let j=1;j<=32;j++){const t=j/32,t2=t*t,t3=t2*t,p=a.clone().multiplyScalar(2*t3-3*t2+1).addScaledVector(ta,t3-2*t2+t).addScaledVector(b,-2*t3+3*t2).addScaledVector(tb,t3-t2);this.distances.push(this.distances.at(-1)+p.distanceTo(this.points.at(-1)));this.points.push(p)}}this.length=this.distances.at(-1)}
 sample(progress){const d=clamp(progress)*this.length;let i=1;while(i<this.distances.length-1&&this.distances[i]<d)i++;const f=(d-this.distances[i-1])/Math.max(.000001,this.distances[i]-this.distances[i-1]),p=this.points[i-1].clone().lerp(this.points[i],f),t=this.points[Math.min(this.points.length-1,i+2)].clone().sub(this.points[Math.max(0,i-3)]);return [p,t.lengthSq()>1e-8?t.normalize():v(1,0,0)]}
}
export function walkProgress(t){const x=clamp(t),r=.15;if(x<r)return x*x/(2*r*(1-r));if(x>1-r)return 1-(1-x)**2/(2*r*(1-r));return (x-r/2)/(1-r)}
export class HandoffPlan {
 constructor(home,forward,sider,gate,from,to){
  this.homePoint=home.clone();this.from=from;this.to=to;this.side=sider.clone().setY(0).normalize();if(this.side.dot(forward)>0)this.side.negate();
  this.back=v(-this.side.z,0,this.side.x);if(this.back.dot(forward)>0)this.back.negate();
  const r=this.side,b=this.back,m=home.clone().addScaledVector(forward,from==='cream'&&to==='calico'?-.67:-.58);this.stage=m;this.oldMeet=m.clone().addScaledVector(r,-.181);this.newMeet=m.clone().addScaledVector(r,.181);this.gate=gate;
  const behind=x=>home.clone().addScaledVector(forward,x);
  this.approach=new WalkPath([behind(-.083),behind(-.17),this.oldMeet]);this.enter=new WalkPath([m.clone().addScaledVector(r,gate),m.clone().addScaledVector(r,gate*.72),this.newMeet]);
  this.leave=new WalkPath([this.oldMeet,m.clone().addScaledVector(r,-.16).addScaledVector(b,.29),m.clone().addScaledVector(r,.27).addScaledVector(b,.34),m.clone().addScaledVector(r,gate+.16).addScaledVector(b,.22)]);this.home=new WalkPath([this.newMeet,behind(-.36),behind(-.11),home]);
  this.prep=Math.max(1.62,this.approach.length/.45+1.15);this.arrive=Math.max(1.5,this.enter.length/(to==='cream'?.44:to==='calico'?.59:.50)+.15);
  this.greet=from==='cream'&&to==='calico'?2.55:1.95;this.depart=Math.max(1.8,this.leave.length/(from==='cream'?.48:from==='calico'?.63:.57)+.15);this.returning=Math.max(1.35,this.home.length/(to==='cream'?.51:.57)+.37);
  this.enterAt=this.prep;this.greetAt=this.prep+this.arrive;this.leaveAt=this.greetAt+this.greet;this.homeAt=this.leaveAt+this.depart;this.duration=this.homeAt+this.returning;
 }
}
export function greeting(plan,u){
 const r=plan.side,b=plan.back,old=plan.oldMeet.clone(),next=plan.newMeet.clone(),a={},n={};let oldDirection=r.clone(),newDirection=r.clone().negate();u=clamp(u);
 const beat=Math.sin(Math.PI*smooth(u)),greet=Math.sin(Math.PI*smooth(Math.min(1,u/.76))),late=Math.sin(Math.PI*smooth(Math.max(0,(u-.44)/.56)));
 switch(plan.from+':'+plan.to){
  case 'black:cream':old.addScaledVector(r,.009*greet);next.addScaledVector(r,-.008*greet+.028*late);a.headTilt=.13*greet;n.stretch=.95*late;n.mood=.28*late;a.blink=.82*greet;break;
  case 'cream:black':old.addScaledVector(b,.034*greet).addScaledVector(r,.005*greet);oldDirection.addScaledVector(b,.48*greet).normalize();a.headTilt=-.25*greet;a.stretch=.42*greet;n.sit=.92*late;n.blink=.92*late;a.mood=.30*beat;break;
  case 'black:calico':{const h=clamp((u-.24)/.48);n.hop=Math.sin(Math.PI*h);next.y=.043*n.hop;next.addScaledVector(r,.016*n.hop);n.crouch=.75*Math.sin(Math.PI*clamp(u/.26))+.47*late;n.mood=.8*beat;n.headTilt=.22*late;old.addScaledVector(r,-.052*greet);a.crouch=.72*greet;a.mood=-.55*greet;a.headTilt=-.21*late;break}
  case 'calico:black':a.playful=.83*greet;a.mood=.75*greet;a.headTilt=.25*greet;next.addScaledVector(b,.045*greet).addScaledVector(r,.029*greet);n.crouch=.88*greet;n.blink=.38*greet;n.headTilt=-.22*late;break;
  case 'cream:calico':{const arc=.60*Math.PI*beat;next.copy(plan.oldMeet).addScaledVector(r,.362*Math.cos(arc)).addScaledVector(b,.42*Math.sin(arc));const tangent=r.clone().multiplyScalar(-Math.sin(arc)).addScaledVector(b,Math.cos(arc)).multiplyScalar(u<.5?1:-1);newDirection=(u<.08||u>.92||Math.abs(u-.5)<.055?plan.oldMeet.clone().sub(next):tangent).normalize();a.stretch=.70*late;n.mood=.82*beat;a.blink=.62*late;break}
  case 'calico:cream':next.addScaledVector(r,-.007*greet);n.stretch=.56*greet;n.headTilt=-.22*greet;a.mood=-1.15*late;a.headTilt=.32*late;old.addScaledVector(r,-.020*late);oldDirection.addScaledVector(b,.38*late).normalize();n.blink=.65*late;break;
 }
 return {old,next,a,n,oldDirection,newDirection}
}
// Conservative camera distance bound; uses actual perspective geometry.
export function viewAxes(yaw,elevation){
 const outward=v(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation)).normalize(),right=v(0,1,0).cross(outward).normalize(),up=outward.clone().cross(right).normalize();
 return {outward,right,up};
}
export function fitDistance(points,center,axes,fov,aspect,margin=.86){
 const tan=Math.tan(fov*Math.PI/360),h=tan*Math.max(.25,aspect)*margin,vert=tan*margin;let d=.34;
 for(const p of points){const a=p.clone().sub(center),depth=a.dot(axes.outward);d=Math.max(d,depth+Math.abs(a.dot(axes.right))/h,depth+Math.abs(a.dot(axes.up))/vert,depth+.04)}
 return d;
}
