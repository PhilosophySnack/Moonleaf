import * as THREE from 'three';
import {loafSleeve} from './loaf-sleeve.js';
import {fairLoadedSurface} from './loaf-surface.js';

const smooth=THREE.MathUtils.smoothstep;
const radii=new THREE.Vector3(.082,.071,.114);
const exponent=2.15;

// Use the seated coat as the material rest state. Support the elbow on the
// forearm, then transport the loaded palm correction with its own joints.
export function bindElbowCoat(coat,geometry,arms){
  const original=coat.material,paint=original.clone();
  const sample=coat.getVertexPosition;
  const src=coat.geometry.attributes,coordinates=new Float32Array(4*src.position.count);
  const sleeve=arms.map(loafSleeve),material=new Float32Array(4*src.position.count);
  const sleeveWeight=new Float32Array(src.position.count);
  const segment=new Float32Array(src.position.count);
  const fairGate=new Float32Array(src.position.count),relax=new Float32Array(3*src.position.count);
  const normals=new Float32Array(4*src.position.count);
  const direction=new THREE.Vector3(),point=new THREE.Vector3(),offset=new THREE.Vector3();
  const orient=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.39,-.13,-.18,'ZYX'));
  const slotInfo=new Map();
  arms.forEach((arm,i)=>[arm.upper,arm.lower,arm.paw].forEach((r,part)=>{
    slotInfo.set(coat.skeleton.bones.indexOf(r.b),{i,part});
  }));
  for(let i=0;i<src.position.count;i++){
    let left=0,right=0,paw=0;
    for(let j=0;j<4;j++){
      const slot=slotInfo.get(src.skinIndex.getComponent(i,j));
      if(!slot)continue;
      const w=src.skinWeight.getComponent(i,j);
      if(slot.i===0)left+=w;else right+=w;
      if(slot.part===2)paw+=w;
    }
    if(left+right<=.01)continue;
    sample.call(coat,i,point);
    const arm=arms[left>=right?0:1],side=arm.side;
    const y=point.y,gate=smooth(left+right,.01,.40)*(1-smooth(y,.225,.385))*(1-smooth(paw,.16,.94));
    fairGate[i]=smooth(left+right,.01,.35)*(1-smooth(y,.33,.46));
    if(!fairGate[i])continue;
    sleeveWeight[i]=smooth(left+right,.10,.70)*(1-smooth(y,.318,.427));
    if(sleeveWeight[i]){
      const station=sleeve[left>=right?0:1].material(point,material,4*i);
      segment[i]=smooth(station,.17,.48)+smooth(station,.48,.68)+smooth(station,.70,.94);
    }
    const [start,end]=y<arm.lower.at.y?[arm.paw.at,arm.lower.at]:[arm.lower.at,arm.upper.at];
    const u=THREE.MathUtils.clamp((y-start.y)/(end.y-start.y),0,1);
    direction.set(side*(point.x-THREE.MathUtils.lerp(start.x,end.x,u))/.071,
      (y-THREE.MathUtils.lerp(arm.lower.at.y,arm.paw.at.y,.40))/.132,
      (point.z-THREE.MathUtils.lerp(start.z,end.z,u))/.070).applyQuaternion(orient);
    const norm=(Math.abs(direction.x)**exponent+Math.abs(direction.y)**exponent+Math.abs(direction.z)**exponent)**(1/exponent);
    direction.multiplyScalar(1/Math.max(norm,.1)).multiply(radii);
    direction.x*=side;
    direction.toArray(coordinates,4*i);
    coordinates[4*i+3]=side*(1+gate);
  }
  geometry.setAttribute('elbowCoat',new THREE.BufferAttribute(coordinates,4));
  geometry.setAttribute('elbowRelax',new THREE.BufferAttribute(relax,3));
  geometry.setAttribute('elbowNormal',new THREE.BufferAttribute(normals,4));
  geometry.setAttribute('loafSegment',new THREE.BufferAttribute(segment,1));
  const frames=arms.map(()=>new THREE.Matrix4()),load=new THREE.Vector2();
  const elbow=new THREE.Vector3(),wrist=new THREE.Vector3(),shoulder=new THREE.Vector3(),shaft=new THREE.Vector3();
  const rotation=new THREE.Quaternion(),position=new THREE.Vector3(),reference=new THREE.Vector3();
  const joints=arms.flatMap(arm=>[arm.lower.b,arm.paw.b,arm.palm,arm.digits]);
  const referenceRot=[],skinRot=joints.map(()=>new THREE.Matrix3());
  const localSpace=new THREE.Quaternion(),spin=new THREE.Quaternion(),m4=new THREE.Matrix4();
  const elbowUniforms={elbowFrames:{value:frames},elbowLoad:{value:load},loafRot:{value:skinRot}};
  paint.onBeforeCompile=(shader,renderer)=>{
    original.onBeforeCompile(shader,renderer);
    Object.assign(shader.uniforms,elbowUniforms);
    shader.vertexShader=`attribute vec4 elbowCoat;
      attribute vec3 elbowRelax;
      attribute vec4 elbowNormal;
      attribute float loafSegment;
      uniform mat3 loafRot[8];
      uniform mat4 elbowFrames[2];
      uniform vec2 elbowLoad;
      varying vec3 coatNormal;
      varying float coatAmount;
      `+shader.vertexShader.replace('#include <skinning_vertex>',`#include <skinning_vertex>
      int side=elbowCoat.w<0.0?1:0;
      mat4 cage=elbowFrames[side];
      float load=elbowLoad[side];
      float shape=max(0.0,abs(elbowCoat.w)-1.0)*load;
      int base=side*4+int(floor(loafSegment));
      float w=fract(loafSegment);
      mat3 skinFrame=(1.0-w)*loafRot[base]+w*loafRot[min(base+1,side*4+3)];
      transformed=mix(transformed,(cage*vec4(elbowCoat.xyz,1.0)).xyz,shape)+skinFrame*elbowRelax*load;
      coatAmount=load*elbowNormal.w;
      coatNormal=normalMatrix*skinFrame*elbowNormal.xyz;`);
    shader.fragmentShader='varying vec3 coatNormal;\nvarying float coatAmount;\n'+shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      if(coatAmount>0.001){
        vec3 face=cross(dFdx(vViewPosition),dFdy(vViewPosition));
        face*=inversesqrt(max(dot(face,face),1e-20));
        vec3 skin=mix(face,normalize(coatNormal),smoothstep(.58,.99,coatAmount));
        normal=normalize(mix(normal,skin,smoothstep(.03,.55,coatAmount)));
      }`);
  };
  paint.customProgramCacheKey=()=>original.customProgramCacheKey()+'-loaf-elbows';
  // Use the same deformed surface for geometry queries as for rendering.
  function posedVertex(index,target){
    sample.call(this,index,target);
    const w=coordinates[4*index+3],i=w<0?1:0;
    if(w){
      target.lerp(point.fromArray(coordinates,4*index).applyMatrix4(frames[i]),(Math.abs(w)-1)*load.getComponent(i));
      const t=segment[index],base=4*i+Math.floor(t);
      offset.fromArray(relax,3*index).applyMatrix3(skinRot[base]);
      point.fromArray(relax,3*index).applyMatrix3(skinRot[Math.min(base+1,4*i+3)]);
      offset.lerp(point,t%1);
      target.addScaledVector(offset,load.getComponent(i));
    }
    return target;
  }
  const rotations=frames.map(()=>new THREE.Matrix3());
  return {fitLoadedSurface(){
    localSpace.copy(coat.getWorldQuaternion(spin)).invert();
    joints.forEach((bone,k)=>{
      const bind=localSpace.clone().multiply(bone.getWorldQuaternion(spin)).invert();
      referenceRot[k]=bind.multiply(new THREE.Quaternion().setFromRotationMatrix(frames[Math.floor(k/4)]));
    });
    const positions=new Float32Array(3*src.position.count),v=new THREE.Vector3();
    for(let i=0;i<src.position.count;i++)coat.getVertexPosition(i,v).toArray(positions,3*i);
    const supported=positions.slice();
    for(const section of sleeve)section.pose();
    for(let i=0;i<src.position.count;i++){
      if(!fairGate[i])continue;
      sample.call(coat,i,point);
      const w=sleeveWeight[i];
      if(w){
        sleeve[coordinates[4*i+3]<0?1:0].point(material,4*i,v);
        point.lerp(coat.worldToLocal(v),w);
      }
      point.toArray(supported,3*i);
    }
    const surface=fairLoadedSurface(geometry,supported,fairGate);
    const inverse=rotations.map(m=>m.clone().transpose());
    for(let i=0;i<src.position.count;i++){
      const j=surface.map[i];if(j<0)continue;
      const inv=inverse[coordinates[4*i+3]<0?1:0];
      v.fromArray(surface.result,3*i).sub(point.fromArray(positions,3*i)).applyMatrix3(inv).toArray(relax,3*i);
      v.fromArray(surface.normals,3*j).normalize().applyMatrix3(inv).toArray(normals,4*i);
      normals[4*i+3]=fairGate[i];
    }
  },apply(t){
    arms.forEach((arm,i)=>{
      coat.worldToLocal(arm.upper.b.getWorldPosition(shoulder));
      coat.worldToLocal(arm.lower.b.getWorldPosition(elbow));
      coat.worldToLocal(arm.paw.b.getWorldPosition(wrist));
      shaft.subVectors(wrist,elbow).normalize();
      const bend=direction.subVectors(elbow,shoulder).angleTo(shaft);
      reference.set(-arm.side*.08,-.34,.937).normalize();
      rotation.setFromUnitVectors(reference,shaft);
      position.set(-arm.side*.009,-.012,.006).applyQuaternion(rotation).add(elbow.lerp(wrist,.56));
      frames[i].makeRotationFromQuaternion(rotation).setPosition(position);
      rotations[i].setFromMatrix4(frames[i]);
      const tuck=THREE.MathUtils.smootherstep(t-(i?1.27:.36),.22,1.44);
      load.setComponent(i,tuck*smooth(bend,.66,1.60));
    });
    localSpace.copy(coat.getWorldQuaternion(spin)).invert();
    for(let k=0;k<referenceRot.length;k++){
      joints[k].getWorldQuaternion(spin).premultiply(localSpace).multiply(referenceRot[k]);
      skinRot[k].setFromMatrix4(m4.makeRotationFromQuaternion(spin));
    }
    coat.material=paint;coat.getVertexPosition=posedVertex;
  },restore(){coat.material=original;coat.getVertexPosition=sample;}};
}
