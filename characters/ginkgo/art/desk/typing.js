import {MathUtils,Vector3} from 'three';

const smooth=MathUtils.smootherstep;
const performers=['L','R','tail'];
// The demonstration uses the same down/up events and assignment rules as live input.
const score=[
  [.20,'KeyJ',.47],[.66,'KeyL',.36],[1.03,'KeyH',.25],[1.32,'Period',.21],
  [1.65,'Space',.27],[1.99,'KeyK',.24],[2.27,'KeyG',.26],[2.60,'Space',.35],
  [3.16,'KeyH',1.45],[3.38,'KeyL',1.18],[3.64,'KeyC',.78],
  [5.00,'KeyI',.28],[5.32,'Comma',.22],[5.60,'KeyJ',.25],[5.94,'Space',.36]
];
const farReachScore=[
  [.18,'KeyJ',.58],
  [1.04,'Escape',1.04],[2.40,'F12',.91],[3.65,'ArrowRight',.75],
  [4.71,'KeyJ',.46],
  [5.50,'Escape',1.48],[5.91,'ArrowRight',.90],
  [7.26,'KeyJ',.49]
];
function keyEvents(notes){
  return notes.flatMap(([t,code,length])=>[[t,code,true],[t+length,code,false]]).sort((a,b)=>a[0]-b[0]);
}
const demos={typing:keyEvents(score),far:keyEvents(farReachScore)};

// The off-side paw lowers towards the near row as the other shoulder reaches.
// Use this same position on lift-off, recovery, and between keystrokes.
export function centeredHome(out,seatX,hand,activity,leanSide,upright){
  const brace=Math.max(0,-hand*leanSide);
  const rest=1-activity;
  const width=.087-(upright?.027*rest:0)+.012*brace;
  const height=.143-(upright?.134:.054)*rest-.046*brace;
  const depth=-.094-(upright?.097:.038)*rest+.02*brace;
  return out.set(seatX+hand*width,height,depth);
}

