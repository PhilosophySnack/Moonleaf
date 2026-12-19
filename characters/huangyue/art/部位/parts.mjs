// Character coordinates: +X is this cat's left, +Y up, +Z toward its face.
// R06 neutral poses and attachment drift belong to the rig; this file produces
// pose-local deltas, including the closed-eye stroke on the curved golden face.
import {partIntent} from './presets.mjs';
const TAU = 2 * Math.PI;
const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const num = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const mix = (a, b, t) => a + (b - a) * t;
const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub = (a, b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const normalize = v => { const l=Math.hypot(...v); return l>1e-10?v.map(x=>x/l):[0,0,-1]; };
const lerp3 = (a,b,t) => a.map((v,i)=>mix(v,b[i],t));
const addAlong = (p,d,length) => p.map((x,i)=>x+d[i]*length);
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const identity = [0,0,0,1];
export const EXPRESSIONS = [
  {id:'auto', label:'跟随动作'}, {id:'neutral', label:'中性'},
  {id:'happy', label:'开心', shape:'Happy'}, {id:'angry', label:'生气', shape:'Angry'},
  {id:'curious', label:'好奇', shape:'Curious'}
];
const facePoses=EXPRESSIONS.filter(p=>p.shape);
const floorIdentity = [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const tailBones=Array.from({length:8},(_,i)=>'tail.'+String(i+1).padStart(2,'0'));
function product(a,b) {
  const [x,y,z,w]=a,[u,v,k,t]=b;
  return [w*u+x*t+y*k-z*v,w*v-x*k+y*t+z*u,w*k+x*v-y*u+z*t,w*t-x*u-y*v-z*k];
}
const inverseQuat = ([x,y,z,w])=>[-x,-y,-z,w];
function rotate(q,v){
  const n=q.slice(0,3),c=cross(n,v),d=cross(n,c);
  return v.map((x,i)=>x+2*(q[3]*c[i]+d[i]));
}
function arcQuat(from,to){
  const v=cross(from,to),w=1+clamp(dot(from,to),-1,1),d=Math.hypot(...v,w);
  if(d<1e-6){const axis=normalize(cross(from,Math.abs(from[0])<.8?[1,0,0]:[0,1,0]));return [...axis,0];}
  return [v[0]/d,v[1]/d,v[2]/d,w/d];
}
function angles([x,y,z,w]){
  const sy=clamp(2*(x*z+w*y),-1,1);
  if(Math.abs(sy)>.999999) return [Math.atan2(2*(x*y+w*z),1-2*(x*x+z*z)),Math.asin(sy),0];
  return [Math.atan2(2*(x*w-y*z),1-2*(x*x+y*y)),Math.asin(sy),Math.atan2(2*(z*w-x*y),1-2*(y*y+z*z))];
}
function yawPitch(yaw,pitch){
  return product([0,-Math.sin(yaw/2),0,Math.cos(yaw/2)],[Math.sin(pitch/2),0,0,Math.cos(pitch/2)]);
}
function toLocal(p,m){
  const a=m.slice(0,3),b=m.slice(4,7),c=m.slice(8,11);
  const v=sub(p,m.slice(12,15)),bc=cross(b,c),ca=cross(c,a),ab=cross(a,b),det=dot(a,bc);
  return Math.abs(det)<1e-6?null:[dot(v,bc)/det,dot(v,ca)/det,dot(v,ab)/det];
}
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const spring=()=>({x:0,v:0});
function follow(s,target,h,w,damping=.83){
  // Closed-form damped oscillator avoids frame-rate-dependent reversal pulses.
  const f=w*Math.sqrt(1-damping*damping),a=s.x-target,b=(s.v+damping*w*a)/f;
  const e=Math.exp(-damping*w*h),c=Math.cos(f*h),q=Math.sin(f*h);
  s.x=target+e*(a*c+b*q);s.v=e*(s.v*c-(damping*w*b+a*f)*q);
  if(Math.abs(s.x-target)+.04*Math.abs(s.v)<1e-8){s.x=target;s.v=0;}
  return s.x;
}
const approach=(value,target,h,rate)=>mix(value,target,-Math.expm1(-rate*h));
const simple=(x=0,y=0,z=0)=>({r:[x,y,z]});

function eyelidPulse(t){
  // Unequal, repeatable intervals. A manual blink or sleep owns its full track.
  const local=t%12.9;
  for(const start of [3.72,8.91,9.39]){
    const d=local-start;
    if(d>=0 && d<.218)return d<.076?smooth(d/.076):1-smooth((d-.076)/.142);
  }
  return 0;
}

const defaults={
  stand:[[0,.2714,-.4716],[0,.2941,-.5076],[0,.3196,-.5439],[0,.351,-.5751],[0,.388,-.597],[0,.4291,-.6106],[0,.4718,-.614],[0,.5144,-.6086],[0,.5572,-.6021]],
  sit:[[0,.1663,-.2993],[0,.1301,-.3312],[0,.0886,-.3675],[0,.0644,-.4056],[0,.0537,-.4411],[0,.0495,-.4778],[0,.0514,-.5147],[0,.0584,-.5515],[0,.067,-.5911]]
};
const radiiStand=[.1046,.0691,.0544,.0547,.0574,.0573,.0542,.0507,0];
const radiiSit=[.1153,.0697,.048,.0477,.0496,.0512,.05,.0474,0];
const bottomStand=[.1876,.2389,.2812,.3185,.3641,.4169,.4687,.5067,.5572];
const bottomSit=[.0751,.0719,.042,.0203,.0055,.0022,.0029,.0121,.067];

function restTail(rig){
  const table=new Map((rig?.bones||[]).map(b=>[b.name,b]));
  const positions={};
  for(const pose of ['stand','sit']){
    positions[pose]=tailBones.map((name,i)=>table.get(name)?.[pose]||defaults[pose][i]);
    positions[pose].push(rig?.landmarks?.tailTip?.[pose]||defaults[pose][8]);
  }
  return positions;
}

function aimTarget(points,lengths,target,strength,proximal){
  let solution=points.map(p=>p.slice());
  for(let k=0;k<12;k++){
    solution[8]=target.slice();
    for(let i=7;i>=0;i--){
      const dir=normalize(sub(solution[i],solution[i+1]));
      solution[i]=addAlong(solution[i+1],dir,lengths[i]);
    }
    solution[0]=points[0].slice();
    for(let i=0;i<8;i++){
      let dir=normalize(sub(solution[i+1],solution[i]));
      if(i<2)dir=normalize(lerp3(dir,proximal[i],i===0?.30:.12));
      solution[i+1]=addAlong(solution[i],dir,lengths[i]);
    }
  }
  return lengths.map((_,i)=>normalize(lerp3(normalize(sub(points[i+1],points[i])),normalize(sub(solution[i+1],solution[i])),strength)));
}

function solveTail(state,pose,tail,ctx,bones){
  const bind=state.rest;
  const pivots=bind.stand.map((p,i)=>lerp3(p,bind.sit[i],pose));
  const base=pivots.slice(1).map((p,i)=>normalize(sub(p,pivots[i])));
  const lengths=pivots.slice(1).map((p,i)=>Math.hypot(...sub(p,pivots[i])));
  const total=lengths.reduce((a,b)=>a+b,0);
  const m=(ctx.pelvisMatrix?.elements||ctx.pelvisMatrix||floorIdentity);
  const worldUp=[m[1],m[5],m[9]],scale=Math.hypot(...worldUp)||1,up=worldUp.map(n=>n/scale);
  const plane=(num(ctx.floorY)-m[13])/scale;
  const rootHeight=dot(pivots[0],up)-plane;
  const seated=smooth((pose-.35)/.65);
  const point=pivots[0].slice(),points=[point];
  const desired=[],qs=[];
  for(let i=0;i<8;i++){
    const s=(i+.5)/8;
    const middle=s<.46?s/.46:1,far=s>.46?(s-.46)/.54:0;
    const lag=axis=>s>.46?mix(state.tail[axis][1].x,state.tail[axis][2].x,far):mix(state.tail[axis][0].x,state.tail[axis][1].x,middle);
    // The broad seated attachment stays with the rump as the free tail turns.
    const mobility=1-.78*seated*(1-smooth((s-.025)/.59));
    const side=lag('side');
    const flick=lag('tipFlick')*smooth((s-.43)/.57);
    // Steer out around the haunch before curling the last third forward.
    // The existing proximal envelope keeps the broad welded root centered.
    const sideTurn=side*(.045+1.56*smooth((s-.04)/.44)+.30*smooth((s-.63)/.37));
    const yaw=((.38+.70*s)*lag('yaw')+sideTurn+.73*flick)*mobility;
    const restPitch=Math.atan2(base[i][1],-base[i][2]);
    // Distribute the descent along the chain; its profile integrates to one.
    // The rounded tip needs a different low target in standing and sitting.
    const descent=s*(5-4.5*s);
    const lowPitch=Math.asin(clamp(-Math.max(0,rootHeight-mix(.026,.038,pose))*descent/total,-.94,.35));
    const lift=lag('lift'),drop=clamp(lag('drop'));
    // The seated tail is already near the floor. Lower its free end from
    // that curve, so a low sweep does not first raise and kink the root.
    const seatedLow=restPitch-.20*smooth((s-.30)/.70);
    const targetPitch=mix(lowPitch,seatedLow,.78*seated);
    const tipLift=.12*Math.abs(side)*smooth((s-.50)/.50)+.28*Math.abs(flick);
    const activePitch=mix(restPitch,targetPitch,drop)+lift*(.24+.37*s)+tipLift;
    // In standing the exit tangent rises above the weld. Keep that short
    // section buoyant while the freely moving length settles beside the leg.
    const rootEase=Math.abs(side)*(1-seated)*.57*(1-smooth((s-.055)/.34));
    const q=yawPitch(yaw,(activePitch-restPitch)*mobility*(1-rootEase)),dir=normalize(rotate(q,base[i]));
    desired.push(dir);qs.push(q);points.push(addAlong(points[i],dir,lengths[i]));
  }
  const request=state.targetAnchor?toLocal(state.targetAnchor,m):null;
  const weight=state.reachWeight;
  let reachable=false,chosen=desired;
  if(request){
    const d=sub(request,pivots[0]);
    reachable=Math.hypot(...d)<total*.995 && d[2]<-.045 && dot(request,up)>plane-.006;
    if(reachable && weight>.001)chosen=aimTarget(points,lengths,request,weight,base);
  }
  const current=pivots[0].slice(),actual=[current.slice()];
  let previous=identity,corrections=0;
  for(let i=0;i<8;i++){
    let dir=chosen[i];const radius=mix(radiiStand[i+1],radiiSit[i+1],pose);
    const baseHeight=pivots[i+1][1]-mix(bottomStand[i+1],bottomSit[i+1],pose);
    // Project the distal ring's vertical support. A pitched circular section
    // presents less height than a sphere; keep the measured neutral envelope.
    const oldFactor=Math.sqrt(Math.max(.001,1-base[i][1]**2));
    const factor=Math.sqrt(Math.max(.001,1-dot(up,dir)**2));
    const support=Math.max(0,baseHeight+radius*(factor-oldFactor));
    const active=Math.min(1,Math.abs(state.tail.drop[0].x)*3+Math.abs(state.tail.lift[0].x)*2+weight);
    const needed=clamp((plane+support+.0007+active*.0056-dot(current,up))/lengths[i],-1,.995);
    const h=dot(dir,up);
    if(h<needed){
      const lateral=sub(dir,up.map(x=>x*h));const tangent=normalize(lateral);
      dir=up.map((x,j)=>x*needed+tangent[j]*Math.sqrt(Math.max(0,1-needed*needed)));
      corrections++;
    }
    const abs=product(arcQuat(desired[i],dir),qs[i]);
    bones[tailBones[i]]={r:angles(product(inverseQuat(previous),abs))};
    previous=abs;
    for(let j=0;j<3;j++)current[j]+=dir[j]*lengths[i];
    actual.push(current.slice());
  }
  return {targetReachable:reachable,tip:actual[8],contactCorrections:corrections,
    tipError:request?Math.hypot(...sub(request,actual[8])):null,
    lateralPhase:state.tail.yaw.map(s=>s.x),pitchPhase:state.tail.drop.map(s=>s.x)};
}

function initial(){
  const chain=()=>[spring(),spring(),spring()];
  return {time:0,head:[0,0],eyes:[0,0],blink:0,widen:0,squint:0,focus:0,
    ear:[{side:spring(),pitch:spring(),roll:spring()},{side:spring(),pitch:spring(),roll:spring()}],
    tail:{yaw:chain(),lift:chain(),drop:chain(),side:chain(),tipFlick:chain()},tapClock:10,lastTap:0,reachWeight:0,
    rig:null,rest:restTail(null),previousMotion:null,inertia:0,targetAnchor:null};
}

export function createParts(){
  let state=initial();
  let selection='auto',snap=false;
  const mixWeights={neutral:0,happy:0,angry:0,curious:0};
  function setExpression(id,immediate=false){
    if(!EXPRESSIONS.some(p=>p.id===id))return;
    selection=id;snap=immediate;
  }
  function update(dt,sample={},ctx={}){
    const s=state,face=sample.face||{},now=ctx.time??s.time;
    const ears=partIntent(ctx.partPreviews?.ears,now,sample.ears);
    const tail=partIntent(ctx.partPreviews?.tail,now,sample.tail);
    if(ctx.rig && ctx.rig!==s.rig){s.rig=ctx.rig;s.rest=restTail(s.rig);}
    const active=ctx.pointerActive && Array.isArray(ctx.gaze);
    const explicitGaze=Array.isArray(face.gaze)?face.gaze:null;
    const tracking=clamp(num(face.tracking,1))*(1-clamp(num(face.sleep)));
    // Most idle clips also author a brief glance. The tracking envelope gives
    // a live pointer the released part of that channel, even during such clips.
    const g=[0,1].map(i=>{
      const authored=clamp(num(explicitGaze?.[i]),-1,1);
      if(!active)return authored;
      const pointer=clamp(num(ctx.gaze[i]),-1,1);
      return authored+(pointer-authored)*tracking;
    });
    const elapsed=clamp(num(dt),0,.36),steps=Math.max(1,Math.ceil(elapsed*120)),h=elapsed/steps;
    const pose=clamp(num(ctx.pose,num(sample.pose)));
    const matrix=ctx.pelvisMatrix?.elements||ctx.pelvisMatrix||floorIdentity;
    const measure=[matrix[12],Math.atan2(matrix[8],matrix[10])];
    const since=s.previousMotion||measure;
    const inert=elapsed>0?clamp((measure[0]-since[0])/elapsed*.19+Math.sin(measure[1]-since[1])/elapsed*.075,-.32,.32):0;
    s.previousMotion=measure;
    const tap=clamp(num(tail.tap));
    if(tap>=.4 && s.lastTap<.4 && s.tapClock>.16)s.tapClock=0;
    s.lastTap=tap;
    for(let step=0;step<steps;step++){
      s.time+=h;s.tapClock+=h;
      const time=Number.isFinite(ctx.time)?ctx.time-elapsed+(step+1)*h:s.time;
      for(let j=0;j<2;j++){
        s.eyes[j]=approach(s.eyes[j],g[j],h,21);
        s.head[j]=approach(s.head[j],g[j],h,4.55);
      }
      const owned=face.blink!=null||face.sleep>.01;
      const targetBlink=Math.max(clamp(num(face.blink)),clamp(num(face.sleep)),owned?0:eyelidPulse(Math.max(0,time)));
      s.blink=approach(s.blink,targetBlink,h,owned?31:52);
      s.widen=approach(s.widen,clamp(num(face.widen)),h,13);
      s.squint=approach(s.squint,clamp(num(face.squint)),h,13);
      s.focus=approach(s.focus,clamp(num(face.noseFocus)),h,19);
      const listen=clamp(num(ears.listen),-1,1),sleep=clamp(num(face.sleep));
      for(let i=0;i<2;i++){
        const sign=i===0?1:-1;
        const near=Math.max(0,listen*sign),far=Math.max(0,-listen*sign);
        const fold=clamp(num(ears.fold)+num(i===0?ears.left:ears.right)+sleep*.20);
        const alert=clamp(num(ears.alert))*(1-sleep);
        const twitch=clamp(num(ears.twitch))*(1-sleep);
        const heading=clamp(g[0]*.14+sign*(near*.51-far*.12),-.63,.63);
        follow(s.ear[i].side,heading,h,near>.04?21:11);
        follow(s.ear[i].roll,sign*(-.76*fold+.13*alert-.055*near-.11*twitch),h,16,.73);
        follow(s.ear[i].pitch,-.37*fold+.12*alert+near*.115+.08*twitch,h,14,.76);
      }
      s.inertia=approach(s.inertia,inert,h,9);
      const impact=s.tapClock;
      const prep=impact<.18?Math.sin(Math.PI*impact/.18):0;
      const strike=impact>.13 && impact<.90?smooth((impact-.13)/.15)*(1-smooth((impact-.64)/.26)):0;
      const rebound=impact>.62 && impact<1.02?Math.sin(Math.PI*(impact-.62)/.40)*Math.exp(-4*(impact-.62)):0;
      const still=1-clamp(num(tail.still));
      const swing=clamp(num(tail.swing)+s.inertia+num(tail.energy)*.13*Math.sin(TAU*time*1.15),-1,1)*still;
      const lift=clamp(num(tail.lift)+.44*prep+.24*rebound,-1,1)*still;
      const drop=clamp(num(tail.drop)+strike);
      for(const [axis,target] of [['yaw',swing],['lift',lift],['drop',drop],
        ['side',clamp(num(tail.side),-1,1)],['tipFlick',clamp(num(tail.tipFlick),-1,1)]]){
        if(!target && !s.tail[axis].some(p=>p.x||p.v))continue;
        const ch=s.tail[axis];
        const fast=axis==='drop' && impact<.90;
        follow(ch[0],target,h,fast?31:axis==='drop'?21:20,.88);
        follow(ch[1],ch[0].x,h,fast?27:16,.77);follow(ch[2],ch[1].x,h,fast?24:14,.78);
      }
      // Keep the last reachable anchor through release so the previous IK
      // solution hands back to the moving chain continuously.
      const input=Array.isArray(tail.target)?tail.target:null;
      const local=input?toLocal(input,matrix):null;
      const root=lerp3(s.rest.stand[0],s.rest.sit[0],pose);
      const reach=local && local[2]<root[2]-.045 && Math.hypot(...sub(local,root))<mix(.345,.336,pose);
      if(reach){
        if(!s.targetAnchor||s.reachWeight<.002)s.targetAnchor=input.slice();
        else s.targetAnchor=s.targetAnchor.map((x,i)=>approach(x,input[i],h,22));
      }
      s.reachWeight=approach(s.reachWeight,reach?clamp(num(tail.targetWeight)):0,h,15);
      if(!reach && s.reachWeight<.0001)s.targetAnchor=null;
    }
    const authored=selection==='auto';
    const mood=authored?face.emotion:selection;
    const intensity=authored?clamp(num(face.emotionStrength,1)):1;
    for(const id of Object.keys(mixWeights)){
      const target=id===mood?intensity:0;
      mixWeights[id]=snap?target:approach(mixWeights[id],target,elapsed,13);
    }
    snap=false;
    const awake=1-clamp(num(face.sleep));
    // Sleep and the petting/sneeze close take ownership of the eyelids.
    const available=awake*(ctx.actionId==='touch'?1-clamp(num(face.blink)):1);
    const remaining=1-clamp(Object.values(mixWeights).reduce((sum,w)=>sum+w,0))*available;
    const blink=clamp(s.blink),widen=clamp(s.widen),squint=clamp(s.squint);
    const travel=(1-.86*blink);
    const eyeWeights={},bones={};
    for(let i=0;i<2;i++){
      const sign=i===0?1:-1,side=i===0?'L':'R';
      const x=clamp((s.eyes[0]-.16*s.head[0])*(1-s.focus)-sign*s.focus,-1,1)*travel;
      const y=clamp(s.eyes[1]-.13*s.head[1],-1,1)*travel;
      const weights={Close:blink*(remaining+available*mixWeights.neutral),Wide:remaining*(1-blink)*widen*(1-squint),Narrow:remaining*(1-blink)*squint,
        LookLeft:Math.max(0,x),LookRight:Math.max(0,-x),LookUp:Math.max(0,y),LookDown:Math.max(0,-y)};
      for(const {id,shape} of facePoses){
        const amount=available*mixWeights[id];
        if(amount>0.000001){weights[shape]=amount*(1-blink);weights[shape+'Closed']=amount*blink;}
      }
      eyeWeights['眼纹.'+side]=weights;
      const ear=s.ear[i];
      const earFold=awake*(.55*mixWeights.angry+.055*mixWeights.happy);
      const earAlert=awake*.10*mixWeights.curious;
      bones['ear.'+side]=simple(ear.pitch.x-.26*earFold+earAlert,ear.side.x,
        ear.roll.x-sign*earFold*Math.max(0,1-Math.abs(ear.roll.x)/.76)+sign*earAlert);
    }
    bones.head=simple(-.102*s.head[1]+awake*(.045*mixWeights.angry-.078*mixWeights.happy),
      .215*s.head[0],-.032*s.head[0]*widen+awake*(.13*mixWeights.curious+.043*mixWeights.happy));
    bones.neck=simple(-.026*s.head[1],.050*s.head[0]);
    const tailState=solveTail(s,pose,tail,ctx,bones);
    return {bones,eyeWeights,debug:{eyes:s.eyes.slice(),head:s.head.slice(),blink,tail:tailState}};
  }
  return {update,setExpression,reset(){state=initial();selection='auto';snap=false;for(const id in mixWeights)mixWeights[id]=0;}};
}
