import * as T from './vendor/three.module.js';
import {RoundedBoxGeometry} from './vendor/RoundedBoxGeometry.js';
import {DicePhysics,FACE_NORMALS,EDGE,RIGHT,chargePower,clamp,topFace} from './physics.js';
import {renderCanvas,renderContext} from './webgl.js';
import {TextureCache,SelectionGate} from './cat-loader.js';
import {prefs,t,coatName,attachModel,setCoat,historyRecords,addRecord,announce as say,openPanel,refresh as refreshUI} from './interface-r7.js';
import {choosePower} from './state-r7.js';
import {SoundPlayer} from './sfx.js';
import {Locomotion,runValue,listeningEars,HandoffPlan,walkProgress,greeting,viewAxes,fitDistance} from './motion.js';
const $=id=>document.getElementById(id),stage=$('stage'),roll=$('roll'),label=$('roll-label'),progress=roll.querySelector('.progress'),clouds=$('clouds'),catMenu=$('cat-menu'),announce=$('announcement'),dialogs=[...document.querySelectorAll('dialog')],coats=['black','cream','calico'];
const v=(...a)=>new T.Vector3(...a),UP=v(0,1,0),X=v(1,0,0),Z=v(0,0,1),right=v(RIGHT.x,0,RIGHT.z),side=v(-RIGHT.z,0,RIGHT.x),smooth=x=>{x=clamp(x);return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t,reduce=matchMedia('(prefers-reduced-motion: reduce)');
let current=prefs.coat;
const scene=new T.Scene(),camera=new T.PerspectiveCamera(39,1,.015,100);let renderer;
try{renderer=new T.WebGLRenderer({canvas:renderCanvas,context:renderContext,antialias:true,alpha:true,powerPreference:'default'})}catch(e){const el=$('loading');el.dataset.failure='webgl';el.innerHTML='<div class="load-help"><strong>3D is not available in this browser.</strong><span>Open this link in Safari, Chrome or Edge with hardware acceleration enabled.</span></div>';throw e}
renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;$('view').append(renderer.domElement);
scene.add(new T.HemisphereLight(0xf7f5ff,0xc9d0c5,1.38));const key=new T.DirectionalLight(0xfff6e4,1.28);key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-1.9,right:1.9,top:1.9,bottom:-1.9,near:.1,far:9});key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.009;key.shadow.bias=-.0001;scene.add(key,key.target);
const fill=new T.DirectionalLight(0xdde9ff,.42);fill.position.set(-1,2,2);scene.add(fill);
const floor=new T.Mesh(new T.PlaneGeometry(300,300),new T.ShadowMaterial({color:0x4d4d5f,opacity:.22}));floor.rotation.x=-Math.PI/2;floor.position.y=-.001;floor.receiveShadow=true;scene.add(floor);
const audio=new SoundPlayer();audio.set(prefs.sound);
const physics=new DicePhysics(),die=new T.Group(),cube=new T.Mesh(new RoundedBoxGeometry(EDGE,EDGE,EDGE,4,.009),new T.MeshStandardMaterial({color:0xeef1f7,roughness:.58}));cube.castShadow=cube.receiveShadow=true;die.add(cube);scene.add(die);
const patterns=[[],[[0,0]],[[-1,1],[1,-1]],[[-1,1],[0,0],[1,-1]],[[-1,-1],[-1,1],[1,-1],[1,1]],[[-1,-1],[-1,1],[0,0],[1,-1],[1,1]],[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]],ink=new T.MeshStandardMaterial({color:0x131720,roughness:.82}),red=new T.MeshStandardMaterial({color:0xba2435,roughness:.82});
for(const [n,a] of FACE_NORMALS){const norm=v(...a),u=(Math.abs(norm.y)>.5?Z:UP).clone().cross(norm).normalize(),w=norm.clone().cross(u);for(const p of patterns[n]){const r=n===1?.016:.0125,dot=new T.Mesh(new T.CylinderGeometry(r,r,.0007,24),n===1?red:ink);dot.quaternion.setFromUnitVectors(UP,norm);dot.position.copy(norm).multiplyScalar(EDGE/2+.00035).addScaledVector(u,p[0]*.045).addScaledVector(w,p[1]*.045);die.add(dot)}}
const loader=new T.TextureLoader(),textureCache=new TextureCache(async coat=>{const t=await loader.loadAsync('assets/'+coat+'.webp');t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t});
const [data,firstTexture]=await Promise.all([fetch('assets/cat-rig.json').then(r=>{if(!r.ok)throw Error('mesh');return r.json()}),textureCache.get(current)]).catch(e=>{$('loading').dataset.failure='network';$('loading').textContent='Could not load the 3D cat. Check your connection and reload.';throw e});
const selectionGate=new SelectionGate();
const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(data.vertices,3));geom.setAttribute('normal',new T.Float32BufferAttribute(data.normals,3));geom.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2));geom.setAttribute('skinIndex',new T.Uint16BufferAttribute(data.joints,4));geom.setAttribute('skinWeight',new T.Float32BufferAttribute(data.weights,4));geom.setIndex(data.indices);
const pawIndices=[];for(let i=0;i<data.vertices.length/3;i++){let k=0;for(let j=1;j<4;j++)if(data.weights[i*4+j]>data.weights[i*4+k])k=j;const joint=data.joints[i*4+k];if(joint===43||joint===44)pawIndices.push(i)}
const bind=data.bind.map(m=>new T.Matrix4().set(...m)),parents=data.parents,rest=bind.map((m,i)=>{const l=parents[i]>=0?bind[parents[i]].clone().invert().multiply(m):m.clone(),p=v(),q=new T.Quaternion(),s=v();l.decompose(p,q,s);return {p,q,s}}),restW=bind.map(m=>{const p=v(),q=new T.Quaternion(),s=v();m.decompose(p,q,s);return {p,q}}),limbs=[[41,42,43],[11,12,13],[51,52,53],[46,47,48]],foot0=limbs.map(l=>restW[l[2]].p.clone());
class Cat {
 constructor(coat,texture){this.coat=coat;this.group=new T.Group();this.group.visible=false;scene.add(this.group);this.bones=rest.map(r=>{let b=new T.Bone();b.position.copy(r.p);b.quaternion.copy(r.q);b.scale.copy(r.s);return b});parents.forEach((p,i)=>{if(p>=0)this.bones[p].add(this.bones[i])});this.mesh=new T.SkinnedMesh(geom,new T.MeshStandardMaterial({map:texture,roughness:.93,side:T.DoubleSide}));this.mesh.castShadow=true;this.mesh.receiveShadow=true;this.mesh.frustumCulled=false;this.mesh.add(this.bones[0]);this.skeleton=new T.Skeleton(this.bones,bind.map(m=>m.clone().invert()));this.mesh.bind(this.skeleton,new T.Matrix4());this.group.add(this.mesh);this.p=rest.map(r=>r.p.clone());this.q=rest.map(r=>r.q.clone());this.wp=rest.map(()=>v());this.wq=rest.map(()=>new T.Quaternion());this.phase=this.speed=this.moveSpeed=0;this.motion=new Locomotion(foot0);this.earTurn=[0,0];this.pole=0;this.contactOffset=0}
 fk(){for(let i=0;i<parents.length;i++){const p=parents[i];if(p<0){this.wp[i].copy(this.p[i]);this.wq[i].copy(this.q[i])}else{this.wp[i].copy(this.p[i]).applyQuaternion(this.wq[p]).add(this.wp[p]);this.wq[i].multiplyQuaternions(this.wq[p],this.q[i])}}}
 rotate(i,delta){this.fk();const before=this.wq[i].clone().premultiply(delta),p=parents[i];this.q[i].copy(p>=0?this.wq[p].clone().invert().multiply(before):before)}
 spin(i,a,axis){if(Math.abs(a)>1e-5)this.rotate(i,new T.Quaternion().setFromAxisAngle(axis,a))}
 aim(i,child,g){this.fk();const a=this.wp[child].clone().sub(this.wp[i]),b=g.clone().sub(this.wp[i]);if(a.lengthSq()>1e-8&&b.lengthSq()>1e-8)this.rotate(i,new T.Quaternion().setFromUnitVectors(a.normalize(),b.normalize()))}
 foot(limb,target,strike=0){const [s,e,h]=limbs[limb];this.fk();const sh=this.wp[s].clone(),el=this.wp[e].clone(),ha=this.wp[h].clone(),upper=el.distanceTo(sh),lower=ha.distanceTo(el),raw=target.clone().sub(sh);if(raw.lengthSq()<1e-9||upper<.001||lower<.001)return;const dist=clamp(raw.length(),Math.abs(upper-lower)+.001,upper+lower-.001),dir=raw.normalize(),a=(upper*upper-lower*lower+dist*dist)/(2*dist);let bend=el.sub(sh);bend.addScaledVector(dir,-bend.dot(dir));if(strike>0){const pole=v(-1,-1.12,.04);pole.addScaledVector(dir,-pole.dot(dir)).multiplyScalar(.03);bend.lerp(pole,smooth(strike*5))}else if(this.pole>0&&limb<2){const pole=v(-1,0,0);pole.addScaledVector(dir,-pole.dot(dir)).multiplyScalar(.03);bend.lerp(pole,this.pole)}if(bend.lengthSq()<1e-7){bend=v(limb<2?-1:1,0,0);bend.addScaledVector(dir,-bend.dot(dir))}if(bend.lengthSq()<1e-7)bend=dir.clone().cross(Z);const center=sh.clone().addScaledVector(dir,a),radius=Math.sqrt(Math.max(0,upper*upper-a*a));bend.normalize();if(limb>=2&&radius>1e-6&&center.y+radius*bend.y<.014){const up=UP.clone().addScaledVector(dir,-dir.y).normalize();if(up.y>1e-6){const current=Math.atan2(dir.dot(bend.clone().cross(up)),bend.dot(up)),allowed=Math.acos(clamp((.014-center.y)/(radius*up.y),-1,1)),delta=Math.max(0,Math.abs(current)-allowed);bend.applyAxisAngle(dir,(current<0?-1:1)*delta)}}const joint=center.addScaledVector(bend,radius);this.aim(s,e,joint);this.aim(e,h,sh.clone().addScaledVector(dir,dist));this.fk();let hand=restW[h].q.clone();if(strike>0){const d=this.wq[e].clone().multiply(restW[e].q.clone().invert());hand.premultiply(new T.Quaternion().slerp(d,.83*smooth(strike*3)))}this.q[h].copy(this.wq[parents[h]].clone().invert().multiply(hand))}
 face(d,dt,instant=false){if(d.lengthSq()<1e-8)return;const current=v(1,0,0).applyQuaternion(this.group.quaternion),y0=Math.atan2(-current.z,current.x),y1=Math.atan2(-d.z,d.x),difference=Math.atan2(Math.sin(y1-y0),Math.cos(y1-y0));const change=instant?difference:clamp(difference*(1-Math.exp(-dt*8)),-5*dt,5*dt);this.group.quaternion.setFromAxisAngle(UP,y0+change)}
 resetMotion(){this.motion.reset();this.moveSpeed=this.speed=this.phase=0;this.earTurn=[0,0];this.contactOffset=0}
 clearance(){this.fk();let best=Infinity;const inv=die.quaternion.clone().invert();for(const index of pawIndices){const k=index*3,base=v(data.vertices[k],data.vertices[k+1],data.vertices[k+2]),p=v(0,0,0);for(let n=0;n<4;n++){const j=data.joints[index*4+n],w=data.weights[index*4+n];if(w>0)p.addScaledVector(base.clone().sub(restW[j].p).applyQuaternion(restW[j].q.clone().invert()).applyQuaternion(this.wq[j]).add(this.wp[j]),w)}p.applyQuaternion(this.group.quaternion).add(this.group.position).sub(die.position).applyQuaternion(inv);const d=[Math.abs(p.x)-(.09-.009),Math.abs(p.y)-(.09-.009),Math.abs(p.z)-(.09-.009)],clear=Math.hypot(...d.map(x=>Math.max(0,x)))+Math.min(0,Math.max(...d))-.009;best=Math.min(best,clear)}return best}
 contactFoot(target,strike,swipe){
  const baseP=this.p.map(p=>p.clone()),baseQ=this.q.map(q=>q.clone());
  const sample=x=>{this.p.forEach((p,i)=>p.copy(baseP[i]));this.q.forEach((q,i)=>q.copy(baseQ[i]));this.foot(0,target.clone().add(v(x,0,0)),strike);return {x,p:this.p.map(p=>p.clone()),q:this.q.map(q=>q.clone()),distance:this.clearance()}};
  const initial=sample(0);if(!Number.isFinite(initial.distance))return;const margin=.001,desired=initial.distance<margin?margin:mix(initial.distance,margin,smooth((swipe-.60)/.40));let lo=initial.distance<desired?-.014:0,hi=initial.distance<desired?0:.014,best=initial;
  if(initial.distance<margin){const retreat=sample(lo);if(Number.isFinite(retreat.distance)&&retreat.distance>best.distance)best=retreat}
  for(let n=0;n<6;n++){const trial=sample((lo+hi)*.5);if(!Number.isFinite(trial.distance))break;if(trial.distance>=margin-.0002&&(best.distance<margin-.0002||Math.abs(trial.distance-desired)<Math.abs(best.distance-desired)))best=trial;if(trial.distance>desired)lo=trial.x;else hi=trial.x}
  this.p.forEach((p,i)=>p.copy(best.p[i]));this.q.forEach((q,i)=>q.copy(best.q[i]));this.contactOffset=best.x;
 }
 pose(time,dt,{speed=0,windup=0,swipe=0,reach=.17,mood=0,headTilt=0,hop=0,attention=false,stretch=0,crouch=0,sit=0,blink=0,playful=0,headGuard=0,contact=false}={}){
  const striking=windup+swipe>0.001,drive=!!(striking||playful>.001);if(striking){this.motion.reset();if(swipe<.60)this.contactOffset=0}
  const moving=drive?{targets:foot0.map(p=>p.clone()),gait:0,dash:0,speed:0,runWeight:0,runPhase:0,poleWeight:0}:this.motion.sample(this.group.position,this.group.quaternion,dt,hop);
  const gait=moving.gait,dash=moving.dash;this.pole=moving.poleWeight;this.speed=moving.speed;
  for(let i=0;i<rest.length;i++){this.p[i].copy(rest[i].p);this.q[i].copy(rest[i].q);this.bones[i].scale.copy(rest[i].s)}
  this.p[0].add(v(-.013*windup+.007*swipe-.019*stretch-.008*sit,(reduce.matches?0:Math.sin(time*3.2)*.0012)+.003*dash-.006*windup-.015*crouch-.013*stretch-.021*sit+.005*hop,0));
  this.spin(8,-.055*dash+.08*windup-.075*swipe-.14*stretch+.10*crouch+.18*sit,Z);
  this.spin(2,-.36+.12*Math.sin(time*2.8)+.09*mood+.14*stretch+.10*sit,Z);this.spin(3,-.34-.10*dash,Z);this.spin(4,-.24+.15*Math.sin(time*3+.32)+.28*mood,UP);this.spin(5,-.17-.10*windup+.16*mood,Z);
  this.spin(16,attention?0:-.20*(1-Math.max(gait,swipe))+.035*Math.sin(time*1.7),UP);this.spin(16,-.045*dash-.09*windup+.035*Math.sin(time*4)*gait+headGuard-.22*stretch-.15*crouch+.06*sit,Z);this.spin(16,headTilt,X);
  const resting=!reduce.matches&&!striking&&!attention&&moving.speed<.015&&!playful,ears=resting?listeningEars(this.coat,time):[0,0];
  this.earTurn=this.earTurn.map((a,i)=>moving.speed<.015?a+clamp(ears[i]-a,-2.1*dt,2.1*dt):0);
  this.spin(20,.09*windup+.045*Math.sin(time*2.4)+this.earTurn[0],Z);this.spin(23,.09*windup+.05*Math.sin(time*2.4+.8)+this.earTurn[1],Z);
  const w=moving.runWeight,p=moving.runPhase;if(w>0){const pitch=runValue(p,2)*Math.PI/180,bend=(runValue(p,1)-runValue(p,0)+14.4)*.004,hip=(runValue(p,0)-214.9)*.00064-.004;this.p[0].y+=w*(hip-.0012*Math.sin(time*3.2)-.003*dash);this.spin(1,pitch*w*.85,Z);this.spin(7,(bend-pitch*.85)*w,Z);this.spin(8,(-.42*bend-.07)*w,Z);this.spin(16,(runValue(p,3)*Math.PI/180-.58*bend+.07)*w,Z);this.spin(2,(.28+runValue(p,4)*Math.PI/180-pitch)*w,Z)}
  const phase=time%4.1,natural=!reduce.matches&&phase>3.9?Math.max(0,Math.sin((phase-3.9)/.20*Math.PI)):0,blinkValue=Math.max(natural,blink);
  for(const i of [26,30]){const a=UP.clone().applyQuaternion(restW[i].q.clone().invert()).toArray(),axis=a.map(Math.abs).indexOf(Math.max(...a.map(Math.abs)));this.bones[i].scale.setComponent(axis,rest[i].s.getComponent(axis)*Math.max(.09,1-.91*blinkValue-.24*windup))}
  for(let i=0;i<4;i++){
    let target=moving.targets[i].clone();
    if(striking){if(i===1)target.add(v(.018*windup,0,-.008*windup));if(i>=2)target.add(v(-.012*windup,0,(i===2?.008:-.008)*windup))}
    if(i===0&&striking){const wind=clamp(windup),sw=clamp(swipe),sum=Math.min(1,wind+sw);target.multiplyScalar(1-sum).addScaledVector(v(.056,.089,.082),wind).addScaledVector(v(reach+.002,.098,0),sw);target.z+=.075*wind*sw;if(contact&&sw>.60)this.contactFoot(target,sum,sw);else{if(!contact)target.x+=this.contactOffset*sw;this.foot(i,target,sum)}}
    else if(i===0&&playful>0){target.lerp(v(.137,.098,0),playful);this.foot(i,target,playful)}
    else this.foot(i,target);
  }
  this.fk();if(!drive)this.motion.remember(limbs.map(l=>this.wp[l[2]]));
  for(let i=0;i<rest.length;i++){this.bones[i].position.copy(this.p[i]);this.bones[i].quaternion.copy(this.q[i])}
 }

}
const cats={[current]:new Cat(current,firstTexture)};let cat=cats[current];cat.group.visible=true;
const goal=()=>v(physics.body.position.x,0,physics.body.position.z).addScaledVector(right,-.285);cat.group.position.copy(goal());cat.face(right,1,true);catMenu.querySelector('img').src='assets/'+current+'-portrait.png';
let yaw=.91,elevation=.53,zoom=1,focus=v(-.05,.09,.015),distance=1.04,selector=false,charging=null,state=null,swapping=null,result=1,powerShown=0,clock=0,acc=0,last=performance.now(),ready=true,lastContact=-Infinity;
let rp=null,kh=null,restoring=false,restoreToken=0,selectorKeyboard=false;
const notify=s=>say(t(s)),blocked=()=>dialogs.some(d=>d.open);
function controls(){roll.disabled=!ready||!!state||!!swapping||restoring||selector||blocked();catMenu.disabled=!ready||!!state||!!swapping||restoring||!!charging||blocked();roll.classList.toggle('charging',charging!=null);label.textContent=charging!=null&&powerShown?powerShown+'%':!state&&result===null?'Retry':'Roll';progress.style.width=charging!=null&&powerShown?powerShown+'%':'0%';roll.setAttribute('aria-label',charging!=null?(powerShown?t('Charging')+' '+powerShown+'%':t('Charging')):(result===null?t('Retry dice'):t('Roll dice')));roll.dataset.result=result==null?'':String(result);roll.setAttribute('aria-describedby','announcement');catMenu.setAttribute('aria-expanded',String(selector));catMenu.setAttribute('aria-label',t('Choose a cat')+' · '+coatName(current));}
function begin(){if(!ready||state||swapping||restoring||selector||charging!=null||blocked())return false;audio.unlock();charging=performance.now();powerShown=0;controls();return true}
function cancel(){rp=null;kh=null;if(charging!=null){charging=null;powerShown=0;audio.stop();controls()}}
function release(){if(charging==null)return;const secs=clamp((performance.now()-charging)/1000,0,2.5),wound=clamp((secs-.12)/.25),power=choosePower(secs,prefs.power);charging=null;powerShown=0;audio.stop();start(power,wound,secs>=.22)}
function start(power,wound=0,held=false){if(!ready||state||swapping||restoring||selector||blocked())return false;if(physics.rebase()){cat.group.position.copy(goal());cat.resetMotion();focus.copy(goal()).addScaledVector(right,.14);focus.y=.09}audio.unlock();state={power,wound,held,t:0,launched:false,after:0,origin:cat.group.position.clone()};lastContact=-Infinity;result=null;controls();notify('Rolling');return true}
function finish(r){if(!state)return;const old=state;state=null;result=r.face;addRecord(r.face,old.power);controls();notify(result===null?'Dice did not settle flat. Retry.':t('Result')+': '+result);refreshUI()}
function guardHead(){const w=clamp((.166-reach())/.021),near=clamp(1-cat.group.position.distanceTo(goal())/.035);return .40*smooth(w)*near}
function reach(){const a=right.clone().applyQuaternion(die.quaternion.clone().invert());return .285-EDGE/(2*Math.max(Math.abs(a.x),Math.abs(a.y),Math.abs(a.z)))-.016}
function pursue(dt,s,time){const delta=goal().sub(cat.group.position),d=delta.length(),max=.82+.76*clamp(((s?.power??.60)-.6)/.4),desired=Math.min(max,d*5.2,Math.sqrt(Math.max(0,2.7*d)));cat.moveSpeed+=clamp(desired-cat.moveSpeed,-dt*3.2,dt*2.2);if(d>.0001){cat.group.position.addScaledVector(delta.normalize(),Math.min(d,cat.moveSpeed*dt));}else cat.moveSpeed=0;cat.face(right.clone().lerp(delta,clamp(d/.15)).normalize(),dt);cat.pose(time,dt,{speed:cat.moveSpeed,attention:d>.02,headGuard:!s?.launched&&d<.04?guardHead():0});return d}
function move(dt,time){if(charging!=null){const secs=(performance.now()-charging)/1000;const p=secs>=.22?Math.floor((.60+.4*clamp((secs-.22)/1.25))*100):0;if(p!==powerShown){if(p>0&&powerShown===0)audio.emit('charge',.65);if(p===100)audio.emit('ready',.8);powerShown=p;controls()}cat.face(right,dt);cat.pose(time,dt,{windup:clamp((secs-.12)/.25),attention:true,headGuard:guardHead()});return}if(!state){pursue(dt,null,time);return}const s=state;s.t+=dt;if(!s.launched){const swipe=smooth((s.t-.12)/.24);cat.group.position.copy(s.origin).lerp(goal(),smooth(s.t/.23));cat.face(right,dt);cat.pose(time,dt,{swipe,windup:s.wound*(1-swipe),reach:reach(),attention:true,headGuard:guardHead(),contact:true});s.headGuard=guardHead();if(s.t>=.36){s.launched=physics.launch(s.power);s.after=0;cat.moveSpeed=0;if(s.launched){audio.emit('strike',.45+.55*s.power);beginImpact(s.power)}}return}s.after+=dt;if(s.after<.46){cat.pose(time,dt,{swipe:Math.max(0,1-s.after/.24),reach:reach(),attention:true,headGuard:(s.headGuard??0)*Math.max(0,1-s.after/.24)});return}pursue(dt,s,time);if(s.outcome&&(cat.group.position.distanceTo(goal())<.035||s.after-s.endedAt>2.4))finish(s.outcome)}
function choose(force,keyboard=false){if(!ready||state||swapping||restoring||charging!=null||blocked())return;selectionGate.cancel();selector=force??!selector;if(selector)selectorKeyboard=keyboard;clouds.hidden=!selector;stage.setAttribute('aria-expanded',String(selector));if(selector){clouds.replaceChildren(...coats.filter(c=>c!==current).map(c=>{const b=document.createElement('button');b.className='cloud';b.type='button';b.title=coatName(c);b.setAttribute('aria-label',t('Switch to')+' '+coatName(c));b.dataset.coat=c;const im=document.createElement('img');im.src='assets/'+c+'-portrait.png';im.alt='';b.append(im);b.onclick=()=>startSwitch(c);return b}));positionClouds();notify('Choose a cat');if(keyboard)clouds.querySelector('button')?.focus({preventScroll:true})}else{clouds.replaceChildren();if(selectorKeyboard)catMenu.focus({preventScroll:true});selectorKeyboard=false}controls()}
function cloudPending(next){
 for(const button of clouds.querySelectorAll('button')){button.disabled=!!next;button.setAttribute('aria-busy',String(button.dataset.coat===next));button.querySelector('.cloud-busy')?.remove();if(button.dataset.coat===next){const text=document.createElement('span');text.className='cloud-busy';text.textContent=t('Loading…');button.append(text)}}
}
async function startSwitch(next){
 if(!selector||!coats.includes(next)||next===current||swapping||state)return;
 const request=selectionGate.begin(next);if(!request)return;
 cloudPending(next);
 let texture;
 try{texture=await textureCache.get(next)}catch(e){
   if(selectionGate.isCurrent(request)){selectionGate.cancel();cloudPending(null);notify(t('Could not load')+' '+coatName(next)+'. '+t('Try again.'));const target=clouds.querySelector('[data-coat='+next+']');if(target){target.title=t('Could not load. Tap to retry.');const retry=document.createElement('span');retry.className='cloud-busy';retry.textContent='Retry';target.append(retry)}}
   return;
 }
 if(!selectionGate.isCurrent(request)||!selector||swapping||state||blocked())return;
 selectionGate.cancel();
 const incoming=cats[next]??(cats[next]=new Cat(next,texture)),outgoing=cat;
 if(reduce.matches){selector=false;clouds.hidden=true;clouds.replaceChildren();settleCat(next);controls();if(selectorKeyboard)catMenu.focus({preventScroll:true});selectorKeyboard=false;return}
 selector=false;clouds.hidden=true;clouds.replaceChildren();
 outgoing.resetMotion();incoming.resetMotion();incoming.group.visible=false;
 const home=goal(),sider=viewAxes(yaw,elevation).right;
 const gate=Math.max(1.02,Math.max(1.55,camera.aspect)*.37+.40,distance*Math.tan(camera.fov*Math.PI/360)*camera.aspect+.65);
 const plan=new HandoffPlan(home,right,sider,gate,current,next);
 incoming.group.position.copy(plan.enter.points[0]);incoming.face(plan.side.clone().negate(),1,true);
 swapping={t:0,plan,incoming,outgoing,next,home,startFocus:focus.clone(),startDistance:distance,entered:false,departed:false,clearing:false,origin:outgoing.group.position.clone()};
 controls();refreshUI();notify('Changing cat');
}
function catBounds(item,includeShadow=true){
 const pts=[];for(const x of [-.28,.20])for(const y of [-.007,.29])for(const z of [-.12,.12]){const q=v(x,y,z).applyQuaternion(item.group.quaternion).add(item.group.position);pts.push(q);if(includeShadow)pts.push(v(q.x+Math.max(0,q.y)*1.15/3.6,0,q.z-Math.max(0,q.y)*2.6/3.6))}
 return pts;
}
function dieBounds(){
 const pts=[];for(const x of [-.09,.09])for(const y of [-.09,.09])for(const z of [-.09,.09]){const q=v(x,y,z).applyQuaternion(die.quaternion).add(die.position);pts.push(q,v(q.x+Math.max(0,q.y)*1.15/3.6,0,q.z-Math.max(0,q.y)*2.6/3.6))}return pts;
}
function outside(item){camera.updateMatrixWorld(true);const pts=catBounds(item),margin=.055,viewPoints=pts.map(p=>p.clone().project(camera));return viewPoints.every(p=>Number.isFinite(p.x)&&p.x>1+margin)||viewPoints.every(p=>Number.isFinite(p.x)&&p.x< -1-margin)}
function swap(dt,time){
 const s=swapping;s.t+=dt;let plan=s.plan,p=s.t;const old=s.outgoing,next=s.incoming,r=plan.side;
 let oa={},na={};
 if(p<plan.enterAt){
  if(p<.52)old.group.position.copy(s.origin).lerp(plan.approach.points[0],smooth((p-.18)/.34));
  else if(p<1.12){old.group.position.copy(plan.approach.points[0]);old.face(plan.approach.sample(.04)[1],dt)}
  else{const q=walkProgress((p-1.12)/Math.max(.12,plan.prep-1.26)),[pos,tangent]=plan.approach.sample(q);old.group.position.copy(pos);old.face(q<.999?tangent:r,dt)}
 }else if(p<plan.greetAt){
  if(!s.entered){
   // Ensure the full conservative silhouette and shadow are outside before the group becomes visible.
   let gate=plan.gate,cleared=false;for(let n=0;n<40;n++){next.group.position.copy(plan.stage).addScaledVector(r,gate);if(outside(next)){cleared=true;break}gate+=.14}
   if(!cleared){s.t=plan.enterAt;cam(.016,true);return}
   if(gate>plan.gate){plan=new HandoffPlan(s.home,right,r,gate,current,s.next);s.plan=plan}
   next.group.position.copy(plan.enter.points[0]);next.face(r.clone().negate(),1,true);next.resetMotion();next.group.visible=true;s.entered=true;
  }
  old.group.position.copy(plan.oldMeet);old.face(r,dt);
  const q=walkProgress((p-plan.enterAt)/plan.arrive),[pos,tangent]=plan.enter.sample(q);next.group.position.copy(pos);next.face(tangent,dt);na.mood=s.next==='calico'?.65*Math.sin(q*Math.PI*3):s.next==='cream'?.18*Math.sin(q*Math.PI):0;
 }else if(p<plan.leaveAt){
  const g=greeting(plan,(p-plan.greetAt)/plan.greet);old.group.position.copy(g.old);next.group.position.copy(g.next);old.face(g.oldDirection,dt);next.face(g.newDirection,dt);oa=g.a;na=g.n;
 }else if(p<plan.homeAt&&!s.clearing){
  const q=walkProgress((p-plan.leaveAt)/plan.depart),[pos,tangent]=plan.leave.sample(q);old.group.position.copy(pos);old.face(tangent,dt);next.group.position.copy(plan.newMeet);next.face(r.clone().negate(),dt);
  if(current==='calico')oa.mood=.65*Math.sin(Math.PI*q*5);if(current==='cream')oa.mood=.20;
  if(q>.50&&outside(old)){old.group.visible=false;s.departed=true;s.t=plan.homeAt;}
 }else{
  if(!s.departed){
   if(!s.clearing){old.group.position.copy(plan.leave.points.at(-1));s.clearing=true}
   if(!outside(old)){s.t=plan.homeAt;old.group.position.addScaledVector(r,dt*.48);old.face(r,dt);old.pose(time,dt);next.pose(time+.22,dt);return}
   old.group.visible=false;s.departed=true;s.t=plan.homeAt;p=s.t;
  }
  const q=walkProgress((p-plan.homeAt)/Math.max(.1,plan.returning-.35)),[pos,tangent]=plan.home.sample(q);next.group.position.copy(pos);next.face(q<.999?tangent:right,dt);
 }
 if(!s.departed)old.pose(time,dt,oa);if(s.entered)next.pose(time+.22,dt,na);
 if(s.t>=plan.duration){old.group.visible=false;swapping=null;settleCat(s.next);controls();if(selectorKeyboard&&!blocked())catMenu.focus({preventScroll:true});selectorKeyboard=false;notify(coatName(current)+' '+t('is ready'))}
}
function positionClouds(){if(!selector)return;const p=cat.group.position.clone().add(v(0,.29,0)).project(camera);clouds.style.left=clamp((p.x*.5+.5)*stage.clientWidth,72,stage.clientWidth-72)+'px';clouds.style.top=clamp((.5-p.y*.5)*stage.clientHeight,57,stage.clientHeight-14)+'px'}
function cam(dt,hard=false){
 const d=v(physics.body.position.x,Math.max(.09,physics.body.position.y),physics.body.position.z),c=swapping?swapping.home:cat.group.position,normal=d.clone().add(c).multiplyScalar(.5).addScaledVector(right,-.055);
 normal.y=.10+Math.max(0,d.y-.09)*.36;
 const gap=c.distanceTo(d),aspect=Math.max(.5,camera.aspect),fit=Math.max(1,1.40/aspect),axes=viewAxes(yaw,elevation);
 let center=normal.clone(),td=clamp((.99+Math.max(0,gap-.26)*1.52+Math.max(0,d.y-.12)*1.05)*fit/zoom,.5,9),points=[...dieBounds(),...catBounds(cat)];
 if(swapping){const s=swapping,plan=s.plan,p=s.t,into=smooth(p/plan.prep),out=smooth((p-plan.homeAt)/plan.returning),push=smooth((p-plan.greetAt+.40)/.62)*(1-smooth((p-plan.leaveAt+.10)/.70));
  const stageCenter=plan.stage.clone().add(v(0,.125,0));
  if(s.entered&&!s.departed){const pair=s.outgoing.group.position.clone().add(s.incoming.group.position).multiplyScalar(.5);pair.y=.125;stageCenter.lerp(pair,push*.90)}
  center=s.startFocus.clone().lerp(stageCenter,into).lerp(normal,out);
  const close=Math.max(.65,s.startDistance*(.91-.08*push));td=mix(mix(s.startDistance,close,into),td,out);
  if(p>=plan.greetAt-.13&&p<=plan.leaveAt+.07)points=[...catBounds(s.outgoing),...catBounds(s.incoming)];
  else if(p<plan.enterAt)points=catBounds(s.outgoing);
  else if(p>=plan.homeAt)points=out>.54?[...dieBounds(),...catBounds(s.incoming)]:catBounds(s.incoming);
  else points=[]; // Entering/leaving geometry genuinely crosses the viewport boundary.
 }
 const blend=hard?1:1-Math.exp(-dt*(state?10:swapping?7:5));focus.lerp(center,blend);
 const safe=points.length?fitDistance(points,focus,axes,camera.fov,aspect,.85):.34;
 distance=Math.max(safe,mix(distance,td,blend));
 camera.position.copy(focus).addScaledVector(axes.outward,distance);camera.lookAt(focus);camera.updateMatrixWorld(true);
 key.target.position.set(focus.x,0,focus.z);key.position.copy(key.target.position).add(v(-1.15,3.6,2.6));positionClouds();
}
function resize(){const w=stage.clientWidth,h=stage.clientHeight;if(w<=0||h<=0)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);cam(.016,true)}new ResizeObserver(resize).observe(stage);
roll.addEventListener('pointerdown',e=>{if(e.button!==0||rp!=null)return;e.preventDefault();if(begin()){rp=e.pointerId;roll.setPointerCapture(e.pointerId)}});roll.addEventListener('pointerup',e=>{if(rp!==e.pointerId)return;rp=null;const r=roll.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){cancel();return}release()});for(const name of ['pointercancel','lostpointercapture'])roll.addEventListener(name,e=>{if(rp===e.pointerId){rp=null;cancel()}});roll.addEventListener('click',e=>{if(e.detail===0&&charging==null&&!state&&!swapping&&!selector)start(choosePower(0,prefs.power))});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(charging!=null){kh=null;cancel()}else if(selector)choose(false);return}if(!blocked()&&!e.repeat){
 if(e.shiftKey&&e.key.toLowerCase()==='h'){e.preventDefault();openPanel('history');return}
 if(e.shiftKey&&e.key.toLowerCase()==='r'){e.preventDefault();resetScene();return}
 if(e.key===','&&(e.metaKey||e.ctrlKey)){e.preventDefault();openPanel('settings');return}
 if(e.key.toLowerCase()==='c'&&!e.metaKey&&!e.ctrlKey&&!e.altKey){choose(undefined,true);return}
 if(!swapping&&(e.key==='0'||e.key==='='||e.key==='+'||e.key==='-')){e.preventDefault();if(e.key==='0')resetView();else zoom=clamp(zoom*Math.exp(e.key==='-'?-.12:.12),.55,1.35);return}
 }if(!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.shiftKey&&(e.code==='Space'||e.code==='Enter')&&(!['BUTTON','A','INPUT'].includes(document.activeElement?.tagName)||document.activeElement===roll)&&!blocked()){e.preventDefault();if(!e.repeat&&begin())kh=e.code}});document.addEventListener('keyup',e=>{if(e.code===kh){e.preventDefault();kh=null;release()}});window.addEventListener('blur',()=>{rp=null;kh=null;cancel()});catMenu.onclick=e=>choose(undefined,e.detail===0);
