import * as T from 'three';

// Trace the visible object and moving paddles in the current camera. A single mask
// covers all shell patches, including the crescent engraving and the centre tongue.
export function mouseOutline(group,hitParts) {
  const target=new T.WebGLRenderTarget(1,1,{samples:4,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  const scene=new T.Scene();
  const ids=[0xff0000,0xffff00,0xff00ff].map(color=>new T.MeshBasicMaterial({
    color,side:T.DoubleSide,toneMapped:false
  }));
  const passes=[],pixelRatio={value:1};
  const origin=new T.Vector2(),texel=new T.Vector2(),size=new T.Vector2();
  group.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const part=hitParts.get(mesh);
    const index=part==='left'?1:part==='right'?2:0;
    const proxy=new T.Mesh(mesh.geometry,ids[index]);
    proxy.matrixAutoUpdate=false;scene.add(proxy);passes.push([mesh,proxy]);
    const u=mesh.material.uniforms;
    if(u?.mask){
      u.pixelRatio=pixelRatio;u.mask.value=target.texture;u.maskOrigin.value=origin;u.texel.value=texel;
      if(part==='right')u.paddleId.value.set(0,0,1);
    }
  });
  const bounds=new T.Box3().setFromObject(group).expandByScalar(2);
  const corners=[];
  for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])
    for(const z of [bounds.min.z,bounds.max.z])corners.push(new T.Vector3(x,y,z));
  const point=new T.Vector3(),clip=new T.Matrix4(),screen=new T.Box2(),xy=new T.Vector2(),clear=new T.Color();
  function prepare(renderer,camera){
    camera.updateWorldMatrix(true,false);group.updateWorldMatrix(true,true);
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(group.matrixWorld);
    renderer.getDrawingBufferSize(size);screen.makeEmpty();
    for(const corner of corners){
      point.copy(corner).applyMatrix4(clip);
      screen.expandByPoint(xy.set((point.x+1)*size.x*.5,(point.y+1)*size.y*.5));
    }
    // Keep the mask local to the prop even on the full cat stage. A guard band
    // beyond the visible canvas preserves the outline when zoomed past the frame.
    origin.copy(screen.min).floor().addScalar(-6).max(xy.set(-6,-6));
    const end=screen.max.ceil().addScalar(6).min(xy.copy(size).addScalar(6));
    if(end.x<=origin.x||end.y<=origin.y)return;
    const w=32*Math.ceil((end.x-origin.x)/32),h=32*Math.ceil((end.y-origin.y)/32);
    target.setSize(Math.max(w,target.width),Math.max(h,target.height));
    texel.set(1/target.width,1/target.height);pixelRatio.value=renderer.getPixelRatio();
    target.viewport.set(-origin.x,-origin.y,size.x,size.y);
    for(const [source,proxy] of passes){
      proxy.matrix.copy(source.matrixWorld);proxy.matrixWorldNeedsUpdate=true;
    }
    const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
    renderer.getClearColor(clear);
    try{
      renderer.setRenderTarget(target);renderer.setClearColor(0,0);
      if(!renderer.autoClear)renderer.clear();
      renderer.render(scene,camera);
    }finally{
      renderer.setRenderTarget(previous);renderer.setClearColor(clear,alpha);
    }
  }
  return {prepare,dispose(){
    target.dispose();
    for(const material of ids)material.dispose();
  }};
}
