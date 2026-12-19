import {heldEarIntents} from '../部位/presets.mjs';
import {huangyueWalk,walkCycle} from '../../../../packages/engine/src/cat-walk.ts';
import {clamp,mix,ramp,phase,vMix,pad,edit,solvePad} from './limbs.mjs';
const PI=Math.PI,TAU=2*PI, sides=['L','R'];
const definitions=[
 ['stand','站立',1,3.8,true],['sitSlow','慢慢坐下',2,2.7,false,'sitIdle'],
 ['sitFast','利落坐下',3,1.15,false,'sitIdle'],['rise','起身',4,1.73,false,'stand'],
 ['run','疾跑',5,.66,true],['ears','侧耳听声',6,5.6,true],['sitIdle','坐着张望',7,12,true],
 ['loaf','母鸡蹲',8,3.2,false],['tuck','揣爪打盹',9,3.6,false],['sleep','入睡',10,4.5,false],
 ['wake','醒来',10,2.23,false,'sitIdle'],['stretch','伸懒腰',11,5.15,false,'sideSleep'],
 ['sideSleep','侧卧休息',12,4,true],['roll','翻身撒娇',12,3.8,false,'sideSleep'],
 ['pickup','拎起摇晃',13,3.8,false],['land','放下',13,1.24,false,'sitIdle'],
 ['touch','摸摸小猫',14,2.75,false,'sitIdle'],['edge','扒边张望',15,7.2,false],
 ['typeUpright','直坐打字',16,7.6,true],['typeLean','俯身候键',16,7.6,true],['typeHop','瞬移打字',16,7.6,true],
 ['mouse','使用弦月鼠标',17,4.25,true],
 ['walk','四肢慢走',18,huangyueWalk.period,true]
];
export const ACTIONS=definitions.map(([id,label,group,duration,loop,next=null])=>({id,label,group,duration,loop,next}));
const rot=(s,n,x=0,y=0,z=0)=>edit(s,n,{r:[x,y,z]});
const shift=(s,n,x=0,y=0,z=0)=>edit(s,n,{t:[x,y,z]});
function support(s,kind,side,point=pad(kind,side,s.pose)){
  solvePad(s,kind,side,point,[0,0,0],true);
}
function steady(s,t,amp=1){
  const breath=Math.sin(TAU*t/3.8)*amp;
  shift(s,'chest',0,.0026*breath,0);rot(s,'neck',-.011*breath);
  for(const side of sides)support(s,'fore',side);
  s.tail.energy=.055*amp;
}
function seatedTransition(s,t,fast,rising,ctx){
  const p=fast?ramp(t,.085,.57):ramp(t,.20,2.16);
  s.pose=rising?(1-ramp(t,.16,1.52))*(ctx.startPose??1):mix(ctx.startPose??0,1,p);
  let fore,rock,settle;
  if(rising){
    fore=phase(t,0,.32,1.05,1.66);rock=phase(t,.11,.53,.92,1.73);
    settle=0; s.phase=t<.34?'取撑':t<1.22?'抬臀':'站稳';
  }else if(fast){
    fore=phase(t,0,.13,.48,.72);rock=phase(t,.05,.28,.52,.81);
    settle=phase(t,.41,.57,.59,.88)-.23*phase(t,.61,.82,.85,1.11);
    s.phase=t<.16?'预备':t<.49?'落座':t<.8?'吸收冲击':'坐稳';
  }else{
    fore=phase(t,.02,.35,1.62,2.32);rock=phase(t,.14,.75,1.66,2.4);
    settle=.40*phase(t,1.61,2.02,2.11,2.61);
    s.phase=t<.36?'后掌收进':t<1.81?'屈髋':'落稳';
  }
  rot(s,'spine',.075*fore);shift(s,'chest',0,-.015*rock-.014*settle,.022*fore);
  rot(s,'head',-.09*fore+.06*settle);
  for(const side of sides){
    const sign=side==='L'?1:-1;
    const u=s.pose;
    const start=pad('fore',side,0),end=pad('fore',side,1);
    const step=rising?u:ramp(u,sign>0?.12:.3,sign>0?.49:.69);
    const toe=vMix(start,end,step);
    toe[1]+=.014*Math.sin(PI*step);
    solvePad(s,'fore',side,toe,[0,0,0],toe[1]<.002);
  }
  s.tail.lift=.24*rock;s.tail.energy=.15*rock;
}
// Small, rounded steps. Use the standing skeleton's own pad targets and
// leave the gallop's paired flight and stride morphs out of this gait.
export function walk(s,t){
  const {feet,hip,shoulder}=walkCycle(huangyueWalk,t);
  const hips=Math.cos(hip),shoulders=Math.cos(shoulder);
  const yaw=.062*Math.sin(hip),twist=.045*(shoulders-hips);
  const roll=-.052*hips,bob=.0065*Math.cos(2*hip);
  shift(s,'root',.013*hips,-.010+bob,.003*Math.sin(2*hip));
  rot(s,'pelvis',0,yaw,roll);
  rot(s,'spine',.038*Math.cos(2*hip),twist-yaw,-roll-.032*shoulders);
  rot(s,'chest',-.029*Math.cos(2*hip),.058*Math.sin(shoulder)-twist,-.020*shoulders);
  shift(s,'chest',.004*shoulders,.003*Math.cos(2*shoulder),0);
  rot(s,'neck',.026*Math.sin(2*shoulder-.7),-.029*Math.sin(shoulder),.035*shoulders);
  rot(s,'head',.021+.013*Math.sin(2*shoulder-1.2),-.025*shoulders,-.021*Math.cos(shoulder-.42));
  for(const {kind,side,sign,travel,arc,pitch,height,support} of feet){
    const fore=kind==='fore',p=pad(kind,side,0);
    p[0]+=sign*((fore?-.012:-.008)+.009*arc);
    p[1]+=height;
    p[2]+=travel;
    if(fore)shift(s,'scapula.'+side,0,.006*arc,.32*travel);
    solvePad(s,kind,side,p,[pitch,0,.054*sign*arc],support);
  }
  s.tail.swing=.30*Math.sin(hip-.47);s.tail.lift=.16+.052*Math.sin(2*hip-.61);
  s.tail.tipFlick=.14*Math.cos(hip-1.41);
  s.ears.alert=.32;s.ears.listen=.13*Math.sin(shoulder-.37);
  s.face.tracking=.56;s.props.airborne=false;
}
function gallop(s,t,ctx){
  const period=.66,phaseAt=((t/period*(ctx.speed??1))%1+1)%1;
  s.stridePhase=phaseAt;
  const wheel=TAU*phaseAt;
  const stride=.057*clamp(ctx.stride??1,.35,1.25);
  // Fore and hind pairs each have a leading and a trailing paw.
  const stations=[['fore','L',.015,.245],['fore','R',.107,.255],['hind','L',.49,.29],['hind','R',.595,.27]];
  const lift=-.023-.023*Math.cos(2*wheel-1.40);
  shift(s,'root',0,lift,0);
  rot(s,'pelvis',.12*Math.sin(wheel-.5));rot(s,'spine',.21*Math.sin(wheel+.2));
  rot(s,'chest',-.14*Math.sin(wheel+.65));rot(s,'neck',-.10*Math.sin(wheel+.16));
  for(const [kind,side,start,stance] of stations){
    const u=(phaseAt+1-start)%1,p=pad(kind,side,0);
    const sign=side==='L'?1:-1;
    let swing=0;
    if(u<stance)p[2]+=stride*(1-2*u/stance);
    else{
      const v=(u-stance)/(1-stance),v2=v*v,v3=v2*v;
      const speed=-2*stride*(1-stance)/stance;
      p[2]+=-stride+2*stride*(3*v2-2*v3)+speed*(2*v3-3*v2+v);
      swing=Math.sin(PI*v)**2;
      p[1]+=(kind==='fore'?.096:.116)*swing;
    }
    p[0]+=sign*(kind==='fore'?-.020+.010*swing:.006*swing);
    solvePad(s,kind,side,p,[.26*swing,0,sign*.05*swing],u<stance);
  }
  s.tail.energy=.72;s.tail.lift=.24;s.tail.swing=.14*Math.sin(wheel-.51);
  s.face.tracking=.3;s.ears.alert=.65;
  s.props.airborne=!Object.values(s.contacts).some(v=>v.support);
  s.phase=s.props.airborne?'腾空':'承重与蹬伸';
}
function earPhrase(s,t,mode){
  const u=t%5.6;
  const left=phase(u,.12,.41,.84,1.18),right=phase(u,1.43,1.77,2.26,2.57);
  const airplane=phase(u,2.81,3.18,3.62,3.98),alert=phase(u,4.14,4.39,4.97,5.36);
  if(Object.hasOwn(heldEarIntents,mode))Object.assign(s.ears,heldEarIntents[mode]);
  else Object.assign(s.ears,{listen:left-right,fold:.83*airplane,alert:.84*alert});
  rot(s,'neck',-.018, .073*(s.ears.listen||0));s.face.gaze=[.3*(s.ears.listen||0),.1];
}
function idle(s,t,ctx){
  s.pose=1;steady(s,t*.95,.75);
  const seed=Math.floor(ctx.seed??0);
  const u=((t+(Math.abs(seed)%13)*.47)%12+12)%12;
  const look=phase(u,.55,1.04,1.98,2.54)-.86*phase(u,4.32,4.94,5.77,6.46);
  const tilt=phase(u,1.00,1.59,1.90,2.68);
  const flick=phase(u,3.10,3.18,3.23,3.44)-.48*phase(u,3.45,3.51,3.55,3.70);
  rot(s,'neck',-.033*tilt,.17*look,.13*tilt);
  s.face.gaze=[.64*look*1.0,.12*tilt];s.face.tracking=1-.81*Math.abs(look);
  s.face.blink=phase(u,7.17,7.43,7.65,8.00);
  s.ears.listen=clamp(.42*look+.48*flick,-1,1);
  const reach=phase(u,8.51,9.64,10.48,11.91);
  const styles=['sweep','return','tip','lift','fan'];
  // Use time since admission so a long idle can explore every tail phrase.
  const turn=Math.floor(((ctx.localTime??t)+(Math.abs(seed)%13)*.47)/12);
  const style=ctx.tailVariant||styles[(Math.abs(seed)+turn)%styles.length];
  const curl=phase(u,9.28,9.75,10.32,11.51);
  if(style==='lift'){s.tail.lift=.72*reach;s.tail.swing=.13*curl;}
  else if(style==='tip'){s.tail.lift=.36*reach;s.tail.tap=phase(u,9.79,9.85,9.95,10.05);}
  else if(style==='return'){s.tail.swing=-.65*reach+.32*curl;s.tail.lift=.24*curl;}
  else if(style==='sweep'){s.tail.swing=.68*reach*Math.cos((u-9.0)*1.76);s.tail.drop=.19*reach;}
  else {s.tail.swing=.94*reach;s.tail.lift=.28*reach;}
  s.tail.energy=.26;
}
function foldBody(s,t,tucked){
  s.pose=1;
  const entry=ramp(t,.05,1.92),press=ramp(t,1.28,2.58);
  s.pose=1-(tucked?.12:.25)*press;
  shift(s,'spine',0,-(.012*entry+.008*press),-.012*entry);
  rot(s,'spine',.11*entry);shift(s,'chest',0,-(tucked?.008:.006)*press,.013*entry);
  rot(s,'neck',(tucked?.18:.017)*press);
  for(const side of sides){
    const sign=side==='L'?1:-1;
    const f=ramp(t,side==='L'?.12:.63,side==='L'?1.05:1.66);
    const base=pad('fore',side,s.pose);
    const goal=tucked?[sign*.085,.073,-.017]:[sign*.079,.036,.018];
    const p=vMix(base,goal,f);p[1]+=.029*Math.sin(PI*f);
    solvePad(s,'fore',side,p,[f*(tucked?1.22:.64),sign*.07*f,sign*.10*f],f<.005);
  }
  s.face.squint=(tucked?.79:.10)*press;s.face.tracking=tucked?.21:.82;
  s.ears.fold=.16*press;s.tail.still=.75*press;
  s.phase=t<.65?'左掌卸力':t<1.67?'右掌收回':'胸腹安定';
}
function sleepWake(s,t,waking){
  if(waking)foldBody(s,2.8*(1-ramp(t,.6,2.14)),true);
  else foldBody(s,t,true);
  const close=waking?1-ramp(t,.14,.69):ramp(t,.84,2.69);
  const sink=waking?1-ramp(t,.36,1.22):ramp(t,1.42,3.72);
  const drowse=waking?0:phase(t,.42,.68,.83,1.17)*.32;
  s.face.sleep=close;s.face.blink=clamp(close+drowse);s.face.squint=.22*sink;
  s.face.tracking=1-clamp(sink*1.15);
  rot(s,'neck',.24*sink+.014*Math.sin(t*1.58)*sink,0,.036*sink);
  s.ears.fold=.23*sink;s.ears.alert=waking?.52*phase(t,0,.21,.40,1):0;
  s.tail.still=.90*sink;
  s.phase=waking?(t<.65?'听见与睁眼':'抬头定睛'):(t<2.7?'慢闭眼':'熟睡呼吸');
}
function sideRest(s,amount,roll=0){
  // The body rolls about its planted shoulder rather than rotating about the belly centre.
  const theta=1.42*amount+.11*roll;
  s.pose=.38*amount;
  rot(s,'root',-.037*amount,.055*amount,theta);
  shift(s,'root',.13*Math.sin(theta),.235*Math.sin(theta)+.009*amount+.0034*roll,0);
  rot(s,'spine',.09*amount,0,.052*roll);
  rot(s,'neck',.10*amount,.055*amount,-.18*amount-.09*roll);
  rot(s,'foreUpper.L',-.22*amount,.14*amount,.27*amount);
  rot(s,'foreLower.L',-.40*amount,-.05*amount,.17*amount);
  rot(s,'forePaw.L',.48*amount);
  rot(s,'foreUpper.R',.21*amount,-.10*amount,-.10*amount);
  rot(s,'hindUpper.L',-.17*amount,0,.20*amount);
  rot(s,'hindLower.L',.41*amount);rot(s,'hindPaw.L',-.32*amount);
  rot(s,'hindUpper.R',.20*amount,0,-.09*amount);
  s.tail.still=.84*amount;s.tail.drop=.38*amount;
}
function stretch(s,t){
  if(t>=3.25){
    const u=ramp(t,3.25,4.92);sideRest(s,u);
    // The rear hock and shoulder settle a beat apart, carrying the low stretch out.
    rot(s,'spine',.09*u,0,.09*Math.sin(PI*u));
    rot(s,'chest',-.05*Math.sin(PI*u));s.face.squint=.39*u;
    s.phase='侧肩着地';return;
  }
  const low=phase(t,.49,1.43,1.63,2.42),forward=phase(t,1.54,2.43,2.68,3.25);
  const reach=phase(t,.10,.82,2.21,3.25);
  rot(s,'pelvis',-.085*low+.06*forward);
  rot(s,'spine',.19*low-.10*forward);
  rot(s,'chest',.125*low-.075*forward);
  shift(s,'chest',0,-.052*low+.012*forward,.032*forward);
  rot(s,'neck',-.14*low-.033*forward);
  for(const side of sides){
    const delay=side==='L'?0:.11;
    const w=phase(t,.10+delay,.78+delay,2.32+delay,3.24);
    const p=pad('fore',side,0);p[2]+=.088*w;p[1]+=.028*Math.sin(PI*w);
    solvePad(s,'fore',side,p,[.11*Math.sin(PI*w),0,0],w>.996||w<.004);
    support(s,'hind',side);
  }
  s.face.squint=.40*low;s.tail.lift=.42*reach;
  s.phase=t<.85?'伸爪':t<1.68?'低胸高髋':'前压回撑';
}
function sideSleep(s,t,rolling){
  const roll=rolling?phase(t,.74,1.86,2.65,3.75):0;
  sideRest(s,1,roll);
  s.face.sleep=rolling?1-ramp(t,.12,.60):1;s.face.blink=s.face.sleep;
  s.face.tracking=rolling?ramp(t,.39,.82):0;s.face.squint=.24*roll;
  s.ears.listen=rolling?.47*phase(t,.08,.31,.47,.80):0;
  rot(s,'neck',.10-.15*roll,.055+.17*roll,-.18-.46*roll);
  rot(s,'foreUpper.L',-.22-.29*roll,.14+.13*roll,.27+.17*roll);
  rot(s,'foreLower.L',-.40-.26*roll);
  rot(s,'forePaw.L',.48+.45*roll+.040*Math.sin(6*t)*roll);
  rot(s,'hindUpper.L',-.17+.16*roll,0,.20+.16*roll);
  s.phase=rolling?(t<.65?'察觉':t<2.6?'翻腹撒娇':'回侧卧'):'侧卧呼吸';
  shift(s,'chest',0,.002*Math.sin(TAU*t/4),0);
}

export {steady,seatedTransition,gallop,earPhrase,idle,foldBody,sleepWake,sideRest,stretch,sideSleep};
