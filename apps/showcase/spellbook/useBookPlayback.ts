import {useEffectEvent, useLayoutEffect, useRef, useState, type PointerEvent} from 'react'
import type {Point} from '@contracts'
import {opening, cardStart} from '@ui/spellbook-sequence'
import {silverSurfaces, paintSilverLight, updateCardGlint} from '@ui/spellbook-light'

export type View = 'cover' | 'rear' | 'spread' | 'pearl' | 'graphite' | 'ginkgo' | 'huangyue' | 'sequence'

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max))
type Lights = ReturnType<typeof silverSurfaces>

// Keep animation time and cursor light synchronous even between React commits.
class BookTimeline {
  tracks: Animation[] = []
  sceneLights: Lights = []
  partLights: Lights = []
  sequenceCards: HTMLElement[] = []
  hoverPoint: Point | null = null
  litCard: HTMLElement | null = null
  litThumbnail: HTMLElement | null = null
  specimen: HTMLElement | null = null
  lightX = 0
  lightY = 0
  lightFrame = 0
  frame = 0
  lastTick = 0
  time = 0
  duration = opening.duration
  speed = 1
  view: View

  constructor(view: View) {
    this.view = view
  }

  attach(sequence: HTMLElement) {
    this.tracks = sequence.getAnimations({subtree: true})
    for (const animation of this.tracks) {
      animation.pause()
      const end = animation.effect?.getComputedTiming().endTime
      if (typeof end === 'number' && Number.isFinite(end)) this.duration = Math.max(this.duration, end)
    }
    this.sceneLights = silverSurfaces(sequence)
    this.sequenceCards = [...sequence.querySelectorAll<HTMLElement>('.cat-card')].reverse()
    this.draw(0)
  }

  light() {
    const {specimen, hoverPoint, view, time} = this
    let target = specimen?.classList.contains('card-specimen') ? specimen : null
    if (view === 'sequence' && hoverPoint && time >= cardStart(0)) {
      target = this.sequenceCards.find(card => {
        const box = card.getBoundingClientRect()
        return hoverPoint.x >= box.left && hoverPoint.x <= box.right &&
          hoverPoint.y >= box.top && hoverPoint.y <= box.bottom
      }) ?? null
    }
    this.litCard = updateCardGlint(this.litCard, hoverPoint ? target : null, hoverPoint)
    const picker = view === 'sequence' || view === 'spread'
    const elapsed = view === 'spread' ? 1140 : picker ? time : 320
    paintSilverLight(picker ? this.sceneLights : this.partLights, elapsed, this.lightX, this.lightY, hoverPoint)
  }

  draw(ms: number) {
    this.time = clamp(ms, 0, this.duration)
    for (const animation of this.tracks) animation.currentTime = this.time
    this.light()
  }

  leaveStage() {
    this.hoverPoint = null
    this.light()
  }
  leaveThumbnail() {
    this.litThumbnail = updateCardGlint(this.litThumbnail, null, null)
  }
  clearHover() {
    this.leaveStage()
    this.leaveThumbnail()
  }
  dispose() {
    cancelAnimationFrame(this.frame)
    cancelAnimationFrame(this.lightFrame)
    this.clearHover()
  }
}

