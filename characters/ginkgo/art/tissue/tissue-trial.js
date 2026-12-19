import * as T from 'three';
import {standingReference,bindSurface} from './trial-bind.js';
import {trialMaterial} from './trial-skin-shader.js';

const vec=()=>new T.Vector3(),quat=()=>new T.Quaternion(),mat=()=>new T.Matrix4();
const smooth=T.MathUtils.smoothstep,clamp=T.MathUtils.clamp;
const repeat=(n,make)=>Array.from({length:n},make);
const uniform=value=>({value});
const local=vec(),raw=vec(),refPoint=vec(),candidate=vec(),error=vec(),radial=vec(),center=vec();
const axis=vec(),rot=quat(),authored=vec(),rigid=vec();
const supported=vec(),supportSample=vec(),plainPoint=vec();
const m1=mat(),v4=new T.Vector4(),skinVector=new T.Vector4();
const metric=new T.Matrix3();
const still=()=>({pos:vec(),velocity:vec(),offset:vec(),swing:vec(),t:null,tag:null});

function headSupport(mesh){
  const pos=mesh.geometry.attributes.position;
  const happy=mesh.geometry.morphAttributes.position?.[mesh.morphTargetDictionary?.['Happy cheeks']];
  const dirs=[vec().set(1,0,0),vec().set(-1,0,0),vec().set(0,1,0),vec().set(0,-1,0),vec().set(0,0,1),vec().set(0,0,-1)];
  for(let i=0;i<48;i++){
    const y=1-(i+.5)/24,r=Math.sqrt(1-y*y),phi=i*Math.PI*(3-Math.sqrt(5));
    dirs.push(vec().set(r*Math.cos(phi),y,r*Math.sin(phi)));
  }
  return dirs.map(n=>{
    let neutral=-Infinity,smile=-Infinity;
    for(let i=0;i<pos.count;i++){
      const d=n.x*pos.getX(i)+n.y*pos.getY(i)+n.z*pos.getZ(i);
      neutral=Math.max(neutral,d);
      if(happy)smile=Math.max(smile,d+n.x*happy.getX(i)+n.y*happy.getY(i)+n.z*happy.getZ(i));
    }
    return {n,neutral,smile:happy?smile:neutral};
  });
}

function envelope(h,planes,normal){
  let sd=-Infinity;
  for(const n of planes){
    const d=n.x*h.x+n.y*h.y+n.z*h.z-n.w;
    if(d>sd){sd=d;normal.set(n.x,n.y,n.z);}
  }
  return sd;
}

function inertial(state,pos,clock,tag,seek){
  const dt=clock-state.t;
  if(state.t===null||seek||state.tag!==tag||dt<0||dt>.13){
    state.pos.copy(pos);state.velocity.set(0,0,0);state.offset.set(0,0,0);state.swing.set(0,0,0);
  }else if(dt>.0001){
    // Exact frame-rate-independent decay for a damped attached mass. A
    // bounded acceleration drives a short recoil at landing and reversal.
    const v=candidate.subVectors(pos,state.pos).divideScalar(dt);
    const accel=error.subVectors(v,state.velocity).divideScalar(dt).clampLength(0,8);
    const target=radial.copy(accel).multiplyScalar(-.0023).clampLength(0,.011);
    const steps=Math.ceil(dt/.009),h=dt/steps;
    for(let i=0;i<steps;i++){
      state.swing.addScaledVector(local.subVectors(target,state.offset),160*h).multiplyScalar(Math.exp(-15*h));
      state.offset.addScaledVector(state.swing,h).clampLength(0,.011);
    }
    state.velocity.lerp(v,1-Math.exp(-28*dt));state.pos.copy(pos);
  }
  state.tag=tag;state.t=clock;return state.offset;
}

