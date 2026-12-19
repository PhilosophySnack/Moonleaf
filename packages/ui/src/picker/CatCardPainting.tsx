import {useLayoutEffect, useRef, useState} from 'react'
import {bindCardFoil} from '@ui/spellbook-light'
import {createFoilRenderer} from '@ui/holo-foil'

interface PaintingProps {
  src: string
  name: string
  layers?: Readonly<Record<string, string>>
  back: boolean
}

export default function CatCardPainting({src, name, layers, back}: PaintingProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [live, setLive] = useState(false)
  const [fallback, setFallback] = useState(false)
  const isBack = useRef(back)
  const repaintFront = useRef<(() => void) | null>(null)

  useLayoutEffect(() => {
    isBack.current = back
    if (!back) repaintFront.current?.()
  }, [back])

  useLayoutEffect(() => {
    const surface = canvas.current
    const card = surface?.closest<HTMLButtonElement>('.cat-card')
    if (!layers || !surface || !card) return
    let renderer: ReturnType<typeof createFoilRenderer> = null
    let x = 0, y = 0, active = false, started = false, disposed = false

    // The printed card is the neutral pose. No GL context is required during the deal.
    async function prepare(target: HTMLCanvasElement, sources: Readonly<Record<string, string>>) {
      started = true
      try {
        const entries = await Promise.all(Object.entries(sources).map(async ([key, url]) => {
          const image = new Image()
          image.src = url
          await image.decode()
          return [key, image] as const
        }))
        if (disposed || !target.isConnected) return
        const height = Math.min(1280, Math.max(400, target.clientHeight * devicePixelRatio * 1.8))
        target.width = Math.round(height * 5 / 8)
        target.height = Math.round(height)
        renderer = createFoilRenderer(target, Object.fromEntries(entries))
        if (renderer) paint(x, y, active)
        else setFallback(true)
      } catch (error) {
        if (disposed) return
        setFallback(true)
        console.warn('Using printed card with CSS foil', error)
      }
    }

    const paint = (u: number, v: number, visible: boolean) => {
      x = u
      y = v
      active = visible
      if (visible && isBack.current) return
      if (visible && renderer) renderer.draw(u, v)
      setLive(visible && !!renderer)
      if (visible && !started) void prepare(surface, layers)
    }
    function lost() {
      setFallback(true)
      setLive(false)
      renderer = null
    }
    repaintFront.current = () => { if (active) paint(x, y, true) }
    const unbind = bindCardFoil(card, paint)
    surface.addEventListener('webglcontextlost', lost)
    return () => {
      disposed = true
      repaintFront.current = null
      surface.removeEventListener('webglcontextlost', lost)
      unbind()
      renderer?.dispose()
    }
  }, [layers])

  const classes = ['painted-portrait', layers && 'hologram', live && 'live', fallback && 'fallback']
  return (
    <span className={classes.filter(Boolean).join(' ')} aria-hidden="true">
      <img src={src} alt="" draggable={false} />
      {layers ? <canvas ref={canvas} /> : <span className="painted-inscription"><span>{name}</span></span>}
    </span>
  )
}
