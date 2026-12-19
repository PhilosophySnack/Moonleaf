import * as T from 'three';
import {selectSections,sectionArea} from './section-metrics.js';

// Match texture sampling on the visible coat. These measurements are
// deliberately taken after the skin is rendered from the coarse volume.
export function sampleAtlas(solid,p,out){
  const {dims,origin,step}=solid.template,data=solid.tex.image.data;
  const [nx,ny,nz]=dims,clamp=T.MathUtils.clamp;
  const x=clamp((p.x-origin[0])/step,0,nx-1),y=clamp((p.y-origin[1])/step,0,ny-1),z=clamp((p.z-origin[2])/step,0,nz-1);
  const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),fx=x-ix,fy=y-iy,fz=z-iz;
  const stride=4*nx*ny*nz;
  let vx=0,vy=0,vz=0;
  for(let k=0;k<8;k++){
    const dx=k&1,dy=k>>1&1,dz=k>>2;
    let i=4*(Math.min(nx-1,ix+dx)+nx*(Math.min(ny-1,iy+dy)+ny*Math.min(nz-1,iz+dz)));
    const w=(dx?fx:1-fx)*(dy?fy:1-fy)*(dz?fz:1-fz);
    vx+=w*(data[i]*p.x+data[i+1]*p.y+data[i+2]*p.z+data[i+3]);i+=stride;
    vy+=w*(data[i]*p.x+data[i+1]*p.y+data[i+2]*p.z+data[i+3]);i+=stride;
    vz+=w*(data[i]*p.x+data[i+1]*p.y+data[i+2]*p.z+data[i+3]);
  }
  return out.set(vx,vy,vz);
}

