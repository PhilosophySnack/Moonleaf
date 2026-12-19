import {MathUtils,Vector3} from 'three';
import {centeredHome} from './typing.js';

// Keep short clicks until the paw reaches the switch, including down/up
// pairs that arrive between two frames. Each side has independent travel.
function mouseSwitch(){
  let held=false,pending=0,phase='up',age=0,depth=0;
  return {
    get depth(){return depth;},
    get busy(){return held||pending>0||phase!=='up';},
    get moving(){return pending>0||phase==='release'||(phase==='press'&&(depth<1||!held));},
    set(down){if(down&&!held)pending++;held=down;},
    reset(){held=false;pending=0;phase='up';age=depth=0;},
    step(dt,landed){
      if(phase==='up'&&pending&&landed){pending--;phase='press';age=0;}
      age+=dt;
      if(phase==='press'){
        depth=MathUtils.smoothstep(age,0,.055);
        if(age>=.085&&(!held||pending)){phase='release';age=0;}
      }else if(phase==='release'){
        depth=1-MathUtils.smoothstep(age,0,.07);
        if(depth===0)phase='up';
      }
    }
  };
}

export function mouseSession(desk){
  const left=mouseSwitch(),right=mouseSwitch();
  const mouse={reach:0,left:0,right:0,goal:new Vector3(),surface:new Vector3()};
  const state={centered:true,upright:true,center:desk.seat.x,forward:desk.seat.z,
    activity:0,leanSide:0,leanForward:0,sway:0,head:0,lanes:[],mouse};
  let inside=false,reachTime=0,x=0,z=0,targetX=0,targetZ=0;
  function pose(){
    const reach=MathUtils.smootherstep(reachTime,0,1);
    mouse.reach=reach;mouse.left=left.depth;mouse.right=right.depth;
    desk.indexMouse.pose(x,z,left.depth,right.depth,mouse.surface);
    centeredHome(mouse.goal,state.center,-1,0,0,true).lerp(mouse.surface,reach);
    mouse.goal.y+=.105*Math.sin(Math.PI*reach);
    // The ribs turn toward the mouse. The opposite paw stays planted.
    state.leanSide=-reach*(.96-2.4*x);
    state.leanForward=reach*(.40+1.3*z);
    state.activity=.68*reach;
  }
  function reset(keepPosition=false){
    inside=false;left.reset();right.reset();reachTime=0;
    if(!keepPosition)x=z=0;
    targetX=x;targetZ=z;pose();
  }
  reset();
  return {state,reset,get live(){return true;},
    move(horizontal,depth,buttons){
      inside=true;
      // The comfortable reach on a desk is rounded at the corners.
      const radius=Math.max(1,Math.hypot(horizontal,depth));
      targetX=.036*horizontal/radius-.022;
      targetZ=.071*depth/radius;
      left.set(Boolean(buttons&1));right.set(Boolean(buttons&2));
    },
    leave(){inside=false;left.set(false);right.set(false);},
    get running(){
      return left.moving||right.moving||(inside?reachTime<1:reachTime>0)||
        Math.abs(x-targetX)+Math.abs(z-targetZ)>.00005;
    },
    step(seconds){
      for(let remaining=seconds;remaining>1e-7;){
        const dt=Math.min(remaining,1/120);remaining-=dt;
        const resting=!(inside||left.busy||right.busy);
        reachTime=MathUtils.clamp(reachTime+(resting?-dt/.43:dt/.42),0,1);
        const travel=1-Math.exp(-dt*19*MathUtils.smootherstep(reachTime,.75,1));
        // Once lifted away the prop stays where the cat left it.
        if(resting){targetX=x;targetZ=z;}
        x+=(targetX-x)*travel;z+=(targetZ-z)*travel;
        left.step(dt,reachTime>=.995);right.step(dt,reachTime>=.995);
      }
      pose();return state;
    }
  };
}

export function bindDeskMouse(canvas,orbit,session,wake){
  let captured=null;
  function update(event){
    const mouse=session();
    if(!mouse||event.isPrimary===false)return;
    const bounds=canvas.getBoundingClientRect();
    const u=(event.clientX-bounds.left)/bounds.width*2-1;
    const v=(event.clientY-bounds.top)/bounds.height*2-1;
    const az=orbit.getAzimuthalAngle(),c=Math.cos(az),s=Math.sin(az);
    mouse.move(c*u+s*v,-s*u+c*v,event.buttons);
    wake();
  }
  canvas.addEventListener('pointermove',update);
  canvas.addEventListener('pointerdown',event=>{
    if(!session()||event.isPrimary===false||![0,2].includes(event.button))return;
    event.stopImmediatePropagation();event.preventDefault();
    canvas.focus({preventScroll:true});canvas.setPointerCapture(event.pointerId);
    captured=event.pointerId;update(event);
  },true);
  canvas.addEventListener('pointerup',event=>{
    if(!session()||event.pointerId!==captured)return;
    event.stopImmediatePropagation();update(event);
    if(!(event.buttons&3)){
      captured=null;
      if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
      const r=canvas.getBoundingClientRect();
      if(event.pointerType==='touch'||event.clientX<r.left||event.clientX>r.right||
        event.clientY<r.top||event.clientY>r.bottom)leave();
    }
  },true);
  function leave(){const mouse=session();if(mouse){mouse.leave();wake();}}
  canvas.addEventListener('pointerleave',()=>{if(captured===null)leave();});
  canvas.addEventListener('lostpointercapture',e=>{if(captured===e.pointerId){captured=null;leave();}});
  canvas.addEventListener('pointercancel',()=>{captured=null;leave();});
  canvas.addEventListener('contextmenu',e=>{if(session())e.preventDefault();});
}
