import {clamp,mix,ramp} from './limbs.mjs';

import {KEY_LAYOUT,KEY_TRAVEL} from './keyboard-layout.mjs';
export {KEY_LAYOUT,KEY_TRAVEL};
export const TAIL_KEY={code:'KeyC',label:'C',travel:.006,x:.14,y:.048,z:-.49,width:.055,depth:.052};
export const MOUSE_GEOMETRY={x:-.216,z:.145,minX:-.258,maxX:-.174,minZ:.115,maxZ:.175};
const keys=new Map(KEY_LAYOUT.map(k=>[k.code,k]));
const actors=['L','R','tail'];
export function keyTarget(key,actor){
  // Use the inside of a distant cap so the wrist stays behind the pads.
  const inset=key.width*.30*ramp(Math.abs(key.x),.18,.34);
  const x=key.code==='Space'?clamp(actor==='L'?.068:-.068,key.x-key.width*.36,key.x+key.width*.36):key.x-Math.sign(key.x)*inset;
  return [x,key.y,key.z];
}
export function createDeskInput(){
  const held=new Map(),suppressed=new Set(),busy=new Map(),pending=[];
  const switches=[[],[]];
  let wheelAngle=0;
  let lastPaw='R',lastSpace='R',clock=0;
  let entered=null,leftAt=null,buttons=0,mouseOn=false,from=[0,0],destination=[0,0],moveAt=0;
  function mousePoint(t){
    const u=1-Math.exp(-Math.max(0,t-moveAt)*24);
    return [mix(from[0],destination[0],u),mix(from[1],destination[1],u)];
  }
  function assign(record,t){
    const key=keys.get(record.code);
    let available=actors.filter(actor=>!busy.has(actor));
    if(record.code!=='KeyC')available=available.filter(a=>a!=='tail');
    if(!available.length)return false;
    let actor;
    if(available.includes('L')&&available.includes('R')){
      if(record.code==='Space')actor=lastSpace==='L'?'R':'L';
      else if(Math.abs(key.x)>.031)actor=key.x>0?'L':'R';
      else actor=lastPaw==='L'?'R':'L';
    }else actor=available[0];
    // Keep L on the positive-X side of R, even when the outer key comes last.
    const other=actor==='L'?'R':'L',prior=busy.get(other);
    if(actor!=='tail'&&prior&&record.code!=='Space'&&
      (keyTarget(key,actor)[0]-prior.target[0])*(actor==='L'?1:-1)<0){
      if(prior.start<t)record.takeover=prior;
      prior.actor=actor;
      busy.delete(other);
      busy.set(actor,prior);
      actor=other;
    }
    if(actor!=='tail')lastPaw=actor;
    if(record.code==='Space')lastSpace=actor;
    const land=t+(actor==='tail'?.38:.20+Math.abs(key.x)*.31);
    Object.assign(record,{actor,start:t,land,target:keyTarget(actor==='tail'?TAIL_KEY:key,actor),travel:actor==='tail'?TAIL_KEY.travel:key.travel,release:record.up?land+.084:Infinity});
    busy.set(actor,record);return true;
  }
  function advance(t){
    if(!Number.isFinite(t)||t<clock-1e-7)throw RangeError('Desk clock must be monotonic');
    while(busy.size){
      const next=Math.min(...Array.from(busy.values(),s=>s.release+.26));
      if(!Number.isFinite(next)||next>t)break;
      for(const [a,s] of busy)if(s.release+.26<=next+1e-9)busy.delete(a);
      for(let i=0;i<pending.length;){
        if(assign(pending[i],next))pending.splice(i,1);else i++;
      }
    }
    for(const q of switches)while(q.length&&q[0].end+.09<t)q.shift();
    clock=t;
  }
  function key(code,down,t){
    advance(t);
    if(!keys.has(code))return false;
    if(!down){
      suppressed.delete(code);const r=held.get(code);
      if(!r)return false;
      r.up=true;held.delete(code);
      if(r.actor)r.release=Math.max(t,r.land+.084);
      return true;
    }
    if(held.has(code)||suppressed.has(code))return false;
    const r={code,up:false,actor:null};
    held.set(code,r);if(!assign(r,t))pending.push(r);return true;
  }
  function mouse(x,z,mask,t){
    advance(t);from=mousePoint(t);destination=[clamp(x,-1,1),clamp(z,-1,1)];moveAt=t;
    if(!mouseOn){entered=t;leftAt=null;mouseOn=true;}
    for(let i=0;i<2;i++){
      const bit=1<<i,q=switches[i];
      if((mask&bit)&&!(buttons&bit)){
        const start=Math.max(t,entered+.33,q.length&&Number.isFinite(q.at(-1).end)?q.at(-1).end+.09:0);
        q.push({start,end:Infinity});
      }
      if(!(mask&bit)&&(buttons&bit)&&q.length)q.at(-1).end=Math.max(t,q.at(-1).start+.082);
    }
    buttons=mask;
  }
  function scroll(radians,t){
    advance(t);if(Number.isFinite(radians))wheelAngle=(wheelAngle+radians)%(Math.PI*2);
  }
  function leave(t){
    advance(t);if(!mouseOn)return;
    for(const q of switches)if(q.length&&q.at(-1).end===Infinity)q.at(-1).end=Math.max(t,q.at(-1).start+.082);
    leftAt=t;buttons=0;mouseOn=false;
  }
  function reset(t,guard){
    advance(t);if(guard)for(const k of held.keys())suppressed.add(k);else suppressed.clear();
    held.clear();pending.length=0;busy.clear();switches.forEach(q=>{q.length=0;});
    buttons=0;wheelAngle=0;entered=leftAt=null;mouseOn=false;
  }
  function sample(t){
    advance(t);
    const strokes=[],depths={};let tailKey=0;
    for(const s of busy.values()){
      const down=ramp(t,s.start,s.land),up=ramp(t,s.release,s.release+.26);
      const weight=down*(1-up);
      const depth=ramp(t,s.land-.040,s.land)*(1-ramp(t,s.release,s.release+.070));
      const lift=(s.actor==='tail'?.025:.041)*(4*down*(1-down)+3.4*up*(1-up));
      strokes.push({code:s.code,actor:s.actor,target:s.target,travel:s.travel,weight,depth,lift,planted:t>=s.land&&t<=s.release});
      if(s.actor==='tail')tailKey=Math.max(tailKey,depth);else depths[s.code]=Math.max(depths[s.code]||0,depth);
    }
    // On adjacent caps, land on the outside halves to leave room for both paws.
    const left=strokes.find(k=>k.actor==='L'),right=strokes.find(k=>k.actor==='R');
    if(left&&right){
      const gap=left.target[0]-right.target[0];
      const room=Math.max(0,(.11-gap)/2)*left.weight*right.weight;
      if(room>0)for(const hand of [left,right]){
        const key=keys.get(hand.code),sign=hand===left?1:-1;
        const [x,y,z]=hand.target;
        const limit=Math.min(.37,sign*key.x+key.width*.32);
        hand.target=[x+sign*clamp(limit-sign*x,0,room),y,z];
      }
    }
    // If a paw is already in motion, pass its earlier key to the free paw
    // over the new approach. Keep key travel and key-up timing independent.
    for(const s of busy.values()){
      if(!s.takeover)continue;
      if(t>=s.land||busy.get(s.takeover.actor)!==s.takeover){delete s.takeover;continue;}
      const next=strokes.find(k=>k.actor===s.actor);
      const previous=strokes.find(k=>k.actor===s.takeover.actor);
      const u=next.weight,remaining=(1-u)*previous.weight;
      const total=u+remaining;
      if(total>0){
        next.target=next.target.map((v,i)=>(v*u+previous.target[i]*remaining)/total);
        next.depth=mix(previous.depth*previous.travel/next.travel,next.depth,u/total);
      }
      next.weight=total;
      next.lift+=previous.lift*(1-u);
      previous.weight*=u;
      previous.lift*=u;
      previous.planted=false;
    }
    const [nx,nz]=mousePoint(t),g=MOUSE_GEOMETRY;
    const press=switches.map(q=>q.reduce((v,s)=>Math.max(v,ramp(t,s.start,s.start+.042)*(1-ramp(t,s.end,s.end+.075))),0));
    const reach=entered===null?0:ramp(t,entered,entered+.33)*(1-(leftAt===null?0:ramp(t,leftAt,leftAt+.3)));
    return {strokes,keys:depths,tailKey,pending:pending.length,
      mouse:{x:mix(g.minX,g.maxX,(nx+1)/2),z:mix(g.minZ,g.maxZ,(nz+1)/2),left:press[0],right:press[1],wheel:wheelAngle,reach}};
  }
  return {key,mouse,scroll,leave,sample,cancel:t=>reset(t,false),interrupt:t=>reset(t,true)};
}
const notes=[[.36,'KeyJ',.34],[.98,'Escape',.44],[1.83,'F12',.55],[2.82,'ArrowRight',.38],[3.52,'Space',.23],[4.10,'Space',.24],[4.81,'KeyH',1.63],[4.99,'KeyL',1.37],[5.24,'KeyC',.91]];
const score=notes.flatMap(([t,k,d])=>[[t,k,true],[t+d,k,false]]).sort((a,b)=>a[0]-b[0]);
export function demoDesk(t,mouseMode=false){
  const session=createDeskInput();
  if(mouseMode){
    const events=[[.28,-.22,.12,0],[.88,.48,-.42,1],[.889,.48,-.42,0],[1.57,.19,.22,2],[1.96,-.47,-.07,3],[2.10,-.44,-.07,2],[2.44,-.23,.32,0],[2.93,.49,.63,0]];
    for(const [at,x,z,b] of events)if(at<=t)session.mouse(x,z,b,at);
    if(t>=3.12)session.scroll(.79*ramp(t,3.12,3.48),Math.min(t,3.48));
    if(t>=3.65)session.leave(3.65);
  }else for(const [at,code,down] of score)if(at<=t)session.key(code,down,at);
  return session.sample(t);
}