const pointers=new Map(),ray=new T.Raycaster();let down=null,pinch=0;
function clearStagePointer(id){if(!pointers.delete(id))return;down=null;pinch=0;stage.classList.remove('dragging')}
function hit(x,y){const r=stage.getBoundingClientRect();ray.setFromCamera(new T.Vector2((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1),camera);scene.updateMatrixWorld(true);cat.skeleton.update();return ray.intersectObject(cat.mesh,false).length>0}
stage.addEventListener('pointerdown',e=>{if(e.target.closest('#clouds')||e.button!==0||swapping)return;stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===1){down={x:e.clientX,y:e.clientY,dragged:false};pinch=0}else if(down){down.dragged=true;pinch=0}});
stage.addEventListener('pointermove',e=>{const old=pointers.get(e.pointerId);if(!old||swapping)return;if(e.pointerType==='mouse'&&e.buttons===0){clearStagePointer(e.pointerId);return}const dx=e.clientX-old.x,dy=e.clientY-old.y;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const [a,b]=[...pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y);if(pinch>0)zoom=clamp(zoom*d/pinch,.55,1.35);pinch=d;return}if(!down)return;if(!down.dragged&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>5){down.dragged=true;stage.classList.add('dragging')}if(down.dragged){yaw-=dx*.008;elevation=clamp(elevation+dy*.006,.20,1.21)}});
stage.addEventListener('pointerup',e=>{if(!pointers.has(e.pointerId))return;const tap=pointers.size===1&&down&&!down.dragged;pointers.delete(e.pointerId);if(!pointers.size){stage.classList.remove('dragging');down=null;pinch=0}if(tap&&!state&&!swapping&&!charging){if(hit(e.clientX,e.clientY))choose();else if(selector)choose(false)}});for(const name of ['pointercancel','lostpointercapture'])stage.addEventListener(name,e=>clearStagePointer(e.pointerId));stage.addEventListener('wheel',e=>{e.preventDefault();if(swapping)return;zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.55,1.35)},{passive:false});stage.addEventListener('dblclick',()=>{if(!swapping)resetView()});document.addEventListener('visibilitychange',()=>{last=performance.now();acc=0;if(document.hidden)cancel()});
const aura=new T.Group(),rings=[];for(let i=0;i<3;i++){const m=new T.Mesh(new T.TorusGeometry(.047+i*.012,.002,8,42),new T.MeshBasicMaterial({color:i===1?0xffeee1:0xffaf64,transparent:true,opacity:.6,depthWrite:false}));aura.add(m);rings.push(m)}const sparks=[];for(let i=0;i<8;i++){const m=new T.Mesh(new T.SphereGeometry(.0035,8,6),new T.MeshBasicMaterial({color:i%2?0xffe3a0:0xffad54,transparent:true,opacity:.95,depthWrite:false}));aura.add(m);sparks.push(m)}scene.add(aura);aura.visible=false;
function effect(t){const intensity=reduce.matches||prefs.effects==='off'?0:prefs.effects==='soft'?.5:1;const h=(charging!=null?((performance.now()-charging)/1000>=.22?.24+.76*clamp(((performance.now()-charging)/1000-.22)/1.25):0):state&&!state.launched?(state.held?.24+.76*clamp((state.power-.6)/.4):clamp((state.power-.6)/.4)*smooth((state.t-.13)/.18)*.72):0)*intensity;aura.visible=h>0;if(!aura.visible)return;cat.fk();aura.position.copy(cat.wp[43]).applyQuaternion(cat.group.quaternion).add(cat.group.position);aura.scale.setScalar(.50+h*.55);rings.forEach((r,i)=>{r.rotation.set(t*(1+i*.3)+i,t*(.6+i*.14),t*.6);r.material.opacity=.25+.4*h});sparks.forEach((m,i)=>{const a=t*(3.5+i*.04)+i*Math.PI/4,d=.07+.018*Math.sin(t*6+i);m.position.set(d*Math.cos(a),.03*Math.sin(a*1.4),d*Math.sin(a))})}
const impact=new T.Group(),wave=new T.Mesh(new T.TorusGeometry(1,.013,8,48),new T.MeshBasicMaterial({color:0xffac62,transparent:true,opacity:.5,depthWrite:false})),impactRing=new T.Mesh(new T.TorusGeometry(1,.055,8,40),new T.MeshBasicMaterial({color:0xffe1a5,transparent:true,opacity:.7,depthWrite:false}));wave.rotation.x=-Math.PI/2;impact.add(wave,impactRing);scene.add(impact);impact.visible=false;let impactTime=1,impactPower=0;
function beginImpact(power){impactPower=reduce.matches||prefs.effects==='off'?0:prefs.effects==='soft'?(power>.6?.60+(power-.60)*.42:0):power;impactTime=0;impact.position.copy(cat.group.position).addScaledVector(right,reach()+.016);impact.position.y=.098;impact.visible=impactPower>.60;}
function renderImpact(dt){impactTime+=dt/.46;const p=clamp(impactTime);impact.visible=p<1&&impactPower>.60&&!reduce.matches&&prefs.effects!=='off';if(!impact.visible)return;const ease=1-(1-p)**2;wave.position.y=-.095;wave.scale.setScalar((.035+.38*ease)*impactPower);wave.material.opacity=.65*(1-p)**1.4;impactRing.scale.setScalar((.03+.25*p)*impactPower);impactRing.material.opacity=.70*(1-p);impactRing.rotation.y=p*Math.PI;}
function loop(now){requestAnimationFrame(loop);const dt=clamp((now-last)/1000,0,.05);last=now;clock+=dt;if(document.hidden)return;acc+=dt;while(acc>=1/120){const r=physics.step(1/120);if(r&&state&&!state.outcome){state.outcome=r;state.endedAt=state.after}acc-=1/120}die.position.set(physics.body.position.x,physics.body.position.y,physics.body.position.z);die.quaternion.set(physics.body.quaternion.x,physics.body.quaternion.y,physics.body.quaternion.z,physics.body.quaternion.w);if(swapping)swap(dt,clock);else move(dt,clock);effect(clock);renderImpact(dt);cam(dt);renderer.render(scene,camera)}
function resetView(){if(swapping)return;yaw=.91;elevation=.53;zoom=1;if(selector)choose(false);cam(.016,true)}
function settleCat(next){const previous=cat;previous.group.visible=false;cat=cats[next];cat.group.visible=true;cat.group.position.copy(goal());cat.face(right,1,true);cat.resetMotion();current=next;catMenu.querySelector('img').src='assets/'+current+'-portrait.png';setCoat(current)}
function resetScene(){
 selectionGate.cancel();selector=false;selectorKeyboard=false;restoreToken++;restoring=false;clouds.hidden=true;clouds.replaceChildren();cancel();audio.stop();state=null;physics.reset();
 if(swapping){const next=swapping.next;swapping.outgoing.group.visible=false;swapping=null;settleCat(next)}
 die.position.set(0,EDGE/2+.001,0);die.quaternion.identity();cat.group.position.copy(goal());cat.face(right,1,true);cat.resetMotion();impact.visible=false;result=1;cam(.016,true);controls();notify('Scene reset')
}
async function restoreCat(){if(state||swapping||charging!=null||restoring||current==='black')return;restoring=true;const token=++restoreToken;controls();refreshUI();try{const texture=await textureCache.get('black');if(token!==restoreToken||state||swapping||charging!=null)return;cats.black??=new Cat('black',texture);settleCat('black')}catch{notify('Could not load')}finally{if(token===restoreToken){restoring=false;controls();refreshUI()}}}
function prePanel(){cancel();if(selector)choose(false)}
attachModel({busy:()=>!!state||!!swapping||restoring||charging!=null,refresh:controls,beforePanel:prePanel,reset:resetScene,restoreCat,settingsChanged:(key,value)=>{if(key==='sound'||key==='restore'){audio.set(prefs.sound);if(prefs.sound)audio.unlock()}if(key==='language'&&selector){choose(false)}}});
reduce.addEventListener('change',()=>{if(reduce.matches&&swapping){const next=swapping.next;swapping.outgoing.group.visible=false;swapping=null;settleCat(next);controls()}});
physics.body.addEventListener('collide',e=>{if(!state?.launched||state.after-lastContact<.065)return;const impulse=Math.abs(e.contact.getImpactVelocityAlongNormal())*physics.body.mass;if(!Number.isFinite(impulse)||impulse<.002)return;lastContact=state.after;audio.emit('contact',.20+.80*Math.sqrt(Math.min(1,impulse/.20)))});
resize();$('loading').hidden=true;controls();requestAnimationFrame(loop);
requestAnimationFrame(()=>requestAnimationFrame(()=>{
  const idle=typeof requestIdleCallback==='function'?cb=>requestIdleCallback(cb,{timeout:2500}):cb=>setTimeout(cb,400);
  idle(()=>textureCache.preload(coats.filter(coat=>coat!==current)));
}));
Object.defineProperty(window,'randomDiagnostics',{value:Object.freeze({snapshot:()=>({coat:current,ready,selector,charging:charging!=null,rolling:!!state,switching:!!swapping,result,actual:topFace(physics.body.quaternion),counts:[physics.launchCount,physics.linearCount,physics.angularCount],history:historyRecords(),settings:{...prefs},position:[physics.body.position.x,physics.body.position.y,physics.body.position.z],catPosition:cat.group.position.toArray(),phase:state?{launched:state.launched,after:state.after}:null,handoff:swapping?{time:swapping.t,duration:swapping.plan.duration,entered:swapping.entered,departed:swapping.departed,greetAt:swapping.plan.greetAt,greet:swapping.plan.greet,homeAt:swapping.plan.homeAt}:null,effects:{aura:aura.visible,impact:impact.visible},camera:{yaw,elevation,zoom,distance,focus:focus.toArray()}})})});
