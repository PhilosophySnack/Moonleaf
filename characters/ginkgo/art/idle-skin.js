import * as THREE from 'three';
import motion from './idle-motion.json' with {type:'json'};

// Freeze the approved seated coat, including its settled soft-tissue keys.
// Rebind this copy at that exact pose. The gallop skin supplies the 52
// material stations on the identical source topology.
export function bindIdleCoat(coat,runCoat){
  coat.parent.updateWorldMatrix(true,true);
  const src=coat.geometry, run=runCoat.geometry, pos=src.attributes.position;
  if(pos.count!==run.attributes.position.count)throw Error('待机尾链和坐姿表皮拓扑不匹配');
  const joints=coat.skeleton.bones.slice(),originalCount=joints.length;
  const old=joints.filter(b=>/^tail_\d+$/.test(b.name)).sort((a,b)=>a.name.localeCompare(b.name));
  const points=old.map(b=>b.getWorldPosition(new THREE.Vector3()));
  points.push(old.at(-1).localToWorld(new THREE.Vector3(...old.at(-1).userData.tip)));
  const curve=new THREE.CatmullRomCurve3(points),stops=motion.stops;
  const caudals=[],axes=[],world=new THREE.Quaternion();
  for(let i=0;i<stops.length-1;i++){
    const bone=new THREE.Bone(),here=curve.getPointAt(stops[i]),end=curve.getPointAt(stops[i+1]);
    bone.name='IdleCaudal'+String(i+1).padStart(2,'0');
    bone.position.copy(here);
    const parent=i?caudals[i-1]:old[0].parent;
    parent.worldToLocal(bone.position);
    bone.quaternion.copy(parent.getWorldQuaternion(world)).invert();
    parent.add(bone);bone.updateWorldMatrix(false,false);
    caudals.push(bone);axes.push(end.sub(here).normalize());joints.push(bone);
  }
  const firstBind=caudals[0].quaternion.clone();
  const sourceSlots=new Set(old.map(b=>joints.indexOf(b)));
  const runSlots=runCoat.skeleton.bones.map(b=>/^Caudal\d\d$/.test(b.name)?Number(b.name.slice(-2))-1:-1);
  const index=new Uint16Array(pos.count*4),weight=new Float32Array(index.length);
  const coordinates=new Float32Array(pos.count*3),normals=new Float32Array(coordinates.length);
  const belly=new Float32Array(coordinates.length),delta=new THREE.Vector3(),v=new THREE.Vector3(),n=new THREE.Vector3(),dir=new THREE.Vector4();
  const targets=src.morphAttributes.normal??[],influences=coat.morphTargetInfluences;
  const id=src.attributes.skinIndex,w=src.attributes.skinWeight,rid=run.attributes.skinIndex,rw=run.attributes.skinWeight;
  const smooth=THREE.MathUtils.smoothstep;
  for(let i=0;i<pos.count;i++){
    coat.getVertexPosition(i,v).toArray(coordinates,i*3);
    n.fromBufferAttribute(src.attributes.normal,i);
    for(let k=0;k<targets.length;k++)if(influences[k])n.addScaledVector(delta.fromBufferAttribute(targets[k],i),influences[k]);
    dir.set(n.x,n.y,n.z,0);coat.applyBoneTransform(i,dir);
    n.set(dir.x,dir.y,dir.z).normalize().toArray(normals,i*3);
    let share=0;
    for(let k=0;k<4;k++){
      const j=id.getComponent(i,k),value=w.getComponent(i,k);
      index[4*i+k]=j;weight[4*i+k]=value;
      if(sourceSlots.has(j))share+=value;
    }
    if(share>0){
      const options=[],tail=[];
      for(let k=0;k<4;k++){
        const j=index[4*i+k],v=weight[4*i+k],r=runSlots[rid.getComponent(i,k)];
        if(!sourceSlots.has(j)&&v>0)options.push([j,v]);
        if(r>=0&&rw.getComponent(i,k)>0)tail.push([originalCount+r,rw.getComponent(i,k)]);
      }
      const sum=tail.reduce((s,item)=>s+item[1],0);
      if(!sum)tail.push([originalCount,1]);
      for(const [j,v] of tail)options.push([j,v*share/(sum||1)]);
      options.sort((a,b)=>b[1]-a[1]);
      const total=options.slice(0,4).reduce((s,item)=>s+item[1],0);
      for(let k=0;k<4;k++){index[4*i+k]=options[k]?.[0]??0;weight[4*i+k]=(options[k]?.[1]??0)/total;}
    }
    // Flank skin moves outwards just behind the last ribs. Gate in bind
    // coordinates to exclude the compressed thighs, planted paws and tail.
    const x=pos.getX(i),y=pos.getY(i),back=-pos.getZ(i);
    const gate=Math.exp(-(((back-.52)/.165)**2))*smooth(y,.17,.33)*(1-smooth(y,.47,.56))*(1-share);
    belly[3*i]=.0070*Math.tanh(x/.11)*gate;
    belly[3*i+1]=.0016*gate;belly[3*i+2]=.0032*gate;
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setIndex(src.index);
  geometry.setAttribute('position',new THREE.BufferAttribute(coordinates,3));
  geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));
  geometry.setAttribute('skinIndex',new THREE.BufferAttribute(index,4));
  geometry.setAttribute('skinWeight',new THREE.BufferAttribute(weight,4));
  geometry.morphTargetsRelative=true;geometry.morphAttributes.position=[new THREE.BufferAttribute(belly,3)];
  const mesh=new THREE.SkinnedMesh(geometry,coat.material);mesh.name='Ginkgo seated idle coat';
  mesh.frustumCulled=false;mesh.visible=false;mesh.matrix.copy(coat.matrix);mesh.matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);
  coat.parent.add(mesh);mesh.updateWorldMatrix(true,false);
  mesh.bind(new THREE.Skeleton(joints),mesh.matrixWorld);
  const guide=new THREE.BufferGeometry(),linePos=new THREE.Float32BufferAttribute(new Float32Array(3*stops.length),3);
  guide.setAttribute('position',linePos);
  const line=new THREE.Line(guide,new THREE.LineBasicMaterial({color:0xd394eb,depthTest:false}));
  line.frustumCulled=false;line.renderOrder=5;line.visible=false;coat.parent.add(line);
  const lastTip=curve.getPointAt(1).sub(curve.getPointAt(stops.at(-2)));
  caudals.at(-1).userData.tip=lastTip.toArray();
  const lead=curve.getPointAt(.46).sub(curve.getPointAt(0));
  const curlAxis=new THREE.Vector3(-lead.z,0,lead.x).normalize(),curl=new THREE.Quaternion();
  const frontAxis=new THREE.Vector3(0,0,1);
  const yaw=new THREE.Euler(0,0,0,'YXZ'),twist=new THREE.Quaternion(),q=new THREE.Quaternion(),prev=new THREE.Quaternion();
  function rowAt(rows,phase){
    const frame=Math.min(rows.length-1,Math.max(0,phase)*(rows.length-1)),a=Math.floor(frame);
    return [rows[a],rows[Math.min(a+1,rows.length-1)],frame-a];
  }
  function updateGuide(){
    caudals[0].updateWorldMatrix(true,true);
    caudals.forEach((bone,i)=>v.setFromMatrixPosition(bone.matrixWorld).toArray(linePos.array,3*i));
    v.copy(lastTip).applyMatrix4(caudals.at(-1).matrixWorld).toArray(linePos.array,3*caudals.length);
    linePos.needsUpdate=true;
  }
  return {mesh,updateGuide,setVisible(on){mesh.visible=on;coat.visible=!on;if(!on)line.visible=false;},
    pose(clock,swish,bellyAmount,overlay){
      mesh.morphTargetInfluences[0]=bellyAmount;
      const [a,b,alpha]=rowAt(motion.sway,(clock%4.8)/4.8);
      const [c,d,beta]=rowAt(motion.gestures[swish?.kind??'swish'],swish?.phase??0);
      const frontal=swish?.kind==='reach';
      const swayGain=frontal?1-.78*THREE.MathUtils.smoothstep(swish.phase,0,.23)
        *(1-THREE.MathUtils.smoothstep(swish.phase,.72,1)):1;
      const base=k=>.0001*swayGain*(a[k]+alpha*(b[k]-a[k]));
      const accent=k=>.0001*(swish?.strength??0)*(c[k]+beta*(d[k]-c[k]));
      const side=swish?.side??1;
      const curlsInTailPlane=swish?.kind==='lift'||swish?.kind==='tip';
      for(let i=0;i<caudals.length;i++){
        const k=3*i,pitch=base(k)+(curlsInTailPlane||frontal?0:accent(k));
        const sweep=base(k+1)+side*accent(k+1),roll=base(k+2)+side*accent(k+2);
        // Turn the plane of the solver's sweep into the seated cat's
        // sideward fan. All angles are absolute changes of local tangents.
        q.setFromEuler(yaw.set(.52*pitch,.66*sweep,-1.28*sweep,'YXZ'));
        // The seated hook grows out to the side. A lift rotates in that
        // material plane; using the standing sagittal plane hides it in depth.
        if(curlsInTailPlane)q.premultiply(curl.setFromAxisAngle(curlAxis,.81*accent(k)));
        if(frontal)q.premultiply(curl.setFromAxisAngle(frontAxis,accent(k)));
        q.multiply(twist.setFromAxisAngle(axes[i],.52*roll));
        caudals[i].quaternion.copy(i?prev.invert():firstBind).multiply(q);prev.copy(q);
      }
      line.visible=overlay;
      if(overlay)updateGuide();
    }};
}
