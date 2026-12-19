import {ACTIONS,steady,seatedTransition,gallop,walk,earPhrase,idle,foldBody,sleepWake,stretch,sideSleep} from './body.mjs';
import {clamp,mix,ramp,phase,add,sub,bind,world,pad,edit,solvePad} from './limbs.mjs';
import {mouseContact} from './mouse-contact.mjs';
import {demoDesk,KEY_TRAVEL} from './desk.mjs';
export {ACTIONS} from './body.mjs';
export {configureRig} from './limbs.mjs';
export {KEY_LAYOUT,KEY_TRAVEL,TAIL_KEY,MOUSE_GEOMETRY,createDeskInput} from './desk.mjs';
const byId=new Map(ACTIONS.map(a=>[a.id,a]));
const sides=['L','R'],PI=Math.PI;
const rot=(s,n,x=0,y=0,z=0)=>edit(s,n,{r:[x,y,z]});
const shift=(s,n,x=0,y=0,z=0)=>edit(s,n,{t:[x,y,z]});
const bell=(t,center,width)=>Math.exp(-(((t-center)/width)**2));
function pickup(s,t,c){
  const under=c.grip!=='scruff',startPose=c.startPose??0;
  const k=ramp(t,0,.48),dangle=ramp(t,.09,.87),legs=ramp(t,.18,.98);
  const supplied=c.dragX!==undefined||c.dragY!==undefined;
  const sway=supplied?clamp(c.dragX||0,-1,1):.56*Math.sin(4.9*t)*ramp(t,.38,.9)*Math.exp(-.22*t);
  const pitch=supplied?clamp(c.dragY||0,-1,1):.28*Math.sin(4.2*t-.5)*k;
  // Retain some of the accepted seated haunch shape as the hind paws unload.
  // Straightening all the way to the standing endpoint elongates the silhouette.
  s.pose=mix(startPose,under?.38:.32,ramp(t,.05,.83));
  const rise=clamp(c.height??.125,0,.27);
  const settling=Math.max(0,t-.64);
  const swing=.047*Math.sin(settling*9)*Math.exp(-4.7*settling);
  const tilt=(under?.72:.90)*dangle+swing-.09*pitch*dangle;
  const lumbar=(under?.10:.09)*dangle,thoracic=(under?.17:.14)*dangle;
  const chestPitch=tilt-lumbar-thoracic;
  // The suspended tilt also carries the skin attached to the root.
  rot(s,'root',-tilt,0,-.13*sway*dangle);
  rot(s,'spine',lumbar,0,.065*sway*dangle);
  rot(s,'chest',thoracic);
  rot(s,'neck',.74*chestPitch,.12*sway,.05*sway);
  rot(s,'head',.15*chestPitch);
  for(const side of sides){
    const sign=side==='L'?1:-1;
    rot(s,'foreUpper.'+side,.88*chestPitch+(under?-.55:.04)*k,.05*sign*dangle,(under?.32:-.09)*sign*k+.15*sway);
    rot(s,'foreLower.'+side,(under?.47:-.10)*legs+.10*pitch,0,.15*sway);
    rot(s,'forePaw.'+side,.11*legs+.07*pitch,0,.06*sway);
    // The seated shape already bends the stifle. Let the hind legs swing
    // from the hips without folding the loaded skin over the hocks again.
    rot(s,'hindUpper.'+side,((under?.29:.30)+.03*pitch)*legs,0,(.04*sign+.043*sway)*legs);
    rot(s,'hindLower.'+side,(.02+.025*pitch)*legs);
    rot(s,'hindPaw.'+side,.14*legs);
  }
  // The rig is pelvis-first. Translate the resulting chain back to its point
  // of support so rotating the rump cannot swing the shoulders away from the grip.
  const anchor=under?'chest':'neck';
  const target=bind(anchor,startPose);
  target[1]+=rise*k+(under?.145:.134)*dangle;
  edit(s,'root',{t:sub(target,world(s,anchor).p)});
  s.face.widen=.35*k;s.face.tracking=.74;s.ears.listen=.34*sway;
  s.face.emotion='curious';s.face.emotionStrength=.70*k;
  if(c.dizzy){s.face.tracking=0;s.face.gaze=[.6*Math.sin(t*10),.39*Math.cos(t*10)];s.ears.fold=.42;}
  // The tail already follows the hanging pelvis. Only relax its local curve.
  s.tail.drop=.16*dangle;s.tail.swing=-.58*sway;s.tail.energy=.36;
  s.phase=underarmName(c.grip);
}
function underarmName(grip){return grip==='scruff'?'颈后悬垂':'腋下托起';}
function landing(s,t,c){
  const h=clamp(c.height??.125,0,.35),impact=Math.sqrt(2*h/3.4);
  const y=Math.max(0,h-1.7*t*t),age=t-impact;
  const absorb=age<0?0:Math.exp(-age*7.6)*Math.sin(Math.min(age*14.7,PI));
  const settle=ramp(t,impact+.09,1.22);
  s.pose=settle;shift(s,'root',0,y,0);
  shift(s,'chest',0,-.035*absorb,0);rot(s,'neck',.12*absorb);
  s.props.effects.dust=phase(t,impact,impact+.04,impact+.07,impact+.37);
  if(age>=0)for(const side of sides)solvePad(s,'fore',side,pad('fore',side,s.pose),[0,0,0],true);
  s.tail.lift=.34*absorb;s.ears.fold=.31*absorb;s.phase=age<0?'下落':age<.26?'掌底接地':'坐稳';
}
function touch(s,t,c){
  s.pose=c.pose??c.startPose??1;const region=c.region||'nose',side=c.side==='R'||c.hitSide<0?-1:1;
  s.phase=region;
  if(region==='head'||region==='chin'){
    const strength=c.rub===undefined?phase(t,0,.55,1.77,2.63):clamp(c.rub)*ramp(t,0,.27);
    s.face.blink=strength;s.face.squint=.48*strength;s.ears.fold=.28*strength;
    s.face.emotion='happy';s.face.emotionStrength=strength;
    rot(s,'neck',(region==='chin'?-.20:.07)*strength,0,.064*side*strength);
    s.props.effects[region==='chin'?'heart':'purr']=strength;
  }else if(region==='nose'){
    const focus=phase(t,0,.16,.51,.68),sneeze=bell(t,.79,.072)-.38*bell(t,.96,.13);
    s.face.noseFocus=focus;s.face.tracking=1-focus;
    s.face.blink=phase(t,.55,.68,.87,1.08);
    rot(s,'neck',.195*sneeze-.085*focus);rot(s,'chest',.084*sneeze);
    s.ears.fold=.40*Math.max(0,sneeze);s.props.effects.sneeze=Math.max(0,sneeze);
  }else if(region==='tail'){
    const angry=(c.tailTaps??1)>=3||c.angry,k=phase(t,0,.12,angry?1.07:.40,angry?2.15:.98);
    if(angry){s.face.emotion='angry';s.face.emotionStrength=k;}
    rot(s,'neck',.045*k,.31*side*k,-.055*side*k);
    s.face.gaze=[side*.91*k,-.18*k];s.face.tracking=1-k;
    s.tail.swing=side*(angry?.76:.50)*k;s.tail.lift=(angry?.47:.22)*k;
    s.tail.energy=(angry?.96:.38)*k;s.ears.fold=(angry?.77:.21)*k;
  }else{
    const recoil=Math.sin(t*17)*Math.exp(-5.8*t);
    rot(s,'chest',0,.034*side*recoil,-.082*side*recoil);
    if((c.seed??0)%3!==1)s.ears.listen=.50*side*phase(t,.07,.14,.19,.40);
  }
  for(const paw of sides)solvePad(s,'fore',paw,pad('fore',paw,s.pose),[0,0,0],true);
}
function edge(s,t,c){
  s.pose=1;const grip=ramp(t,0,.39);
  const localHeight=.327,grips=sides.map((side,i)=>[(i===0?1:-1)*.205,localHeight,.143]);
  for(const [i,side] of sides.entries()){
    const u=ramp(t,.072*i,.32+.072*i),base=pad('fore',side,1);
    // Open each paw outwards on the way up. Passing directly under the
    // shoulder made the elbow reverse abruptly halfway to the ledge.
    const g=base.map((v,j)=>mix(v,grips[i][j],u)),arc=Math.sin(PI*u);
    g[0]+=(i===0?1:-1)*.055*arc;g[1]+=.024*arc;
    solvePad(s,'fore',side,g,[-.78*u,0,(i===0?1:-1)*.10*u],u>=.999,{followReach:true});
  }
  const tt=t%7.2,look=.49*Math.sin(t*1.15)*grip;
  rot(s,'neck',-.047*grip,.12*look,.024*Math.cos(1.6*t)*grip);
  s.ears.listen=(phase(tt,1.17,1.26,1.31,1.62)-.57*phase(tt,1.53,1.62,1.70,1.90)
            +.83*phase(tt,4.03,4.12,4.19,4.47))*grip;
  s.face.gaze=[look,.14*grip];s.face.tracking=.88;s.face.blink=phase(tt,3.13,3.24,3.29,3.51);
  s.tail.still=.84;s.props.edge={side:c.edge||'bottom',along:clamp(c.along??.5),grip,localHeight,grips};
  s.phase=grip>.995?'双掌扣稳':'一前一后搭边';
}
// Reserve the long reach for the torso. A shoulder glide stays below one fifth
// of Huangyue's seated upper + lower foreleg length (0.211).
const typingReach={shoulderTravel:.038,followReach:true};
function typing(s,id,t,c){
  s.pose=1;
  const data=c.desk||demoDesk(t),strokes=data.strokes||[];
  const hands=strokes.filter(k=>k.actor!=='tail');
  const mass=hands.reduce((a,k)=>a+k.weight,0);
  const x=hands.reduce((a,k)=>a+k.weight*k.target[0],0)/Math.max(1,mass);
  const active=Math.min(1,mass),lean=id==='typeLean',hop=id==='typeHop';
  const dz=hands.reduce((a,k)=>a+k.weight*clamp((k.target[2]-.13)/.11),0)/Math.max(1,mass);
  const basePitch=lean?.095:0,pitch=basePitch+active*(lean?.115:.14)+.08*dz;
  // A second paw reaching across the centre needs support from the torso.
  // Move the seat only for that reach, preserving the centred single-key poses.
  let cross=0;
  for(const k of hands){
    const sign=k.actor==='L'?1:-1;
    cross-=sign*k.weight*Math.max(0,-sign*k.target[0]-.018);
  }
  // Simultaneous reaches towards opposite corners share a forward lean.
  const spread=hands.length===2?ramp(Math.abs(hands[0].target[0]-hands[1].target[0]),.45,.68)
    *hands[0].weight*hands[1].weight:0;
  const offset=hop?x*.71:cross*.52;
  shift(s,'root',offset,hop?.023*Math.sin(PI*active):0,.032*spread);
  rot(s,'spine',pitch*.62,.37*x,-.32*x);
  rot(s,'chest',pitch*.38,.28*x,-.42*x);
  shift(s,'chest',x*(hop?.08:.20),-.008*active-.023*spread,.027*active+.026*dz+.020*spread);
  rot(s,'neck',-.40*pitch,-.11*x,.05*x);
  for(const side of sides){
    const stroke=hands.find(k=>k.actor===side);
    const home=add(pad('fore',side,1),[offset,0,0]);
    if(lean){home[1]+=.044;home[2]+=.035;}
    if(stroke){
      const target=stroke.target.slice();target[1]-=(stroke.travel??KEY_TRAVEL)*stroke.depth;
      const w=stroke.weight,p=home.map((v,j)=>mix(v,target[j],w));
      p[1]+=stroke.lift;
      const shoulder=world(s,'foreUpper.'+side).p;
      const reach=clamp((p[0]-shoulder[0])*4.2,-.95,.95);
      const extend=clamp((p[2]-shoulder[2]-.045)*3.2,0,.48);
      const wrist=[mix(lean?.16:0,.026-extend,w)+.26*Math.sin(PI*w),0,reach*w];
      solvePad(s,'fore',side,p,wrist,stroke.planted,typingReach);
    }else solvePad(s,'fore',side,home,[lean?.16:0,0,0],!lean,typingReach);
  }
  const tail=strokes.find(k=>k.actor==='tail');
  if(tail){
    // Aim the centre above the switch so the underside of the rounded tail
    // lands on the key face. The hop changes the pelvis-to-switch angle.
    s.tail.target=tail.target.slice();
    s.tail.target[1]+=(hop?.052:.057)-(tail.travel??KEY_TRAVEL)*tail.depth;
    s.tail.targetWeight=tail.weight;
  }
  s.face.gaze=[clamp(x*3.2,-1,1),-.42*active];s.face.tracking=1-.80*active;
  s.ears.alert=.35*active;s.props.keyboard=true;s.props.keys=data.keys||{};
  s.props.tailKey=data.tailKey||0;s.props.strokes=strokes;s.phase=active>.02?'落键与回收':'候键';
}
function mouse(s,t,c){
  s.pose=1;const data=c.desk||demoDesk(t,true),m=data.mouse;
  const u=m.reach;
  rot(s,'spine',.12*u,-.05*u,.065*u);shift(s,'chest',-.034*u,-.009*u,.029*u);
  rot(s,'neck',-.065*u,-.085*u,-.025*u);
  const rest=pad('fore','R',1),surface=mouseContact(m);
  const g=rest.map((v,i)=>mix(v,surface[i],u));g[1]+=.052*Math.sin(PI*u);
  solvePad(s,'fore','R',g,[.27*u,-.14*u,.10*(m.right-m.left)],u>=.999);
  solvePad(s,'fore','L',pad('fore','L',1),[0,0,0],true);
  s.props.mouse={...m,y:surface[1]};s.face.gaze=[-.31*u,-.32*u];s.face.tracking=1-.62*u;
  s.phase=u>.99?'搭住鼠背':u>.005?'抬腕越过鼠背':'直坐';
}
export function sampleAction(id,time,ctx={}){
  const action=byId.get(id);
  if(!action)throw new RangeError('Unknown cat action: '+id);
  const raw=Math.max(0,Number.isFinite(time)?time:0);
  // Dynamic inputs use absolute desk time. Rest holds keep breathing indefinitely.
  const t=action.loop?raw%action.duration:raw;
  const state={pose:0,bones:{},face:{},ears:{},tail:{},props:{effects:{}},contacts:{},phase:action.label};
  switch(id){
    case 'stand': steady(state,t,.40);break;
    case 'sitSlow': case 'sitFast': case 'rise':seatedTransition(state,t,id==='sitFast',id==='rise',ctx);break;
    case 'run':gallop(state,t,ctx);break;
    case 'walk':walk(state,t);break;
    case 'ears':state.pose=ctx.startPose??1;earPhrase(state,t,ctx.earMode);break;
    case 'sitIdle':idle(state,t,ctx);break;
    case 'loaf':case 'tuck':foldBody(state,t,id==='tuck');break;
    case 'sleep':case 'wake':sleepWake(state,t,id==='wake');break;
    case 'stretch':stretch(state,t);break;
    case 'sideSleep':case 'roll':sideSleep(state,t,id==='roll');break;
    case 'pickup':pickup(state,t,ctx);break;
    case 'land':landing(state,t,ctx);break;
    case 'touch':touch(state,t,ctx);break;
    case 'edge':edge(state,t,ctx);break;
    case 'typeUpright':case 'typeLean':case 'typeHop':typing(state,id,t,ctx);break;
    case 'mouse':mouse(state,t,ctx);break;
  }
  return state;
}
