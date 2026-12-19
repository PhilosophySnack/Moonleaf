import {useLayoutEffect, useRef, type PointerEvent} from 'react'
import * as Slider from '@radix-ui/react-slider'
import {attachSlider} from '@goopui/core'
import {styles} from './controls'

interface RangeProps {
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  onChange: (value: number) => void
  onCommit?: () => void
}

interface Drag {
  id: number
  initial: number
  bounds: DOMRect
  offset?: number
}

export default function RangeRow({label, value, min=0, max=100, step=1, onChange, onCommit}: RangeProps) {
  const root = useRef<HTMLSpanElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  const drag = useRef<Drag | null>(null)
  const handle = useRef<ReturnType<typeof attachSlider> | null>(null)

  useLayoutEffect(() => {
    const slider = attachSlider(root.current!, {preset:'playful', orientation:'horizontal'})
    handle.current = slider
    return () => { slider.destroy(); handle.current = null }
  }, [])
  useLayoutEffect(() => { handle.current?.measure() }, [value])

  // Preserve the panel's grab behavior: a track click centers the thumb, while a
  // drag uses the first movement's contact point and excludes the thumb's border.
  function slide(x: number, press: Drag, offset: number) {
    const travel = press.bounds.width - thumb.current!.clientWidth
    if (travel <= 0) return
    const ratio = (x - press.bounds.left - offset) / travel
    const next = Math.max(min, Math.min(max, min + Math.round(ratio*(max-min)/step)*step))
    if (next === value) return
    thumb.current!.focus()
    onChange(next)
  }

  function start(event: PointerEvent<HTMLSpanElement>) {
    event.preventDefault()
    if (drag.current) return
    const target = event.target as HTMLElement
    target.setPointerCapture(event.pointerId)
    drag.current = {id:event.pointerId, initial:value, bounds:event.currentTarget.getBoundingClientRect()}
    if (target === thumb.current) target.focus()
    else slide(event.clientX, drag.current, thumb.current!.clientWidth / 2)
  }
  function move(event: PointerEvent<HTMLSpanElement>) {
    const press = drag.current
    if (!press || press.id !== event.pointerId) return
    event.preventDefault()
    press.offset ??= event.clientX - thumb.current!.getBoundingClientRect().left
    slide(event.clientX, press, press.offset)
  }
  function end(event: PointerEvent<HTMLSpanElement>) {
    const press = drag.current
    if (!press || press.id !== event.pointerId) return
    event.preventDefault()
    drag.current = null
    if (press.initial !== value) onCommit?.()
  }

  return (
    <div className="range-row">
      <span>{label}</span>
      <Slider.Root ref={root} data-slot="slider" data-goop-host="slider" data-goop-active=""
        className={styles.slider} value={[value]} min={min} max={max} step={step}
        onValueChange={([next]) => onChange(next)} onValueCommit={onCommit}
        onPointerDown={start} onPointerMove={move} onPointerUp={end} onLostPointerCapture={end}
        aria-label={label}>
        <Slider.Track data-slot="slider-track" data-horizontal="" className={styles.track}>
          <Slider.Range data-slot="slider-range" data-horizontal="" className={styles.range}
            style={{backgroundColor:'transparent'}} />
        </Slider.Track>
        <Slider.Thumb ref={thumb} aria-label={label} data-slot="slider-thumb" className={styles.thumb}
          style={{backgroundColor:'transparent', borderColor:'transparent'}} />
      </Slider.Root>
      <output>{value}<small>%</small></output>
    </div>
  )
}
