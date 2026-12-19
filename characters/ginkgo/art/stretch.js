import * as THREE from 'three';
import {stretchCoat} from './stretch-skin.js';
import {bindGroundTail} from './ground-tail.js';

export const stretchDuration=8.4;
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const quat=()=>new THREE.Quaternion();
const east=vec(1,0,0),forward=vec(0,0,1),up=vec(0,1,0);
const rad=THREE.MathUtils.degToRad,step=THREE.MathUtils.smootherstep;
const pulse=(t,a,b,c,d)=>step(t,a,b)*(1-step(t,c,d));
const rotation=(pitch,roll)=>quat().setFromAxisAngle(east,rad(pitch)).multiply(quat().setFromAxisAngle(forward,rad(roll)));

// Angles are world-space offsets from the standing rig. Roll travels from
// hip to shoulder to cheek; decoupling the links keeps the pelvis loaded
// while the forelimb is still supporting the chest.
const trunk=[
  ['Pelvis',15,-13,2,5.00,6.82,84],
  ['Lumbosacral',23,-17,2,5.12,6.92,84],
  ['Lumbar',32,-19,1,5.22,7.02,85],
  ['LumbarCranial',34,-27,0,5.35,7.11,84],
  ['Chest',29,-30,-2,5.53,7.21,83],
  ['RibCage',19,-23,-4,5.65,7.31,82],
  ['Neck',1,-12,-16,5.93,7.52,70],
  ['Head',23,-9,0,6.18,7.86,78],
];

