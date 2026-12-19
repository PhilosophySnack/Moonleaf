import {MathUtils,Quaternion,Vector3} from 'three';
import {centeredHome} from './typing.js';

const vec=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const quat=()=>new Quaternion();
const sideAxis=vec(1,0,0),front=vec(0,0,1),up=vec(0,1,0);
const at=b=>b.getWorldPosition(vec()),rotation=b=>b.getWorldQuaternion(quat());
function orient(b,world){b.quaternion.copy(rotation(b.parent).invert()).multiply(world);}
function shift(b,offset){b.position.add(offset.applyQuaternion(rotation(b.parent).invert()));}
function aim(b,rest,dir,frame){
  const delta=quat().setFromUnitVectors(rest.clone().normalize(),dir.clone().normalize());
  orient(b,delta.multiply(frame));
}

// Bind at the approved seated pose. The tip reference is the lowest point of
// the actual paw surface at striking pitch, including the rounded toe pad.
export function bindTypingRig(root,skin){
  root.updateWorldMatrix(true,true);
  const get=name=>root.getObjectByName(name);
  const pelvis=get('Pelvis'),chest=get('Chest'),bones=[pelvis,chest];
  const spine=[['Lumbosacral',.18],['Lumbar',.32],['LumbarCranial',.30],['Chest',.20]]
    .map(([name,share])=>({bone:get(name),share}));
  const neck=get('Neck');
  bones.push(...spine.slice(0,-1).map(link=>link.bone),neck);
  const legs=['L','R'].map((side,i)=>{
    const [upper,lower,paw]=['UpperArm','Forearm','ForePaw'].map(n=>get(n+side));
    const glide=get('ShoulderGlide'+side),a=at(upper),b=at(lower),c=at(paw);
    const ab=b.clone().sub(a),bc=c.clone().sub(b);
    const sign=i?-1:1,pitch=quat().setFromAxisAngle(sideAxis,.52);
    const id=skin.skeleton.bones.indexOf(paw),attr=skin.geometry.attributes;
    let min=Infinity,toe;
    const pawSurface=[];
    const v=vec();
    for(let n=0;n<attr.position.count;n++){
      if(attr.skinIndex.getX(n)!==id||attr.skinWeight.getX(n)<.75)continue;
      skin.getVertexPosition(n,v).applyMatrix4(skin.matrixWorld).sub(c);
      if(side==='R')pawSurface.push(v.clone());
      const height=v.clone().applyQuaternion(pitch).y;
      if(height<min){min=height;toe=v.clone();}
    }
    // Sample each side of the same pad so the wrist can rock over a switch
    // while the centre of the paw stays on the mouse.
    const buttonPads=side==='R'?[1,-1].map(direction=>{
      const desired=toe.x+.021*direction;
      let best=Infinity,point=toe;
      for(const p of pawSurface){
        const cost=p.y*Math.cos(.52)-p.z*Math.sin(.52)+
          2.5*Math.abs(p.x-desired)+.25*Math.abs(p.z-toe.z);
        if(cost<best){best=cost;point=p;}
      }
      return point;
    }):null;
    bones.push(glide,upper,lower,paw);
    return {side,sign,glide,upper,lower,paw,ab,bc,first:ab.length(),second:bc.length(),
      upperQ:rotation(upper),lowerQ:rotation(lower),pawQ:rotation(paw),toe,buttonPads,contact:toe.clone(),rest:c.clone().add(toe)};
  });
  const chain=skin.skeleton.bones.filter(b=>b.name.startsWith('IdleCaudal'));
  const lastLocal=vec(...chain.at(-1).userData.tip);
  const saved=[...new Set(bones)].map(b=>({b,p:vec(),q:quat()}));
  const tailSaved=chain.map(()=>quat());
  let usedTail=false;
  function pawPose(leg,state,stroke){
    const {upper,lower,paw,first,second}=leg;
    const home=vec(state.center+leg.sign*.087,.158,-.094);
    const mouse=state.mouse,working=mouse&&leg.side==='R';
    let goal=stroke?.goal;
    if(working)goal=mouse.goal;
    else if(!goal&&state.centered)goal=centeredHome(home,state.center,leg.sign,mouse?0:state.activity,mouse?0:state.leanSide,state.upright);
    else if(!goal)goal=leg.rest.clone().add(vec(state.center,0,state.forward)).lerp(home,state.activity);
    let pitch=state.centered&&!state.upright?.38+.14*state.activity:.52*state.activity;
    if(mouse)pitch=working?.47*mouse.reach+.085*Math.max(mouse.left,mouse.right):0;
    const pawTilt=quat().setFromAxisAngle(sideAxis,pitch);
    leg.contact.copy(leg.toe);
    if(working){
      pawTilt.premultiply(quat().setFromAxisAngle(up,-.30*mouse.reach));
      pawTilt.premultiply(quat().setFromAxisAngle(front,.14*(mouse.right-mouse.left)));
      const sum=mouse.left+mouse.right,normalizer=Math.max(1,sum);
      leg.contact.multiplyScalar(1-Math.min(1,sum)).addScaledVector(leg.buttonPads[0],mouse.left/normalizer)
        .addScaledVector(leg.buttonPads[1],mouse.right/normalizer);
    }
    const socket=at(upper);
    // Use the paw's own length on long reaches before moving the shoulder.
    // Rotate around the wrist, then solve backwards from the same pad contact.
    if(stroke&&!working){
      const ray=goal.clone().sub(socket),contact=leg.contact.clone().applyQuaternion(pawTilt);
      const excess=ray.clone().sub(contact).length()-(first+second-.014);
      if(excess>.006){
        const delta=quat().setFromUnitVectors(contact.normalize(),ray.normalize());
        const tilt=Math.min(.73,delta.angleTo(quat())*.8*MathUtils.smoothstep(excess,.006,.08));
        pawTilt.premultiply(quat().rotateTowards(delta,tilt));
      }
    }
    const target=goal.clone().sub(leg.contact.clone().applyQuaternion(pawTilt));
    // A little scapular glide follows the reach before the elbow opens.
    const toward=target.clone().sub(socket);
    const excess=Math.max(0,toward.length()-(first+second-.014));
    shift(leg.glide,toward.normalize().multiplyScalar(Math.min(working?.116:.067,excess)*(state.upright?1:state.activity)));
    const start=at(upper),line=target.sub(start);
    const d=MathUtils.clamp(line.length(),Math.abs(first-second)+.001,first+second-.001);
    line.normalize();
    const restingAxis=leg.ab.clone().add(leg.bc).normalize();
    const pole=leg.ab.clone().addScaledVector(restingAxis,-leg.ab.dot(restingAxis)).normalize();
    pole.x+=leg.sign*.22*state.activity;
    // Carry the elbow's bend plane through the entire reach. Projecting a
    // fixed pole onto a raised wrist can invert the elbow on key release.
    pole.applyQuaternion(quat().setFromUnitVectors(restingAxis,line));
    pole.addScaledVector(line,-pole.dot(line)).normalize();
    const along=(first*first-second*second+d*d)/(2*d);
    const arm=line.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,first*first-along*along)));
    aim(upper,leg.ab,arm,leg.upperQ);aim(lower,leg.bc,line.multiplyScalar(d).sub(arm),leg.lowerQ);
    orient(paw,pawTilt.multiply(leg.pawQ));
  }
  function leanFromSeat(state){
    // The pelvis and rear feet share a constant world-space station. Spread
    // the bend across the back; rotate the neck back a little to steady the gaze.
    const pitch=state.upright?.15*state.activity+.32*state.leanForward:.19+.055*state.activity+.19*state.leanForward;
    const bank=-.34*state.leanSide-.038*state.sway;
    const turn=.36*state.leanSide;
    if(state.mouse)shift(spine[0].bone,vec(-.042*state.mouse.reach,0,0));
    for(const {bone,share} of spine){
      const delta=quat().setFromAxisAngle(up,turn*share)
        .multiply(quat().setFromAxisAngle(front,bank*share))
        .multiply(quat().setFromAxisAngle(sideAxis,pitch*share));
      orient(bone,delta.multiply(rotation(bone)));
    }
    const neckPitch=state.upright?-.25*pitch:.15-.30*(pitch-.19);
    const counter=quat().setFromAxisAngle(front,-bank*.27)
      .multiply(quat().setFromAxisAngle(sideAxis,neckPitch));
    orient(neck,counter.multiply(rotation(neck)));
  }
  function tailPose(stroke,upright){
    const weight=stroke?.weight??0;
    usedTail=weight>.00001;
    if(!usedTail)return;
    const original=chain.map(at);original.push(chain.at(-1).localToWorld(lastLocal.clone()));
    const frames=chain.map(rotation);
    chain.forEach((b,i)=>tailSaved[i].copy(b.quaternion));
    const anchor=original[0],target=stroke.point.clone();
    // A rounded cap of fur extends beyond the caudal tip.
    target.y+=.022-stroke.depth*.009;
    const lengths=chain.map((b,i)=>original[i].distanceTo(original[i+1]));
    const total=lengths.reduce((a,b)=>a+b,0);
    const delta=target.clone().sub(anchor).clampLength(0,total-.001);
    target.copy(anchor).add(delta);
    // The upright seat is farther from the keys. Use the available length
    // to bow around the hip without using up the last segment before contact.
    const bow=upright?Math.min(1,.46*Math.sqrt(total*total-delta.lengthSq())/Math.hypot(.22,.16)):1;
    let arc=0;
    const points=[anchor.clone()];
    for(const length of lengths){
      arc+=length;
      const u=arc/total,wave=bow*Math.sin(Math.PI*u);
      const p=anchor.clone().lerp(target,u);p.x+=.22*wave;p.y+=.16*wave;
      points.push(p);
    }
    // Guide the tail around the flank, then enforce each original segment
    // length. Seed the full curve every sample so repeated holds stay stable.
    for(let pass=0;pass<18;pass++){
      points.at(-1).copy(target);
      for(let i=chain.length-1;i>=0;i--)points[i].sub(points[i+1]).setLength(lengths[i]).add(points[i+1]);
      points[0].copy(anchor);
      for(let i=0;i<chain.length;i++)points[i+1].sub(points[i]).setLength(lengths[i]).add(points[i]);
    }
    for(let i=0;i<chain.length;i++){
      const oldDir=original[i+1].clone().sub(original[i]).normalize();
      const newDir=points[i+1].clone().sub(points[i]).normalize();
      const delta=quat().setFromUnitVectors(oldDir,newDir);
      const follow=weight-.30*(i/chain.length)*weight*(1-weight);
      orient(chain[i],frames[i].clone().slerp(delta.multiply(frames[i]),follow));
    }
  }
  // Blend from the last displayed pose if a mouse reach gives way to a keystroke.
  const blend=[...new Set(bones)].map(b=>({b,lastP:vec(),lastQ:quat(),fromP:vec(),fromQ:quat()}));
  let lastSource=null,elapsed=.22;
  return {resetBlend(){lastSource=null;elapsed=.22;},apply(state,dt,source){
    if(lastSource!==null && source!==lastSource){
      elapsed=0;
      for(const row of blend){row.fromP.copy(row.lastP);row.fromQ.copy(row.lastQ);}
    }
    lastSource=source;

    for(const {b,p,q} of saved){p.copy(b.position);q.copy(b.quaternion);}
    shift(pelvis,vec(state.center,0,state.forward));
    if(state.centered)leanFromSeat(state);
    else{
      shift(chest,vec(state.reachX,0,state.reachZ));
      const lean=quat().setFromAxisAngle(sideAxis,.17*state.activity);
      lean.premultiply(quat().setFromAxisAngle(front,-.085*state.sway));
      lean.premultiply(quat().setFromAxisAngle(up,.055*state.sway));
      orient(chest,lean.multiply(rotation(chest)));
    }
    // Both paws at one end of the keyboard share a small lateral reach.
    // The pelvis and both hind paws stay planted at the seated station.
    const hands=state.lanes.filter(s=>s.actor!=='tail');
    if(hands.length===2){
      const [a,b]=hands.map(s=>s.point.x-state.center);
      if(a*b>0){
        const reach=MathUtils.smoothstep(Math.min(Math.abs(a),Math.abs(b)),.12,.315);
        shift(spine[0].bone,vec(Math.sign(a)*.056*reach*hands[0].weight*hands[1].weight,0,0));
      }
    }
    for(const leg of legs)pawPose(leg,state,state.lanes.find(s=>s.actor===leg.side));
    elapsed=Math.min(.22,elapsed+dt);
    const weight=MathUtils.smootherstep(elapsed,0,.22);
    for(const row of blend){
      if(weight<1){
        row.b.position.lerp(row.fromP,1-weight);
        row.b.quaternion.slerp(row.fromQ,1-weight);
      }
      row.lastP.copy(row.b.position);row.lastQ.copy(row.b.quaternion);
    }
    tailPose(state.lanes.find(s=>s.actor==='tail'),state.upright);
  },releaseForPickup(extension){
    // The pickup rig places its whole root at the desk station. Remove the same
    // translation from the pelvis and let the working limbs ease out of their reach.
    const weight=MathUtils.smoothstep(extension,0,.82);
    for(const {b,p,q} of saved){
      b.position.lerp(p,b===pelvis?1:weight);
      b.quaternion.slerp(q,weight);
    }
  },contacts(){
    return Object.fromEntries(legs.map(l=>[l.side,l.contact.clone().applyQuaternion(l.pawQ.clone().invert()).applyQuaternion(rotation(l.paw)).add(at(l.paw)).toArray()]));
  },tailTip(){return chain.at(-1).localToWorld(lastLocal.clone()).toArray();},
  supports(){
    return [pelvis,get('HindPawL'),get('HindPawR')].map(b=>at(b).toArray());
  },
  restore(){
    if(usedTail)chain.forEach((b,i)=>b.quaternion.copy(tailSaved[i]));
    for(const {b,p,q} of saved){b.position.copy(p);b.quaternion.copy(q);}
  }};
}
