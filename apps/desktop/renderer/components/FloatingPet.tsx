import {useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject} from 'react'
import type {Box, Character, Settings} from '@contracts'
import {UpdateLetter} from './UpdateLetter'
import PetStage, {type PetStageHandle} from './PetStage'

interface Props {
  stage: RefObject<PetStageHandle | null>
  cat: Character
  letter:Box|null
  prefs: Settings
  platform: string
  secure: boolean
  t: (key:string) => string
  onDropToy: (x:number, y:number) => void
}

interface Press {
  id: number
  x: number
  y: number
  dragged: boolean
  target: HTMLDivElement
}

const host = window.petHost
type Pointer = ReactPointerEvent<HTMLDivElement>
const moved = (press: Press, event: Pointer) =>
  Math.hypot(event.screenX - press.x, event.screenY - press.y) > 4

export default function FloatingPet({stage, cat, prefs, platform, secure, t, onDropToy, letter}: Props) {
  const start = useRef<Press | null>(null)

  function press(event: Pointer) {
    if (event.button !== 0 || !event.isPrimary || (event.target as Element).closest('button')) return
    if (platform === 'darwin' && event.ctrlKey) return
    stage.current?.pointer('down', event.nativeEvent)
    start.current = {
      id:event.pointerId, x:event.screenX, y:event.screenY, target:event.currentTarget, dragged:false
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    host?.drag('start')
  }

  function move(event: Pointer) {
    const drag = start.current
    if (!drag) {
      if (!event.buttons) stage.current?.pointer('hover', event.nativeEvent)
      return
    }
    if (event.pointerId !== drag.id) return
    if (!drag.dragged) {
      if (!moved(drag,event)) return
      drag.dragged = true
      stage.current?.pointer('cancel',event.nativeEvent)
    }
    host?.drag('move')
  }

  function release(event: Pointer) {
    const drag = start.current
    if (!drag || event.pointerId !== drag.id) return
    const up = event.type === 'pointerup'
    if (up && !drag.dragged && moved(drag,event)) move(event)
    start.current = null
    host?.drag(up && drag.dragged ? 'end' : 'cancel')
    if (!drag.dragged) stage.current?.pointer(up ? 'tap' : 'cancel',event.nativeEvent)
  }

  useLayoutEffect(() => {
    function cancelDrag() {
      const drag = start.current
      if (!drag) return
      start.current = null
      host?.drag('cancel')
      if (!drag.dragged) stage.current?.pointer('cancel', new PointerEvent('pointercancel',{pointerId:drag.id}))
      if (drag.target.hasPointerCapture(drag.id)) drag.target.releasePointerCapture(drag.id)
    }
    function visibility() { if (document.hidden) cancelDrag() }
    document.addEventListener('visibilitychange',visibility)
    return () => {
      cancelDrag()
      document.removeEventListener('visibilitychange',visibility)
    }
  }, [stage,prefs.cat,prefs.mode])

  return (
    <div className="floating-pet" title={t('drag')} onPointerDown={press} onPointerMove={move}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onPointerLeave={event => stage.current?.pointer('leave',event.nativeEvent)}>
      <PetStage ref={stage} cat={cat} mode={prefs.mode} skin={prefs.keyboard} private={secure}
        settings={prefs} t={t} desktop onDropToy={onDropToy} />
      {letter && <UpdateLetter box={letter} label={t('newLetter')} onRead={()=>host?.update('read')} />}
    </div>
  )
}
