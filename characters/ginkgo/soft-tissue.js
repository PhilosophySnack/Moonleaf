import {createTissueTrial} from './art/tissue/tissue-trial.js'
import {solidController} from './art/tissue/volume-preview.js'
import {createAdaptiveSolid} from './art/tissue/adaptive-solid.js'

// Match the adaptive viewer's bind order. Both solvers belong to one pet.
// They temporarily swap geometry and paint, so capture the authored pose first
// and release the two layers in reverse order before hit tests or rig cleanup.
export function bindTissue(templates,coats){
  const shared=createTissueTrial(coats)
  const interior=solidController(templates,coats,createAdaptiveSolid)
  return function draw(renderer,scene,camera,root,coat,clock,showBase=false){
    const items=interior.capture(root,coat)
    try{
      if(!shared.apply(root,coat,clock))throw Error('银杏软组织未绑定到当前姿态')
      interior.apply(root,coat,items,shared,clock,false,false)
      if(!showBase)renderer.render(scene,camera)
    }finally{
      interior.restore()
      shared.restore()
    }
    // The offline A/B viewer can inspect the unmodified pose. Keep both
    // simulations advancing so switching back also works on a paused frame.
    if(showBase)renderer.render(scene,camera)
  }
}
