import {ACTIONS,sampleAction,createDeskInput,configureRig} from '../动作/actions.mjs';
import {createParts} from '../部位/parts.mjs';
import {PART_PRESETS,partIntent,deskEarIntent} from '../部位/presets.mjs';
import {createDeskEars} from '../../../../packages/engine/src/desk-ears.ts';
import {createFloorSampler,requiredFloorLift} from '../动作/floor.mjs';
import {Skeleton} from './skin.mjs';
import {strideWeights,blendStride} from '../绑定/stride-shapes.mjs';
import {actualPad,ramp} from '../动作/limbs.mjs';

export const byId=new Map(ACTIONS.map(a=>[a.id,a]));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x,0,1);return x*x*x*(10+x*(-15+6*x));};
const plural=(a,b)=>new Set([...Object.keys(a||{}),...Object.keys(b||{})]);
function lowestPad(sample){
  return Math.min(...['fore','hind'].flatMap(kind=>['L','R'].map(side=>actualPad(sample,kind,side)[1])));
}
function mixBones(a,b,m) {
  const out={};
  for(const n of plural(a,b)) {
    const v=a?.[n]||{},w=b?.[n]||{},bone={};out[n]=bone;
    for(const k of plural(v,w)) {
      if(!['r','t','s'].includes(k))continue;
      const start=v[k]||(k==='s'?[1,1,1]:[0,0,0]),end=w[k]||(k==='s'?[1,1,1]:[0,0,0]);
      bone[k]=start.map((s,i)=>{
        let diff=end[i]-s;if(k==='r')diff=Math.atan2(Math.sin(diff),Math.cos(diff));
        return s+m*diff;
      });
    }
  }
  return out;
}
export function layerBones(body,parts) {
  const bones={...body};
  for(const [name,add] of Object.entries(parts||{})){
    const base=body[name]||{},bone={...base};bones[name]=bone;
    for(const k of Object.keys(add)){
      if(!['r','s','t'].includes(k)) continue;
      const def=k==='s'?1:0;bone[k]=add[k].map((v,i)=>k==='s'?v*(base[k]?.[i]??def):v+(base[k]?.[i]??def));
    }
  }
  return bones;
}
export class Performance {
  constructor(rig,initial='stand') {
    this.rig=rig;configureRig(rig);this.skeleton=new Skeleton(rig);this.floorHeight=createFloorSampler(rig);
    this.parts=createParts();this.expression='auto';this.partPreviews={ears:null,tail:null};this.desk=createDeskInput();
    this.deskEars=createDeskEars();
    this.time=0;this.local=0;this.id=initial;this.options={};
    this.gaze=[0,0];this.pointerActive=false;this.held=new Set();this.blocked=new Set();
    this.resumeAfterDrop=null;this.drag=[0,0];this.tailHits=[];this.trace=[];this.seenDesk=false;this.demo=true;this.seed=9807;
    this.base=null;this.current=null;this.transition=null;this.pending=null;
    this.dropHeight=null;
    this.update(0,false);
  }
  record(kind,detail={}){this.trace.push({t:+this.time.toFixed(4),kind,id:this.id,...detail});if(this.trace.length>1000)this.trace.shift();}
  setExpression(id,immediate=false){
    this.expression=id;this.parts.setExpression(id,immediate);
    if(immediate)this.update(0,false);
  }
  setPartPreview(part,id){
    const preset=PART_PRESETS[part]?.find(p=>p.id===id);
    if(!preset)return false;
    const previous=this.partPreviews[part];
    const sourceTail=this.base?.tail;
    const handoff=part==='tail' && previous && (previous.preset.intro || previous.from || (preset.intro && previous.preset.intent));
    if(handoff){
      const from=partIntent(previous,this.time,sourceTail);
      // A side-to-side change starts with a loaded tail. Sweep behind the
      // rump at that height and skip the neutral-to-side entry of the new clip.
      this.partPreviews[part]={preset,start:this.time,from,blendTime:1.35,
        phaseOffset:preset.intro && (previous.preset.intro || Math.abs(from.side??0)>.18)?preset.intro:0};
    }else this.partPreviews[part]=preset.intent?{preset,start:this.time}:null;
    return true;
  }
  context(){return {startPose:this.initialPose,...this.options,rig:this.rig,actionId:this.id,time:this.time,localTime:this.local,gaze:this.gaze,pointerActive:this.pointerActive,dragX:this.drag[0],dragY:this.drag[1],seed:this.seed,...((this.seenDesk||!this.demo)?{desk:this.desk.sample(this.time)}:{})};}
  change(id,options={},mode='select') {
    if(!byId.has(id))return false;
    const old=this.id,oldDesk=old.startsWith('type')||old==='mouse';
    this.dropHeight=id==='land'&&old==='pickup'&&this.current?Math.max(0,lowestPad(this.current)):null;
    const impact=this.dropHeight===null?0:Math.sqrt(2*this.dropHeight/3.4);
    if(mode==='physical-grab'&&oldDesk)this.resumeAfterDrop=old;
    else if(mode==='select')this.resumeAfterDrop=null;
    if(oldDesk){
      this.desk.interrupt(this.time);
      for(const code of this.held)this.blocked.add(code);
    }
    this.id=id;this.local=0;this.options={...options};this.pending=null;
    if(this.dropHeight!==null)this.options.height=this.dropHeight;
    this.transition=this.base?{from:this.base,age:0,duration:this.dropHeight!==null?impact+.32:(id==='pickup'||id==='land'?.22:id==='edge'?.32:id==='touch'?.20:.44)}:null;
    if(old==='pickup'&&id!=='pickup')this.drag=[0,0];
    this.initialPose=this.base?.pose??0;
    this.record(mode,{from:old,to:id});return true;
  }
  request(id,options={},mode='select') {
    if(this.id==='sleep'&&id!=='sleep'&&id!=='wake'&&id!=='pickup'){
      this.change('wake',{},'wake-before');this.pending={id,options};return true;
    }
    if(this.id==='run'&&id!=='run'&&id!=='pickup'&&this.base?.props?.airborne) {
      this.pending={id,options};this.record('defer-flight',{to:id});return true;
    }
    return this.change(id,options,mode);
  }
  key(code,down,repeat=false){
    if(!down){this.held.delete(code);this.blocked.delete(code);this.desk.key(code,false,this.time);this.record('key-up',{code});return;}
    if(repeat||this.held.has(code)||this.blocked.has(code))return;
    if(this.id==='mouse')this.change('typeUpright',{},'keyboard-takeover');
    if(!this.id.startsWith('type'))return;
    this.held.add(code);this.seenDesk=true;this.desk.key(code,true,this.time);this.record('key-down',{code});
  }
  mouse(x,y,buttons){if(this.id==='mouse'){this.seenDesk=true;this.desk.mouse(x,y,buttons,this.time);}}
  touch(region,hitSide=1,gesture='tap'){
    if(this.id==='sleep'){this.request('wake');return;}
    if(this.id==='sideSleep'){this.request('roll');return;}
    if(this.id==='edge'||this.id==='pickup')return;
    const lastPose=this.current?.pose??0;
    let taps=0;
    if(region==='tail'){
      this.tailHits=this.tailHits.filter(t=>this.time-t<=6+1e-8);this.tailHits.push(this.time);taps=this.tailHits.length;if(taps>=3)this.tailHits=[];
    }else this.tailHits=[];
    this.request('touch',{region,hitSide,side:hitSide>0?'L':'R',tailTaps:taps,gesture,pose:lastPose},'physical-touch');
  }
  cancel(){
    this.desk.cancel(this.time);this.held.clear();this.blocked.clear();this.tailHits=[];
    this.pointerActive=false;this.drag=[0,0];
    if(this.id==='pickup')this.change('land',{},'cancel-drop');
    else if(this.id==='touch')this.change(this.current.pose>.5?'sitIdle':'stand',{},'cancel-touch');
    this.record('cancel-input');
  }
  update(dt,automatic=true,desktop=null) {
    this.time+=dt;this.local+=dt;const spec=byId.get(this.id);const ctx=this.context();
    const t=spec.loop?this.local%spec.duration:spec.next?Math.min(this.local,spec.duration):this.local;
    let raw=sampleAction(this.id,t,ctx);let pose=raw.pose??0;
    const atDesk=this.id.startsWith('type')||this.id==='mouse';
    const allow=atDesk&&!this.demo&&!this.partPreviews.ears&&this.expression!=='angry';
    const beat=this.deskEars.advance(dt,allow?desktop:null);
    if(beat)deskEarIntent(raw.ears,beat);
    if(this.id==='touch'&&typeof this.options.pose==='number')pose=this.options.pose;
    raw.strideWeights=strideWeights(raw.stridePhase);
    const tr=this.transition;
    if(tr){tr.age+=dt;const k=smooth(tr.age/tr.duration);pose=tr.from.pose+(pose-tr.from.pose)*k;
      raw={...raw,bones:mixBones(tr.from.bones,raw.bones,k),strideWeights:blendStride(tr.from.strideWeights,raw.strideWeights,k)};
      if(this.dropHeight!==null){
        // Keep the lowest paw on its falling trajectory while the torso unfolds.
        // Otherwise blending back to stand raises the paws a second time in midair.
        const impact=Math.sqrt(2*this.dropHeight/3.4);
        const gap=Math.max(0,this.dropHeight-1.7*t*t);
        const correction=(gap-lowestPad({...raw,pose}))*(1-ramp(t,impact+.05,tr.duration));
        const root=raw.bones.root||{},translation=[...(root.t||[0,0,0])];
        translation[1]+=correction;raw.bones.root={...root,t:translation};
      }
      if(k>=1)this.transition=null;
    }
    this.base={...raw,pose};this.skeleton.solve(pose,raw.bones||{});
    const tailPreview=this.partPreviews.tail;
    if(tailPreview?.from && this.time-tailPreview.start>=tailPreview.blendTime){
      if(tailPreview.preset.intent)tailPreview.from=null;
      else this.partPreviews.tail=null;
    }
    const local=this.parts.update(dt,this.base,{...ctx,pose,localTime:t,partPreviews:this.partPreviews,floorY:0,pelvisMatrix:this.skeleton.matrix('pelvis').elements});
    this.current={...this.base,bones:layerBones(raw.bones||{},local.bones||{}),eyeWeights:local.eyeWeights||{},partDebug:local.debug};
    this.skeleton.solve(pose,this.current.bones);
    const lift=requiredFloorLift(this.floorHeight(pose,this.skeleton.palette));
    this.current.floorLift=lift;
    if(lift>0){
      const root={...this.current.bones.root},translation=[...(root.t||[0,0,0])];translation[1]+=lift;
      this.current.bones={...this.current.bones,root:{...root,t:translation}};
      this.skeleton.solve(pose,this.current.bones);
    }
    if(automatic){
      if(this.pending&&this.id==='run'&&!raw.props?.airborne){const p=this.pending;this.change(p.id,p.options,'grounded');}
      else if(!spec.loop&&this.local>=spec.duration&&(this.pending||spec.next)){
        const next=this.id==='land'&&this.resumeAfterDrop?this.resumeAfterDrop:this.id==='touch'&&this.options.pose<.5?'stand':spec.next;
        if(this.id==='land')this.resumeAfterDrop=null;
        const p=this.pending||{id:next,options:{}};this.change(p.id,p.options,'follow');
      }
    }
    return this.current;
  }
}
