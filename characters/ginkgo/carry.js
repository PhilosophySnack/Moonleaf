import {PickupMotion} from './art/pickup-motion.js'
import {createLandingInput} from '../../packages/engine/src/landing-input.ts'

// Window placement follows the full screen displacement. Its velocity also
// drives the hanging body, while model coordinates stay inside the canvas.
export function createCarry(random=Math.random){
  const motion=new PickupMotion()
  const landing=createLandingInput()
  let origin=0,units=1,grip='underarm',firstLiftFrame=false
  function drag(phase,dx,dy,height){
    if(phase==='end'){
      if(motion.phase==='held'){motion.release();landing.release()}
      return
    }
    if(phase==='start'){
      // A midair re-grab continues the same suspended pose.
      if(motion.phase==='ground'){
        grip=random()<.5?'underarm':'scruff'
        firstLiftFrame=true
      }
      units=1.36/Math.max(height,1);origin=motion.x.x
      motion.grab({x:1,z:0});motion.pointer(0,0,performance.now()/1000)
    }
    if(motion.phase!=='held')return
    const x=dx*units,y=-dy*units
    const lift=Math.max(.13,Math.min(.24,.17+y*.12))
    motion.steer(origin+x,0,lift,.91)
    motion.pointer(x,y,performance.now()/1000)
  }
  function advance(dt){
    // The frame interval can include time before the press. Show the seated
    // endpoint once before integrating a fresh lift on either renderer.
    if(firstLiftFrame){firstLiftFrame=false;return}
    motion.advance(dt)
  }
  function takeImpact(){
    const impact=motion.impact
    motion.impact=0
    return impact
  }
  return {motion,drag,advance,takeImpact,deskFrame:input=>landing.frame(input,motion.active),get grip(){return grip}}
}
