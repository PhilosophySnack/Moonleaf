import * as THREE from 'three';

const step=THREE.MathUtils.smootherstep,rad=THREE.MathUtils.degToRad;
const v=()=>new THREE.Vector3(),q=()=>new THREE.Quaternion();
const right=new THREE.Vector3(1,0,0),up=new THREE.Vector3(0,1,0),forward=new THREE.Vector3(0,0,1),one=new THREE.Vector3(1,1,1);

// The standing and galloping coats share the same rest vertices. Keep the
// gallop's material coordinates and blending weights on the moving tail.
export function bindGroundTail(coat,source,posed){
  const original=coat.skeleton,src=source.skeleton,skin=posed.attributes,ref=source.geometry.attributes;
  if(skin.position.count!==ref.position.count)throw Error('Ground tail topology mismatch');
  const pelvis=original.bones.find(b=>b.name==='Pelvis'),hip=original.bones.indexOf(pelvis);
  const hipInv=original.boneInverses[hip],hipRotationInverse=q().setFromRotationMatrix(hipInv.clone().invert()).invert();
  const chain=src.bones.map((b,i)=>({b,i})).filter(({b})=>/^Caudal\d\d$/.test(b.name))
    .sort((a,b)=>a.b.name.localeCompare(b.b.name));
  if(chain.length!==52)throw Error('Missing standing caudal chain');
  const added=chain.map(({b,i})=>{
    const rest=src.boneInverses[i].clone().invert(),bone=new THREE.Bone();
    bone.name='Ground'+b.name;
    return {bone,p:v().setFromMatrixPosition(rest),rest,rot:q().setFromRotationMatrix(rest),u:b.userData.materialEnd};
  });
  const tip=v().fromArray(chain.at(-1).b.userData.tip).applyMatrix4(added.at(-1).rest);
  for(let i=0;i<added.length;i++){
    const a=added[i];a.dir=(added[i+1]?.p??tip).clone().sub(a.p);
    a.length=a.dir.length();a.dir.normalize();
  }
  const ground=new THREE.Skeleton([...original.bones,...added.map(a=>a.bone)],
    [...original.boneInverses,...chain.map(({i})=>src.boneInverses[i])]);
  const map=src.bones.map(b=>original.bones.findIndex(a=>a.name===b.name));
  for(let n=0;n<chain.length;n++)map[chain[n].i]=original.bones.length+n;
  const legacy=original.bones.map(b=>/^tail_\d+$/.test(b.name));
  for(let i=0;i<skin.position.count;i++){
    let affected=false;
    for(let k=0;k<4;k++){
      if(ref.skinWeight.getComponent(i,k)>0&&map[ref.skinIndex.getComponent(i,k)]>=original.bones.length)affected=true;
      if(skin.skinWeight.getComponent(i,k)>0&&legacy[skin.skinIndex.getComponent(i,k)])affected=true;
    }
    if(!affected)continue;
    for(let k=0;k<4;k++){
      const id=map[ref.skinIndex.getComponent(i,k)];
      skin.skinIndex.setComponent(i,k,id>=0?id:hip);
      skin.skinWeight.setComponent(i,k,ref.skinWeight.getComponent(i,k));
    }
  }
  skin.skinIndex.needsUpdate=skin.skinWeight.needsUpdate=true;
  const center=v(),target=v(),hipTurn=q(),frame=q(),turn=q(),orientation=q(),standing=q();
  const rootInHip=added[0].p.clone().applyMatrix4(hipInv);
  let guide;
  return {bind(){coat.skeleton=ground;},restore(){coat.skeleton=original;if(guide)guide.visible=false;},
    showBones(){
      if(!guide){
        const geometry=new THREE.BufferGeometry();
        geometry.setAttribute('position',new THREE.Float32BufferAttribute(new Float32Array(3*(added.length+1)),3));
        guide=new THREE.Line(geometry,new THREE.LineBasicMaterial({color:0xd394eb,depthTest:false}));
        guide.frustumCulled=false;guide.renderOrder=5;coat.parent.add(guide);
      }
      guide.visible=true;
      const attr=guide.geometry.attributes.position;
      for(let i=0;i<added.length;i++)target.setFromMatrixPosition(added[i].bone.matrixWorld).toArray(attr.array,3*i);
      center.toArray(attr.array,3*added.length);attr.needsUpdate=true;
    },
    pose(t,bellyTime,bow,drive){
      pelvis.updateWorldMatrix(true,false);
      center.copy(rootInHip).applyMatrix4(pelvis.matrixWorld);
      hipTurn.copy(pelvis.getWorldQuaternion(orientation)).multiply(hipRotationInverse);
      const settle=step(t,5.0,7.35);
      const rollAngle=rad(85+8*step(center.y,.11,.22));
      const floorTilt=rad(-6-17*step(center.y,.11,.235));
      for(const a of added){
        const u=a.u,lag=.32*u,roll=step(t,5.00+lag,7.24+lag);
        const sweep=step(bellyTime,2.46+lag,4.65+lag);
        const flick=step(bellyTime,5.10+lag,5.83+lag)*(1-step(bellyTime,5.96+lag,6.90+lag));
        const free=step(u,-.10,.56);
        const fan=rad(-48-13*sweep+6*flick);
        standing.setFromAxisAngle(up,rad((9+9*u)*bow)).multiply(turn.setFromAxisAngle(right,rad(15*(bow-drive))));
        // Lay the plane of the original hook on its side. Its thick tip
        // turns as a unit; straightening its small inner radius would
        // stretch the skin or make adjacent rings cross.
        frame.setFromAxisAngle(up,fan).multiply(turn.setFromAxisAngle(forward,rollAngle));
        frame.premultiply(turn.setFromAxisAngle(right,floorTilt));
        standing.slerp(frame,roll);
        orientation.copy(hipTurn).slerp(standing,1-settle*(1-free));
        target.copy(a.dir).applyQuaternion(orientation);
        a.bone.matrixWorld.compose(center,frame.copy(orientation).multiply(a.rot),one);
        center.addScaledVector(target,a.length);
      }
    }};
}
