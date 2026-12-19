import type { CatManifest, CharacterSession, Edge, FrameInput, GestureKind, InputEvent, Settings } from '../../contracts/src/core.ts'
import { createInteraction } from './interaction.ts'

export interface PetDisplay {
  skin:string
  cat:Pick<CatManifest,'typingStyles'>
  mode:string
  settings:Pick<Settings,'typingStyle'|'deskFinish'|'eyeStyle'|'followEyes'|'petVolume'>
}

// Rotate between typing bursts, never between fingers of a chord. A short
// down/up pair can be entirely inside one frame, so also inspect transitions.
function createTypingRotation(){
  let current='', lastKey=-Infinity
  let remaining:string[]=[]
  return (now:number,display:PetDisplay,frame:Pick<FrameInput,'keys'|'transitions'>)=>{
    const preference=display.settings.typingStyle
    if(preference!=='random'){
      if(current!==preference){
        current=preference
        remaining=[]
      }
      lastKey=-Infinity
      return current
    }
    const options=display.cat.typingStyles?.[display.mode]??[]
    const pressed=frame.transitions.some(e=>e.type==='key'&&e.down)
    if(pressed && now-lastKey>=2000 && options.length>1){
      if(!remaining.length)remaining=[...options]
      const pool=remaining.filter(pose=>pose!==current)
      current=pool[Math.floor(Math.random()*pool.length)]
      remaining.splice(remaining.indexOf(current),1)
    }
    if(frame.keys.size || frame.transitions.some(e=>e.type==='key'))lastKey=now
    return current || options[0] || ''
  }
}

// One session per stage. No DOM listeners or shared state across windows.
export function createPetSession() {
  const input = createInteraction()
  let typing = createTypingRotation()
  let actor:CharacterSession | undefined
  let dock:Edge|null = null
  let secure = false
  let generation = 0
  let last = 0

  function stop() {
    generation++
    const previous = actor
    actor = undefined
    previous?.dispose()
    typing = createTypingRotation()
    last = 0
  }

  async function load<T>(prepare:()=>Promise<T>, mount:(pack:T)=>Promise<CharacterSession>) {
    stop()
    const ticket = generation
    input.accept({type:'padReset'})
    try {
      const pack = await prepare()
      if (ticket !== generation) return false
      const next = await mount(pack)
      if (ticket !== generation) {
        next.dispose()
        return false
      }
      actor = next
      if (dock) actor.dock?.(dock)
      return true
    } catch (error) {
      if (ticket !== generation) return false
      stop()
      throw error
    }
  }

  function receive(event:InputEvent) {
    switch(event.type) {
      case 'edge':
        dock = event.side
        actor?.dock?.(dock)
        break
      case 'carry':
        actor?.drag?.(event.phase,event.dx??0,event.dy??0)
        break
      case 'action':
        actor?.action?.(event.id)
        break
      default:
        if (event.type==='privacy') secure=event.value
        input.accept(event)
    }
  }

  function pointer(kind:GestureKind,event:{clientX:number;clientY:number}) {
    if (!secure || ['cancel','up','leave'].includes(kind)) actor?.pointer?.(kind,event)
  }

  function tick(now:number,display:PetDisplay) {
    if (!actor || now-last < 1000/30) return false
    const elapsed = last ? (now-last)/1000 : 0
    last = now
    const {deskFinish,eyeStyle,followEyes,petVolume}=display.settings
    const frame=input.frame(display.skin,now)
    const typingStyle=typing(now,display,frame)
    actor.frame(Math.min(.09,elapsed),{
      ...frame, idleElapsed:elapsed, typingStyle, deskFinish,
      eyeStyle, followEyes, volume:petVolume/100
    })
    return true
  }

  return {load,stop,receive,pointer,tick,resetClock(){last=0},get edge(){return dock}}
}
