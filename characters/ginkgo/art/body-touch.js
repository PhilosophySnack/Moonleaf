import * as THREE from 'three';
import {touchPicking} from './touch-picking.js';

const smooth=THREE.MathUtils.smoothstep;
const pulse=(t,rise,hold,end)=>smooth(t,0,rise)*(1-smooth(t,hold,end));

function purrSound(){
  let context,level;
  function unlock(){
    try{
      if(!context){
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(!Audio)return;
        context=new Audio();
        const length=context.sampleRate*2,buffer=context.createBuffer(1,length,context.sampleRate),samples=buffer.getChannelData(0);
        for(let i=0;i<length;i++){
          const t=i/context.sampleRate,p=2*Math.PI*25*t+.20*Math.sin(Math.PI*t);
          const breath=.67+.33*Math.cos(Math.PI*t);
          samples[i]=breath*(.30*Math.sin(2*p)+.40*Math.sin(3*p)+.19*Math.sin(5*p)+.09*Math.sin(7*p));
        }
        const loop=context.createBufferSource();loop.buffer=buffer;loop.loop=true;
        level=context.createGain();level.gain.value=0;loop.connect(level).connect(context.destination);loop.start();
      }
      if(context.state==='suspended')context.resume().catch(()=>{});
    }catch{/* Visual responses also work without Web Audio. */}
  }
  return {unlock,dispose(){if(context)context.close().catch(()=>{});},set(value){if(level)level.gain.setTargetAtTime(.105*value,context.currentTime,.07);}};
}

