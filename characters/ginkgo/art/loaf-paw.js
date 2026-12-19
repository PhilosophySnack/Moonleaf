import * as THREE from 'three';

// Insert a short palm control between the carpus and the digit base. At
// rest all three groups reproduce the original paw transform exactly.
export function bindLoafDigits(coat,arms,{supportWrist=false}={}){
  const geometry=coat.geometry,original=coat.skeleton;
  const {skinIndex,skinWeight}=geometry.attributes;
  const indices=skinIndex.clone(),weights=skinWeight.clone();
  const bones=original.bones.slice(),inverses=original.boneInverses.slice();
  const splits=new Map();
  const point=new THREE.Vector3();
  function jointAt(name,parent,worldPoint,parentSlot){
    const joint=new THREE.Bone();
    joint.name=name;joint.position.copy(parent.worldToLocal(worldPoint.clone()));
    parent.add(joint);joint.updateMatrix();
    bones.push(joint);
    inverses.push(joint.matrix.clone().invert().multiply(inverses[parentSlot]));
    return joint;
  }
  for(const arm of arms){
    const parent=arm.paw.b,slot=bones.indexOf(parent),side=arm.side>0?'L':'R';
    arm.knuckle=new THREE.Vector3(0,-.039,.045);
    const wrist=arm.paw.at,knuckle=wrist.clone().add(arm.knuckle);
    const palmSlot=bones.length;
    arm.palm=jointAt('LoafPalm'+side,parent,wrist.clone().lerp(knuckle,.46),slot);
    const digitSlot=bones.length;
    const digits=jointAt('LoafDigits'+side,arm.palm,knuckle,palmSlot);
    arm.toeFromWrist=new THREE.Vector3(0,-.047,.100);
    digits.userData.tip=digits.worldToLocal(wrist.clone().add(arm.toeFromWrist)).toArray();
    digits.userData.padNormal=new THREE.Vector3(0,-1,0).applyQuaternion(arm.paw.world.clone().invert()).toArray();
    arm.digitAxis=new THREE.Vector3(1,0,0).applyQuaternion(arm.paw.world.clone().invert());
    arm.digits=digits;
    let dorsalSlot;
    if(supportWrist){
      // Match the original wrist exactly at entry, including the seated
      // rotation. Only its own proximal skin receives partial flexion.
      const dorsal=new THREE.Bone();
      dorsal.name='LoafCarpus'+side;
      dorsal.position.copy(parent.position);dorsal.quaternion.copy(parent.quaternion);dorsal.scale.copy(parent.scale);
      parent.parent.add(dorsal);dorsal.updateMatrix();
      dorsalSlot=bones.length;bones.push(dorsal);inverses.push(inverses[slot].clone());
      arm.dorsal=dorsal;
    }
    splits.set(slot,{wrist,palmSlot,digitSlot,dorsalSlot});
  }
  for(let i=0;i<skinIndex.count;i++){
    const channels=[],extras=[];
    for(let k=0;k<4;k++){
      const slot=skinIndex.getComponent(i,k),source=skinWeight.getComponent(i,k);
      if(!source)continue;
      const split=splits.get(slot);
      if(!split){channels.push({slot,weight:source});continue;}
      const z=coat.getVertexPosition(i,point).applyMatrix4(coat.matrixWorld).z-split.wrist.z;
      const palm=THREE.MathUtils.smoothstep(z,-.018,.046),toe=THREE.MathUtils.smoothstep(z,.029,.079);
      const parts=[[slot,1-palm],[split.palmSlot,palm*(1-toe)],[split.digitSlot,palm*toe]];
      if(split.dorsalSlot!==undefined){
        const proximal=1-THREE.MathUtils.smoothstep(point.distanceTo(split.wrist),.028,.105);
        const share=parts[0][1]*proximal;
        parts[0][1]-=share;parts.push([split.dorsalSlot,share]);
      }
      parts.sort((a,b)=>b[1]-a[1]);
      const main={slot:parts[0][0],weight:source};channels.push(main);
      for(const [child,portion] of parts.slice(1))if(portion>0)extras.push({slot:child,weight:source*portion,main});
    }
    // Keep each original group's total weight even on four-influence seams.
    for(const extra of extras.sort((a,b)=>b.weight-a.weight)){
      if(channels.length===4)break;
      extra.main.weight-=extra.weight;channels.push(extra);
    }
    for(let k=0;k<4;k++){
      indices.setComponent(i,k,channels[k]?.slot??0);weights.setComponent(i,k,channels[k]?.weight??0);
    }
  }
  const posed=new THREE.BufferGeometry();
  posed.setIndex(geometry.index);
  for(const [name,attribute] of Object.entries(geometry.attributes))posed.setAttribute(name,attribute);
  posed.setAttribute('skinIndex',indices);posed.setAttribute('skinWeight',weights);
  posed.morphAttributes=geometry.morphAttributes;posed.morphTargetsRelative=geometry.morphTargetsRelative;
  for(const group of geometry.groups)posed.addGroup(group.start,group.count,group.materialIndex);
  const skeleton=new THREE.Skeleton(bones,inverses);
  return {
    geometry:posed,
    apply(){coat.geometry=posed;coat.skeleton=skeleton;},
    restore(){
      coat.geometry=geometry;coat.skeleton=original;
      for(const arm of arms){
        arm.palm.quaternion.identity();arm.digits.quaternion.identity();
        if(arm.dorsal)arm.dorsal.quaternion.copy(arm.paw.q);
      }
    }
  };
}