export function bindStretch(root,runCoat){
  root.updateWorldMatrix(true,true);
  const records=new Map();
  const coat=root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName('Ginkgo | torso and four paws'));
  const standingCoat=coat.geometry;
  const shapeCount=coat.morphTargetInfluences.length;
  let softCoat,groundTail;
  const whiskers=[];
  root.traverse(mesh=>{
    if(!mesh.name.startsWith('Ginkgo_Whisker_'))return;
    const original=mesh.geometry,resting=original.clone();
    whiskers.push({mesh,original,resting,inverse:new THREE.Matrix4()});
  });
  function capture(name){
    const bone=root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
    const b={bone,at:bone.getWorldPosition(vec()),world:bone.getWorldQuaternion(quat()),
      pos:bone.position.clone(),local:bone.quaternion.clone()};
    records.set(name,b);return b;
  }
  const spine=trunk.map(([name])=>capture(name));
  const legs=[];
  for(const side of ['L','R']){
    const get=name=>capture(name+'.'+side);
    for(const fore of [true,false]){
      const [a,b,c]=fore?['UpperArm','Forearm','ForePaw'].map(get):['Thigh','Shin','Metatarsus'].map(get);
      const paw=fore?c:get('HindPaw'),sign=side==='L'?1:-1;
      const ab=b.at.clone().sub(a.at),bc=c.at.clone().sub(b.at);
      const axis=c.at.clone().sub(a.at).normalize();
      const pole=ab.clone().addScaledVector(axis,-ab.dot(axis)).normalize();
      legs.push({fore,sign,a,b,c,paw,ab,bc,pole,first:ab.length(),second:bc.length(),foot:paw.at.clone().sub(c.at),
        glide:fore?get('ShoulderGlide'):null,blade:fore?get('Scapula'):null,
        haunch:fore?null:get('Haunch'),stifle:fore?null:get('Stifle')});
    }
  }
  // A banked paw comes to rest on its outer edge. Cache the supporting
  // vertices for sampled roll angles so its IK anchor follows that edge.
  const attrs=standingCoat.attributes,p=vec();
  for(const leg of legs){
    const id=coat.skeleton.bones.indexOf(leg.paw.bone);
    const directions=Array.from({length:15},(_,i)=>vec(Math.sin(rad(i*6)),Math.cos(rad(i*6)),0));
    const minima=directions.map(()=>Infinity),points=directions.map(()=>vec());
    for(let i=0;i<attrs.position.count;i++){
      if(attrs.skinIndex.getX(i)!==id||attrs.skinWeight.getX(i)<.70)continue;
      p.fromBufferAttribute(attrs.position,i).applyMatrix4(coat.matrixWorld).sub(leg.paw.at);
      directions.forEach((d,k)=>{const h=p.dot(d);if(h<minima[k]){minima[k]=h;points[k].copy(p);}});
    }
    leg.sole=points;
  }
  const q=quat(),tmp=vec();
  function orient(b,delta){
    b.bone.quaternion.copy(b.bone.parent.getWorldQuaternion(q).invert()).multiply(delta).multiply(b.world);
  }
  function move(b,offset){
    b.bone.position.copy(b.pos).add(tmp.copy(offset).applyQuaternion(b.bone.parent.getWorldQuaternion(q).invert()));
  }
  function aim(base,rest,dir){
    return quat().setFromUnitVectors(rest.clone().applyQuaternion(base).normalize(),dir.normalize()).multiply(base);
  }
  function placeLeg(leg,t,bow,drive){
    const {fore,sign,a,b,c,paw,first,second}=leg,near=sign===-1;
    const start=fore?(near?5.57:5.79):(near?4.98:5.29);
    const side=step(t,start,start+(fore?1.78:1.58));
    const bank=side*(fore?82:84),frame=rotation(0,bank);
    if(fore){
      const passing=pulse(t,2.84,3.29,3.43,3.83);
      move(leg.glide,vec(0,-.012*bow+.016*passing-(near?.006*side:0),.035*bow+.037*drive-.012*passing));
      orient(leg.blade,rotation(-7*bow-5*drive,bank));
    }
    const anchor=a.bone.getWorldPosition(vec());
    const delay=sign>0?.18:0,reach=fore?step(t,.21+delay,2.08+delay):0;
    const goal=paw.at.clone();
    if(fore){
      goal.z+=.343*reach;
      goal.x+=sign*.015*reach;
    }
    // When weight passes to the flank, the floor-side pair stays down.
    // The upper pair relaxes in front of it, with the two paws staggered.
    const lying=fore?vec(near?.101:.156,near?.074:.170,near?.155:.077):
      vec(near?.115:.168,near?.086:.162,near?-.454:-.586);
    goal.lerp(lying,side);
    const stepLift=fore?(near?pulse(t,.18,.50,.68,1.05):pulse(t,1.08,1.38,1.55,1.98)):0;
    const pawTurn=rotation(6*stepLift,bank*(near?.78:.88));
    const soleHeight=-Math.min(...leg.sole.map(offset=>tmp.copy(offset).applyQuaternion(pawTurn).y));
    goal.y=THREE.MathUtils.lerp(soleHeight,near?soleHeight:lying.y,side)+.028*stepLift;
    const heelFrame=rotation((9*bow+3*drive)*(1-side),bank*.92);
    const end=fore?goal:goal.clone().sub(leg.foot.clone().applyQuaternion(heelFrame));
    const direction=end.clone().sub(anchor);
    const reachLength=THREE.MathUtils.clamp(direction.length(),Math.abs(first-second)+.0001,first+second-.0001);
    direction.normalize();
    const axisPole=leg.pole.clone().applyQuaternion(frame);
    axisPole.addScaledVector(direction,-axisPole.dot(direction)).normalize();
    const along=(first*first-second*second+reachLength*reachLength)/(2*reachLength);
    const upper=direction.clone().multiplyScalar(along).addScaledVector(axisPole,Math.sqrt(Math.max(0,first*first-along*along)));
    const lower=direction.clone().multiplyScalar(reachLength).sub(upper);
    const upperTurn=aim(frame,leg.ab,upper),lowerTurn=aim(frame,leg.bc,lower);
    orient(a,upperTurn);orient(b,lowerTurn);
    if(!fore){
      orient(c,heelFrame);
      const pelvis=spine[0].bone.getWorldQuaternion(quat()).multiply(spine[0].world.clone().invert());
      orient(leg.haunch,pelvis.slerp(upperTurn,.52));orient(leg.stifle,upperTurn.clone().slerp(lowerTurn,.5));
    }
    orient(paw,pawTurn);
  }
  return {apply(t,afterPose,bellyTime=0){
    if(!softCoat){
      softCoat=stretchCoat(coat);
      groundTail=bindGroundTail(coat,runCoat,softCoat);
    }
    coat.geometry=softCoat;groundTail.bind();
    const bow=pulse(t,.42,2.48,2.91,4.61),drive=pulse(t,3.16,4.83,5.22,7.08);
    coat.morphTargetInfluences[shapeCount]=bow;
    coat.morphTargetInfluences[shapeCount+1]=drive;
    const settle=step(t,5.05,7.30);
    const breath=step(t,7.12,7.90)*Math.sin((t-7.12)*2.75);
    move(spine[0],vec(-.137*step(t,5.0,6.93),.024*bow-.163*step(t,3.05,4.91)+.009*step(t,5.35,6.50),
      -.035*step(t,.51,2.11)+.297*step(t,2.70,4.68)));
    trunk.forEach(([,back,press,rest,begin,end,angle],i)=>{
      const pitch=back*bow+press*drive+rest*settle+(i===5?.62*breath:0)-(i>=1&&i<=4?2.6*step(t,5.70,6.56):0);
      let roll=angle*step(t,begin,end);
      if(i===7)roll+=.45*pulse(t,7.37,7.91,7.96,8.38);
      if(i===6)move(spine[i],vec(0,-.033*step(t,6.98,7.95),0));
      const turn=rotation(pitch,roll);
      if(i>=6)turn.premultiply(quat().setFromAxisAngle(up,rad((i===6?12:36)*step(t,6.04,7.77))));
      orient(spine[i],turn);
    });
    for(const leg of legs)placeLeg(leg,t,bow,drive);
    afterPose?.();
    groundTail.pose(t,bellyTime,bow,drive);
    if(t>7.15)for(const {mesh,original,resting,inverse} of whiskers){
      mesh.updateWorldMatrix(true,false);inverse.copy(mesh.matrixWorld).invert();
      const from=original.attributes.position,to=resting.attributes.position;
      for(let i=0;i<from.count;i++){
        p.fromBufferAttribute(from,i).applyMatrix4(mesh.matrixWorld);
        // A soft floor contact lets the whisker tip slide as the cheek lands.
        if(p.y<.018)p.y=.0008+.0015*Math.log1p(Math.exp((p.y-.0008)/.0015));
        p.applyMatrix4(inverse);to.setXYZ(i,p.x,p.y,p.z);
      }
      to.needsUpdate=true;mesh.geometry=resting;
    }
    return {attention:0,blink:.59*bow+.32*drive+step(t,6.47,7.99)};
  },showTailBones(){groundTail?.showBones();},restore(){
    groundTail?.restore();
    coat.geometry=standingCoat;
    coat.morphTargetInfluences.length=shapeCount;
    for(const {mesh,original} of whiskers)mesh.geometry=original;
    for(const {bone,pos,local} of records.values()){bone.position.copy(pos);bone.quaternion.copy(local);}
  }};
}
