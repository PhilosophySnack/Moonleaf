import {useEffectEvent, useLayoutEffect, useRef, useState, type RefObject} from 'react'
import type {PetHost, Point} from '@contracts'
import {silverSurfaces, paintSilverLight, updateCardGlint} from '@ui/spellbook-light'
import {closing, closingPosition} from '@ui/spellbook-sequence'
import type {CardCat} from './CatCardFaces'

export interface CardPointer {
  press: (Point & {id: number, cat: CardCat}) | null
  dragging: boolean
}

interface SurfaceOptions {
  host?: PetHost
  pointer: RefObject<CardPointer>
  page: number
  inspect: boolean
  cancel: () => void
  dismiss: () => void
}

export function usePickerSurface({host, pointer, page, inspect, cancel, dismiss}: SurfaceOptions) {
  const root = useRef<HTMLElement>(null)
  const [preference] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)'))
  const [firstDeal, setFirstDeal] = useState(() => inspect || !preference.matches)
  const [showBook, setShowBook] = useState(inspect)
  const [folding, setFolding] = useState(false)
  const [revealedPage, setRevealedPage] = useState(inspect ? 0 : -1)
  const revealed = page === revealedPage
  const lastPoint = useRef<Point | null>(null)
  const litCard = useRef<HTMLElement | null>(null)
  const interactive = useRef(false)

  // Chromium hit-tests the rotated controls. Everything else belongs to the desktop.
  function updateHit() {
    const point = lastPoint.current
    if (!point) return
    const button = document.elementFromPoint(point.x, point.y)
      ?.closest<HTMLButtonElement>('.cat-picker button:not(:disabled)')
    const target = !pointer.current.dragging && button?.matches('.cat-card') ? button : null
    litCard.current = updateCardGlint(litCard.current, target, point)
    if (!host) return
    const onControl = !!pointer.current.press || !!button
    if (interactive.current === onControl) return
    interactive.current = onControl
    void host.picker('hit', onControl)
  }
  function hit(x: number, y: number) {
    lastPoint.current = {x, y}
    updateHit()
  }
  const cancelPress = useEffectEvent(cancel)
  const closePicker = useEffectEvent(dismiss)
  const refreshHit = useEffectEvent(updateHit)
  const cursor = useEffectEvent(hit)

  useLayoutEffect(() => {
    if (inspect) return
    function keydown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        closePicker()
      }
    }
    function mouseHit(e: MouseEvent) { cursor(e.clientX, e.clientY) }
    function leave() {
      lastPoint.current = null
      litCard.current = updateCardGlint(litCard.current, null, null)
    }
    function blur() {
      leave()
      cancelPress()
    }
    function motionChanged() {
      if (!preference.matches) return
      setShowBook(false)
      setFirstDeal(false)
    }
    window.addEventListener('keydown', keydown)
    window.addEventListener('mousemove', mouseHit)
    document.addEventListener('pointerleave', leave)
    preference.addEventListener('change', motionChanged)
    const unsubscribe = host?.subscribe((...event) => {
      if (event[0] === 'pickerPointer') cursor(event[1].x, event[1].y)
    })
    if (host) window.addEventListener('blur', blur)
    return () => {
      leave()
      unsubscribe?.()
      window.removeEventListener('keydown', keydown)
      window.removeEventListener('mousemove', mouseHit)
      window.removeEventListener('blur', blur)
      document.removeEventListener('pointerleave', leave)
      preference.removeEventListener('change', motionChanged)
      cancelPress()
    }
  }, [host, inspect, preference])

  // Decode the real portraits before the first transparent window becomes visible.
  const opened = useRef(false)
  const reveal = useEffectEvent((opening: boolean, currentPage: number) => {
    if (opening) setShowBook(firstDeal && !preference.matches)
    setRevealedPage(currentPage)
  })
  useLayoutEffect(() => {
    if (inspect || !root.current) return
    let cancelled = false
    const opening = !opened.current
    if (!opening) setFirstDeal(false)
    const images = [...root.current.querySelectorAll('img')]
    void Promise.all(images.map(img => img.decode().catch(() => {}))).then(async () => {
      if (cancelled) return
      if (opening && host) await host.picker('ready')
      if (cancelled) return
      opened.current = true
      reveal(opening, page)
    })
    return () => { cancelled = true }
  }, [host, inspect, page])

  const activatedPage = useRef(-1)
  useLayoutEffect(() => {
    const element = root.current
    if (!revealed || !element || inspect || folding) return
    // Switching to reduced motion replaces the fan without another deal.
    // Wait for actual pointer input before lighting its replacement cards.
    if (activatedPage.current === page) return
    activatedPage.current = page
    const startTime = performance.now()
    const surfaces = firstDeal ? silverSurfaces(element) : []
    element.querySelector<HTMLButtonElement>('.cat-card')?.focus({preventScroll: true})
    const animations = element.getAnimations({subtree: true})
      .filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime))
    if (!animations.length) {
      refreshHit()
      return
    }
    // A fresh transparent window can mount before its first frame. A fixed
    // startTime of zero then counts GPU initialization as part of the turn.
    // Let the browser start those tracks together with the pending CSS reveal.
    const coldOpen = showBook && document.timeline.currentTime === 0
    const openingClock = coldOpen ? element.querySelector('.book-visit')?.getAnimations()[0] : undefined
    if (openingClock) {
      for (const animation of animations) {
        if (animation.startTime !== 0 || animation instanceof CSSAnimation) continue
        animation.startTime = null
        animation.currentTime = 0
        animation.play()
      }
    }
    let frame = 0, lightX = 0, lightY = 0, cancelled = false
    // The moving fan can cross a stationary cursor. Stop polling at the end of the deal.
    function track(now: number) {
      if (showBook) {
        const point = lastPoint.current
        const targetX = point ? Math.max(-1, Math.min(1, (point.x - innerWidth / 2) / 200)) : 0
        const targetY = point ? Math.max(-1, Math.min(1, (point.y - innerHeight / 2) / 180)) : 0
        lightX += (targetX - lightX) * .2
        lightY += (targetY - lightY) * .2
        const elapsed = openingClock ? Number(openingClock.currentTime ?? 0) : now - startTime
        paintSilverLight(surfaces, elapsed, lightX, lightY, point)
      }
      refreshHit()
      frame = requestAnimationFrame(track)
    }
    track(performance.now())
    void Promise.allSettled(animations.map(a => a.finished)).then(() => {
      if (cancelled) return
      cancelAnimationFrame(frame)
      refreshHit()
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [firstDeal, inspect, page, revealed, showBook, folding])

  useLayoutEffect(() => {
    if (!folding) return
    const book = root.current?.querySelector<HTMLElement>('.book-visit')
    if (!book || preference.matches) {
      closePicker()
      return
    }
    // Only seek the paper and card tracks. The seal runs its own animation
    // outside the volume, and the transparent desktop must stay click-through.
    refreshHit()
    const tracks = book.getAnimations({subtree:true}).filter(a =>
      !(a instanceof CSSTransition) && Number.isFinite(a.effect?.getComputedTiming().endTime))
    for (const track of tracks) track.pause()
    const surfaces = silverSurfaces(book)
    const start = performance.now()
    let frame = 0
    function step(now:number) {
      const ms = now - start
      const position = closingPosition(ms)
      for (const track of tracks) track.currentTime = position
      paintSilverLight(surfaces, position, 0, 0, null)
      if (ms >= closing.duration) closePicker()
      else frame = requestAnimationFrame(step)
    }
    step(start)
    return () => cancelAnimationFrame(frame)
  }, [folding, showBook, preference])

  function closeBook() {
    if (folding) return
    if (!showBook || preference.matches) dismiss()
    else setFolding(true)
  }

  return {root, showBook, firstDeal, revealed, hit, updateHit, folding, closeBook}
}
