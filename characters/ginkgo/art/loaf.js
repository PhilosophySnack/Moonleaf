import * as THREE from 'three';
import {bindLoafDigits} from './loaf-paw.js';
import {bindElbowCoat} from './loaf-elbow.js';
import {bindCarpalSkin} from './loaf-carpus.js';

export const loafLoopStart=6,loafDuration=18;
const rad=THREE.MathUtils.degToRad;
const ease=(t,a,b)=>THREE.MathUtils.smootherstep(t,a,b);
const pulse=(t,a,b,c,d)=>ease(t,a,b)-ease(t,c,d);
const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const lateral=vec(1,0,0),forward=vec(0,0,1);
const signedAngle=(a,b,axis)=>Math.atan2(vec().crossVectors(a,b).dot(axis),a.dot(b));
const maxElbowFlex=rad(112),maxShoulderSwivel=rad(36);
const spinePitch=[26,44,49,32,17,10,2];
const tailYaw=[-33,-20,-6,12,35,58,78,96,112,124],tailElevation=[-18,-18,-14,-12,-9,-6,-1,2,5,7];

// Capture the settled source pose once. Every evaluation starts from that
// pose, so scrubbing the timeline gives the same contacts as playback.
export function bindLoaf(root,coat,{wristLed=false,stabilize=true}={}){
  root.updateWorldMatrix(true,true);
  const bones=new Map();
  function bone(name){
    const b=root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
    const ref={b,pos:b.position.clone(),q:b.quaternion.clone(),world:b.getWorldQuaternion(new THREE.Quaternion()),at:b.getWorldPosition(vec())};
    bones.set(name,ref);return ref;
  }
  const spine=['Lumbosacral','Lumbar','LumbarCranial','Chest','RibCage','Neck','Head'].map(bone);
  const arms=['L','R'].map((s,i)=>{
    const [glide,blade,upper,lower,paw]=['ShoulderGlide','Scapula','UpperArm','Forearm','ForePaw'].map(n=>bone(n+'.'+s));
    const axis=paw.at.clone().sub(upper.at).normalize(),upperDir=lower.at.clone().sub(upper.at),lowerDir=paw.at.clone().sub(lower.at);
    const pole=upperDir.clone().addScaledVector(axis,-upperDir.dot(axis)).normalize();
    const digits=paw.b.localToWorld(vec().fromArray(paw.b.userData.tip)).sub(paw.at);
    // In the loaded pose the metacarpus is extended. This transverse axis
    // first straightens the wrist, then flexes it toward its palmar side.
    const hinge=digits.clone().cross(lowerDir).normalize(),extension=digits.angleTo(lowerDir);
    const slot=coat.skeleton.bones.indexOf(paw.b),attrs=coat.geometry.attributes,patches=new Map();
    for(let j=0;j<attrs.position.count;j++){
      let weight=0;
      for(let k=0;k<4;k++)if(attrs.skinIndex.getComponent(j,k)===slot)weight+=attrs.skinWeight.getComponent(j,k);
      if(weight<.72)continue;
      const p=coat.getVertexPosition(j,vec()).applyMatrix4(coat.matrixWorld).sub(paw.at);
      const key=[p.x,p.y,p.z].map(x=>Math.round(x*80)).join(',');
      if(!patches.has(key))patches.set(key,p);
    }
    const bindFlex=upperDir.angleTo(lowerDir);
    return {glide,blade,upper,lower,paw,side:i?-1:1,upperDir,lowerDir,reachAxis:axis,bindFlex,pole,hinge,extension,pads:[...patches.values()]};
  });
  const tail=Array.from({length:10},(_,i)=>bone('tail_'+String(i+1).padStart(2,'0')));
  const digits=bindLoafDigits(coat,arms,{supportWrist:wristLed});
  const compactSkin=wristLed?(stabilize?bindCarpalSkin(coat,digits.geometry,arms):null):bindElbowCoat(coat,digits.geometry,arms);
  const tuckedSkin=wristLed&&stabilize?bindCarpalSkin(coat,digits.geometry,arms,{roundFront:true}):compactSkin;
  let skin=compactSkin;
  const tailDirs=tail.map((b,i)=>(tail[i+1]?.at.clone()??b.b.localToWorld(vec().fromArray(b.b.userData.tip))).sub(b.at));
  const quat=new THREE.Quaternion(),delta=new THREE.Quaternion(),tmp=vec();
  function worldRotation(ref,rotation){
    ref.b.quaternion.copy(ref.b.parent.getWorldQuaternion(quat).invert()).multiply(rotation).multiply(ref.world);
  }
  function pitch(ref,angle){worldRotation(ref,delta.setFromAxisAngle(lateral,rad(angle)));}
  function placeShoulder(arm,lowering,breath){
    const {glide,blade}=arm;
    const offset=vec(-arm.side*.012*lowering,.027*lowering-.005*breath,.025*lowering).applyQuaternion(glide.b.parent.getWorldQuaternion(quat).invert());
    glide.b.position.copy(glide.pos).add(offset);
    pitch(blade,-24*lowering);
  }
  // Locate the two resting contact patches once in the settled rib-cage
  // pose. A wrist that has landed stays there as the chest comes over it.
  for(let i=0;i<spine.length;i++)pitch(spine[i],spinePitch[i]);
  for(const arm of arms){
    placeShoulder(arm,1,0);
    const shoulder=arm.upper.b.getWorldPosition(vec());
    // Keep the loaded elbow beside the rib cage. The floor contact and the
    // elbow plane are independent controls; pulling the paw in must not
    // pull the elbow into the sternum.
    // Plant the carpus below the same shoulder, with room behind it for
    // the flexed palm. The torso continues over this fixed floor contact.
    const forearmLength=arm.lowerDir.length();
    arm.landing=wristLed?vec(shoulder.x+arm.side*.025*forearmLength,.040,shoulder.z-.34*forearmLength)
      :vec(shoulder.x-arm.side*.014,.063,shoulder.z+.080);
    arm.tuckedLanding=arm.landing.clone();
    if(wristLed){
      // Plant a little forward and beside the sternum. The returning
      // metacarpals can then pass under the breast without piercing it.
      arm.tuckedLanding.z+=.37*forearmLength;
      arm.tuckedLanding.x+=arm.side*.16*forearmLength;
    }
    arm.foldedPole=(wristLed?vec(arm.side*.024,-.095,-.145):vec(arm.side*.089,-.118,-.052)).normalize();
  }
  restore();
  function placeArm(arm,t,lowering,breath,tucked){
    arm.carpalLoad=0;
    if(lowering===0)return;
    const {side,upper,lower,paw,upperDir,lowerDir}=arm;
    const clock=t-(wristLed?(side===1?.26:.70):(side===1?.36:1.27));
    const release=ease(clock,0,.36);
    const fold=wristLed?ease(clock,.36,1.07):ease(clock,.28,1.26);
    const nest=wristLed?ease(clock,.11,1.16):ease(clock,.12,1.31);
    const clearance=wristLed?.019*pulse(clock,.04,.32,.68,1.09):.023*pulse(clock,0,.27,.83,1.33);
    const loadPad=wristLed?ease(clock,.84,1.16):ease(clock,.88,1.46);
    arm.carpalLoad=fold*(.72+.28*loadPad);
    placeShoulder(arm,lowering,breath);
    const shoulder=upper.b.getWorldPosition(vec());
    const a=upperDir.length(),b=lowerDir.length();
    const wrist=paw.at.clone().lerp(tucked?arm.tuckedLanding:arm.landing,nest);
    wrist.y+=clearance;
    // As weight leaves this paw, the elbow opens beside the breast first.
    // The forearm travels across the chest while the wrist is still loose.
    const elbowLead=ease(clock,.02,1.02);
    const pole=arm.pole.clone().lerp(arm.foldedPole,elbowLead);
    const base=lowerDir.clone().normalize(),elbow=vec(),shaft=vec();
    const upperFrame=new THREE.Quaternion(),lowerFrame=new THREE.Quaternion(),turn=new THREE.Quaternion();
    const supportTurn=new THREE.Quaternion();
    const flex=new THREE.Quaternion().setFromAxisAngle(arm.hinge,(arm.extension+rad(127))*fold);
    // Roll on the long axis as the forearm sweeps medially, allowing the
    // pads to turn toward the underside of the chest when the wrist folds.
    const roll=wristLed?-side*rad(12)*ease(clock,.19,.73):-side*rad(12)*ease(clock,.54,1.33);
    const inward=new THREE.Quaternion().setFromAxisAngle(vec(0,1,0),side*rad(26)*ease(clock,.65,1.39));
    const digitAngle=wristLed?rad(14)*ease(clock,.57,1.19)
      :rad(64)*ease(clock,.40,1.29)+rad(8)*ease(clock,1.06,1.70);
    arm.digits.quaternion.setFromAxisAngle(arm.digitAxis,digitAngle);
    const digitTurn=new THREE.Quaternion().setFromAxisAngle(lateral,digitAngle);
    const seatedPalm=ease(clock,.80,1.64),palmAngle=-side*rad(26)*ease(clock,.90,1.71);
    const chestward=new THREE.Quaternion();
    if(!wristLed)chestward.setFromAxisAngle(vec(0,1,0),side*rad(45)*seatedPalm)
      .multiply(delta.setFromAxisAngle(lateral,rad(36)*seatedPalm));
    const tipOffset=arm.toeFromWrist.clone().sub(arm.knuckle).applyQuaternion(digitTurn).add(arm.knuckle);
    // Transport the hinge with the forearm. The paw stays planted until
    // unloaded; its toes then sweep in one palmar arc, below the wrist.
    const minReach=Math.sqrt(a*a+b*b+2*a*b*Math.cos(maxElbowFlex));
    const neutralHeight=shoulder.y;
    for(let pass=0;pass<5;pass++){
      // A small scapular lift clears a swinging paw when the elbow meets
      // its flexion stop. Its path stays continuous as it passes the shoulder.
      const dx=wrist.x-shoulder.x,dz=wrist.z-shoulder.z;
      const clearHeight=wrist.y+Math.sqrt(Math.max(0,minReach*minReach-dx*dx-dz*dz));
      shoulder.y=neutralHeight+THREE.MathUtils.clamp(clearHeight-neutralHeight,0,.055);
      const line=wrist.clone().sub(shoulder),distance=line.length();line.normalize();
      const reach=THREE.MathUtils.clamp(distance,minReach,a+b-.0001);
      const along=(a*a-b*b+reach*reach)/(2*reach);
      const track=new THREE.Quaternion().setFromUnitVectors(arm.reachAxis,line);
      const back=arm.pole.clone().applyQuaternion(track);
      const requested=pole.clone().addScaledVector(line,-pole.dot(line)).normalize();
      // The shoulder steers the entire elbow plane, within a bounded swivel.
      const swivel=maxShoulderSwivel*Math.tanh(signedAngle(back,requested,line)/maxShoulderSwivel);
      track.premultiply(delta.setFromAxisAngle(line,swivel));
      back.copy(arm.pole).applyQuaternion(track);
      elbow.copy(shoulder).addScaledVector(line,along).addScaledVector(back,Math.sqrt(Math.max(0,a*a-along*along)));
      shaft.copy(shoulder).addScaledVector(line,reach).sub(elbow).normalize();
      const humerus=elbow.clone().sub(shoulder).normalize();
      const axis=vec().crossVectors(humerus,shaft).normalize();
      const alignedUpper=upperDir.clone().normalize().applyQuaternion(track);
      upperFrame.copy(track).premultiply(delta.setFromAxisAngle(axis,signedAngle(alignedUpper,humerus,axis)));
      const bend=humerus.angleTo(shaft)-arm.bindFlex;
      lowerFrame.copy(upperFrame).premultiply(delta.setFromAxisAngle(axis,bend));
      // Keep axial roll distal to the elbow. The upper arm and ulna always
      // share one flexion axis, including while the paw leaves the floor.
      const pitch=Math.atan2(base.y*shaft.z-base.z*shaft.y,base.y*shaft.y+base.z*shaft.z);
      const distal=delta.setFromAxisAngle(shaft,roll).multiply(lowerFrame).clone();
      const carry=new THREE.Quaternion().setFromAxisAngle(lateral,pitch).slerp(distal,ease(clock,.63,1.28));
      if(wristLed){
        // The wrist first travels with the released forearm. Once loaded,
        // its flexion plane is oriented to the floor and the near rib cage.
        // A yaw conjugation aims the hinge without fanning a planted toe out.
        const aim=side*rad(6.2)*ease(clock,.24,1.07);
        const heading=new THREE.Quaternion().setFromAxisAngle(vec(0,1,0),aim);
        const bendAxis=lateral.clone().applyQuaternion(heading);
        const carryWeight=release*(1-fold);
        turn.identity().slerp(distal,carryWeight);
        const wristFlex=rad(145)*fold;
        turn.premultiply(delta.setFromAxisAngle(bendAxis,wristFlex));
        // Follow the same signed arc at partial flexion. Interpolating
        // between endpoint quaternions can reverse at a deep wrist fold.
        const share=.58;
        supportTurn.identity().slerp(lowerFrame,1-share).slerp(distal,carryWeight);
        supportTurn.premultiply(delta.setFromAxisAngle(bendAxis,wristFlex*share));
      }else{
        turn.identity().slerp(carry.multiply(flex),release);
        turn.premultiply(inward);
      }
      let bottom=Infinity;
      for(const pad of arm.pads){
        const bent=tmp.copy(pad).sub(arm.knuckle).applyQuaternion(digitTurn).add(arm.knuckle);
        bent.lerp(pad,1-THREE.MathUtils.smoothstep(pad.z,.029,.079));
        bottom=Math.min(bottom,bent.applyQuaternion(turn).y);
      }
      const gap=clearance-bottom-wrist.y;
      // Contact moves from the toes to the padded dorsal wrist as it folds.
      const finalTurn=chestward.clone().multiply(turn);
      // The palm's final medial turn is around world up, so it preserves
      // tip height. Include the actual curled digit in the ground solve.
      const toeY=shoulder.y+line.y*reach+tmp.copy(tipOffset).applyQuaternion(finalTurn).y;
      const actualWristY=shoulder.y+line.y*reach;
      const rollingClearance=arm.landing.y*fold+.012*pulse(clock,.42,.72,.82,1.16);
      const correction=Math.max(THREE.MathUtils.lerp(gap<0?gap*loadPad:gap,arm.landing.y-wrist.y,loadPad),
        .002-toeY,wristLed?rollingClearance-actualWristY:-Infinity);
      if(Math.abs(correction)<.0003||pass===4)break;
      wrist.y+=correction;
    }
    arm.glide.b.position.add(vec(0,shoulder.y-neutralHeight,0).applyQuaternion(arm.glide.b.parent.getWorldQuaternion(quat).invert()));
    worldRotation(upper,upperFrame);
    worldRotation(lower,lowerFrame);
    // Once the forearm carries the chest, tuck the palm up around the
    // settled wrist. The elbow keeps its contact while the toes clear the floor.
    turn.premultiply(chestward);
    worldRotation(paw,turn);
    if(wristLed)arm.dorsal.quaternion.copy(lower.b.getWorldQuaternion(quat).invert())
      .multiply(supportTurn).multiply(paw.world);
    if(wristLed)arm.palm.quaternion.setFromAxisAngle(arm.digitAxis,rad(9)*ease(clock,.42,1.35));
    else{
      const palmAxis=vec(0,1,0).applyQuaternion(paw.b.getWorldQuaternion(quat).invert());
      arm.palm.quaternion.setFromAxisAngle(palmAxis,palmAngle);
    }
  }
  function restore(){
    skin?.restore();
    digits.restore();
    for(const r of bones.values()){r.b.position.copy(r.pos);r.b.quaternion.copy(r.q);}
  }
  const controller={restore,studyMaterial(material,tucked){
    const surface=tucked?tuckedSkin:compactSkin;
    return wristLed&&surface?surface.wrap(material):material;
  },apply(t,tucked=true){
    skin=tucked?tuckedSkin:compactSkin;
    const down=wristLed?.84*ease(t,.12,1.88)+.16*ease(t,1.24,2.65):ease(t,.15,3.0);
    const rest=ease(t,2.55,5.95);
    const settle=wristLed?.70*ease(t,.68,1.91)+.30*ease(t,1.65,2.67):0;
    const cycle=Math.max(0,t-loafLoopStart)%(loafDuration-loafLoopStart),phase=cycle*Math.PI/2;
    const breath=rest*(.5-.5*Math.cos(phase));
    const firstNod=pulse(t,2.92,3.92,4.03,4.61);
    const sleepyNod=rest*(.5-.5*Math.cos(cycle*Math.PI/6))**3;
    const peek=pulse(cycle,7.20,7.75,7.94,8.85);
    const shift=pulse(t,.22,.64,1.12,1.72)-pulse(t,1.16,1.63,2.17,2.78);
    spine.forEach((ref,i)=>{
      let angle=spinePitch[i]*down;
      if(i===5)angle+=4*firstNod+6*rest+2*sleepyNod;
      if(i===6)angle+=9*firstNod+8*rest+4.5*sleepyNod+.6*breath-1.7*peek;
      const lean=i>=2&&i<=4?1.8*shift:0;
      const rot=new THREE.Quaternion().setFromAxisAngle(forward,rad(lean))
        .multiply(new THREE.Quaternion().setFromAxisAngle(lateral,rad(angle)));
      worldRotation(ref,rot);
      if(i===3&&wristLed){
        const sink=vec(0,-.050*settle,.008*settle).applyQuaternion(ref.b.parent.getWorldQuaternion(quat).invert());
        ref.b.position.copy(ref.pos).add(sink);
      }
      if(i===4){
        // A resting breast carries weight on the folded forelimbs.
        const rise=vec(0,(wristLed?.0025:.005)*breath,0).applyQuaternion(ref.b.parent.getWorldQuaternion(quat).invert());
        ref.b.position.copy(ref.pos).add(rise);
      }
    });
    for(const arm of arms)placeArm(arm,t,down,breath,tucked);
    digits.apply();
    skin?.apply(t);
    tail.forEach((ref,i)=>{
      const u=ease(t,.65+i*.055,2.97+i*.09);
      const y=rad(tailYaw[i]),e=rad(tailElevation[i]),to=vec(Math.cos(e)*Math.cos(y),Math.sin(e),Math.cos(e)*Math.sin(y));
      delta.setFromUnitVectors(tmp.copy(tailDirs[i]).normalize(),to);
      worldRotation(ref,new THREE.Quaternion().slerp(delta,u));
    });
    const blink=Math.min(1,.38*pulse(t,.15,.48,.52,.83)+.87*firstNod+ease(t,4.14,5.95))-.22*peek;
    return {blink,attention:1-ease(t,.20,3.1),eyeY:-.24*pulse(t,.20,.76,2.40,3.25)};
  }};
  if(compactSkin)for(const tucked of (tuckedSkin===compactSkin?[false]:[false,true])){
    controller.apply(loafLoopStart,tucked);
    root.updateWorldMatrix(true,true);
    skin.fitLoadedSurface();
    restore();
  }
  return controller;
}
