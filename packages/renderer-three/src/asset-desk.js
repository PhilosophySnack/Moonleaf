import {AnimationMixer,LoopOnce,Vector3} from 'three'
import {bindDeskInput} from '../../engine/src/desk-input.ts'

// An exported scene can implement the desktop contract entirely with node and clip names.
export function bindAssetDesk(scene,animations,config){
  const mixer=new AnimationMixer(scene),clips=new Map(animations.map(clip=>[clip.name,clip]))
  const held=new Map(),rests=new Map()
  const spec=config.keyboard??{},mouse=config.mouse??{}
  function play(name,loop=false){
    const clip=clips.get(name)
    if(!clip)return
    const action=mixer.clipAction(clip)
    if(!loop)action.setLoop(LoopOnce,1)
    action.reset().play()
  }
  function part(name){
    if(!name)return null
    const node=scene.getObjectByName(name)
    if(node&&!rests.has(node))rests.set(node,node.position.clone())
    return node
  }
  const mount=part(mouse.node),buttons=[part(mouse.left),part(mouse.right)]
  const travel=mouse.travel??[.04,.07],pointer=new Vector3()
  let mask=0,active=false,privateLast=false
  function restMouse(){
    for(const node of [mount,...buttons])if(node)node.position.copy(rests.get(node))
    mask=0;active=false
  }
  const keyboard={
    down(code){
      const node=part(spec.nodes?.[code]??code)
      if(!node)return
      held.set(code,node)
      play(spec.clips?.[code]??(spec.clipPattern??'Press_{code}').replace('{code}',code))
    },
    up(code){
      const node=held.get(code)
      if(node)node.position.copy(rests.get(node))
      held.delete(code)
    },
    reset(){
      for(const code of held.keys())this.up(code)
      mixer.stopAllAction();play(config.idle,true)
    },
    step(){}
  }
  const mouseInput={
    move(x,y,buttons){
      if(!active)play(mouse.reach)
      if((buttons&1)&&!(mask&1))play(mouse.leftClick)
      if((buttons&2)&&!(mask&2))play(mouse.rightClick)
      active=true;mask=buttons;pointer.set(x*travel[0],0,y*travel[1])
    },
    leave(){active=false;mask=0},reset:restMouse,step(){}
  }
  const binding=bindDeskInput(keyboard,mouseInput)
  return {
    action(id){play(config.actions?.[id])},
    frame(dt,state){
      binding.advance(state,dt)
      if(privateLast!==state.private){
        privateLast=state.private
        if(state.private)play(config.privacy,true)
        else if(clips.has(config.privacy))mixer.clipAction(clips.get(config.privacy)).stop()
      }
      mixer.update(dt)
      for(const cap of held.values())cap.position.y=rests.get(cap).y-(spec.depth??.003)
      if(mount&&active)mount.position.copy(rests.get(mount)).add(pointer)
      buttons.forEach((button,i)=>{if(button)button.position.y=rests.get(button).y-((mask>>i)&1)*(mouse.depth??.002)})
    },
    dispose(){binding.reset();mixer.stopAllAction();mixer.uncacheRoot(scene)}
  }
}
