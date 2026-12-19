import * as THREE from 'three';

// In suspension the abdominal midline stays with the pelvis as the legs
// extend. Blend the same bone matrices for both the surface and its normals.
function suspendedCoat(coat,find){
  const original=coat.material,material=original.clone(),support={value:0},heels={value:0};
  const index=name=>coat.skeleton.bones.indexOf(find(name));
  const joint=index('Pelvis');
  material.onBeforeCompile=(shader,renderer)=>{
    original.onBeforeCompile(shader,renderer);
    shader.uniforms.pelvicSupport=support;
    shader.uniforms.heelSupport=heels;
    shader.vertexShader='uniform float pelvicSupport, heelSupport;\n'+shader.vertexShader.replace('#include <skinbase_vertex>',`
      #include <skinbase_vertex>
      float midline = (1.0-smoothstep(0.0,.082,abs(position.x)))
        * smoothstep(.088,.150,position.y) * (1.0-smoothstep(.255,.34,position.y))
        * smoothstep(.655,.755,-position.z) * (1.0-smoothstep(.930,.992,-position.z));
      float share = pelvicSupport * midline;
      if (share > 0.0) {
        mat4 pelvis = getBoneMatrix(${joint}.0);
        boneMatX += share*(pelvis-boneMatX);
        boneMatY += share*(pelvis-boneMatY);
        boneMatZ += share*(pelvis-boneMatZ);
        boneMatW += share*(pelvis-boneMatW);
      }
      // Share the back of each unloaded hock continuously between the
      // shank and metatarsus. The toe pad keeps its planted-paw binding.
      float heel = heelSupport * smoothstep(.78,.85,-position.z)
        * (1.0-smoothstep(.92,.99,-position.z)) * smoothstep(.03,.064,abs(position.x))
        * smoothstep(.014,.060,position.y) * (1.0-smoothstep(.18,.25,position.y));
      if (heel > 0.0) {
        mat4 foot = getBoneMatrix(position.x>0.0 ? ${index('Metatarsus.L')}.0 : ${index('Metatarsus.R')}.0);
        mat4 shin = getBoneMatrix(position.x>0.0 ? ${index('Shin.L')}.0 : ${index('Shin.R')}.0);
        mat4 hock = foot + smoothstep(.045,.195,position.y)*(shin-foot);
        boneMatX += heel*(hock-boneMatX);
        boneMatY += heel*(hock-boneMatY);
        boneMatZ += heel*(hock-boneMatZ);
        boneMatW += heel*(hock-boneMatW);
      }`);
  };
  material.customProgramCacheKey=()=>original.customProgramCacheKey()+'-suspended-'+joint;
  return {original,material,support,heels};
}