export function bodyTouch(canvas,camera,root){
  let gain=0;canvas.dataset.reaction='rest';
  const audio=purrSound(),nose=root.getObjectByName('Ginkgo_Nose'),nosePoint=new THREE.Vector3();
  nose.geometry.computeBoundingSphere();
  let picker,pressed=null,stroke=null,pokes=[],reaction='rest',began=0,lastRub=0,earIndex=-1,lastHeart=-Infinity;
  let lastVolume=0,stage='rest';
  const hearts=new Set();
  const clock=()=>performance.now()/1000;
  const setVolume=value=>{
    if(Math.abs(value-lastVolume)>.014||value===0&&lastVolume!==0){audio.set(value);lastVolume=value;}
  };
  function label(next){
    if(stage===next)return;
    stage=next;canvas.dataset.reaction=next;
  }
  function heart(){
    const span=document.createElement('span');span.className='touch-heart';span.setAttribute('aria-hidden','true');span.textContent='♥';
    const frame=canvas.getBoundingClientRect(),parent=canvas.parentElement.getBoundingClientRect();
    span.style.left=(frame.left-parent.left+(.5+.5*nosePoint.x)*frame.width+15)+'px';
    span.style.top=(frame.top-parent.top+(.5-.5*nosePoint.y)*frame.height-6)+'px';
    span.style.setProperty('--drift',(15+Math.random()*18)+'px');canvas.parentElement.append(span);hearts.add(span);
    span.onanimationend=()=>{span.remove();hearts.delete(span);};
  }
  function react(kind,now){
    if(reaction==='angry'&&now-began<2.2)return;
    if(kind==='purr'||kind==='chin'){
      if(reaction==='nose'&&now-began<1.25)return;
      lastRub=now;
      if(reaction===kind)return;
    }
    if(kind==='nose'&&reaction==='nose'&&now-began<1.4)return;
    began=now;reaction=kind;
    if(kind==='body')earIndex=Math.random()<.52?(Math.random()<.5?0:1):-1;
    label(kind);
  }
  function onTap(region,now){
    if(region!=='tail')pokes=[];
    if(region==='tail'){
      pokes=pokes.filter(t=>now-t<=6);
      pokes.push(now);
      if(pokes.length>=3){pokes=[];react('angry',now);}
      else react('tail',now);
    }else if(region==='nose'||region==='body')react(region,now);
    else if(region==='head'||region==='cheek'||region==='chin')react(region==='chin'?'chin':'purr',now);
  }
  function rub(zone,e){
    const now=clock();
    if(zone!=='head'&&zone!=='chin'){stroke=null;return;}
    const x=e.clientX,y=e.clientY;
    if(!stroke||stroke.zone!==zone||now-stroke.seen>.70){
      stroke={zone,x,y,seen:now,dx:0,dy:0,dir:null};return;
    }
    stroke.dx+=x-stroke.x;stroke.dy+=y-stroke.y;stroke.x=x;stroke.y=y;stroke.seen=now;
    const dist=Math.hypot(stroke.dx,stroke.dy),threshold=Math.max(5,Math.min(16,canvas.clientHeight*.024));
    if(dist<threshold)return;
    const dir=[stroke.dx/dist,stroke.dy/dist];
    if(stroke.dir&&dir[0]*stroke.dir[0]+dir[1]*stroke.dir[1]<-.4){
      pokes=[];react(zone==='head'?'purr':'chin',now);
    }
    stroke.dir=dir;stroke.dx=stroke.dy=0;
  }
  const hit=e=>picker?.at(e.clientX,e.clientY);
  function pointer(kind,e){
    if(kind==='leave'||kind==='cancel'){stroke=null;if(kind==='cancel')pressed=null;return;}
    const zone=hit(e);
    if(kind==='down'){pressed=zone;if(gain>0)audio.unlock();}
    // The base cancels taps after a drag. Keep the contact from pointer-down as the cat moves.
    if(kind==='tap'&&pressed)onTap(pressed,clock());
    if(kind==='tap')pressed=null;
    if(kind==='hover')rub(zone==='cheek'?'head':zone,e);
    canvas.dataset.region=zone||'';
  }
  function reset(){
    pressed=stroke=null;pokes=[];reaction='rest';label('rest');setVolume(0);
    for(const h of hearts)h.remove();hearts.clear();lastHeart=-Infinity;
  }
  return {reset,pointer,dispose(){reset();audio.dispose();picker?.dispose();},setGain(value){gain=value;},capture(){
    picker??=touchPicking(root,canvas,camera);
    picker.capture();nosePoint.copy(nose.geometry.boundingSphere.center).applyMatrix4(nose.matrixWorld).project(camera);
  },pose(s,time,extendTail){
    const now=clock(),t=now-began;
    // Keep the extended side of the approved 52-joint sweep accessible from the front.
    if(extendTail||reaction==='tail'||reaction==='angry')s.swish={kind:'reach',phase:.47+.026*Math.sin(time*1.25),side:1,strength:.89};
    let volume=0,alive=false;
    if(reaction==='purr'||reaction==='chin'){
      const w=smooth(t,0,.24)*(1-smooth(now-lastRub,.75,1.85));alive=now-lastRub<1.85;
      s.happy=.89*w;s.blink=.43*w;s.attention=1-.84*w;
      s.purrShut=w;
      if(reaction==='purr'){
        s.pitch-=.054*w;s.tilt+=.045*w;s.ribs+=w*(.3+.16*Math.sin(20*t));volume=w;
      }else{
        s.pitch-=.34*w;s.eyeY+=.48*w;s.tilt-=.045*w;
        if(w>.48&&now-lastHeart>.47){heart();lastHeart=now;}
      }
    }else if(reaction==='nose'){
      alive=t<1.65;s.attention=0;s.convergence=pulse(t,.16,.62,.84);
      s.pitch-=.14*pulse(t,.45,.71,.87);
      const sneeze=pulse(t-.76,.075,.12,.35);
      s.blink=Math.max(s.blink,sneeze);s.pitch+=.32*sneeze-.073*pulse(t-1,.12,.19,.49);
      s.ribs-=2.1*sneeze;
      if(t>.76)label('sneeze');
    }else if(reaction==='body'){
      alive=t<.88;const rebound=Math.sin(13*t)*Math.exp(-4.5*t);
      s.ribs-=3.9*rebound;s.belly+=.48*rebound;s.pitch+=.076*rebound;
      if(earIndex>=0&&t>.12&&t<.72)s.ear={index:earIndex,phase:(t-.12)/.60,strength:.93};
    }else if(reaction==='tail'||reaction==='angry'){
      const mad=reaction==='angry',end=mad?3.5:1.45,w=pulse(t,.12,mad?2.2:.60,end);
      alive=t<end;s.swish.strength*=1-.78*w;
      s.attention=1-w;s.eyeX=1.45*w;s.eyeY=-.39*w;s.yaw=.37*w;s.tilt=-.057*w;
      if(mad){s.angry=w;s.pitch+=.07*w;}else s.earLook=w;
    }
    if(!alive&&reaction!=='rest'){reaction='rest';label('rest');}
    setVolume(gain*volume);
  }};
}
