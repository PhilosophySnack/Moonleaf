import * as THREE from 'three';
import {TAIL_KEY,MOUSE_GEOMETRY} from '../动作/actions.mjs';
import {loadKeyboard,makeTailFinish} from './keyboard-finish.mjs';
import {makeMoonMouse} from './mouse-finish.mjs';
import {MOUSE_SCALE} from '../动作/mouse-contact.mjs';
const flat=color=>new THREE.MeshStandardMaterial({color,roughness:.78,metalness:0});
function block(parent,w,h,d,mat,x,y,z){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);parent.add(m);return m;}
export async function makeProps() {
  const board=new THREE.Group(),mouse=new THREE.Group(),ledge=new THREE.Group();
  const keyboard=await loadKeyboard(board);
  const extra=new THREE.Mesh(new THREE.CylinderGeometry(.030,.034,.013,24),makeTailFinish());board.add(extra);
  let moonMouse;
  mouse.scale.setScalar(MOUSE_SCALE);mouse.rotation.y=Math.PI;
  const ledgeMat=flat(0x596e98),lip=block(ledge,1.48,.035,.102,ledgeMat,0,.48,.16);
  const panel=block(ledge,1.48,.57,.06,flat(0x465a81),0,.181,.15);
  for(const piece of [lip,panel])piece.material.transparent=true;
  function show(p={},id='',dock=null){
    board.visible=!!p.keyboard;mouse.visible=id==='mouse'||Boolean(p.mouse?.reach);
    ledge.visible=!!dock&&dock.amount>.002;
    if(board.visible){
      keyboard.update(p.keys);
      extra.position.set(TAIL_KEY.x,TAIL_KEY.y-.006-(p.tailKey||0)*TAIL_KEY.travel,TAIL_KEY.z);
    }
    if(mouse.visible){
      if(!moonMouse){moonMouse=makeMoonMouse();mouse.add(moonMouse.group);}
      const m=p.mouse||{};
      mouse.position.set(m.x??MOUSE_GEOMETRY.x,0,m.z??MOUSE_GEOMETRY.z);
      moonMouse.update(m.left||0,m.right||0,m.wheel||0);
    }
    if(ledge.visible){const h=dock.height,z=dock.z;
      const alpha=THREE.MathUtils.smoothstep(dock.amount,0,.76);lip.material.opacity=alpha;panel.material.opacity=alpha;
      lip.position.set(0,h-.018,z-.038);panel.position.set(0,h-.32,z-.05);}
  }
  function prepareMouseOutline(renderer,camera){
    if(mouse.visible&&moonMouse)moonMouse.outline.prepare(renderer,camera);
  }
  function dispose(){
    keyboard.dispose();
    moonMouse?.outline.dispose();
  }
  return {show,board,mouse,ledge,keyboard,tailKey:extra,prepareMouseOutline,dispose};
}