// Author the suspended pose on the standing bind skeleton. The browser
// blends into it from the approved seated bones and their tissue keys.
function hangingPose(find,axisX,scruff){
  const targets=new Map(),records=[];
  function target(name,delta,length=1,foreSupport=false){
    const b=find(name);
    const parent=targets.get(b.parent)??b.parent.getWorldQuaternion(new THREE.Quaternion());
    const world=b.getWorldQuaternion(new THREE.Quaternion()).premultiply(delta);
    targets.set(b,world);
    const leads=scruff?(name==='Neck'||name==='Head'):foreSupport;
    records.push({b,leads,target:parent.clone().invert().multiply(world),at:b.position.clone().multiplyScalar(length),
      pos:new THREE.Vector3(),rot:new THREE.Quaternion()});
  }
  for(const [name,underarmAngle,napeAngle,length] of [
    ['Pelvis',-59,-64,1],['Lumbosacral',-65,-69,1.12],['Lumbar',-67,-71,1.14],['LumbarCranial',-62,-66,1.14],
    ['Chest',-33,-39,1.12],['RibCage',-13,-21,1.06],['Neck',-10,-5,1.03],['Head',-5,4,1]
  ])target(name,new THREE.Quaternion().setFromAxisAngle(axisX,THREE.MathUtils.degToRad(scruff?napeAngle:underarmAngle)),length);
  // Keep the haunch behind the chest, so the face stays near the pickup point.
  records[0].at.z+=scruff?.14:.18;
  function aim(name,next,direction){
    const b=find(name),start=b.getWorldPosition(new THREE.Vector3());
    const end=next?find(next).getWorldPosition(new THREE.Vector3()):b.localToWorld(new THREE.Vector3(...b.userData.tip));
    return new THREE.Quaternion().setFromUnitVectors(end.sub(start).normalize(),new THREE.Vector3(...direction).normalize());
  }
  for(const [side,sign] of [['L',1],['R',-1]]){
    const n=part=>part+'.'+side;
    const fore=['Scapula','UpperArm','Forearm','ForePaw'];
    if(scruff){
      // The incoming clip already has the settled shoulder width, elbow
      // angle and wrist spacing. Save these bones for the swing overlay.
      for(const part of ['ShoulderGlide',...fore]){
        records.push({b:find(n(part)),pos:new THREE.Vector3(),rot:new THREE.Quaternion()});
      }
    }else{
      target(n('ShoulderGlide'),new THREE.Quaternion().setFromAxisAngle(axisX,-.56),1,true);
      const foreDir=[[.19*sign,-.60,.78],[.51*sign,-.21,.83],[-.28*sign,-.93,.22],[-.09*sign,-.95,.30]];
      fore.forEach((part,i)=>target(n(part),aim(n(part),fore[i+1]?n(fore[i+1]):null,foreDir[i]),1,true));
    }
    const hind=['Thigh','Shin','Metatarsus','HindPaw'];
    const hindDir=scruff
      ? [[.08*sign,-.77,.64],[-.09*sign,-.82,-.56],[-.055*sign,-.99,.13],[-.07*sign,-.92,.32]]
      : [[.06*sign,-.89,.42],[-.04*sign,-.94,-.33],[0,-1,.07],[-.04*sign,-.92,.35]];
    const hindTurns=hind.map((part,i)=>aim(n(part),hind[i+1]?n(hind[i+1]):null,hindDir[i]));
    hind.forEach((part,i)=>target(n(part),hindTurns[i]));
    target(n('Haunch'),new THREE.Quaternion().setFromAxisAngle(axisX,-.99).slerp(hindTurns[0],.45));
    target(n('Stifle'),hindTurns[0].clone().slerp(hindTurns[1],.50));
  }
  return records;
}

