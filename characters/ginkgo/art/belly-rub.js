import * as THREE from 'three';
import {stretchDuration} from './stretch.js';

export const bellyRubDuration=8.6;
export const approachAt=.90;
const step=THREE.MathUtils.smootherstep,rad=THREE.MathUtils.degToRad;
const pulse=(t,a,b,c,d)=>step(t,a,b)*(1-step(t,c,d));
const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const q=()=>new THREE.Quaternion();
const forward=v(0,0,1),up=v(0,1,0),right=v(1,0,0);
const spin=(axis,degrees)=>q().setFromAxisAngle(axis,rad(degrees));

export function bellyRubStage(t){
  return t<approachAt?'侧睡':t<1.76?'听见靠近':t<2.52?'睁眼歪头':t<4.55?'翻身露肚皮':t<7.45?'蜷爪撒娇':'仰躺歇一会';
}

// All reference frames below come from the actual last frame of the stretch.
// Roll freely about the spine; keep the head oriented toward the visitor,
// and aim the airborne paw chains independently in the new support frame.
function bindLyingPose(root,standingWrists){
  const bone=name=>root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
  function capture(name){
    const b=bone(name);
    return {b,p:b.getWorldPosition(v()),orientation:b.getWorldQuaternion(q())};
  }
  const trunk=['Pelvis','Lumbosacral','Lumbar','LumbarCranial','Chest','RibCage','Neck','Head'].map(capture);
  const legs=[];
  for(const side of ['L','R'])for(const fore of [true,false]){
    const names=fore?['UpperArm','Forearm','ForePaw']:['Thigh','Shin','Metatarsus','HindPaw'];
    const joints=names.map(n=>capture(n+'.'+side));
    const tip=joints.at(-1);
    const end=tip.b.localToWorld(v().fromArray(tip.b.userData.tip));
    const directions=joints.map((j,i)=>(joints[i+1]?.p??end).clone().sub(j.p).normalize());
    legs.push({fore,sign:side==='L'?1:-1,joints,directions,
      glide:fore?capture('ShoulderGlide.'+side):null,
      wrist:fore?bindWrist(tip.b,standingWrists[side]):null,
      supports:(fore?['Scapula']:['Haunch','Stifle']).map(n=>capture(n+'.'+side))});
  }
  const parentQ=q();
  function orient(joint,delta){
    joint.b.quaternion.copy(joint.b.parent.getWorldQuaternion(parentQ).invert()).multiply(delta).multiply(joint.orientation);
  }
  function shift(joint,offset){
    joint.b.position.add(offset.applyQuaternion(joint.b.parent.getWorldQuaternion(parentQ).invert()));
  }
  // The cheek and ear are eccentric about the head joint. Use samples of
  // the rigid head surface to preserve its floor contact as the face turns.
  const headMesh=bone('Ginkgo_Head'),headPoints=headMesh.geometry.attributes.position;
  const floorSample=v();
  function cheekHeight(){
    headMesh.updateWorldMatrix(true,false);const e=headMesh.matrixWorld.elements;
    let low=Infinity;
    for(let i=0;i<headPoints.count;i+=89){
      floorSample.fromBufferAttribute(headPoints,i);
      low=Math.min(low,e[1]*floorSample.x+e[5]*floorSample.y+e[9]*floorSample.z+e[13]);
    }
    return low;
  }
  const cheekRest=cheekHeight();
  // Probe the skin carrying the body's weight, including the near hip at
  // the start. Head and tail have their own contact and should not suspend
  // the torso as support passes from the flank onto the back.
  const coat=bone('Ginkgo | torso and four paws'),attr=coat.geometry.attributes;
  const support=[];
  for(let i=0;i<attr.position.count;i+=41){
    const name=coat.skeleton.bones[attr.skinIndex.getX(i)].name;
    if(/Pelvis|Chest|RibCage|Lumb|Haunch|Stifle|UpperArm|Thigh/.test(name))support.push(i);
  }
  function backHeight(){
    root.updateMatrixWorld(true);
    let low=Infinity;
    for(const i of support)low=Math.min(low,coat.getVertexPosition(i,floorSample).applyMatrix4(coat.matrixWorld).y);
    return low;
  }
  return t=>{
    const wake=step(t,1.17,2.13),turn=step(t,1.6,2.63);
    const invite=pulse(t,3.99,4.80,5.15,6.15);
    const nuzzle=pulse(t,5.88,6.60,6.92,7.92);
    const breath=Math.sin(t*2.65);
    const pelvisRoll=step(t,2.36,4.62),chestRoll=step(t,2.02,4.18);
    shift(trunk[0],v(-.184*pelvisRoll,0,.014*pelvisRoll));
    for(let i=0;i<6;i++){
      const lead=i/5,roll=THREE.MathUtils.lerp(75*pelvisRoll,81*chestRoll,lead);
      const rock=3.7*invite-5.1*nuzzle;
      const arch=(i/5)*(.50*breath+3.2*invite-2*nuzzle);
      orient(trunk[i],spin(forward,roll+rock).multiply(spin(right,arch)));
    }
    const tilt=pulse(t,1.69,2.37,2.47,3.16);
    const neckTurn=spin(up,6*turn).multiply(spin(right,-12*wake-10*chestRoll))
      .multiply(spin(forward,35*chestRoll-5*tilt-4*nuzzle));
    shift(trunk[6],v(0,.013*chestRoll,.075*chestRoll));
    orient(trunk[6],neckTurn);
    const headTurn=spin(up,11*turn-8*nuzzle).multiply(spin(right,-24*wake-11*chestRoll+7*nuzzle))
      .multiply(spin(forward,-16*tilt+13*chestRoll-12*nuzzle));
    orient(trunk[7],headTurn);
    const footStroke=pulse(t,4.76,5.30,5.46,6.22);
    for(const leg of legs){
      const {fore,sign,joints,directions,supports}=leg;
      const early=sign===1,delay=(early?0:.38)+(fore?0:.25);
      const fold=step(t,2.06+delay,4.36+delay);
      const roll=spin(forward,(fore?80*chestRoll:75*pelvisRoll)+3*invite-4*nuzzle);
      const knead=early?pulse(t,4.38,4.85,4.99,5.57):pulse(t,5.10,5.65,5.80,6.42);
      // Unload the blade along the ribs before the wrist comes up. The
      // cheek rolls over the lower shoulder, leaving it less room to reach.
      if(fore){
        const unload=step(t,2.00+delay,3.86+delay);
        shift(leg.glide,v(early?.015*unload:0,early?.008*unload:0,-(early?.104:.018)*unload));
      }
      // On the back, the elbow falls to the outside of the rib cage. The
      // forearm folds up over the chest, with room between palm and fur.
      // The near paw reaches in a separate beat from the far paw.
      const targets=fore?[
        v(-sign*(early?.29:.69), (early?.22:.91)+.15*knead, early?-1.04:-.64),
        v(early?-.43+.10*knead:.04-.16*knead,1,(early?.08:.83)-.38*knead)
      ]:[
        v(-sign*(early?.74:.79),early?.44:.41,early?.35:.58),
        v(-sign*(early?.19:.37),early?.69:.78+.14*footStroke,early?-.63:-.53+.49*footStroke),
        v(sign*.14,early?.75:.70,early?-.52:.39+.35*footStroke),
        v(sign*.19,-.18,.93)
      ];
      const offsets=targets.map((target,i)=>{
        const j=joints[i];
        const from=directions[i].clone().applyQuaternion(roll);
        const aim=q().setFromUnitVectors(from,target.normalize());
        const delta=q().slerp(aim,fold).multiply(roll);
        orient(j,delta);return delta;
      });
      if(fore){
        // Set the shoulder blade first, then restore the aimed arm frame.
        orient(supports[0],roll);orient(joints[0],offsets[0]);
        // The palm opens a beat after the reach, then curls back as the
        // elbow settles. Both phases stay on the same side of neutral.
        const reach=early?pulse(t,4.47,4.94,5.05,5.65):pulse(t,5.19,5.74,5.89,6.51);
        leg.wrist(fold,THREE.MathUtils.lerp(early?65:61,early?15:13,reach),trunk[5].b);
      }else{
        orient(supports[0],roll.clone().slerp(offsets[0],.5));
        orient(supports[1],offsets[0].clone().slerp(offsets[1],.5));
      }
    }
    const cheekLift=.030*pulse(t,1.20,1.95,2.35,3.28);
    const seatCheek=()=>shift(trunk[6],v(0,cheekRest+cheekLift-cheekHeight(),0));
    seatCheek();
    const load=step(t,2.64,3.36);
    // Skin weights cross the neck/shoulder boundary. Re-seat both contacts
    // after lowering the pelvis so the chin cannot prop up the whole cat.
    for(let pass=0;load>0 && pass<3;pass++){
      const amount=load*Math.max(0,backHeight()-.0045);
      if(amount<.0005)break;
      shift(trunk[0],v(0,-amount,0));
      seatCheek();
    }
  };
}

