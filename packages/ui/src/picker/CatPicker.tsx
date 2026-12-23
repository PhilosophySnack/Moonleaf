import {memo, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent} from 'react'
import type {BookCloseStyle, Language, RosterAction} from '@contracts'
import Spellbook from './Spellbook'
import CatCardFaces, {type CardCat} from './CatCardFaces'
import {usePickerSurface, type CardPointer} from './usePickerSurface'
import {opening, cardStart, fanSeat} from '@ui/spellbook-sequence'
import StarSeal from './seals/StarSeal'
import RibbonSeal from './seals/RibbonSeal'
import BroochSeal from './seals/BroochSeal'
import './picker.css'

interface CatPickerProps {
  catalog: readonly CardCat[]
  language: Language
  closeStyle?: BookCloseStyle
  desktop?: boolean
  run?: (operation: Extract<RosterAction, 'add' | 'begin' | 'drop' | 'cancel'>, id?: string) => Promise<boolean | void>
  t: (key: string) => string
  inspect?: boolean
  inspectCards?: boolean
  onClose?: () => void
}

const pageSize = 3
const seals = {star:StarSeal, chain:RibbonSeal, brooch:BroochSeal}

function arc(index: number, count: number) {
  const {x,height,angle}=fanSeat(index,count)
  const edge=fanSeat(0,count)
  // Anchor the whole arch by the outer card's lowest tilted corner, including its width.
  const arcRise=2.22*(height-edge.height)
  const heightCorrection=.5*(Math.cos(edge.angle)-Math.cos(angle))
  const cornerDrop=.5*Math.abs(Math.sin(edge.angle))
  return {'--rest-angle':angle+'rad','--seat':`calc(var(--leaf) * ${2.22*x} - var(--card-height) * ${.5*Math.sin(angle)})`,
    '--centre-height':`calc(var(--leaf) * ${2.22*height})`,
    '--lift':`calc(var(--book-gap) + var(--leaf) * ${arcRise} + var(--card-height) * ${heightCorrection} + var(--card-width) * ${cornerDrop})`,
    '--release':cardStart(index)+'ms','--delay':index*45+'ms',
    '--hover-period':(3800+index*320)+'ms'} as CSSProperties
}