export function createTissueTrial(originalCoats=[]){
  const rest=new WeakMap(),surfaces=new WeakMap(),roots=new WeakMap(),materials=new WeakMap();
  for(const m of originalCoats)if(m?.isSkinnedMesh)rest.set(m,standingReference(m));
  const u={
    tissueShoulderMap:uniform(null),
    tissueUpperArms:uniform(new T.Vector4()),
    tissueRegion:uniform(repeat(4,mat)),tissueSole:uniform(new T.Vector4(0,1,0,0)),tissueUp:uniform(vec().set(0,1,0)),
    tissueToHead:uniform(mat()),tissueFromHead:uniform(mat()),tissuePawPush:uniform(repeat(2,()=>new T.Vector4())),
    tissueHasHead:uniform(0),tissueHull:uniform(repeat(54,()=>new T.Vector4())),tissuePalm:uniform(repeat(4,vec)),
    tissueLoad:uniform(new T.Vector4()),tissueCheek:uniform(repeat(2,()=>new T.Vector4())),
    tissueCheekNormal:uniform(repeat(2,vec))
  };
  const regions=u.tissueRegion.value,up=u.tissueUp.value,floor=u.tissueSole.value,planes=u.tissueHull.value;
  const bound=[],bones=[],rho=vec(),sum=vec(),squared=vec(),R=mat(),Ri=mat(),rotation=new T.Matrix3();
  const stats={mode:'',regions:0,peakBodyStrain:0,bodyShift:0,pawPush:0,contacts:0,minimumRawGap:null,peakLoad:0};
  let current=null,skin=null,head=null,history=null;
  function surface(mesh,reference,leaf=false){
    let variants=surfaces.get(mesh.geometry);if(!variants){variants=new WeakMap();surfaces.set(mesh.geometry,variants);}
    let data=variants.get(mesh.skeleton);
    if(!data){data=bindSurface(mesh,reference,leaf);variants.set(mesh.skeleton,data);}
    // Two fitted poses can share a BufferGeometry while swapping their own
    // solved surface and normals. Reuse the active buffers from this frame.
    for(const [name,attribute] of Object.entries(mesh.geometry.attributes)){
      if(data.geom.getAttribute(name)!==attribute)data.geom.setAttribute(name,attribute);
    }
    return data;
  }
  function material(base,kind){
    let group=materials.get(base);if(!group){group={};materials.set(base,group);}
    return group[kind]??=trialMaterial(base,kind,u);
  }
  function attach(mesh,kind,geom){
    bound.push({mesh,g:mesh.geometry,m:mesh.material});
    if(geom)mesh.geometry=geom;
    mesh.material=material(mesh.material,kind);
  }
  function restore(){
    for(const {mesh,g,m} of bound){mesh.geometry=g;mesh.material=m;}
    bound.length=0;current=skin=head=null;
  }
  function body({time,mode,seek}){
    stats.peakBodyStrain=stats.bodyShift=stats.regions=0;
    const boneList=current.skeleton.bones,inv=current.skeleton.boneInverses;
    for(let slot=0;slot<boneList.length;slot++){
      (bones[slot]??=mat()).multiplyMatrices(current.bindMatrixInverse,boneList[slot].matrixWorld).multiply(inv[slot]).multiply(current.bindMatrix);
    }
    skin.shoulder.update(current,bones);
    u.tissueShoulderMap.value=skin.shoulder.texture;
    u.tissueUpperArms.value.copy(skin.shoulder.armState);
    for(let j=0;j<4;j++){
      const {ids,variance,slot}=skin.regional[j],affine=regions[j];
      affine.elements.fill(0);
      if(ids.length<4||slot<0)continue;
      stats.regions++;
      bones[slot].decompose(local,rot,axis);R.makeRotationFromQuaternion(rot);Ri.copy(R).transpose();
      rotation.setFromMatrix4(Ri);
      center.set(0,0,0);sum.set(0,0,0);squared.set(0,0,0);let base=Infinity;
      for(const i of ids){
        current.getVertexPosition(i,local);center.add(local);base=Math.min(base,local.dot(up)+floor.w);
        local.applyMatrix3(rotation);sum.add(local);squared.add(local.multiply(local));
      }
      center.divideScalar(ids.length);sum.divideScalar(ids.length);squared.divideScalar(ids.length).sub(sum.multiply(sum));
      rho.set(Math.sqrt(Math.max(0,squared.x)/Math.max(.000001,variance.x)),
        Math.sqrt(Math.max(0,squared.y)/Math.max(.000001,variance.y)),Math.sqrt(Math.max(0,squared.z)/Math.max(.000001,variance.z)));
      const volume=rho.x*rho.y*rho.z;
      const pressure=1-smooth(base,.001,.060);
      const remaining=Math.max(0,.985-volume);
      // When a compressed abdomen or haunch carries load, redistribute it
      // transversely. Measure strain in a co-rotating material frame, so
      // simply turning the animal cannot generate pressure.
      const gains=[rho.x,rho.y,rho.z].map(r=>clamp(.19*(1/Math.max(.65,r)-1),-.044,.073));
      gains[0]+=clamp(.22*remaining,0,.065)+.028*pressure;
      gains[1]-=.017*pressure;gains[2]+=clamp(.09*remaining,0,.028);
      affine.copy(R).multiply(m1.makeScale(...gains)).multiply(Ri);
      const offset=inertial(history[j],center,time,mode,seek);
      const translate=local.copy(center).applyMatrix3(metric.setFromMatrix4(affine)).negate().add(offset);
      affine.setPosition(translate);affine.elements[15]=0;
      stats.peakBodyStrain=Math.max(stats.peakBodyStrain,...gains.map(Math.abs));stats.bodyShift=Math.max(stats.bodyShift,offset.length());
    }
  }
  function pawBase(i,out){
    current.getVertexPosition(i,out);
    T.Mesh.prototype.getVertexPosition.call(current,i,refPoint);
    const o=4*i;
    if(skin.support[0][o]||skin.support[0][o+1]){
      let sum=0;supported.set(0,0,0);
      for(let j=0;j<8;j++){
        const packed=skin.support[j>>2][o+(j&3)],slot=Math.floor(packed),w=2*(packed-slot);
        if(w){supported.addScaledVector(supportSample.copy(refPoint).applyMatrix4(bones[slot]),w);sum+=w;}
      }
      T.SkinnedMesh.prototype.getVertexPosition.call(current,i,plainPoint);
      supported.addScaledVector(plainPoint,-sum);
      const limit=T.MathUtils.lerp(.018,.062,smooth(-skin.src.attributes.position.getZ(i),.48,.69));
      out.addScaledVector(supported,1/Math.sqrt(1+supported.lengthSq()/(limit*limit)));
    }
    skin.shoulder.applyPoint(i,out,bones,refPoint);
    const x=out.x,y=out.y,z=out.z;
    for(let j=0;j<4;j++)if(skin.region[o+j]){
      const m=regions[j].elements,w=skin.region[o+j];
      out.x+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);
      out.y+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);
      out.z+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);
    }
    let stiffness=skin.paw[o+1];
    if(stiffness){
      if(skin.finger[o]+skin.finger[o+1]+skin.finger[o+2]+skin.finger[o+3]>.5){
        rigid.set(0,0,0);
        for(let k=0;k<4;k++)if(skin.finger[o+k])rigid.addScaledVector(candidate.copy(refPoint).applyMatrix4(bones[skin.src.attributes.skinIndex.getComponent(i,k)]),skin.finger[o+k]);
      }else rigid.copy(refPoint).applyMatrix4(bones[skin.paw[o]]);
      if(current.getVertexPosition!==T.SkinnedMesh.prototype.getVertexPosition){
        T.SkinnedMesh.prototype.getVertexPosition.call(current,i,authored);
        authored.subVectors(out,authored);rigid.add(authored);
        stiffness*=1-smooth(authored.length(),.001,.013);
      }
      error.subVectors(out,rigid);
      out.addScaledVector(error,-stiffness*Math.max(0,1-.0018/Math.max(.000001,error.length())));
    }
    if(skin.radius[o+3]){
      const a=skin.src.attributes;
      v4.set(skin.radius[o],skin.radius[o+1],skin.radius[o+2],0);radial.set(0,0,0);
      for(let k=0;k<4;k++){
        const w=a.skinWeight.getComponent(i,k);if(!w)continue;
        skinVector.copy(v4).applyMatrix4(bones[a.skinIndex.getComponent(i,k)]);
        radial.x+=w*skinVector.x;radial.y+=w*skinVector.y;radial.z+=w*skinVector.z;
      }
      const length=radial.length(),bind=v4.length();
      if(length>.0003&&bind>.0005)out.addScaledVector(radial,skin.radius[o+3]*(clamp(length,.90*bind,1.08*bind)/length-1));
    }
    return out;
  }
  function contact(data){
    stats.contacts=stats.pawPush=stats.peakLoad=0;stats.minimumRawGap=null;
    const hasHead=Boolean(data.head);u.tissueHasHead.value=hasHead?1:0;
    if(hasHead){
      u.tissueToHead.value.copy(head.matrixWorld).invert().multiply(current.matrixWorld);
      u.tissueFromHead.value.copy(u.tissueToHead.value).invert();
      const smile=head.morphTargetInfluences?.[head.morphTargetDictionary?.['Happy cheeks']]??0;
      data.hull.forEach(({n,neutral,smile:max},k)=>planes[k].set(n.x,n.y,n.z,T.MathUtils.lerp(neutral,max,smile)));
    }
    for(let j=0;j<4;j++){
      const palm=u.tissuePalm.value[j],ids=skin.palmSamples[j];palm.set(0,0,0);
      let low=Infinity,min=Infinity;
      const h=vec(),normal=vec(),anchor=vec(),outward=vec();
      function closest(pos){
        h.copy(pos).applyMatrix4(u.tissueToHead.value);
        const d=envelope(h,planes,normal);if(d<min){min=d;anchor.copy(h);outward.copy(normal);}
      }
      for(const i of ids){
        const pos=pawBase(i,raw);palm.add(pos);low=Math.min(low,pos.dot(up)+floor.w);
        if(j<2&&hasHead)closest(pos);
      }
      if(j<2&&hasHead)for(const i of skin.foreSamples[j])closest(pawBase(i,raw));
      palm.divideScalar(Math.max(1,ids.length));
      const load=1-smooth(low,.001,.022);u.tissueLoad.value.setComponent(j,load);stats.peakLoad=Math.max(stats.peakLoad,load);
      if(j>=2)continue;
      const push=u.tissuePawPush.value[j],dent=u.tissueCheek.value[j];push.set(0,0,0,0);dent.set(0,0,0,0);
      if(Number.isFinite(min))stats.minimumRawGap=Math.min(stats.minimumRawGap??Infinity,min);
      if(min>.038)continue;
      const depth=Math.max(0,-min),shift=Math.min(.085,.34*depth);
      push.set(outward.x*shift,outward.y*shift,outward.z*shift,1);
      anchor.addScaledVector(outward,-min);dent.set(anchor.x,anchor.y,anchor.z,Math.min(.0045,depth*.25));
      u.tissueCheekNormal.value[j].copy(outward);
      if(depth>0){stats.contacts++;stats.pawPush=Math.max(stats.pawPush,shift);}
    }
  }
  function point(i,out){
    if(!current)throw Error('Sample tissue between apply and restore');
    pawBase(i,out);
    const o=4*i,share=skin.paw[o+3],j=skin.paw[o+2];
    if(share>0){
      const push=u.tissuePawPush.value[j];
      if(j<2&&head&&push.w){
        out.applyMatrix4(u.tissueToHead.value).addScaledVector(candidate.set(push.x,push.y,push.z),share);
        let d=envelope(out,planes,axis);
        for(let k=0;k<2;k++){
          const dent=u.tissueCheek.value[k];
          candidate.copy(out).addScaledVector(axis,-d).sub(local.set(dent.x,dent.y,dent.z));
          d+=Math.max(0,axis.dot(u.tissueCheekNormal.value[k]))*dent.w*Math.exp(-candidate.lengthSq()/.00110);
        }
        out.addScaledVector(axis,share*Math.max(0,-d-.00035)).applyMatrix4(u.tissueFromHead.value);
      }
      const level=out.dot(up)+floor.w;
      error.subVectors(out,u.tissuePalm.value[j]);error.addScaledVector(up,-error.dot(up));
      out.addScaledVector(error,.055*u.tissueLoad.value.getComponent(j)*share*(1-smooth(level,.003,.038)));
      out.addScaledVector(up,share*Math.max(0,-level));
    }
    return out;
  }
  function cheekPoint(i,out){
    if(!head)throw Error('Sample cheek between apply and restore');
    head.getVertexPosition(i,out);raw.copy(out);
    for(let j=0;j<2;j++){
      const dent=u.tissueCheek.value[j];
      candidate.set(dent.x,dent.y,dent.z);
      out.addScaledVector(u.tissueCheekNormal.value[j],-dent.w*Math.exp(-raw.distanceToSquared(candidate)/.00110));
    }
    return out;
  }
  return {stats,point,cheekPoint,restore,
    get contactUniforms(){return {headTo:u.tissueToHead,headFrom:u.tissueFromHead,hull:u.tissueHull,floor:u.tissueSole,hasHead:u.tissueHasHead};},
    apply(root,coat,options={}){
    if(bound.length)restore();
    if(!root||!coat?.isSkinnedMesh)return false;
    current=coat.visible?coat:root.getObjectByName('Ginkgo seated idle coat');
    if(!current?.visible){current=null;return false;}
    root.updateMatrixWorld(true);
    let reference=rest.get(coat);if(!reference){reference=standingReference(coat);rest.set(coat,reference);}
    skin=surface(current,reference);
    let data=roots.get(root);
    if(!data){
      const face=root.getObjectByName('Ginkgo_Head');
      data={head:face,hull:face?headSupport(face):null,leaf:root.getObjectByName(T.PropertyBinding.sanitizeNodeName('Ginkgo | chest leaf')),history:repeat(4,still)};
      roots.set(root,data);
    }
    history=data.history;head=data.head;
    const e=current.matrixWorld.elements;
    up.set(e[1],e[5],e[9]).normalize();floor.set(up.x,up.y,up.z,e[13]/Math.hypot(e[1],e[5],e[9]));
    stats.mode=options.mode??'';body({time:options.time??0,mode:stats.mode,seek:options.seek??false});contact(data);
    attach(current,'coat',skin.geom);
    if(data.leaf?.visible&&data.leaf.isSkinnedMesh){
      const surf=surface(data.leaf,null,true);attach(data.leaf,'coat',surf.geom);
    }
    if(head&&stats.contacts)attach(head,'cheek');
    return true;
  }};
}
