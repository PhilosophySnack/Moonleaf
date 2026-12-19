import * as THREE from 'three';
import {fairLoadedSurface} from './loaf-surface.js';

// A pose-space relaxation of the actual skinned wrist. Its target comes
// solely from the mesh in flexion, so it follows the wrist when curled.
export function bindCarpalSkin(coat,geometry,arms,{roundFront=false}={}){
  const originalSample=coat.getVertexPosition;
  const originalGeometry=coat.geometry;
  const count=geometry.attributes.position.count;
  const gate=new Float32Array(count),hand=new Int8Array(count);
  const point=new THREE.Vector3(),other=new THREE.Vector3();
  const radial=new Float32Array(count*3),roundness=new Float32Array(count);
  const palmFlex=new Float32Array(count);
  const widths=arms.map(()=>[]);
  const delta=new Float32Array(count*3),normal=new Float32Array(count*4);
  const driver=arms.map(a=>a.dorsal);
  const referenceInverse=[],turn=arms.map(()=>new THREE.Matrix3());
  const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),pose=new THREE.Vector2();
  const inverseCoat=new THREE.Quaternion();
  const {skinIndex,skinWeight}=originalGeometry.attributes;
  const slots=arms.map(a=>[a.lower.b,a.paw.b].map(b=>coat.skeleton.bones.indexOf(b)));
  for(let i=0;i<count;i++){
    let side=-1,weight=0;
    for(let k=0;k<4;k++){
      const joint=skinIndex.getComponent(i,k);
      const s=slots.findIndex(pair=>pair.includes(joint));
      if(s!==-1){side=s;weight+=skinWeight.getComponent(i,k);}
    }
    if(side===-1)continue;
    coat.localToWorld(originalSample.call(coat,i,point));
    const arm=arms[side],distance=point.distanceTo(arm.paw.at);
    const support=(1-THREE.MathUtils.smoothstep(distance,.095,.190))*THREE.MathUtils.smoothstep(weight,.10,.85);
    if(support){
      gate[i]=support;hand[i]=side;normal[i*4+3]=(side?-1:1)*support;
      // Keep the dorsal skin wrapped over the carpus. Record its direction
      // on the seated mesh; folded vertices alone have already lost it.
      const offset=point.clone().sub(arm.paw.at);
      palmFlex[i]=THREE.MathUtils.smoothstep(offset.z,.004,.066);
      roundness[i]=(1-THREE.MathUtils.smoothstep(distance,.066,.158))*support;
      if(roundness[i]>.65&&Math.abs(offset.x)>.83*distance)widths[side].push(Math.abs(offset.x));
      offset.normalize().applyQuaternion(arm.paw.world.clone().invert()).toArray(radial,3*i);
    }
  }
  const offsets=new THREE.BufferAttribute(delta,3),normals=new THREE.BufferAttribute(normal,4);
  // Inject after skinning, in the same mesh-local space as getVertexPosition.
  function wrap(material){
    const m=material.clone();
    m.onBeforeCompile=(shader,renderer)=>{
      material.onBeforeCompile(shader,renderer);
      Object.assign(shader.uniforms,{carpalLoad:{value:pose},carpalTurn:{value:turn}});
      shader.vertexShader='attribute vec3 carpalDelta; attribute vec4 carpalNormal; uniform vec2 carpalLoad; uniform mat3 carpalTurn[2];\n'+shader.vertexShader
        .replace('#include <skinnormal_vertex>',`#include <skinnormal_vertex>
          int handIndex=carpalNormal.w<0.0?1:0;
          float tuck=carpalLoad[handIndex];
          objectNormal=mix(objectNormal, carpalTurn[handIndex]*carpalNormal.xyz,tuck*abs(carpalNormal.w));`)
        .replace('#include <skinning_vertex>',`#include <skinning_vertex>
          transformed+=tuck*(carpalTurn[handIndex]*carpalDelta);`);
    };
    m.customProgramCacheKey=()=>material.customProgramCacheKey()+'-carpus';
    return m;
  }
  const original=coat.material,paint=wrap(original);
  function sample(i,out){
    originalSample.call(this,i,out);
    if(gate[i])out.addScaledVector(other.fromArray(delta,3*i).applyMatrix3(turn[hand[i]]),pose.getComponent(hand[i]));
    return out;
  }
  function localRotation(b){
    return b.getWorldQuaternion(q).premultiply(inverseCoat);
  }
  return {
    wrap,
    fitLoadedSurface(){
      inverseCoat.copy(coat.getWorldQuaternion(q)).invert();
      for(const joint of driver)referenceInverse.push(localRotation(joint).clone().invert());
      const loaded=new Float32Array(count*3);
      for(let i=0;i<count;i++)originalSample.call(coat,i,point).toArray(loaded,3*i);
      const supported=loaded.slice();
      const wrists=arms.map(a=>a.paw.b.getWorldPosition(new THREE.Vector3()));
      const frames=driver.map(b=>b.getWorldQuaternion(new THREE.Quaternion()));
      const palmFrames=arms.map(arm=>arm.palm.getWorldQuaternion(new THREE.Quaternion()));
      const skinFrame=new THREE.Quaternion();
      // Radius is measured on the source wrist transverse to the forearm.
      const radius=widths.map(lengths=>{
        lengths.sort((a,b)=>a-b);
        return THREE.MathUtils.clamp(lengths[Math.floor(.70*lengths.length)]??.059,.050,.071);
      });
      const segments=arms.map((arm,s)=>{
        const elbow=arm.lower.b.getWorldPosition(new THREE.Vector3());
        const toe=arm.digits.localToWorld(new THREE.Vector3().fromArray(arm.digits.userData.tip));
        const knuckle=arm.digits.getWorldPosition(new THREE.Vector3());
        const points=[elbow,wrists[s],knuckle,toe],r=radius[s],radii=[1.12*r,1.04*r,.84*r,.51*r];
        return points.slice(1).map((end,j)=>{
          const origin=points[j],axis=end.clone().sub(origin),length=axis.length();
          return {origin,axis:axis.normalize(),length,r:radii[j],dr:(radii[j+1]-radii[j])/length};
        });
      });
      const ray=new THREE.Vector3(),test=new THREE.Vector3(),offset=new THREE.Vector3();
      function inside(p,sections){
        let distance=Infinity;
        for(const {origin,axis,length,r,dr} of sections){
          offset.subVectors(p,origin);
          const along=THREE.MathUtils.clamp(offset.dot(axis),0,length);
          const d=offset.addScaledVector(axis,-along).length()-(r+along*dr);
          const h=Math.max(.022-Math.abs(distance-d),0);
          distance=Math.min(distance,d)-h*h/.088;
        }
        return distance<=0;
      }
      for(let i=0;i<count;i++)if(roundness[i]){
        const side=hand[i],origin=wrists[side];
        // The back of the wrist supports the bend. Beyond its crease the
        // surface travels with the returning palm, including on the underside.
        skinFrame.copy(frames[side]).slerp(palmFrames[side],palmFlex[i]);
        ray.fromArray(radial,3*i).applyQuaternion(skinFrame);
        let lo=0,hi=.24;
        for(let pass=0;pass<12;pass++){
          const mid=(lo+hi)*.5;
          if(inside(test.copy(origin).addScaledVector(ray,mid),segments[side]))lo=mid;
          else hi=mid;
        }
        other.copy(origin).addScaledVector(ray,(lo+hi)*.5);
        coat.worldToLocal(other);
        point.fromArray(loaded,3*i).lerp(other,roundness[i]).toArray(supported,3*i);
      }
      let fair=fairLoadedSurface(geometry,supported,gate),envelopeNormals;
      if(roundFront){
        // Build the loaded dorsal envelope around the planted carpus. The
        // returning palm remains inside it and keeps its own skin weights.
        const front=fair.result.slice(),{skinIndex:index,skinWeight:weights}=geometry.attributes;
        const limb=coat.skeleton.bones.map(b=>/^(UpperArm|Scapula|Forearm|ForePaw|LoafCarpus)/.test(b.name));
        const smooth=THREE.MathUtils.smootherstep;
        const toLocalNormal=new THREE.Matrix3().setFromMatrix4(coat.matrixWorld).transpose();
        envelopeNormals=new Float32Array(count*4);
        for(let i=0;i<count;i++){
          let weight=0;
          for(let k=0;k<4;k++)if(limb[index.getComponent(i,k)])weight+=weights.getComponent(i,k);
          if(weight<=.05)continue;
          coat.localToWorld(point.fromArray(front,3*i));
          const side=point.x>0?0:1,wrist=wrists[side],r=radius[side];
          const dx=(point.x-wrist.x-arms[side].side*.12*r)/(1.77*r);
          const dy=(point.y-wrist.y-.82*r)/(1.85*r);
          const disk=1-dx*dx-dy*dy;
          if(disk<=0)continue;
          const depth=point.z-wrist.z;
          const blend=smooth(disk,0,.38)*smooth(weight,.05,.82)*smooth(depth,-2.45*r,-.64*r);
          const span=Math.sqrt(disk),envelope=r*(-.30+2.25*span);
          const gap=envelope-depth;
          const contact=blend*smooth(gap,-.035,.018);
          if(!contact)continue;
          const advance=Math.max(0,gap)*blend*.94;
          // Spread the loaded inside edge over the returning palm as it
          // takes weight, while keeping the floor contact at the same height.
          point.x-=arms[side].side*.37*r*blend*smooth(gap,0,.022)*smooth(-arms[side].side*dx,.12,.52);
          point.z+=advance;
          coat.worldToLocal(point).toArray(front,3*i);
          hand[i]=side;
          gate[i]=Math.max(gate[i],contact);
          normal[i*4+3]=(side?-1:1)*gate[i];
          other.set(dx/1.77,dy/1.85,span/2.25).applyMatrix3(toLocalNormal).normalize().toArray(envelopeNormals,4*i);
          envelopeNormals[4*i+3]=contact;
        }
        fair=fairLoadedSurface(geometry,front,gate,3);
      }
      for(let i=0;i<count;i++)if(gate[i]){
        point.fromArray(fair.result,3*i).sub(other.fromArray(loaded,3*i)).toArray(delta,3*i);
        point.fromArray(fair.normals,3*fair.map[i]).normalize();
        if(envelopeNormals&&envelopeNormals[4*i+3])
          point.lerp(other.fromArray(envelopeNormals,4*i),envelopeNormals[4*i+3]).normalize();
        point.toArray(normal,4*i);
      }
    },
    apply(){
      if(geometry.getAttribute('carpalDelta')!==offsets){
        geometry.setAttribute('carpalDelta',offsets);
        geometry.setAttribute('carpalNormal',normals);
      }
      inverseCoat.copy(coat.getWorldQuaternion(q)).invert();
      for(let s=0;s<arms.length;s++){
        pose.setComponent(s,arms[s].carpalLoad);
        if(referenceInverse[s])turn[s].setFromMatrix4(matrix.makeRotationFromQuaternion(localRotation(driver[s]).multiply(referenceInverse[s])));
      }
      coat.material=paint;coat.getVertexPosition=sample;
    },
    restore(){coat.material=original;coat.getVertexPosition=originalSample;}
  };
}
