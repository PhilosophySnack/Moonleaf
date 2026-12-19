import * as THREE from 'three';
import keyboardUrl from '../../../../assets/keyboard-study.glb?url';
import {buildMouse,shellPoint} from './index-meter.js';

const mouseScale=.585/309.75;
const keyboardScale=1.5*mouseScale;
const radians=THREE.MathUtils.degToRad;

function place(group,model,x,z,yaw,scale){
  const box=new THREE.Box3().setFromObject(model);
  const center=box.getCenter(new THREE.Vector3());
  const mount=new THREE.Group();
  mount.add(model);model.position.sub(new THREE.Vector3(center.x,box.min.y,center.z));
  mount.scale.setScalar(scale);mount.rotation.y=radians(yaw);
  mount.position.set(x,0,z);group.add(mount);
  return mount;
}

function contactShadow(parent,width,depth,roundness){
  const image=document.createElement('canvas');image.width=256;image.height=128;
  const ctx=image.getContext('2d');
  ctx.filter='blur(5px)';ctx.fillStyle='rgba(64,47,56,.24)';
  ctx.beginPath();ctx.roundRect(12,12,232,104,roundness);ctx.fill();
  const material=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(image),transparent:true,depthWrite:false});
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),material);
  shadow.rotation.x=-Math.PI/2;shadow.position.y=-.8;parent.add(shadow);
}

export async function loadDesk(loader){
  const {scene:keyboard}=await loader.loadAsync(keyboardUrl);
  const desk=new THREE.Group();desk.name='Ginkgo keyboard and mouse';
  // Grow away from the seated paws and the mouse, keeping the near edge within reach.
  const board=place(desk,keyboard,.228,.033,183,keyboardScale);
  board.updateWorldMatrix(true,true);
  const keys=new Map();
  const pressedTint=new THREE.Color('#f4bac7');
  for(const cap of keyboard.getObjectByName('Keyboard_Study').children){
    if(cap.name==='Housing')continue;
    const bounds=new THREE.Box3().setFromObject(cap,true);
    const top=bounds.getCenter(new THREE.Vector3());top.y=bounds.max.y;
    const shell=cap.children[0];shell.material=shell.material.clone();
    keys.set(cap.name,{cap,top,width:bounds.max.x-bounds.min.x,restY:cap.position.y,
      color:shell.material.color,restColor:shell.material.color.clone()});
  }
  contactShadow(board,330,149,8);
  const {group:mouse,keys:mouseKeys,dial}=buildMouse();
  const pointer=place(desk,mouse,-.294,-.139,172,mouseScale);
  contactShadow(pointer,71,126,47);
  const parked=pointer.position.clone();
  const grip=shellPoint(.385,0);
  const buttons=Object.entries(mouseKeys).map(([name,key])=>({
    key,contact:shellPoint(.32,name==='left'?-.43:.43).sub(key.position)
  }));
  const sample=new THREE.Vector3();
  const indexMouse={
    mount:pointer,
    pose(dx,dz,left,right,out){
      pointer.position.set(parked.x+dx,parked.y,parked.z+dz);
      const depths=[left,right],sum=left+right;
      mouse.localToWorld(out.copy(grip)).multiplyScalar(1-Math.min(1,sum));
      buttons.forEach(({key,contact},i)=>{
        key.rotation.x=-.085*depths[i];
        if(depths[i])out.addScaledVector(key.localToWorld(sample.copy(contact)),depths[i]/Math.max(1,sum));
      });
      dial(Math.max(left,right));
    }
  };
  // The hindquarters stay on this station, just behind the three-degree board.
  const seat={x:board.position.x,z:board.position.z+.10};
  const originals=new Map([...keys.values()].map(k=>[k,k.restColor.clone()]));
  function finish(id){
    const tint=id==='sage'?new THREE.Color('#b5c8ae'):id==='ink'?new THREE.Color('#776f83'):id==='pollen'?new THREE.Color('#efd17c'):null;
    for(const [key,original] of originals){
      key.restColor.copy(original);
      if(tint)key.restColor.multiply(tint);
      key.color.copy(key.restColor);
    }
  }
  return {group:desk,keys,seat,indexMouse,finish,travel:3.1*keyboardScale,press(key,amount){
    key.cap.position.y=key.restY-3.1*amount;
    key.color.copy(key.restColor).lerp(pressedTint,.85*amount);
  }};
}
