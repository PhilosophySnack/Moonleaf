import * as THREE from 'three';

// A coarse copy of the *visible* surface is enough for pointer picking. Keep
// the original skin weights so the picking surface follows the same tail.
function pickSurface(source, region, cell) {
  const src=source.geometry, pos=src.attributes.position, indices=src.index;
  const cells=new Map(), ids=[], triangles=[], map=new Uint32Array(pos.count);
  for(let i=0;i<pos.count;i++){
    const key=[pos.getX(i),pos.getY(i),pos.getZ(i)].map(v=>Math.round(v/cell)).join(',');
    let slot=cells.get(key);
    if(slot===undefined){slot=ids.length;cells.set(key,slot);ids.push(i);}
    map[i]=slot;
  }
  for(let i=0;i<(indices?.count??pos.count);i+=3){
    const a=map[indices?indices.getX(i):i],b=map[indices?indices.getX(i+1):i+1],c=map[indices?indices.getX(i+2):i+2];
    if(a!==b&&b!==c&&a!==c)triangles.push(a,b,c);
  }
  const geometry=new THREE.BufferGeometry(),points=new THREE.Float32BufferAttribute(new Float32Array(ids.length*3),3);
  ids.forEach((j,i)=>points.setXYZ(i,pos.getX(j),pos.getY(j),pos.getZ(j)));
  geometry.setAttribute('position',points);geometry.setIndex(triangles);
  const proxy=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  const palette=source.skeleton?.bones.map(()=>new THREE.Matrix4()), tailWeight=new Float32Array(ids.length);
  const weights=src.attributes.skinWeight,slots=src.attributes.skinIndex;
  if(palette)ids.forEach((id,i)=>{
    for(let k=0;k<4;k++)if(source.skeleton.bones[slots.getComponent(id,k)].name.startsWith('IdleCaudal'))
      tailWeight[i]+=weights.getComponent(id,k);
  });
  const bind=new THREE.Vector3(),v=new THREE.Vector3(),sum=new THREE.Vector3();
  let dirty=true;
  return {proxy,capture(){
    proxy.matrixWorld.copy(source.matrixWorld);
    palette?.forEach((m,i)=>m.copy(source.bindMatrixInverse).multiply(source.skeleton.bones[i].matrixWorld)
      .multiply(source.skeleton.boneInverses[i]).multiply(source.bindMatrix));
    dirty=true;
  },prepare(){
    if(!dirty||!palette)return;
    ids.forEach((id,i)=>{
      bind.fromBufferAttribute(pos,id);sum.set(0,0,0);
      for(let k=0;k<4;k++){
        const w=weights.getComponent(id,k);
        if(w)sum.addScaledVector(v.copy(bind).applyMatrix4(palette[slots.getComponent(id,k)]),w);
      }
      points.setXYZ(i,sum.x,sum.y,sum.z);
    });
    geometry.computeBoundingSphere();dirty=false;
  },classify(hit){
    if(region==='coat')return (tailWeight[hit.face.a]+tailWeight[hit.face.b]+tailWeight[hit.face.c])/3>.48?'tail':'body';
    if(region==='head'){
      v.copy(hit.point).applyMatrix4(new THREE.Matrix4().copy(proxy.matrixWorld).invert());
      if(v.y<.62&&v.z>-.175&&Math.abs(v.x)<.19)return 'chin';
      if(v.y>.70||v.z<-.18)return 'head';
      return 'cheek';
    }
    return region;
  }};
}

export function touchPicking(root,canvas,camera){
  const surfaces=[
    pickSurface(root.getObjectByName('Ginkgo_Head'),'head',.015),
    pickSurface(root.getObjectByName('Ginkgo_Nose'),'nose',.003),
    pickSurface(root.getObjectByName('Ginkgo_Ear_Fold_L'),'headTop',.018),
    pickSurface(root.getObjectByName('Ginkgo seated idle coat'),'coat',.020)
  ];
  const ray=new THREE.Raycaster(),uv=new THREE.Vector2(),hits=[];
  return {dispose(){for(const {proxy} of surfaces){proxy.geometry.dispose();proxy.material.dispose();}},capture(){for(const surface of surfaces)surface.capture();},at(x,y){
    const box=canvas.getBoundingClientRect();
    uv.set(2*(x-box.left)/box.width-1,1-2*(y-box.top)/box.height);
    ray.setFromCamera(uv,camera);let closest=Infinity,region=null;
    for(const surface of surfaces){
      surface.prepare();hits.length=0;surface.proxy.raycast(ray,hits);
      for(const hit of hits)if(hit.distance<closest){
        closest=hit.distance;region=surface.classify(hit);
      }
    }
    return region==='headTop'?'head':region;
  }};
}
