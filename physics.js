import * as C from './vendor/cannon-es.js';

export const EDGE=.18;
export const FACE_NORMALS=[[1,[0,1,0]],[6,[0,-1,0]],[2,[1,0,0]],[5,[-1,0,0]],[3,[0,0,1]],[4,[0,0,-1]]];
export const RIGHT=new C.Vec3(.894427190999916,0,-.447213595499958);
export const clamp=(x,l=0,h=1)=>Math.min(h,Math.max(l,x));
export const uniform=(a,b)=>a+Math.random()*(b-a);
export const chargePower=(seconds)=>seconds<.22?uniform(.4,.60):.60+.40*clamp((seconds-.22)/1.25);

export function topFace(quat) {
  let best={face:null,up:-Infinity};
  for(const [face,n] of FACE_NORMALS){
    const y=quat.vmult(new C.Vec3(...n)).y;
    if(y>best.up) best={face,up:y};
  }
  return best;
}

// Compact 26-sided chamfered convex hull: planar faces, 12 edge bevels,
// 8 corner bevels. The decorative rounded render and hull share extents.
function chamferCube(h,r){
  const vertices=[],faces=[],axes=[0,1,2],signs=[-1,1];
  for(const sx of signs) for(const sy of signs) for(const sz of signs) for(const ax of axes){
    const s=[sx,sy,sz]; const p=s.map((k,i)=>k*(i===ax?h:h-r));vertices.push(new C.Vec3(...p));
  }
  const planes=[];
  for(let i=0;i<3;i++) for(const s of signs){const n=[0,0,0];n[i]=s;planes.push([n,h]);}
  for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)for(const a of signs)for(const b of signs){const n=[0,0,0];n[i]=a;n[j]=b;planes.push([n,2*h-r]);}
  for(const x of signs)for(const y of signs)for(const z of signs)planes.push([[x,y,z],3*h-2*r]);
  for(const [a,d] of planes){
    const n=new C.Vec3(...a),unit=n.unit(),ids=vertices.map((v,i)=>Math.abs(n.dot(v)-d)<1e-7?i:-1).filter(i=>i>=0);
    const c=new C.Vec3();ids.forEach(i=>c.vadd(vertices[i],c));c.scale(1/ids.length,c);
    const ref=Math.abs(unit.y)>.9?new C.Vec3(0,0,1):new C.Vec3(0,1,0);
    const u=ref.cross(unit).unit(),v=unit.cross(u);
    ids.sort((a,b)=>{let p=vertices[a].vsub(c),q=vertices[b].vsub(c);return Math.atan2(p.dot(v),p.dot(u))-Math.atan2(q.dot(v),q.dot(u));});faces.push(ids);
  }
  return new C.ConvexPolyhedron({vertices,faces});
}