export function bindPickup(root,coat){
  root.updateWorldMatrix(true,true);
  const axisX=new THREE.Vector3(1,0,0),v=new THREE.Vector3(),q=new THREE.Quaternion();
  const find=name=>root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
  const poses={underarm:hangingPose(find,axisX,false),scruff:hangingPose(find,axisX,true)};
  let records=poses.underarm;
  const arms=['L','R'].map((side,i)=>{
    const joint=name=>find(name+'.'+side);
    return {mount:joint('ShoulderGlide'),seatedWorld:new THREE.Quaternion(),upper:joint('UpperArm'),elbow:joint('Forearm'),wrist:joint('ForePaw'),hind:joint('Thigh'),backPaw:joint('HindPaw'),sign:i?-1:1};
  });
  const normal=new THREE.Vector3(),localAxis=new THREE.Vector3();
  const originalWeights=new Float64Array(coat.morphTargetInfluences.length);
  const head=find('Head'),headScale=head.scale.clone();
  const napeLocal=head.worldToLocal(head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.055,-.085)));
  const napePivot=new THREE.Vector3();
  const skin=suspendedCoat(coat,find);
  // Keep the lowest skin sample in each small patch of sole. Rotating a
  // wrist or hock changes which part touches the floor.
  const sole=new Map(),p=coat.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    if(p.getY(i)>.085)continue;
    const key=Math.floor(p.getX(i)*65)+','+Math.floor(p.getZ(i)*65);
    const other=sole.get(key);
    if(other===undefined||p.getY(i)<p.getY(other))sole.set(key,i);
  }
  const pads=[...sole.values()],grip=new THREE.Vector3(0,.74,-.30);
  function swing(b,angle,axis=normal){
    localAxis.copy(axis).applyQuaternion(b.getWorldQuaternion(q).invert());b.rotateOnAxis(localAxis,angle);
  }
  const rig={apply(s,style='underarm',offsetX=s.x.x,seat=null){
    const scruff=style==='scruff';records=poses[style];
    const h=THREE.MathUtils.clamp(s.hang.x,0,1);
    const supported=1-(1-h)**2;
    if(scruff)for(const arm of arms)arm.mount.getWorldQuaternion(arm.seatedWorld);
    for(const r of records){
      r.pos.copy(r.b.position);r.rot.copy(r.b.quaternion);
      if(!r.target)continue;
      const blend=r.leads?supported:h;
      r.b.position.lerp(r.at,blend);r.b.quaternion.slerp(r.target,blend);
    }
    skin.support.value=THREE.MathUtils.smoothstep(h,0,.85);
    skin.heels.value=THREE.MathUtils.smoothstep(h,0,.55);coat.material=skin.material;
    const w=coat.morphTargetInfluences;originalWeights.set(w);
    for(let i=0;i<w.length;i++)w[i]*=1-h;
    normal.set(-s.right.z,0,s.right.x);
    const tuck=THREE.MathUtils.clamp((s.hang.v??0)*.18,0,.32)*supported*(scruff?.32:1);
    for(const {mount,seatedWorld,upper,elbow,wrist,hind,sign} of arms){
      if(scruff){
        // Let the chest rise past the arms, keeping their seated inclination
        // in world space. Only the unsupported paws tip towards the floor.
        mount.quaternion.copy(mount.parent.getWorldQuaternion(q).invert()).multiply(seatedWorld);
        swing(wrist,.61*h,axisX);
      }
      swing(elbow,-tuck,axisX);
      swing(upper,(scruff?.34:.22)*s.arm.x);swing(elbow,((scruff?.35:.54)+.07*sign)*s.arm.x);
      swing(wrist,(.57-.08*sign)*s.wrist.x);
      swing(hind,.28*s.arm.x);
    }
    const squash=THREE.MathUtils.clamp(s.squash.x,-.065,.19);
    root.scale.set(1+.46*squash,1-squash,1+.42*squash);
    head.scale.copy(headScale).multiplyScalar(1+.10*squash);
    if(scruff)swing(head,-.72*s.lean.x*h);
    const pivot=scruff?root.worldToLocal(head.localToWorld(napePivot.copy(napeLocal))):grip;
    root.quaternion.setFromAxisAngle(normal,s.lean.x*(scruff?1.18:1));
    v.copy(pivot).applyQuaternion(root.quaternion);
    root.position.set(offsetX+pivot.x-v.x,0,s.z.x+pivot.z-v.z);
    root.updateMatrixWorld(true);
    let bottom=Infinity;
    for(const i of pads){coat.getVertexPosition(i,v).applyMatrix4(coat.matrixWorld);bottom=Math.min(bottom,v.y);}
    root.position.y+=s.height.x-bottom*(seat?THREE.MathUtils.smoothstep(h,0,.25):1);
    if(seat){root.position.x+=seat.x;root.position.z+=seat.z;}
    root.updateMatrixWorld(true);
  },paws(){return arms.flatMap(({wrist,backPaw})=>[wrist,backPaw].map(b=>b.getWorldPosition(new THREE.Vector3())));},
  restore(){
    coat.material=skin.original;
    root.position.set(0,0,0);root.quaternion.identity();root.scale.setScalar(1);head.scale.copy(headScale);
    for(const r of records){r.b.position.copy(r.pos);r.b.quaternion.copy(r.rot);}
    originalWeights.forEach((x,i)=>{coat.morphTargetInfluences[i]=x;});
    // Restored world matrices also serve picking and the face controller between draws.
    root.updateMatrixWorld(true);
  }};
  rig.gripTravel=(s,camera,ndc,style)=>{
    rig.apply(s,style);
    let joint=head,local=napeLocal.clone(),point=joint.localToWorld(local.clone());
    if(style!=='scruff'){
      const ray=new THREE.Raycaster();ray.setFromCamera(ndc,camera);
      joint=[head,find('RibCage'),find('Lumbar'),find('Pelvis')].find(b=>
        ndc.y>=b.getWorldPosition(v).project(camera).y)??find('Pelvis');
      const plane=new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()),joint.getWorldPosition(v));
      point=ray.ray.intersectPlane(plane,new THREE.Vector3());local=joint.worldToLocal(point.clone());
    }
    rig.restore();
    // Calibrate this exact grip against a grounded, fully lengthened pose.
    rig.apply({...s,hang:{x:1},height:{x:0},squash:{x:0}},style);
    const rise=joint.localToWorld(local).y-point.y+s.height.x;rig.restore();
    return Math.max(.045,rise/Math.max(.1,1-s.hang.x));
  };
  return rig;
}
