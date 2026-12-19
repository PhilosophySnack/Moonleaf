import type { FrameInput } from '../../contracts/src/core.ts'
// A completed drag must not count as a new request to use the pet's mouse.
// Keep gaze live and suppress only the desk contacts that preceded the seated frame.
export function createLandingInput(){
  const held=new Set<string>(),empty=new Set<string>()
  let awaitingSeat=false,awaitingMouse=false
  return {
    release(){awaitingSeat=true;awaitingMouse=true},
    frame(input:FrameInput,carrying:boolean):FrameInput{
      if(awaitingSeat){
        held.clear()
        for(const code of input.keys)held.add(code)
        if(!carrying)awaitingSeat=false
        return {...input,keys:empty,transitions:[],deskPointer:null,mouseActive:false}
      }
      if(!awaitingMouse&&!held.size)return input
      if(input.mouseIntent)awaitingMouse=false
      const transitions=input.transitions.filter(event=>{
        if(event.type==='buttons')return !awaitingMouse
        if(!held.has(event.code))return true
        if(!event.down)held.delete(event.code)
        return false
      })
      for(const code of held)if(!input.keys.has(code))held.delete(code)
      const keys=held.size?new Set([...input.keys].filter(code=>!held.has(code))):input.keys
      return {...input,keys,transitions,deskPointer:awaitingMouse?null:input.deskPointer,
        mouseActive:!awaitingMouse&&input.mouseActive}
    }
  }
}
