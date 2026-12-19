import {useLayoutEffect, useRef, type CSSProperties, type ReactNode} from 'react'
import {opening, animatePaperBook} from '@ui/spellbook-sequence'
import SpellbookSurface from './SpellbookSurface'

interface SpellbookProps {
  count: number
  children: ReactNode
}

export default function Spellbook({count, children}: SpellbookProps) {
  const stage = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!stage.current) return
    const tracks: Animation[] = animatePaperBook(stage.current)
    return () => tracks.forEach(track => track.cancel())
  }, [count])

  return (
    <div ref={stage} className="book-visit" style={{'--opening-time': opening.duration + 'ms'} as CSSProperties}>
      <div className="book-carriage">
        <div className="book-camera">
          <div className="bound-volume">
            <div className="rear-board"><SpellbookSurface surface="rear" /></div>
            <div className="fixed-page"><SpellbookSurface surface="page" /></div>
            {Array.from({length: count}, (_, i) => (
              <div key={i} className="turning-sheet"><SpellbookSurface surface="page" singleSheet /></div>
            ))}
            {children}
            <div className="book-leaf">
              <div className="leaf-face cover"><SpellbookSurface surface="cover" /></div>
              <div className="leaf-face inside"><SpellbookSurface surface="page" leftPage /></div>
            </div>
            <div className="binding-edge" />
          </div>
        </div>
      </div>
    </div>
  )
}
