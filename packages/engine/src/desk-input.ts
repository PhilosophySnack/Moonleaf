import type { FrameInput } from '../../contracts/src/core.ts'
type Keyboard<T> = {reset():void; down(code:string):void; up(code:string):void; step(seconds:number):T}
type Mouse<T> = {reset(keepPosition:boolean):void; move(x:number,y:number,buttons:number):void; leave():void; step(seconds:number):T}
// Adapt the base frame to a character's authored keyboard and mouse actions.
export function bindDeskInput<T,U>(keyboard:Keyboard<T>,mouse:Mouse<U>){
  let generation=-1
  const held=new Set<string>()
  function key(code:string,down:boolean){
    if(held.has(code)===down)return
    if(down){held.add(code);keyboard.down(code)}
    else{held.delete(code);keyboard.up(code)}
  }
  function reset(keepMousePosition=false){
    keyboard.reset();mouse.reset(keepMousePosition);held.clear()
  }
  return {reset,advance(frame:FrameInput,seconds:number){
    if(frame.generation!==generation){reset();generation=frame.generation}
    for(const e of frame.transitions){
      if(e.type==='key')key(e.code,e.down)
      if(e.type==='buttons')mouse.move(e.pointer.x,e.pointer.y,e.pointer.buttons)
    }
    for(const code of held)if(!frame.keys.has(code))key(code,false)
    for(const code of frame.keys)key(code,true)
    if(frame.mouseActive&&frame.deskPointer){
      const p=frame.deskPointer
      mouse.move(p.x,p.y,p.buttons)
    }else mouse.leave()
    return {typing:keyboard.step(seconds),pointing:mouse.step(seconds)}
  }}
}
