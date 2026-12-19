import * as THREE from 'three';
import motion from './idle-motion.json' with {type:'json'};
import {bindIdleCoat} from './idle-skin.js';
import {bindPinnaFlicks} from './pinna-flick.js';

export const idleNames={tilt:'歪头',ear:'抖耳',blink:'慢眨眼',look:'左右张望',tail:'摆尾'};
export const tailNames={sweep:'单侧轻扫',swish:'折返摆尾',tip:'尾尖轻挑',lift:'抬尾舒展',reach:'展尾轻摆'};
export const idleDuration=24;
const durations={tilt:2.16,ear:1,blink:1.60,look:3.65,rest:1};
function shuffle(values,random){
  const order=[...values];
  for(let i=order.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  return order;
}
function spaceEvents(events,random){
  const gaps=Array.from({length:events.length+1},()=>.65+.85*random());
  const gapScale=(idleDuration-events.reduce((s,e)=>s+e.duration,0))/gaps.reduce((s,g)=>s+g,0);
  let t=0;
  return events.map((event,i)=>{
    event.start=t+gaps[i]*gapScale;t=event.start+event.duration;return event;
  });
}
export function idleRound(previous,random=Math.random){
  const face=shuffle(['tilt','blink','look'],random),last=previous?.gestures.at(-1).kind;
  if(face[0]===last)[face[0],face[1]]=[face[1],face[0]];
  face.splice(1+Math.floor(random()*2),0,'rest');
  const layouts=[[0,2,4],[1,3,5],[0,3,5],[2,4,6],[0,2,5],[1,3,6],[1,4,6]];
  const allowed=layouts.filter(indices=>last!=='ear'||indices[0]!==0);
  const earSlots=allowed[Math.floor(random()*allowed.length)];
  const echoSlot=random()<.75?earSlots[Math.floor(random()*3)]:-1;
  const gestures=Array.from({length:7},(_,i)=>{
    const kind=earSlots.includes(i)?'ear':face.shift();
    return {kind,duration:durations[kind]*(.90+.23*random()),side:random()<.5?-1:1,
      strength:.87+.25*random(),release:.48+.16*random(),echo:i===echoSlot?.28+.08*random():0};
  });
  const order=shuffle(Object.keys(tailNames),random);
  if(order[0]===previous?.tails.at(-1).kind)[order[0],order[1]]=[order[1],order[0]];
  const tails=order.map(kind=>({kind,duration:(motion.gestures[kind].length-1)/motion.rate*(.94+.12*random()),
    side:kind==='reach'?1:random()<.5?-1:1,strength:kind==='reach'?.98+.04*random():.87+.22*random()}));
  return {gestures:spaceEvents(gestures,random).filter(e=>e.kind!=='rest'),tails:spaceEvents(tails,random)};
}
function ease(x){x=Math.min(1,Math.max(0,x));return x*x*x*(10+x*(6*x-15));}
const rise=(p,a,b)=>ease((p-a)/(b-a));
const hold=(p,a,b,c,d)=>rise(p,a,b)-rise(p,c,d);
// Closed-form damped response. A scrubbed frame has the same inertia as
// a frame reached during playback, including the small settling overshoot.
function spring(t,rate,damping){
  if(t<=0)return 0;
  const w=rate*Math.sqrt(1-damping*damping);
  return 1-Math.exp(-rate*damping*t)*(Math.cos(w*t)+rate*damping/w*Math.sin(w*t));
}
export function idleAt(breathTime,round,time=breathTime){
  const current=events=>events.find(e=>time>=e.start&&time<e.start+e.duration);
  const event=current(round.gestures),tail=current(round.tails);
  const t=2*Math.PI*breathTime/3;
  const breath=phase=>(1-Math.cos(phase+.16*(1-Math.cos(phase))+.10*Math.sin(t/2)))*.5;
  const state={event,tail,ribs:breath(t),belly:breath(t-.39),attention:1,tilt:0,neckTilt:0,
    yaw:0,pitch:0,eyeX:0,eyeY:0,blink:0,ear:null,
    swish:tail?{kind:tail.kind,phase:(time-tail.start)/tail.duration,side:tail.side,strength:tail.strength}:null};
  if(!event)return state;
  const p=(time-event.start)/event.duration,s=event.side*event.strength;
  switch(event.kind){
    case 'tilt':{
      const seconds=time-event.start,release=event.release,finish=1-rise(p,.89,1);
      const focus=hold(p,0,.105,release-.08,release+.2);
      const turn=(start,speed,drag,backSpeed)=>finish*(spring(seconds-start,speed,drag)
        -spring((p-release)*event.duration,backSpeed,.78));
      state.attention=1-.46*focus;state.eyeX=.52*s*focus;state.eyeY=.17*focus;
      state.neckTilt=-.055*s*turn(.095,13,.82,8);
      state.tilt=-s*(.232*turn(.15,14,.62,8.3)-.032*hold(p,.31,.45,release,release+.16));
      state.yaw=.078*s*turn(.085,14,.83,9.7);state.pitch=-.046*turn(.13,12,.83,8.4);
      if(seconds<.70)state.ear={index:event.side<0?0:1,phase:seconds/.70,strength:.74};
      break;
    }
    case 'ear':
      state.ear={index:event.side<0?0:1,phase:Math.min(1,p/.62),strength:event.strength,
        echoPhase:event.echo&&p>=event.echo?Math.min(1,(p-event.echo)/.62):0};
      break;
    case 'blink':state.blink=hold(p,.04,.42,.55,.98);break;
    case 'look':{
      const scan=x=>hold(x,0,.14,.38,.55)-.85*hold(x,.40,.56,.76,.97);
      state.attention=1-hold(p,0,.12,.77,1);
      state.eyeX=1.05*s*scan(p);state.eyeY=.13*hold(p,0,.16,.72,.94);
      state.yaw=.29*s*scan(Math.max(0,(p-.047)/.953));
      state.tilt=-state.yaw*.16;
      break;
    }
  }
  return state;
}

// Use the two distinct authored pinna shapes for flicks. Listening and
// relaxing the ears use the face rig without changing the eyes or cheeks.
export function applyDeskEars(pose,beat){
  if(!beat||pose.ear)return;
  const {kind,side,phase,strength,echoPhase,weight}=beat;
  if(kind==='flick'){
    // The folded pinna travels less than the pointed one in this rig.
    pose.ear={index:side>0?1:0,phase,strength:side>0?Math.min(1.07,1.19*strength):strength,echoPhase};
  }else if(kind==='airplane'){
    pose.earFold=.62*weight;
  }else{
    pose.earInterest=(kind==='listen'?.22:.79)*weight;
    pose.earLook=0;
    if(kind==='listen')pose.earListen=side*.68*weight;
  }
}

export function idleRig(root,coat,runCoat){
  const skin=bindIdleCoat(coat,runCoat);
  const rib=root.getObjectByName('RibCage'),shoulders=['ShoulderGlideL','ShoulderGlideR'].map(n=>root.getObjectByName(n));
  const lift=new THREE.Vector3(0,.007,.0045);
  const inLocal=b=>lift.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(b.matrixWorld).invert());
  const ribTravel=inLocal(rib.parent),counter=inLocal(rib).negate();
  const neck=root.getObjectByName('Neck'),neckBefore=new THREE.Quaternion();
  const rollAxis=new THREE.Vector3(0,0,1).applyQuaternion(neck.getWorldQuaternion(new THREE.Quaternion()).invert());
  const ears=bindPinnaFlicks(root);
  const ribBefore=new THREE.Vector3(),shoulderBefore=shoulders.map(()=>new THREE.Vector3());
  return {setVisible:skin.setVisible,apply(time,state,overlay){
    ribBefore.copy(rib.position);rib.position.addScaledVector(ribTravel,state.ribs);
    shoulders.forEach((b,i)=>{shoulderBefore[i].copy(b.position);b.position.addScaledVector(counter,state.ribs);});
    neckBefore.copy(neck.quaternion);neck.rotateOnAxis(rollAxis,state.neckTilt);
    skin.pose(time,state.swish,state.belly,overlay);
    if(state.ear)ears.apply(state.ear);
  },restore(){
    neck.quaternion.copy(neckBefore);
    rib.position.copy(ribBefore);shoulders.forEach((b,i)=>b.position.copy(shoulderBefore[i]));
    ears.restore();
  }};
}
