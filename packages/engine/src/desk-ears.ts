import type { FrameInput } from '../../contracts/src/core.ts'

type Activity = Pick<FrameInput,'private'|'keys'|'transitions'|'mouseActive'|'mouseIntent'|'deskPointer'>
type Kind = 'flick' | 'listen' | 'upright' | 'airplane'
interface Gesture {
  kind: Kind
  side: number
  duration: number
  strength: number
  echo: number
}

function ease(t:number) {
  const u = Math.max(0, Math.min(t,1))
  return u*u*(3-2*u)
}

// One clock per pet. Switching keyboard poses or moving the mouse never
// restarts it. Only a new gesture samples direction, duration and strength.
export function createDeskEars(random = Math.random) {
  let gesture: Gesture | null = null
  let elapsed = 0, wait = 0, recentKeys = 0
  let previous: Kind | undefined, lastSide = 0
  const between = (low:number,high:number) => low+(high-low)*random()
  function reset() {
    gesture = null
    wait = between(3.2,5.8)
    recentKeys = 0
  }
  reset()

  function begin(busy:boolean, pointerX:number) {
    const roll = random()
    const kind:Kind = roll < .44 ? 'flick' : roll < .79 ? 'listen'
      : roll < .95 || previous === 'airplane' ? 'upright' : 'airplane'
    // A nearby cursor is a weak directional cue, never a rigid ear target.
    const side = random() < .5 + .22*pointerX - .10*lastSide ? 1 : -1
    const duration = kind==='flick' ? between(.46,.63) : kind==='listen' ? between(.84,1.56)
      : kind==='airplane' ? between(.68,1.04) : between(.64,1.21)
    const echo = kind==='flick' && random()<.21 ? between(.26,.37) : 0
    const strength = between(.61,.94)*(busy ? .84 : 1)
    gesture = {kind,side,duration,strength,echo}
    elapsed = 0
    previous = kind
    if (kind==='listen' || kind==='flick') lastSide = side
  }

  function advance(dt:number,input:Activity|null,allowStart=true) {
    if (!input || input.private) {
      if (gesture) reset()
      return null
    }
    const key = input.keys.size || input.transitions.some(e=>e.type==='key' && e.down)
    recentKeys = key ? .85 : Math.max(0,recentKeys-dt)
    const mouse = input.mouseActive || input.mouseIntent
    const pace = recentKeys>0 ? .73 : mouse ? .85 : 1
    if (!gesture) {
      if (!allowStart) return null
      wait -= dt*pace
      if (wait>0) return null
      begin(!!mouse || recentKeys>0,mouse ? input.deskPointer?.x ?? 0 : 0)
    }
    const {kind,side,duration,strength,echo} = gesture!
    elapsed += dt
    if (elapsed>=duration+echo) {
      gesture = null
      wait = between(3.4,7.8) + (random()<.16 ? between(2,5) : 0)
      return null
    }
    const phase = Math.min(1,elapsed/duration)
    const echoPhase = echo ? Math.max(0,(elapsed-echo)/duration) : 0
    // A quick turn, a short hold, then a slower return to the resting ear.
    const weight = strength*ease(phase/.21)*ease((1-phase)/.48)
    return {kind,side,phase,echoPhase,strength,weight}
  }
  return {advance,reset}
}