export function typingSession(desk,style='teleport'){
  const upright=style==='upright',centered=style==='centered'||upright;
  const lanes=new Map(),pressed=new Map(),pending=[],depths=new Map();
  const {x:center,z:forward}=desk.seat;
  let now=0,active=0,reachX=0,reachZ=0,sway=0,head=0,last='R',spaceHand='R',lastHit=-10;
  let leanSide=0,leanForward=0;
  let demoStart=null,demoIndex=0,demoEvents=demos.typing;
  const near=new Vector3(),raw=new Vector3();
  const state={centered,upright,activity:0,center,forward,sway:0,head:0,leanSide:0,leanForward:0,lanes:[]};
  function target(code,actor){
    const key=desk.keys.get(code),p=key.top.clone();
    if(key.width>.08){
      const preferred=actor==='tail'?center+.21:center+(actor==='L'?.085:-.085);
      p.x+=MathUtils.clamp(preferred-p.x,-key.width*.35,key.width*.35);
      p.z-=(p.x-key.top.x)*.0524;
    }
    return p;
  }
  function clear(){
    for(const key of depths.keys())desk.press(key,0);
    lanes.clear();pressed.clear();depths.clear();pending.length=0;
    demoStart=null;demoIndex=0;active=sway=head=leanSide=leanForward=0;
    reachX=reachZ=0;lastHit=-10;last=spaceHand='R';
  }
  function assign(event,t){
    const free=performers.filter(a=>!lanes.has(a)||t>=lanes.get(a).liftAt+(a==='tail'?.30:.08));
    if(!free.length)return false;
    let actor;
    if(free.includes('L')&&free.includes('R')){
      const preferred=event.code==='Space'?spaceHand:last;
      actor=preferred==='L'?'R':'L';
      // The outside columns call for the paw on that side of the body.
      const dx=desk.keys.get(event.code).top.x-center;
      if(event.code!=='Space'&&Math.abs(dx)>.17)actor=dx>0?'L':'R';
    }else actor=free.find(a=>a!=='tail')??'tail';
    const previous=lanes.get(actor);
    let from=null;
    if(previous&&actor!=='tail'){
      // Retarget the paw from its current lift, even on a very fast trill.
      from=previous.goal?.clone()??effector(previous,t,raw).clone();
      if(depths.has(previous.key)){desk.press(previous.key,0);depths.delete(previous.key);}
    }
    let point=target(event.code,actor);
    if(actor==='tail'){
      // Only volunteer for a key the seated tail can reach around the flank.
      const hip=near.set(center,.18,-.659+forward);
      if(point.distanceTo(hip)>(upright?.518:.495)||point.x<center-.035)return false;
    }else{
      // The camera faces the cat: L is the positive-X paw. If a later
      // key lies beyond the occupied paw, let the free paw take its key.
      // Keep each key's original press/release clock during the handoff.
      const other=actor==='L'?'R':'L',held=lanes.get(other);
      if(held&&t<held.liftAt&&(point.x-held.point.x)*(actor==='L'?1:-1)<0){
        const oldGoal=held.goal?.clone()??held.from;
        held.actor=actor;
        held.point=target(held.code,actor);
        held.from=from;
        if(t>held.start)held.handoff={start:t,from};
        lanes.set(actor,held);
        actor=other;
        from=oldGoal;
        point=target(event.code,actor);
      }
      last=actor;
      if(event.code==='Space')spaceHand=actor;
    }
    const attack=actor==='tail'?.33:active<.15?.49:.17+Math.min(.21,Math.abs(point.x-center)*.35);
    const stroke={actor,key:desk.keys.get(event.code),code:event.code,point,from,start:t,land:t+attack,
      liftAt:Infinity,weight:0,depth:0};
    if(event.up)stroke.liftAt=stroke.land+.065;
    lanes.set(actor,stroke);event.stroke=stroke;lastHit=t;return true;
  }
  function down(code,t){
    if(!desk.keys.has(code)||pressed.has(code))return;
    const event={code,up:false,stroke:null};pressed.set(code,event);
    if(!assign(event,t)){
      // Keep the next gesture timely during rollover and long key holds.
      if(pending.length>=3)pending.shift();
      pending.push(event);
    }
  }
  function up(code,t){
    const event=pressed.get(code);if(!event)return;
    pressed.delete(code);event.up=true;
    if(event.stroke)event.stroke.liftAt=Math.max(t,event.stroke.land+.065);
  }
  function effector(s,t,out){
    const hand=s.actor==='L'?1:-1;
    const home=centered?centeredHome(new Vector3(),center,hand,active,leanSide,upright):
      new Vector3(center+hand*.060,.009,forward-.192).lerp(new Vector3(center+hand*.087,.158,-.094),active);
    const u=smooth(t,s.start,s.land),v=smooth(t,s.liftAt,s.liftAt+.26);
    out.copy(s.point);out.y-=desk.travel*s.depth;
    // Use the outer halves of adjacent caps, keeping both pads on the board.
    const other=lanes.get(hand>0?'R':'L');
    if(other){
      const gap=(s.point.x-other.point.x)*hand;
      const room=Math.min((.113-gap)*.5,s.key.width*.32-(s.point.x-s.key.top.x)*hand);
      out.x+=hand*Math.max(0,room)*other.weight;
    }
    out.lerpVectors(s.from??home,out,u).lerp(home,v);
    out.y+=.058*4*u*(1-u)+.045*4*v*(1-v);
    if(s.handoff){
      const f=smooth(t,s.handoff.start,s.handoff.start+.25);
      out.lerp(s.handoff.from??home,1-f);
      out.y+=.034*4*f*(1-f);
      if(f>=1)delete s.handoff;
    }
    return out;
  }
  function advance(t,dt){
    if(demoStart!==null){
      while(demoIndex<demoEvents.length&&demoEvents[demoIndex][0]<=t-demoStart){
        const [offset,code,isDown]=demoEvents[demoIndex++];
        (isDown?down:up)(code,demoStart+offset);
      }
      if(t-demoStart>demoEvents.at(-1)[0]+1.25)demoStart=null;
    }
    for(const [actor,s] of lanes){
      s.weight=smooth(t,s.start,s.land)*(1-smooth(t,s.liftAt,s.liftAt+.28));
      s.depth=smooth(t,s.land-.046,s.land)*(1-smooth(t,s.liftAt,s.liftAt+.058));
      if(t>=s.liftAt+.30)lanes.delete(actor);
    }
    // Tap bursts queue independently of key-up; auto-repeat never creates extra strokes.
    if(pending.length&&assign(pending[0],t))pending.shift();
    const hands=[...lanes.values()].filter(s=>s.actor!=='tail');
    const busy=lanes.size||pending.length||t-lastHit<.65;
    const ease=(v,goal,rate)=>MathUtils.lerp(v,goal,1-Math.exp(-dt*rate));
    active=ease(active,busy?1:0,busy?10:5);
    let x=0,z=0,side=0;
    if(hands.length){
      const reach=hands.reduce((n,s)=>n+s.point.x-(s.actor==='L'?.085:-.085),0)/hands.length;
      // Long reaches travel through the shoulders while the seat stays planted.
      x=Math.sign(reach-center)*Math.max(0,Math.abs(reach-center)-.105);
      z=Math.max(0,Math.max(...hands.map(s=>s.point.z))+.10);
      for(const s of hands)side+=(s.actor==='L'?1:-1)*Math.exp(-Math.max(0,t-s.start)*4.6);
    }
    if(centered){
      let lateral=0,depth=0,total=0;
      for(const s of hands){
        const w=smooth(t,s.start,s.start+.09)*(1-smooth(t,s.liftAt,s.liftAt+.25));
        const shoulder=center+(s.actor==='L'?.087:-.087);
        lateral+=w*MathUtils.clamp((s.point.x-shoulder)/.29,-1,1);
        depth=Math.max(depth,w*MathUtils.clamp((s.point.z+.12)/.29,0,1));
        total+=w;
      }
      leanSide=ease(leanSide,lateral/Math.max(total,1),12);
      leanForward=ease(leanForward,depth,11);
    }else{
      reachX=ease(reachX,MathUtils.clamp(x,-.12,.12),8);
      reachZ=ease(reachZ,Math.min(z,.09),8);
    }
    sway=ease(sway,side,9);head=ease(head,sway,6);
  }
  return {state,reset:clear,get live(){return demoStart===null;},
    interruptDemo(){
      if(demoStart===null)return;
      demoStart=null;pending.length=0;
      for(const code of pressed.keys())up(code,now);
    },
    get running(){return demoStart!==null||lanes.size>0||pending.length>0||active>.002;},
    demo(kind='typing'){clear();demoEvents=demos[kind];demoStart=now;},
    down(code){down(code,now);},up(code){up(code,now);},
    step(seconds){
      // Fixed small steps make playback and short down/up pairs independent of render rate.
      const end=now+Math.max(0,seconds);
      while(end-now>1e-7){const dt=Math.min(1/90,end-now);now+=dt;advance(now,dt);}
      const next=new Map();
      for(const s of lanes.values())next.set(s.key,Math.max(s.depth,next.get(s.key)??0));
      for(const key of depths.keys())if(!next.has(key))desk.press(key,0);
      depths.clear();for(const [key,d] of next){desk.press(key,d);depths.set(key,d);}
      Object.assign(state,{activity:active,reachX,reachZ,sway,head,leanSide,leanForward,lanes:[...lanes.values()]});
      for(const s of state.lanes)if(s.actor!=='tail')s.goal=effector(s,now,s.goal??new Vector3());
      return state;
    }
  };
}