function CatPicker({catalog, language, closeStyle = 'star', desktop, run, t, inspect = false, inspectCards, onClose}: CatPickerProps) {
  const host = desktop ? window.petHost : undefined
  const [page, setPage] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [backs, setBacks] = useState(() => new Set<string>())
  const visible = catalog.slice(page * pageSize, (page + 1) * pageSize)
  const pointer = useRef<CardPointer>({press: null, dragging: false})
  const busy = useRef(false)
  const dropped = useRef<string | null>(null)
  const lastTap = useRef<{id: string, wasBack: boolean} | null>(null)
  const {root, showBook, firstDeal, revealed, hit, updateHit, folding, closeBook} = usePickerSurface({
    host, pointer, page, inspect, cancel, dismiss
  })

  useLayoutEffect(() => {
    if (inspect && !inspectCards) setBacks(current => current.size ? new Set() : current)
  }, [inspect, inspectCards])

  function cancel() {
    const pending = pointer.current.dragging
    pointer.current = {press: null, dragging: false}
    if (pending) {
      setDragging(false)
      void run?.('cancel')
    }
    updateHit()
  }
  function dismiss() {
    cancel()
    onClose?.()
  }
  async function commit(operation: 'add' | 'drop', id?: string) {
    if (busy.current) return
    busy.current = true
    try {
      if (await run?.(operation, id)) onClose?.()
    } finally {
      busy.current = false
    }
  }
  function start(e: PointerEvent<HTMLButtonElement>, cat: CardCat) {
    if (!host || busy.current || !e.isPrimary || e.button !== 0) return
    dropped.current = null
    pointer.current.press = {id: e.pointerId, x: e.screenX, y: e.screenY, cat}
    hit(e.clientX, e.clientY)
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const {press, dragging} = pointer.current
    if (!press || press.id !== e.pointerId || dragging) return
    if (Math.hypot(e.screenX - press.x, e.screenY - press.y) < 7) return
    pointer.current.dragging = true
    setDragging(true)
    updateHit()
    void run?.('begin', press.cat.id)
  }
  function end(e: PointerEvent<HTMLButtonElement>) {
    const {press} = pointer.current
    if (!press || press.id !== e.pointerId) return
    move(e)
    pointer.current.press = null
    hit(e.clientX, e.clientY)
    if (!pointer.current.dragging) return
    pointer.current.dragging = false
    setDragging(false)
    dropped.current = press.cat.id
    void commit('drop')
  }
  function setBack(id: string, back: boolean) {
    setBacks(current => {
      const next = new Set(current)
      if (back) next.add(id)
      else next.delete(id)
      return next
    })
  }
  function clickCard(detail: number, id: string) {
    if (busy.current || (detail && dropped.current === id) || (detail > 1 && !inspect)) return
    const wasBack = backs.has(id)
    lastTap.current = {id, wasBack}
    setBack(id, !wasBack)
  }
  function doubleClick(id: string) {
    if (inspect || busy.current || dropped.current === id) return
    if (lastTap.current?.id === id) setBack(id, lastTap.current.wasBack)
    lastTap.current = null
    void commit('add', id)
  }
  function enterCard(id: string) {
    if (busy.current) return
    if (inspect) setBack(id, !backs.has(id))
    else void commit('add', id)
  }

  const Seal = seals[closeStyle]
  const seal = !inspect && revealed && (
    <div className={'book-seal '+(closeStyle === 'chain' ? 'hanging' : 'floating')}>
      <Seal phase={folding ? 'closing' : 'idle'} label={t('closeBook')}
        onClose={() => {
          if (busy.current || pointer.current.press) return
          if (backs.size) setBacks(new Set())
          closeBook()
        }} />
    </div>
  )
  const fanClasses = ['fan', visible.length === 3 && 'three-cards', revealed && 'is-open', firstDeal && 'book-deal']
  const fan = (
    <div className={fanClasses.filter(Boolean).join(' ')}>
      {visible.map((cat, i) => (
        <div key={cat.id} className="card-mount" style={arc(i, visible.length)} data-offset={i - (visible.length - 1) / 2}>
          {showBook && <span className="paper-tab" aria-hidden="true" />}
          <div className="card-slot">
            <button type="button" className="cat-card" data-cat={cat.id} aria-label={cat.name[language]}
              aria-pressed={backs.has(cat.id)} title={t(inspect ? 'flipHint' : desktop ? 'cardHint' : 'cardWebHint')}
              onClick={e => clickCard(e.detail, cat.id)} onDoubleClick={() => doubleClick(cat.id)}
              onKeyDown={e => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                if (!e.repeat) enterCard(cat.id)
              }}
              onPointerDown={e => start(e, cat)} onPointerMove={move} onPointerUp={end}
              onPointerCancel={cancel} onLostPointerCapture={() => { if (pointer.current.press) cancel() }}>
              <CatCardFaces cat={cat} language={language} back={backs.has(cat.id)}
                finish={(page * pageSize + i) % 2 ? 'graphite' : 'pearl'} />
            </button>
            {!showBook && i === visible.length - 1 && seal}
          </div>
        </div>
      ))}
    </div>
  )

  return (
    <section ref={root} className={['cat-picker', inspect && 'inspect-picker', showBook && 'with-book'].filter(Boolean).join(' ')}
      style={{'--float-start': opening.duration + 'ms'} as CSSProperties}
      inert={folding || (inspect && !inspectCards)} role="dialog" aria-label={t('cards')} aria-describedby="picker-hint">
      <p id="picker-hint" className="sr-only" aria-live="polite">
        {t(dragging ? 'releaseCard' : desktop ? 'cardHint' : 'cardWebHint')}
      </p>
      {showBook ? <Spellbook count={Math.min(pageSize, catalog.length)}>{fan}</Spellbook> : <div className="plain-picker">{fan}</div>}
      {showBook && seal}
      {desktop && !inspect && revealed && !folding && (
        <button type="button" className="lounge-key" disabled={dragging}
          aria-label={t('winterTitle')} onClick={()=>{
            if(!busy.current && !pointer.current.press)void host?.scene('visit','winter')
          }}>
          <svg viewBox="0 0 64 40" width="29" height="20" aria-hidden="true" fill="none">
            <defs><linearGradient id="key-brass" x1="0%" y1="0%" x2="25%" y2="100%">
              <stop stopColor="#b77e30"/><stop offset=".3" stopColor="#fae0a0"/>
              <stop offset=".5" stopColor="#fffad2"/><stop offset=".72" stopColor="#bc893c"/><stop offset="1" stopColor="#f8cf80"/>
            </linearGradient></defs>
            <g transform="rotate(-14 32 20)" stroke="url(#key-brass)" strokeWidth="3" strokeLinejoin="round">
              <path d="M28 19C30 14 23 9 19 11C15 3 6 8 9 14C1 16 1 25 9 26C6 34 16 37 19 29C26 32 30 25 28 21L32 21V19Z"/>
              <circle cx="16.5" cy="20" r="5" strokeWidth="1.5"/>
              <path d="M31 20H61M41 20V28H47V25H52V30H57V20M33 15V25M37 16V24" strokeWidth="3.5"/>
            </g>
          </svg>
          {t('winterTitle')}<span aria-hidden="true">✦</span>
          <span className="lounge-peek" aria-hidden="true">
            <strong>{t('winterLight')}</strong>{t('winterIntro')}
          </span>
        </button>
      )}
      {catalog.length > pageSize && (
        <nav className="pages" aria-label={t('cards')}>
          <button disabled={page === 0} aria-label={t('previousCats')} onClick={() => setPage(page - 1)}>‹</button>
          <button disabled={(page + 1) * pageSize >= catalog.length} aria-label={t('nextCats')} onClick={() => setPage(page + 1)}>›</button>
        </nav>
      )}
    </section>
  )
}

export default memo(CatPicker)
