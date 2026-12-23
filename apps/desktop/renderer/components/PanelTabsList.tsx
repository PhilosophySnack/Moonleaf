import {useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {acquireEscapeLayer, attachTabsIndicator, isReducedMotion, TABS_FEEL} from '@goopui/core'
import {renderPanelDrops} from '@ui/panel-drops.js'
import {styles} from './controls'
import {scheduleTabSpray} from './tab-spray.ts'

const tabs = ['appearance', 'interact', 'scenes', 'system'] as const
type PanelTab = typeof tabs[number]

const spray = [
  {inset: 2, vx: 205, vy: -105, r: 6.2},
  {inset: 14, vx: 95, vy: -218, r: 5.8},
  {inset: 25, vx: 24, vy: -141, r: 5.2}
]

interface Props {
  active: PanelTab
  t: (key: string) => string
  onChange: (id: PanelTab) => void
}

function PanelTabsList({active, t, onChange}: Props) {
  const list = useRef<HTMLDivElement>(null)
  const previous = useRef(active)
  const [tabStop,setTabStop] = useState<PanelTab|null>(null)
  const [backingOut,setBackingOut] = useState(false)
  const mouseEntry = useRef(false)
  const drops = useRef<ReturnType<typeof acquireEscapeLayer> | null>(null)

  useLayoutEffect(() => {
    const indicator = attachTabsIndicator(list.current!, {feel:TABS_FEEL, preset:'playful'})
    return () => {
      indicator.destroy()
      drops.current?.release()
      drops.current = null
    }
  }, [])

  // Each tab change cancels the previous tab's pending spray.
  useLayoutEffect(() => {
    const root = list.current!
    const doc = root.ownerDocument
    const direction = Math.sign(tabs.indexOf(active) - tabs.indexOf(previous.current))
    previous.current = active
    if (!direction || isReducedMotion(doc)) return

    return scheduleTabSpray(() => {
      if (doc.hidden || isReducedMotion(doc)) return
      const box = root.querySelector('[data-panel="'+active+'"]')!.getBoundingClientRect()
      const edge = direction > 0 ? box.right : box.left
      const color = getComputedStyle(root).getPropertyValue('--primary').trim()
      drops.current ??= acquireEscapeLayer(doc, {renderer:renderPanelDrops})
      for (const drop of spray) {
        drops.current.spawn({
          x: scrollX + edge - direction * drop.inset,
          y: scrollY + box.top + 5,
          vx: direction * drop.vx, vy: drop.vy, r: drop.r,
          // EscapeLayer sets the actual vanish radius from its live goo filter.
          gravity: 485, oiliness: 0.45, color, vanish: 0
        })
      }
    })
  }, [active])

  return (
    <div ref={list} data-slot="tabs-list" data-variant="default" data-goop-tabs=""
      className={styles.tabList} aria-label={t('settings')} data-orientation="horizontal"
      dir="ltr" role="tablist" aria-orientation="horizontal"
      tabIndex={backingOut ? -1 : 0} style={{outline:'none'}}
      onMouseDownCapture={()=>{mouseEntry.current=true}}
      onMouseUp={()=>{mouseEntry.current=false}}
      onFocus={event=>{
        if(event.target===event.currentTarget && !mouseEntry.current && !backingOut){
          event.currentTarget.querySelector<HTMLButtonElement>('[data-state="active"]')?.focus()
        }
        mouseEntry.current=false
      }}
      onBlur={()=>setBackingOut(false)}>
      {tabs.map((id, index) => (
        <button key={id} data-slot="tabs-trigger" className={styles.tab} data-panel={id}
          tabIndex={tabStop===id ? 0 : -1} data-orientation="horizontal" id={'tab-'+id}
          role="tab" type="button" aria-selected={active===id} aria-controls={'panel-'+id}
          data-state={active===id ? 'active' : 'inactive'}
          onFocus={()=>{
            setTabStop(id)
            if(active!==id)onChange(id)
          }}
          onMouseDown={event=>{
            if(event.defaultPrevented)return
            if(event.button!==0||event.ctrlKey){event.preventDefault();return}
            setTabStop(id)
            if(active!==id)onChange(id)
          }}
          onKeyDown={event=>{
            if(event.defaultPrevented)return
            if(event.key==='Enter'||event.key===' '){onChange(id);return}
            if(event.key==='Tab'&&event.shiftKey){setBackingOut(true);return}
            if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return
            const next = {ArrowLeft:index-1, ArrowRight:index+1, Home:0, End:tabs.length-1, PageUp:0, PageDown:tabs.length-1}
            if (!Object.hasOwn(next,event.key))return
            event.preventDefault()
            const target=tabs[(next[event.key as keyof typeof next]+tabs.length)%tabs.length]
            list.current?.querySelector<HTMLButtonElement>('[data-panel="'+target+'"]')?.focus()
          }}>
          {t(id)}
        </button>
      ))}
    </div>
  )
}

function TabBody({active, id, children}: {active:PanelTab, id:PanelTab, children:ReactNode}) {
  return (
    <div id={'panel-'+id} role="tabpanel" data-state={active===id ? 'active' : 'inactive'}
      data-orientation="horizontal" aria-labelledby={'tab-'+id} tabIndex={0} data-slot="tabs-content"
      className="text-sm flex-1 outline-none tab-body" hidden={active!==id}>
      {children}
    </div>
  )
}

// Keep state changes local to the tab strip and panel wrappers. The parent
// supplies stable children, so switching tabs doesn't refresh every control.
export default function PanelTabs({t,panes,unread,showUpdate}:{t:Props['t'];panes:Record<PanelTab,ReactNode>;unread?:boolean;showUpdate:number}) {
  const [active,setActive]=useState<PanelTab>('appearance')
  const [jump,setJump]=useState(0)
  const [sceneTarget,setSceneTarget]=useState<{id:string}>()
  useEffect(()=>window.petHost?.subscribe((type,payload)=>{
    if(type==='viewScenes'){
      setActive('scenes')
      setSceneTarget({id:payload})
    }
  }),[])
  useLayoutEffect(()=>{
    if(sceneTarget && active==='scenes'){
      const panel=document.getElementById('panel-scenes')
      const card=document.getElementById('scene-'+sceneTarget.id)
      ;(card??panel)?.focus({preventScroll:true})
      ;(card??panel)?.scrollIntoView({block:'nearest'})
    }
  },[sceneTarget])
  useLayoutEffect(()=>{
    if(showUpdate){setActive('system');setJump(n=>n+1)}
  },[showUpdate])
  useLayoutEffect(()=>{
    if (jump) document.getElementById('updates')?.focus()
  },[jump])
  useEffect(()=>{
    if(active!=='system' || !unread) return
    const observer=new IntersectionObserver(([entry])=>{
      if(entry.isIntersecting && !document.hidden) void window.petHost?.update('read')
    })
    const section=document.getElementById('updates')
    if(section)observer.observe(section)
    return ()=>observer.disconnect()
  },[active,unread])
  return (
    <div dir="ltr" data-orientation="horizontal" data-slot="tabs"
      className="gap-2 group/tabs flex data-[orientation=horizontal]:flex-col">
      <div className="tab-heading">
        <PanelTabsList active={active} t={t} onChange={setActive}/>
        {unread && <button className="mail-star" type="button" aria-label={t('newLetter')} title={t('newLetter')}
          onClick={()=>{setActive('system');setJump(n=>n+1)}}>✦</button>}
      </div>
      {tabs.map(id=><TabBody key={id} active={active} id={id}>{panes[id]}</TabBody>)}
    </div>
  )
}
