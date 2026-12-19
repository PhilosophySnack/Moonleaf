import * as THREE from 'three';
import {makePaint} from './paint.js';

// Project the original leaf outline once in the coat's standing coordinates.
// Sampling it on the coat itself keeps skinning, shape keys, depth testing
// and the transition into shadow identical for both coat colours.
function leafMask(leaf,coat){
  leaf.updateWorldMatrix(true,false);
  coat.updateWorldMatrix(true,false);
  const toCoat=coat.matrixWorld.clone().invert().multiply(leaf.matrixWorld);
  const {position}=leaf.geometry.attributes,index=leaf.geometry.index;
  const points=Array.from({length:position.count},(_,i)=>
    new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(toCoat));
  const box=new THREE.Box3().setFromPoints(points);
  const span=box.getSize(new THREE.Vector3()),pad=.03*Math.max(span.x,span.y);
  const x=box.min.x-pad,y=box.min.y-pad,w=span.x+2*pad,h=span.y+2*pad;
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='black';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.setTransform(canvas.width/w,0,0,-canvas.height/h,-x*canvas.width/w,(y+h)*canvas.height/h);
  ctx.beginPath();
  for(let i=0;i<index.count;i+=3){
    const a=points[index.getX(i)],b=points[index.getX(i+1)],c=points[index.getX(i+2)];
    // Give overlapping projected triangles the same winding and fill the
    // union in one pass so their internal edges never become texture seams.
    const ccw=(b.x-a.x)*(c.y-a.y)>(b.y-a.y)*(c.x-a.x);
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(ccw?b.x:c.x,ccw?b.y:c.y);
    ctx.lineTo(ccw?c.x:b.x,ccw?c.y:b.y);
    ctx.closePath();
  }
  ctx.fillStyle='white';ctx.fill();
  const texture=new THREE.CanvasTexture(canvas);
  return {texture,rect:new THREE.Vector4(x,y,1/w,1/h),back:box.min.z-pad};
}

export function stretchChestPigment(root,lightDirection){
  const find=name=>root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
  const leaf=find('Ginkgo | chest leaf'),coat=find('Ginkgo | torso and four paws');
  const source=coat.material,ink=leaf.material;
  let mark,paint,previous,visible;
  return {
    apply(){
      if(!paint){
        mark=leafMask(leaf,coat);
        mark.light=ink.userData.ginkgoFlat?new THREE.Color().fromArray(ink.userData.ginkgoFlat):ink.color;
        mark.shadow=new THREE.Color().fromArray(ink.userData.ginkgoShadow);
        paint=makePaint(source,lightDirection,mark);
      }
      previous=coat.material;visible=leaf.visible;
      coat.material=paint;leaf.visible=false;
    },
    dispose(){paint?.dispose();mark?.texture.dispose();},
    restore(){coat.material=previous;leaf.visible=visible;}
  };
}
