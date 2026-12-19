import * as T from 'three';
import {bindJointSupport} from './trial-joint-support.js';
import {bindShoulderSupport} from './trial-shoulder.js';

const smooth=T.MathUtils.smoothstep;
const zones=[
  [0,.34,-.23,.18,.24,.19,'Chest'],
  [0,.30,-.48,.19,.24,.18,'Lumbar'],
  [.12,.29,-.71,.15,.23,.18,'Pelvis'],
  [-.12,.29,-.71,.15,.23,.18,'Pelvis']
];
export const slots=['ForePawL','ForePawR','HindPawL','HindPawR'];
const clean=name=>name.replace(/[._]/g,'');
const vec=()=>new T.Vector3();

function bindMatrix(mesh,slot){
  return mesh.bindMatrix.clone().invert().multiply(mesh.skeleton.boneInverses[slot].clone().invert());
}

export function standingReference(coat){
  const a=coat.geometry.attributes;
  return {position:a.position,ids:a.skinIndex,weights:a.skinWeight,
    names:coat.skeleton.bones.map(b=>clean(b.name)),paws:slots.map(name=>{
      const i=coat.skeleton.bones.findIndex(b=>clean(b.name)===name);
      const m=bindMatrix(coat,i),wrist=vec().setFromMatrixPosition(m);
      const axis=vec().fromArray(coat.skeleton.bones[i].userData.tip).applyMatrix4(m).sub(wrist).normalize();
      return {wrist,axis};
    })};
}

function regionWeights(p,coverage){
  const raw=zones.map(([x,y,z,rx,ry,rz])=>Math.exp(-(((p.x-x)/rx)**2+((p.y-y)/ry)**2+((p.z-z)/rz)**2)));
  const sum=raw.reduce((s,w)=>s+w,0);
  const amount=coverage*smooth(sum,.006,.13);
  return raw.map(w=>amount*w/Math.max(.000001,sum));
}

