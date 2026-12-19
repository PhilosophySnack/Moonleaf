import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import keyboardUrl from '../../../../assets/keyboard-study.glb?url';
import {KEY_LAYOUT,UNIT_MM,BOARD_SCALE,BOARD_DEPTH,BOARD_RISE,KEYBOARD_ORIGIN} from '../动作/keyboard-layout.mjs';

import {deskInk as C} from './desk-ink.mjs';
const mark = (c, x, y, scale, sides = [-1,1]) => {
  c.save(); c.translate(x,y); c.scale(scale,scale);
  c.fillStyle=C.rose;
  for (const side of sides){
    c.save();c.scale(side,1);c.beginPath();c.moveTo(1.5,2);
    c.bezierCurveTo(2,-1,6,-4,8,-3);c.bezierCurveTo(10,-1,5,1.6,2,2.5);
    c.closePath();c.fill();c.restore();
  }
  c.restore();
};
function crescent(c,x,y,r,colour) {
  c.fillStyle=colour;
  c.beginPath();c.moveTo(x+r*.42,y-r*.91);
  c.bezierCurveTo(x-r*1.34,y-r*1.16,x-r*1.34,y+r*1.16,x+r*.42,y+r*.91);
  c.bezierCurveTo(x-r*.52,y+r*.51,x-r*.52,y-r*.51,x+r*.42,y-r*.91);
  c.fill();
}
function sparkle(c,x,y,r,col) {
  c.fillStyle=col;c.beginPath();c.moveTo(x,y-r);
  c.quadraticCurveTo(x+r*.12,y-r*.13,x+r,y);c.quadraticCurveTo(x+r*.12,y+r*.13,x,y+r);
  c.quadraticCurveTo(x-r*.12,y+r*.13,x-r,y);c.quadraticCurveTo(x-r*.12,y-r*.13,x,y-r);c.fill();
}
const phase=(c,x,y,r,stage,ink)=>{
  c.strokeStyle=ink;c.fillStyle=ink;c.lineWidth=r*.15;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();
  if(stage===0)return;
  if(stage===1){c.beginPath();c.arc(x,y,r,-Math.PI/2,Math.PI/2);c.bezierCurveTo(x+r*.82,y+r*.48,x+r*.82,y-r*.48,x,y-r);c.fill();}
  if(stage===2){c.beginPath();c.arc(x,y,r,-Math.PI/2,Math.PI/2);c.closePath();c.fill();}
  if(stage===3){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
};
function catSeal(c,x,y,r) {
  c.save();c.translate(x,y);c.scale(r/20,r/20);
  c.beginPath();c.moveTo(-16,-4);c.quadraticCurveTo(-16,-14,-12,-18);
  c.quadraticCurveTo(-9,-21,-3,-12);c.quadraticCurveTo(0,-13,4,-12);
  c.quadraticCurveTo(11,-23,14,-17);c.quadraticCurveTo(17,-10,16,-3);
  c.quadraticCurveTo(22,-7,20,-2);c.lineTo(17,1);c.quadraticCurveTo(23,0,20,4);
  c.lineTo(16,6);c.bezierCurveTo(13,19,-12,20,-16,6);
  c.quadraticCurveTo(-23,5,-19,2);c.lineTo(-16,1);
  c.quadraticCurveTo(-23,-5,-18,-4);c.closePath();c.fillStyle=C.honey;c.fill();
  c.strokeStyle=C.ink;c.lineWidth=1.35;c.stroke();mark(c,0,4,.9);c.restore();
}
const isAlpha=k=>/^Key[A-Z]$/.test(k.code);
const upper = {Backquote:'\u0060',Digit1:'!',Digit2:'@',Digit3:'#',Digit4:'$',Digit5:'%',Digit6:'^',Digit7:'&',Digit8:'*',Digit9:'(',Digit0:')',Minus:'_',Equal:'+',BracketLeft:'{',BracketRight:'}',Backslash:'|',Semicolon:':',Quote:'"',Comma:'<',Period:'>',Slash:'?'};
const labels={MetaLeft:'⌘',MetaRight:'⌘',Power:'⏻',Tab:'Tab',ShiftLeft:'Shift',ShiftRight:'Shift',Escape:'Esc',Backspace:'Delete',CapsLock:'Caps',Enter:'Enter',Backslash:'\\',Quote:"'"};
function legend(c,s,x,y,size,color,align='left',weight=550){
  c.font=weight+' '+size+'px "Segoe UI", "Microsoft YaHei UI", sans-serif';
  c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(s,x,y);
}
function paintCap(c,k,x,y,w,h) {
  const unit=h/100;
  c.save();c.translate(x,y);c.scale(unit,unit);w/=unit;h=100;
  const esc=k.code==='Escape',enter=k.code==='Enter',space=k.code==='Space',arrow=k.code.startsWith('Arrow');
  const frow=/^F\d+$/.test(k.code);
  const functional=!frow&&!isAlpha(k)&&!upper[k.code];
  const tone=esc?C.dusk:enter?C.amber:space?'#f2ce87':arrow?'#ccd0da':k.code==='Power'?'#edbd87':functional?'#efdfbd':frow?'#f6e8cb':C.cream;
  c.fillStyle=tone;c.fillRect(-4,-4,w+8,h+8);
  // The border is printed within the existing flat key top.
  c.beginPath();c.roundRect(2.4,2.4,w-4.8,h-4.8,10);
  c.lineWidth=2.5;c.strokeStyle=esc?'#42475b':'#a18a71';c.stroke();
  c.beginPath();c.roundRect(5.4,5.4,w-10.8,h-10.8,7.8);
  c.lineWidth=1.6;c.strokeStyle=esc?'#8991a7':'#fff6e1';c.stroke();
  if(space){
    catSeal(c,38,51,23);legend(c,'黄月',76,52,29,C.ink,'left',650);
    const start=w*.40, end=w*.86,spacing=(end-start)/4;
    c.strokeStyle='#b2935d';c.lineWidth=1;c.beginPath();c.moveTo(start-25,51);c.lineTo(end+26,51);c.stroke();
    [0,1,2,3,2].forEach((v,i)=>{const cx=start+i*spacing;c.fillStyle=tone;c.fillRect(cx-12,39,24,24);
      c.save();c.translate(cx,51);if(i===4)c.scale(-1,1);phase(c,0,0,10,v,C.ink);c.restore();});
    sparkle(c,w-35,49,7,C.ink);
  }else if(esc){
    crescent(c,33,42,17,C.ivory);sparkle(c,53,30,5,C.honey);
    legend(c,'Esc',w-13,73,21,C.ivory,'right',500);
  }else if(k.code==='Power'){
    const cx=w/2; c.strokeStyle=C.ink;c.lineWidth=4;c.lineCap='round';c.beginPath();c.arc(cx,54,17,-.32*Math.PI,1.32*Math.PI);c.stroke();c.beginPath();c.moveTo(cx,31);c.lineTo(cx,52);c.stroke();
  }else if(enter){
    crescent(c,31,39,15,C.ink);sparkle(c,52,32,4,C.ink);
    legend(c,'Enter',w-16,68,26,C.ink,'right');
  }else if(arrow){
    const rot={ArrowUp:0,ArrowDown:Math.PI,ArrowLeft:-Math.PI/2,ArrowRight:Math.PI/2}[k.code];
    c.save();c.translate(w/2,50);c.rotate(rot);c.strokeStyle='#485066';c.lineWidth=4;c.lineCap='round';c.lineJoin='round';
    c.beginPath();c.moveTo(0,15);c.lineTo(0,-14);c.lineTo(-10,-3);c.moveTo(0,-14);c.lineTo(10,-3);c.stroke();c.restore();
  }else if(isAlpha(k)){
    legend(c,k.label,16,40,43,C.ink);
    if(k.code==='KeyF'||k.code==='KeyJ')mark(c,w*.68,73,2.65,k.code==='KeyF'?[-1]:[1]);
  }else if(upper[k.code]){
    legend(c,k.code==='Backquote'?'~':upper[k.code],17,27,22,'#8e7059');
    legend(c,k.code==='Backquote'?'\u0060':(labels[k.code]??k.label),17,68,32,C.ink);
  }else if(frow){
    const n=Number(k.code.slice(1)),waxing=n<=6, stage=[0,1,2,2,3,3,3,2,2,1,1,0][n-1];
    c.save();c.translate(w/2,30);if(!waxing)c.scale(-1,1);
    phase(c,0,0,7,stage,'#997c54');c.restore();
    legend(c,k.label,w/2,67,27,C.ink,'center');
  }else legend(c,labels[k.code]??k.label,14,58,25,C.ink);
  c.restore();
}
function paintDeck(w,d) {
  const image=document.createElement('canvas');image.width=2560;image.height=Math.round(2560*d/w);
  const c=image.getContext('2d'),W=image.width,H=image.height,u=W/1400;
  c.scale(u,u);const h=H/u;
  c.fillStyle='#4c4c59';c.fillRect(0,0,1400,h);
  c.strokeStyle='#bda47c';c.lineWidth=1.8;c.strokeRect(4.5,4.5,1391,h-9);
  c.fillStyle='#747588';c.beginPath();c.roundRect(9,9,1382,h-18,11);c.fill();
  c.strokeStyle='#393944';c.lineWidth=2;c.stroke();
  c.fillStyle='#d8cbb6';c.beginPath();c.roundRect(17,17,1366,h-34,8);c.fill();
  c.strokeStyle='#e7d6ab';c.lineWidth=2;c.stroke();
  // Etched groups sit in the exposed shoulders of the keyboard housing.
  function orbits(x,y,flip){
    c.save();c.translate(x,y);c.scale(flip,1);c.strokeStyle='#99805c';c.lineWidth=1.65;
    for(let i=0;i<3;i++){
      c.beginPath();c.moveTo(0,9+i*5);
      c.bezierCurveTo(13,9+i*4,23,3+i*4,38-i*7,-5+i*5);c.stroke();
    }
    sparkle(c,48,-5,5,'#9c7a46');c.restore();
  }
  orbits(29,37,1);orbits(1371,37,-1);
  // Keep the front lip legible when seen from the player's seat.
  c.strokeStyle='#817967';c.lineWidth=1;
  for(const flip of [-1,1]){
    c.save();c.translate(700,h-23);c.scale(flip,1);
    c.beginPath();c.moveTo(12,0);c.lineTo(217,0);c.stroke();
    sparkle(c,224,0,3.6,'#836a4e');c.restore();
  }
  sparkle(c,700,h-23,4,'#836a4e');
  const texture=new THREE.CanvasTexture(image);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  return texture;
}
export async function loadKeyboard(board) {
  const {scene}=await new GLTFLoader().loadAsync(keyboardUrl);
  const authored=scene.getObjectByName('Keyboard_Study');
  if(!authored)throw Error('键盘底座缺失');
  board.add(scene);
  // Desk placement only. The shared GLB and local key travel stay in millimetres.
  scene.matrixAutoUpdate=false;
  scene.matrix.set(
    -BOARD_SCALE, 0, 0, KEYBOARD_ORIGIN[0],
    0, BOARD_SCALE, BOARD_RISE, KEYBOARD_ORIGIN[1],
    0, 0, -BOARD_DEPTH, KEYBOARD_ORIGIN[2],
    0, 0, 0, 1
  );
  const w=15*UNIT_MM,d=6*UNIT_MM;
  const canvas=document.createElement('canvas');canvas.width=3072;
  const scale=canvas.width/w;canvas.height=Math.round(d*scale);
  const ctx=canvas.getContext('2d');ctx.fillStyle='#eddfca';ctx.fillRect(0,0,canvas.width,canvas.height);
  for(const k of KEY_LAYOUT)paintCap(ctx,k,k.left*scale,k.top*scale,k.w*scale,k.d*scale);
  const print=new THREE.CanvasTexture(canvas);print.colorSpace=THREE.SRGBColorSpace;print.anisotropy=4;
  const uniforms={atlas:{value:print},deck:{value:paintDeck(w+24,d+24)},area:{value:new THREE.Vector2(w,d)}};
  const vertex=[
    'varying vec3 p; varying vec3 shade; void main(){p=position;shade=color;',
    'gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}'
  ].join('\n');
  const fragment=[
    'uniform sampler2D atlas; uniform sampler2D deck;uniform vec2 area;uniform float housing;uniform float held;',
    'varying vec3 p;varying vec3 shade;',
    'void main(){vec2 uv=p.xz/area;vec2 caseUV=(p.xz+12.)/(area+24.);',
    'vec3 painted=texture2D(atlas,vec2(uv.x,1.-uv.y)).rgb;',
    'float light=dot(shade,vec3(.2126,.7152,.0722));',
    'if(housing>.5){painted=texture2D(deck,vec2(caseUV.x,1.-caseUV.y)).rgb;',
    'if(p.y<8.){painted=mix(vec3(.095,.103,.14),vec3(.26,.24,.22),smoothstep(-2.,8.,p.y));',
    'painted=mix(painted,vec3(.65,.45,.22),smoothstep(3.,3.4,p.y)*(1.-smoothstep(4.2,4.6,p.y)));}}',
    'else{painted=mix(painted,vec3(.91,.36,.13),.35*held);}',
    'gl_FragColor=vec4(painted*(.54+.46*clamp(light,0.,1.)),1.);',
    '#include <colorspace_fragment>','}'
  ].join('\n');
  function enamel(isHousing){
    return new THREE.ShaderMaterial({
      uniforms:{...uniforms,housing:{value:isHousing?1:0},held:{value:0}},
      vertexColors:true,vertexShader:vertex,fragmentShader:fragment,side:THREE.DoubleSide
    });
  }
  const outline=new THREE.LineBasicMaterial({color:0x725b4c,transparent:true,opacity:.37,depthWrite:false});
  const caps=[],pickable=[];
  function finish(node,isHousing){
    let surface;
    for(const mesh of node.children){
      if(mesh.isLineSegments){mesh.material=outline;continue;}
      if(!mesh.isMesh)continue;
      if(!mesh.geometry.getAttribute('color')){mesh.visible=false;continue;}
      mesh.material=enamel(isHousing);surface=mesh;
    }
    if(!surface)throw Error('键盘表面缺失：'+node.name);
    return surface;
  }
  const base=finish(authored.getObjectByName('Housing'),true);
  pickable.push(base);
  for(const k of KEY_LAYOUT){
    const node=authored.getObjectByName(k.code);
    if(!node)throw Error('键位缺失：'+k.code);
    const mesh=finish(node,false);mesh.userData.code=k.code;pickable.push(mesh);
    caps.push({node,mat:mesh.material,key:k,rest:node.position.y,depth:0});
  }
  return {scene,pickable,dispose(){
    print.dispose();
    uniforms.deck.value.dispose();
  },update(pressures){
    for(const entry of caps){
      const v=pressures?.[entry.key.code]??0;
      if(v===entry.depth)continue;
      entry.depth=v;
      entry.node.position.y=entry.rest-v*entry.key.travel/BOARD_SCALE;
      entry.mat.uniforms.held.value=v;
    }
  }};
}
export function makeTailFinish(){
  const img=document.createElement('canvas');img.width=img.height=256;const ctx=img.getContext('2d');
  ctx.fillStyle='#616982';ctx.fillRect(0,0,256,256);ctx.strokeStyle='#f2d69d';ctx.lineWidth=4;
  ctx.beginPath();ctx.arc(128,128,108,0,Math.PI*2);ctx.stroke();crescent(ctx,115,120,49,'#f8d990');
  sparkle(ctx,163,103,12,'#f8d990');
  const tex=new THREE.CanvasTexture(img);tex.colorSpace=THREE.SRGBColorSpace;
  const side=new THREE.MeshBasicMaterial({color:0x796a65});
  return [side,new THREE.MeshBasicMaterial({map:tex}),side];
}