export class DicePhysics {
  constructor(){
    this.world=new C.World({gravity:new C.Vec3(0,-9.81,0),allowSleep:true});
    this.world.solver.iterations=15;
    const surface=new C.Material('floor'),dice=new C.Material('dice');
    this.world.addContactMaterial(new C.ContactMaterial(surface,dice,{friction:.43,restitution:.25,contactEquationStiffness:1e7,contactEquationRelaxation:3,frictionEquationStiffness:1e7,frictionEquationRelaxation:3}));
    this.body=new C.Body({mass:.08,shape:chamferCube(EDGE/2,.009),material:dice,position:new C.Vec3(0,EDGE/2+.001,0),linearDamping:.22,angularDamping:.29,allowSleep:true,sleepSpeedLimit:.032,sleepTimeLimit:.7});
    this.world.addBody(this.body);
    const floor=new C.Body({mass:0,shape:new C.Plane(),material:surface});
    floor.quaternion.setFromEuler(-Math.PI/2,0,0);this.world.addBody(floor);
    this.active=false;this.edgeStable=0;this.edgeAnchor=this.body.position.clone();this.edgeQuat=this.body.quaternion.clone();this.elapsed=0;this.flatStable=0;this.cockedStable=0;this.anyStable=0;this.previous=this.body.position.clone();this.previousQuat=this.body.quaternion.clone();this.launchCount=0;this.linearCount=0;this.angularCount=0;
    this.body.sleep();
  }
  rebase(){
    if(this.active) return false;
    if(Math.hypot(this.body.position.x,this.body.position.z)<14) return false;
    this.body.position.x=0;this.body.position.z=0;
    this.body.aabbNeedsUpdate=true;
    return true;
  }
  launch(power){
    if(this.active) return false;
    this.active=true;this.edgeStable=0;this.elapsed=this.flatStable=this.cockedStable=this.anyStable=0;this.previous.copy(this.body.position);this.previousQuat.copy(this.body.quaternion);
    this.body.wakeUp();
    const charged=clamp((power-.60)/.40),gain=power/.5+3*charged*charged;
    const forward=RIGHT.scale(uniform(.046,.073)*gain);
    const side=new C.Vec3(.23,0,.46).scale(uniform(-.026,.026));
    const linear=forward.vadd(side);linear.y=uniform(.15,.21)*(.8+.4*power+.15*charged);
    const y=uniform(-1,1),a=uniform(0,Math.PI*2),h=Math.sqrt(Math.max(0,1-y*y));
    const spin=new C.Vec3(h*Math.cos(a),y,h*Math.sin(a)).scale(uniform(.012,.019)*(.8+.4*power));
    // Exactly one central linear impulse and one independent angular impulse.
    this.body.applyImpulse(linear,new C.Vec3(0,0,0));this.linearCount++;
    this.body.updateInertiaWorld(true);
    this.body.angularVelocity.vadd(this.body.invInertiaWorld.vmult(spin),this.body.angularVelocity);this.angularCount++;
    this.launchCount++;
    return true;
  }
  reset(){
    this.active=false;this.edgeStable=0;this.elapsed=this.flatStable=this.cockedStable=this.anyStable=0;
    this.body.position.set(0,EDGE/2+.001,0);this.body.quaternion.set(0,0,0,1);
    this.body.velocity.set(0,0,0);this.body.angularVelocity.set(0,0,0);this.body.force.set(0,0,0);this.body.torque.set(0,0,0);
    this.body.previousPosition.copy(this.body.position);this.body.interpolatedPosition.copy(this.body.position);this.body.previousQuaternion.copy(this.body.quaternion);this.body.interpolatedQuaternion.copy(this.body.quaternion);
    this.body.aabbNeedsUpdate=true;this.world.broadphase.dirty=true;this.body.sleep();
    this.previous.copy(this.body.position);this.previousQuat.copy(this.body.quaternion);
  }
  step(dt){
    this.world.step(dt);
    if(!this.active) return null;
    this.elapsed+=dt;
    const f=topFace(this.body.quaternion),q=this.body.quaternion,p=this.body.position,prev=this.previousQuat;
    const rotated=Math.abs(q.x*prev.x+q.y*prev.y+q.z*prev.z+q.w*prev.w),moved=p.distanceTo(this.previous);
    const stationary=this.body.velocity.length()<.018&&this.body.angularVelocity.length()<.075&&moved<.00025&&rotated>.999999;
    this.previous.copy(p);this.previousQuat.copy(q);
    this.anyStable=stationary?this.anyStable+dt:0;
    this.flatStable=stationary&&f.up>.995?this.flatStable+dt:0;
    this.cockedStable=stationary&&f.up<=.995?this.cockedStable+dt:0;
    if(this.elapsed>.7&&this.flatStable>.35){this.active=false;return {face:f.face,up:f.up};}
    // Solver contact impulses can keep an otherwise balanced bevel rocking by millimetres.
    // Never score such an edge; require three continuous seconds of bounded physical motion.
    const edge=this.elapsed>=1.4&&f.up>=.7065&&f.up<=.725&&p.y>=.118&&p.y<=.124&&this.body.velocity.length()<.10&&this.body.angularVelocity.length()<.40;
    if(!edge)this.edgeStable=0;
    else{
      const a=this.edgeQuat,within=p.distanceTo(this.edgeAnchor)<=.004&&Math.abs(q.x*a.x+q.y*a.y+q.z*a.z+q.w*a.w)>=.9998476951563913;
      if(!this.edgeStable||!within){this.edgeAnchor.copy(p);a.copy(q);this.edgeStable=dt;}
      else this.edgeStable+=dt;
    }
    if(this.edgeStable>=3){this.active=false;return {face:null,up:f.up};}

    if((this.elapsed>1.4&&this.cockedStable>1.8)||(this.elapsed>12&&this.anyStable>.6)){
      this.active=false;return {face:null,up:f.up};
    }
    return null;
  }
}