// Calibrate in the standing bind pose. At rest the tips point forward of
// the shaft. Rotating them toward the shaft first removes that extension,
// and continuing about the same transverse axis curls the pads inward.
// All three vectors and the resulting rotations live in forearm space.
function bindWrist(paw,standing){
  const shaft=paw.position.clone().normalize();
  const tip=v().fromArray(paw.userData.tip).normalize().applyQuaternion(standing);
  const axis=tip.clone().cross(shaft).normalize();
  const palmar=axis.clone().cross(shaft);
  const straight=q().setFromAxisAngle(axis,tip.angleTo(shaft)).multiply(standing);
  const atAngle=angle=>q().setFromAxisAngle(axis,angle).multiply(straight);
  const entryTip=v().fromArray(paw.userData.tip).normalize().applyQuaternion(paw.quaternion);
  const entryAngle=Math.atan2(entryTip.dot(palmar),entryTip.dot(shaft));
  const entryOffset=atAngle(entryAngle).invert().multiply(paw.quaternion);
  const wristPosition=v(),towardChest=v(),bendDirection=v(),shaftWorld=v(),cross=v(),forearmFrame=q();
  return (amount,curl,ribs)=>{
    // Aim the palmar side toward the sternum as the forearm turns over.
    // Roll only around the shaft; the wrist itself retains its bend axis.
    const forearm=paw.parent;
    forearm.getWorldQuaternion(forearmFrame);
    shaftWorld.copy(shaft).applyQuaternion(forearmFrame);
    bendDirection.copy(palmar).applyQuaternion(forearmFrame);
    ribs.getWorldPosition(towardChest).sub(paw.getWorldPosition(wristPosition)).projectOnPlane(shaftWorld);
    if(towardChest.lengthSq()>1e-8){
      towardChest.normalize();
      const sine=cross.crossVectors(bendDirection,towardChest).dot(shaftWorld);
      const turn=Math.atan2(sine,Math.max(.35,bendDirection.dot(towardChest)));
      forearm.rotateOnAxis(shaft,amount*THREE.MathUtils.clamp(turn,-rad(36),rad(36)));
    }
    const angle=THREE.MathUtils.lerp(entryAngle,rad(curl),amount);
    paw.quaternion.copy(atAngle(angle)).multiply(q().slerp(entryOffset,1-amount));
  };
}

export function bindBellyRub(root,stretch){
  const wrists={L:root.getObjectByName('ForePawL').quaternion.clone(),R:root.getObjectByName('ForePawR').quaternion.clone()};
  let pose;
  return {apply(t){
    stretch.apply(stretchDuration,()=>{
      pose??=bindLyingPose(root,wrists);
      pose(t);
    },t);
    const peep=.36*step(t,1.03,1.32)+.64*step(t,1.37,1.83);
    const warm=step(t,2.10,3.35),slowBlink=pulse(t,5.82,6.14,6.24,6.76);
    const blink=1-peep+peep*(.045*warm+.90*slowBlink);
    return {attention:.22*peep,blink,happy:.31*warm,
      curious:.76*pulse(t,1.19,1.70,2.23,3.16)+.19*warm,
      earInterest:.80*pulse(t,.89,1.08,1.16,1.50)+.24*pulse(t,1.55,1.83,2.10,2.58),
      earLook:-.88,eyeX:.39*peep,eyeY:.54*peep-.23*warm};
  },restore:stretch.restore};
}