export function useBookPlayback(initialView: View) {
  const [book] = useState(() => new BookTimeline(initialView))
  const [view, setView] = useState(initialView)
  const [zoom, setZoom] = useState(100)
  const [pan, setPan] = useState({x: 0, y: 0})
  const [dragging, setDragging] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(opening.duration)
  const [speed, setSpeed] = useState(1)
  const viewport = useRef<HTMLDivElement>(null)
  const sequence = useRef<HTMLDivElement>(null)
  const specimen = useRef<HTMLButtonElement | HTMLDivElement>(null)
  const press = useRef<(Point & {id: number}) | null>(null)
  const isPicker = view === 'spread' || view === 'sequence'
  const inspectCards = view === 'sequence' && !playing && time >= duration

  function draw(ms: number) {
    book.draw(ms)
    setTime(book.time)
  }
  function stop() {
    setPlaying(false)
    cancelAnimationFrame(book.frame)
  }
  function tick(now: number) {
    const target = book.time + (now - book.lastTick) * book.speed
    book.lastTick = now
    draw(target)
    if (target >= book.duration) stop()
    else book.frame = requestAnimationFrame(tick)
  }
  function resetView() {
    setZoom(100)
    setPan({x: 0, y: 0})
  }
  function switchView(id: View) {
    if (book.view === id) return
    book.leaveStage()
    resetView()
    book.view = id
    setView(id)
  }
  function seek(ms: number) {
    stop()
    switchView('sequence')
    draw(ms)
  }
  function togglePlay() {
    if (playing) {
      stop()
      return
    }
    if (book.view !== 'sequence' || book.time >= book.duration) seek(0)
    book.lastTick = performance.now()
    setPlaying(true)
    book.frame = requestAnimationFrame(tick)
  }
  function changeSpeed(rate: number) {
    book.speed = rate
    setSpeed(rate)
  }
  function inspect(id: View) {
    stop()
    switchView(id)
    if (id === 'rear') {
      book.hoverPoint = null
      book.light()
    }
  }
  function zoomTo(value: number) {
    setZoom(clamp(value, 60, 240))
    if (value <= 100) setPan({x: 0, y: 0})
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0 || (e.target instanceof Element && e.target.closest('.cat-card'))) return
    press.current = {id: e.pointerId, x: e.clientX - pan.x, y: e.clientY - pan.y}
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) return
    book.hoverPoint = e.pointerType === 'touch' ? null : {x: e.clientX, y: e.clientY}
    const b = e.currentTarget.getBoundingClientRect()
    const localLight = view === 'rear' || specimen.current?.classList.contains('card-specimen')
    const bounds = localLight && specimen.current ? specimen.current.getBoundingClientRect() : b
    book.lightX = clamp((e.clientX - bounds.left) / bounds.width * 2 - 1, -1, 1)
    book.lightY = clamp((e.clientY - bounds.top) / bounds.height * 2 - 1, -1, 1)
    if (press.current?.id === e.pointerId) {
      setPan({
        x: clamp(e.clientX - press.current.x, -b.width * .43, b.width * .43),
        y: clamp(e.clientY - press.current.y, -b.height * .43, b.height * .43)
      })
    }
    if (!book.lightFrame) book.lightFrame = requestAnimationFrame(() => {
      book.lightFrame = 0
      book.light()
    })
  }
  function up() {
    press.current = null
    setDragging(false)
  }
  function thumbnailMove(e: PointerEvent<HTMLButtonElement>) {
    if (e.pointerType === 'touch') return
    const target = e.currentTarget.querySelector<HTMLElement>('.mini-card')
    book.litThumbnail = updateCardGlint(book.litThumbnail, target, {x: e.clientX, y: e.clientY})
  }

  const keys = useEffectEvent((e: KeyboardEvent) => {
    if (e.target !== document.body && e.target !== viewport.current) return
    if (e.code === 'Space') {
      e.preventDefault()
      if (!e.repeat) togglePlay()
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      seek(book.time + (e.key === 'ArrowRight' ? 1 : -1) * 1000 / 60)
    }
  })
  const begin = useEffectEvent(togglePlay)
  useLayoutEffect(() => {
    if (!sequence.current) return
    book.attach(sequence.current)
    setDuration(book.duration)
    if (initialView === 'sequence') begin()
    const clear = () => book.clearHover()
    const hide = () => {
      if (document.hidden) {
        stop()
        clear()
      }
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('blur', clear)
    document.addEventListener('visibilitychange', hide)
    return () => {
      book.dispose()
      window.removeEventListener('keydown', keys)
      window.removeEventListener('blur', clear)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [book, initialView])

  useLayoutEffect(() => {
    book.specimen = specimen.current
    book.partLights = specimen.current ? silverSurfaces(specimen.current) : []
    if (view === 'spread') for (const animation of book.tracks) animation.currentTime = 1140
    book.light()
  }, [book, view])

  return {
    view, zoom, pan, dragging, playing, time, duration, speed, viewport, sequence, specimen,
    isPicker, inspectCards, resetView, seek, togglePlay, changeSpeed, inspect, zoomTo, down, move, up,
    thumbnailMove, leaveStage: () => book.leaveStage(), leaveThumbnail: () => book.leaveThumbnail()
  }
}
