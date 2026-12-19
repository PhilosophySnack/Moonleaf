import {useLayoutEffect, useRef, type PointerEvent} from 'react'
import CatPicker from '@ui/picker/CatPicker'
import {paintSilverLight, silverSurfaces, updateCardGlint} from '@ui/spellbook-light'
import {closing, closingPosition, opening} from '@ui/spellbook-sequence'
import {translate} from '@ui/strings'
import ginkgo from '@characters/ginkgo/manifest.json'
import huangyue from '@characters/huangyue/manifest.json'
import ginkgoPortrait from '@characters/ginkgo/card.png'
import huangyuePortrait from '@characters/huangyue/card.png'
import type {SealProps} from '@ui/picker/seals/types'

const catalog = [{...ginkgo, portrait:ginkgoPortrait}, {...huangyue, portrait:huangyuePortrait}]
const t = (key:string) => translate(key,'zh')

type Phase = SealProps['phase']
interface Props {
  phase: Phase
  pace: number
  next: (phase:Phase)=>void
}
const timings = {closing:closing.duration, closed:210, opening:1400}
function smooth(ms:number, from:number, to:number) {
  const a = Math.min(1, Math.max(0,(ms-from)/(to-from)))
  return a*a*(3-2*a)
}

// Drive the original pop-up hinges in reverse. The ornament has its own lead-in,
// and the cover pauses briefly before disappearing into the desk.
function position(phase:Phase, ms:number) {
  if (phase==='idle') return opening.duration
  if (phase==='closed') return 0
  if (phase==='opening') return Math.min(1,ms/1280)*2450
  return closingPosition(ms)
}

export default function BookStage({phase,pace,next}:Props) {
  const stage = useRef<HTMLDivElement>(null)
  const tracks = useRef<Animation[]>([])
  const lights = useRef<ReturnType<typeof silverSurfaces>>([])
  const hovering = useRef<HTMLElement|null>(null)

  function seek(elapsed:number) {
    for (const track of tracks.current) track.currentTime = elapsed
    const rise = smooth(elapsed, 840, 1900)
    stage.current!.style.setProperty('--rise',String(rise))
    paintSilverLight(lights.current,elapsed,0,0,null)
  }
  function clear() {
    updateCardGlint(hovering.current,null,null)
    hovering.current = null
  }
  function move(e:PointerEvent<HTMLDivElement>) {
    if (phase!=='idle' || e.pointerType==='touch') return
    const card = (e.target as Element).closest<HTMLElement>('.cat-card')
    hovering.current = updateCardGlint(hovering.current,card,{x:e.clientX,y:e.clientY})
  }
  useLayoutEffect(()=>{
    const root = stage.current!
    tracks.current = root.getAnimations({subtree:true}).filter(a =>
      Number.isFinite(a.effect?.getComputedTiming().endTime) && !(a instanceof CSSTransition))
    for (const track of tracks.current) track.pause()
    lights.current = silverSurfaces(root)
    return clear
  },[])
  useLayoutEffect(()=>{
    clear()
    if (phase==='idle') { seek(opening.duration); return }
    const duration = timings[phase]
    const start = performance.now()
    let frame = 0
    function step(now:number) {
      const ms = (now-start)/pace
      seek(position(phase,ms))
      if (ms >= duration) {
        next(phase==='closing' ? 'closed' : phase==='closed' ? 'opening' : 'idle')
      } else frame = requestAnimationFrame(step)
    }
    step(start)
    return ()=>cancelAnimationFrame(frame)
  },[phase,pace,next])
  return <div className="seal-book" ref={stage} onPointerMove={move} onPointerLeave={clear}>
    <CatPicker catalog={catalog} language="zh" t={t} inspect inspectCards={phase==='idle'} />
  </div>
}