// Reference membership is taken from the undistorted standing asset, even
// for the idle coat, which is rebound in the seated pose on identical topology.
export function bindSurface(mesh,reference,leaf=false){
  const src=mesh.geometry,a=src.attributes,sk=mesh.skeleton,points=a.position.count;
  const names=sk.bones.map(b=>clean(b.name));
  const toeSlots=slots.map(n=>names.indexOf(n));
  const tail=[];
  for(let i=0;i<names.length;i++)if(/^(?:GroundCaudal|IdleCaudal|Caudal|tail)\d+$/.test(names[i]))tail.push(i);
  // Ground and idle rigs retain legacy joints for the body. Take the long
  // chain when it exists in the actual skeleton bound to this surface.
  const use=tail.length>52?tail.filter(i=>!names[i].startsWith('tail')):tail;
  const tailAt=use.map(i=>vec().setFromMatrixPosition(bindMatrix(mesh,i)));
  if(use.length){
    const i=use.at(-1),m=bindMatrix(mesh,i),joint=sk.bones[i];
    tailAt.push(joint.userData.tip?vec().fromArray(joint.userData.tip).applyMatrix4(m):
      tailAt.at(-1).clone().multiplyScalar(2).sub(tailAt.at(-2)));
  }
  const p=vec(),material=vec(),delta=vec(),tangent=vec(),nearest=vec();
  const paw=new Float32Array(points*4),region=new Float32Array(paw.length),radius=new Float32Array(paw.length),finger=new Float32Array(paw.length);
  const population=zones.map(()=>[]),palms=slots.map(()=>[]),forelimbs=[[],[]];
  const refs=leaf?null:reference;
  const fingerGroups=names.map(n=>/^(?:ForePaw|LoafPalm|LoafDigits|LoafCarpus)[LR]$/.test(n)?(n.endsWith('L')?0:1):-1);
  const articulated=names.some(n=>n.startsWith('LoafDigits'));
  for(let i=0;i<points;i++){
    p.fromBufferAttribute(a.position,i);material.fromBufferAttribute(refs?.position??a.position,i);
    const o=4*i;let part=-1,pawW=0,tailW=0,contact=0,limb=-1;
    if(!leaf){
      for(let k=0;k<4;k++){
        const name=refs.names[refs.ids.getComponent(i,k)],w=refs.weights.getComponent(i,k);
        const side=slots.indexOf(name);
        if(side>=0 && w>pawW){part=side;pawW=w;}
        if(/^(?:Caudal|tail|GroundCaudal|IdleCaudal)\d+/.test(name))tailW+=w;
        if(/^(?:ForePaw|Forearm|HindPaw|Metatarsus)[LR]$/.test(name)){
          limb=(name.startsWith('Fore')?0:2)+(name.endsWith('L')?0:1);contact+=w;
        }
      }
      if(part>=0){
        const ref=refs.paws[part],distance=delta.copy(material).sub(ref.wrist).dot(ref.axis);
        let stiff=smooth(distance,.012,.062)*smooth(pawW,.05,.76)*.98;
        if(articulated&&part<2){
          let total=0;
          for(let k=0;k<4;k++)if(fingerGroups[a.skinIndex.getComponent(i,k)]===part){
            finger[o+k]=a.skinWeight.getComponent(i,k);total+=finger[o+k];
          }
          if(total>.001)for(let k=0;k<4;k++)finger[o+k]/=total;
          stiff*=smooth(total,.20,.85);
        }
        paw[o]=toeSlots[part];paw[o+1]=stiff;
        if(stiff>.72)palms[part].push(i);
      }
      paw[o+2]=limb>=0?limb:Math.max(0,part);
      paw[o+3]=smooth(contact,.05,.92);
      if(limb>=0&&limb<2&&contact>.38)forelimbs[limb].push(i);
      if(tailW>.01&&tailAt.length){
        let best=Infinity;
        for(let j=0;j<tailAt.length-1;j++){
          const A=tailAt[j],B=tailAt[j+1];
          tangent.subVectors(B,A);
          const u=T.MathUtils.clamp(delta.subVectors(p,A).dot(tangent)/Math.max(.0000001,tangent.lengthSq()),0,1);
          delta.copy(p).sub(A).addScaledVector(tangent,-u);
          if(delta.lengthSq()<best){best=delta.lengthSq();nearest.copy(delta);}
        }
        nearest.toArray(radius,o);radius[o+3]=smooth(tailW,.01,.88)*.92;
      }
    }
    const coverage=leaf?1:smooth(material.y,.09,.255)*(1-smooth(tailW,.005,.68))*(1-smooth(contact,.06,.77));
    const w=regionWeights(material,coverage);
    region.set(w,o);
    if(!leaf)for(let j=0;j<4;j++)if(w[j]>.39)population[j].push(i);
  }
  const sample=(ids,cap)=>ids.length<=cap?ids:Array.from({length:cap},(_,k)=>ids[Math.floor((k+.5)*ids.length/cap)]);
  const regional=population.map((indices,j)=>{
    const ids=sample(indices,92),slot=names.indexOf(zones[j][6]);
    const center=vec(),variance=vec();
    for(const id of ids)center.add(p.fromBufferAttribute(a.position,id));
    center.divideScalar(Math.max(ids.length,1));
    for(const id of ids){p.fromBufferAttribute(a.position,id).sub(center);variance.add(p.multiply(p));}
    variance.divideScalar(Math.max(ids.length,1));
    return {ids,slot,variance};
  });
  const geom=new T.BufferGeometry();
  const support=bindJointSupport(mesh,leaf?null:reference);
  const shoulder=bindShoulderSupport(mesh,leaf?null:reference);
  geom.setIndex(src.index);
  for(const [name,attr] of Object.entries(src.attributes))geom.setAttribute(name,attr);
  geom.setAttribute('tissueZones',new T.BufferAttribute(region,4));
  geom.setAttribute('tissuePaw',new T.BufferAttribute(paw,4));
  geom.setAttribute('tissueFinger',new T.BufferAttribute(finger,4));
  geom.setAttribute('tissueRadius',new T.BufferAttribute(radius,4));
  geom.setAttribute('tissueSupportA',new T.BufferAttribute(support[0],4));
  geom.setAttribute('tissueSupportB',new T.BufferAttribute(support[1],4));
  geom.setAttribute('tissueShoulder',new T.BufferAttribute(shoulder.weights,4));
  geom.setAttribute('tissueSleeve',new T.BufferAttribute(shoulder.sleeve,1));
  geom.morphAttributes={...src.morphAttributes};geom.morphTargetsRelative=src.morphTargetsRelative;
  geom.groups=src.groups;geom.boundingSphere=src.boundingSphere;geom.boundingBox=src.boundingBox;
  return {geom,regional,palmSamples:palms.map(p=>sample(p,72)),
    foreSamples:forelimbs.map(ids=>sample(ids,190)),radius,paw,region,finger,support,shoulder,src};
}
