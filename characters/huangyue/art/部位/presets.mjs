// Ear sides are the cat's own. These inputs use the same springs, contact
// solver and skin as the ears and tail driven by the full-body actions.
export const heldEarIntents={
  upright:{alert:.83},airplane:{fold:.86},left:{listen:.87},right:{listen:-.87}
};
const follow={id:'auto',label:'跟随动作'};
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const pulse=(t,a,b,c,d)=>smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)));
const flick=t=>pulse(t,.15,.22,.25,.42);
const twitch=t=>flick(t)+.55*pulse(t,.48,.55,.59,.76);

// Keep the original one-ear stroke and the native ear springs. The desk
// layer can add a weaker second flick without looping the preview clip.
export function deskEarIntent(ears,beat){
  const {kind,side,phase,echoPhase,strength,weight}=beat;
  if(kind==='flick'){
    const stroke=p=>flick(.15+.42*p);
    ears[side>0?'left':'right']=.62*strength*(stroke(phase)+.55*stroke(echoPhase));
  }else if(kind==='listen'){
    ears.listen=heldEarIntents[side>0?'left':'right'].listen*weight;
    // Add a small outward tilt to the leading ear. A pure turn around the
    // vertical axis is nearly invisible in the desktop's frontal projection.
    ears[side>0?'left':'right']=.28*weight;
  }else if(kind==='airplane'){
    ears.fold=heldEarIntents.airplane.fold*.48*weight;
    ears.alert=(ears.alert??0)*(1-weight);
  }else{
    const existing=ears.alert??0;
    ears.alert=existing+(1-existing)*heldEarIntents.upright.alert*weight;
  }
}

// The entry plays once. Subsequent loops begin with the tail already resting
// beside the haunch, including when this preview overlays a seated idle.
function sideRest(id,label,side,flick){
  const intro=1.4, period=flick?3.2:3.6;
  return {id,label,group:'侧放摆尾',intro,duration:intro+2*period,intent(t){
    const lay=smooth((t-.04)/1.19),lower=smooth((t-.18)/(intro-.18));
    const beat=Math.max(0,t-intro)%period;
    if(flick){
      const first=pulse(beat,.20,.40,.47,.83),second=pulse(beat,.82,.99,1.05,1.33);
      return {side:side*lay,drop:.87*lower,tipFlick:side*(-first+.32*second)};
    }
    const sweep=.5-.5*Math.cos(2*Math.PI*beat/period);
    return {side:side*lay,drop:.88*lower,swing:-side*.74*sweep};
  }};
}

export const PART_PRESETS={
  ears:[follow,
    ...[['upright','警觉竖耳'],['airplane','飞机耳'],['left','听左侧'],['right','听右侧']].map(
      ([id,label])=>({id,label,duration:5.6,intent:()=>heldEarIntents[id]})),
    {id:'twitch-left',label:'左耳轻抖',duration:2.4,intent:t=>({left:.62*twitch(t)})},
    {id:'twitch-right',label:'右耳轻抖',duration:2.4,intent:t=>({right:.62*twitch(t)})}
  ],
  tail:[follow,
    {id:'sway',label:'左右跟摆',duration:3.6,intent:t=>({swing:.84*Math.sin(2*Math.PI*t/3.6)})},
    {id:'lift',label:'轻抬尾巴',duration:3.4,intent:t=>({lift:.86*pulse(t,.06,.7,1.65,2.85)})},
    {id:'release',label:'缓缓放尾',duration:4.8,intent:t=>({drop:pulse(t,.16,2.45,3.25,4.68)})},
    {id:'sweep',label:'贴地低扫',duration:4.2,intent:t=>({drop:.97,swing:.88*Math.sin(2*Math.PI*t/4.2)})},
    {id:'tap',label:'尾尖轻拍',duration:2.4,intent:t=>({tap:pulse(t,.14,.21,.29,.36)})},
    sideRest('side-left','左侧慢摆',1,false),sideRest('side-right','右侧慢摆',-1,false),
    sideRest('side-flick-left','左侧甩尾尖',1,true),sideRest('side-flick-right','右侧甩尾尖',-1,true)
  ]
};

export function partIntent(selection,time,authored){
  if(!selection)return authored||{};
  const elapsed=Math.max(0,time-selection.start);
  const {preset,from,blendTime}=selection, intro=preset.intro??0;
  const timeInClip=elapsed+(selection.phaseOffset??0);
  let result=authored||{};
  if(preset.intent){
    const t=timeInClip<intro?timeInClip:intro+(timeInClip-intro)%(preset.duration-intro);
    result=preset.intent(t);
  }
  if(!from || elapsed>=blendTime)return result;
  const k=smooth(elapsed/blendTime),mixed={...result};
  for(const key of ['side','tipFlick','drop','lift','swing','still','energy','tap']){
    const a=from[key]??0,b=result[key]??0;
    mixed[key]=a+(b-a)*k;
  }
  return mixed;
}