const rest=new T.Vector3(),pos=new T.Vector3(),raw=new T.Vector3(),local=new T.Vector3(),normal=new T.Vector3(),dir=new T.Vector3();
const factor=T.MathUtils.smoothstep;
function headGap(p,u){
  local.copy(p).applyMatrix4(u.headTo.value);
  let gap=-Infinity;
  for(const v of u.hull.value){
    const d=local.x*v.x+local.y*v.y+local.z*v.z-v.w;
    if(d>gap){gap=d;normal.set(v.x,v.y,v.z);}
  }
  return gap;
}
export function inspectSurface(solid,mesh,canonical,ref,shared){
  const surf=solid.materialSurface;
  const a=ref.attributes,sk=mesh.skeleton;
  if(!solid.checkpoints){
    const groups=[[],[],[]];
    for(let i=0;i<a.position.count;i++){
      // Keep membership from the standing coat when another pose rebinds
      // its armature. Body topology and material vertex identity are stable.
      let fore=0,palm=0,tail=0;
      for(let j=0;j<4;j++){
        const joint=a.skinIndex.getComponent(i,j);
        const bone=surf?.bones[joint]??solid.referenceBones?.[joint]??sk.bones[joint]?.name??'';
        const w=a.skinWeight.getComponent(i,j);
        if(/^Fore(Paw|arm)[LR]$/.test(bone))fore+=w;
        if(/^ForePaw[LR]$/.test(bone))palm+=w;
        if(surf?surf.tailJoint[joint]:/^(Caudal|tail_)/.test(bone))tail+=w;
      }
      if(palm>.65)groups[0].push(i);else if(fore>.65)groups[1].push(i);
      if(tail>.80)groups[2].push(i);
    }
    solid.checkpoints=groups.map(list=>Array.from({length:Math.min(list.length,192)},(_,k)=>list[Math.floor((k+.5)*list.length/Math.min(list.length,192))]));
  }
  const u=shared.contactUniforms,plane=u.floor.value;
  let rawGap=Infinity,finalGap=Infinity,beforeFloor=Infinity,afterFloor=Infinity;
  const offsets=[[],[],[]],pairs=[];
  for(const [group,ids] of solid.checkpoints.entries())for(const i of ids){
    rest.fromBufferAttribute(canonical.attributes.position,i);
    mesh.getVertexPosition(i,raw);
    sampleAtlas(solid,rest,pos);
    if(surf){
      const r=surf.attributes,f=Math.min(1,factor(r.getX(i),.67,.84)*surf.pads.x+factor(r.getY(i),.67,.84)*surf.pads.y);
      const gain=T.MathUtils.lerp(T.MathUtils.lerp(.23,.17,r.getW(i)),.98,f);
      pos.addScaledVector(surf.drift[0],-factor(r.getX(i),.03,.86)*surf.pads.x);
      pos.addScaledVector(surf.drift[1],-factor(r.getY(i),.03,.86)*surf.pads.y);
      pos.lerp(raw,1-gain);
      solid.tailSupport?.project(pos,i,r.getW(i));
      solid.chestAttachment.node(rest.x,rest.y,rest.z,pos);
      const distal=r.getZ(i);
      if(distal>=.1){
        const clearance=T.MathUtils.clamp(headGap(raw,u)-.003,.0005,.03),gap=headGap(pos,u);
        if(u.hasHead.value>.5&&gap<clearance)pos.addScaledVector(dir.copy(normal).applyMatrix3(new T.Matrix3().setFromMatrix4(u.headFrom.value)),factor(distal,.08,.54)*(clearance-gap));
      }
      const h=plane.x*pos.x+plane.y*pos.y+plane.z*pos.z+plane.w;
      if(h<0)pos.addScaledVector(dir.set(plane.x,plane.y,plane.z),-h);
    }
    offsets[group].push(pos.distanceTo(raw));
    if(group<2){
      rawGap=Math.min(rawGap,headGap(raw,u));finalGap=Math.min(finalGap,headGap(pos,u));
      if(group===0){
        beforeFloor=Math.min(beforeFloor,raw.dot(dir.set(plane.x,plane.y,plane.z))+plane.w);
        afterFloor=Math.min(afterFloor,pos.dot(dir)+plane.w);
        pairs.push([rest.x,rest.y,rest.z,raw.x,raw.y,raw.z,pos.x,pos.y,pos.z]);
      }
    }
  }
  // Opposing faces of each standing pad. Rotating the wrist does not change
  // this material-distance measurement. Rays in screen space would conflate
  // forearm occlusion with actual tissue thickness.
  if(!solid.padPairs){
    solid.padPairs=[];
    for(let i=0;i<pairs.length;i++){
      const p=pairs[i];let end=-1,best=.48;
      for(let j=0;j<pairs.length;j++){
        const q=pairs[j],dy=q[1]-p[1],lateral=Math.hypot(p[0]-q[0],p[2]-q[2]);
        if(Math.sign(p[0])!==Math.sign(q[0])||dy<.023||lateral/dy>=best)continue;
        best=lateral/dy;end=j;
      }
      if(end>=0)solid.padPairs.push([i,end]);
    }
  }
  const ratios=[[],[]];
  for(const [i,j] of solid.padPairs){
    const p=pairs[i],q=pairs[j],length=o=>Math.hypot(p[o]-q[o],p[o+1]-q[o+1],p[o+2]-q[o+2]);
    for(let k=0;k<2;k++)ratios[k].push(length(3+3*k)/length(0));
  }
  solid.sectionProbes??=selectSections(ref,solid.referenceBones);
  const areaRatios=[[],[]];let bodyFloor=Infinity,rawBodyFloor=Infinity;
  const probe=id=>{
    rest.fromBufferAttribute(canonical.attributes.position,id);mesh.getVertexPosition(id,raw);
    sampleAtlas(solid,rest,pos);
    if(surf){
      const r=surf.attributes;pos.lerp(raw,1-T.MathUtils.lerp(.23,.17,r.getW(id)));
      solid.tailSupport?.project(pos,id,r.getW(id));
      solid.chestAttachment.node(rest.x,rest.y,rest.z,pos);
    }
    const height=p=>p.x*plane.x+p.y*plane.y+p.z*plane.z+plane.w;
    if(surf&&height(pos)<0)pos.addScaledVector(dir.set(plane.x,plane.y,plane.z),-height(pos));
    bodyFloor=Math.min(bodyFloor,height(pos));rawBodyFloor=Math.min(rawBodyFloor,height(raw));
  };
  for(const s of solid.sectionProbes.sections){
    const rawPoints=[],newPoints=[];
    for(const id of s.indices){probe(id);rawPoints.push(raw.clone());newPoints.push(pos.clone());}
    areaRatios[0].push(sectionArea(rawPoints)/s.area);areaRatios[1].push(sectionArea(newPoints)/s.area);
  }
  for(const id of solid.sectionProbes.floorIds)probe(id);
  const quant=(a,v)=>a.length?a.sort((x,y)=>x-y)[Math.floor(v*(a.length-1))]:null;
  return {rawGap,finalGap,beforeFloor,afterFloor,padPairs:pairs.length?solid.padPairs.length:0,
    rawBodyFloor,bodyFloor,tailSectionArea:areaRatios,
    rawPadP10:quant(ratios[0],.1),finalPadP10:quant(ratios[1],.1),padStrain:surf?.pads.toArray(),p95Offset:offsets.map(g=>quant(g,.95))};
}
