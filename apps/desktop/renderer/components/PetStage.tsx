import { useCallback, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { createPetSession } from '@engine/session'
import { createHitRegion } from '@renderer/hit-region'
import type { Box, Character, GestureKind, InputEvent, Point, Settings } from '@contracts'
import { Button } from './PanelControls'
import CatArrival, {type ArrivalHandle} from './CatArrival'

export interface PetStageHandle {
  readonly element:HTMLDivElement|null
  receive(event:InputEvent):void
  pointer(kind:GestureKind,event:Pick<PointerEvent,'clientX'|'clientY'>):void
  toy(x?:number,y?:number):void
}
interface Props {
  ref?:Ref<PetStageHandle>
  cat:Character
  mode:string
  skin:string
  private?:boolean
  settings:Settings
  t:(key:string)=>string
  desktop?:boolean
  review?:boolean
  onDropToy?:(x:number,y:number)=>void
  onFootprint?:(rects:Box[])=>void
}

export default function PetStage(props:Props) {
  const {cat,mode,t,review,desktop}=props
  const latest=useRef(props)
  const root=useRef<HTMLDivElement>(null)
  const surface=useRef<HTMLCanvasElement>(null)
  const message=useRef<HTMLDivElement>(null)
  const yarnElement=useRef<HTMLSpanElement>(null)
  const slide=useRef<Animation|null>(null)
  const timer=useRef<number|undefined>(undefined)
  const [version,retry]=useState(0)
  const loadKey=JSON.stringify([cat.id,mode,version])
  const arrival=useRef<ArrivalHandle>(null)
  const [arriving,setArriving]=useState(true)
  const endArrival=useCallback(()=>setArriving(false),[])
  const [status,setStatus]=useState<'loading'|'ready'|'error'>('loading')
  const [yarn,setYarn]=useState<Point|null>(null)
  const [session]=useState(createPetSession)
  const [region]=useState(()=>desktop || review ? createHitRegion((rects,state)=>{
    if (desktop) window.petHost?.region(rects,session.edge,state)
    else if (!session.edge) latest.current.onFootprint?.(rects)
  }) : null)

  useLayoutEffect(()=>{ latest.current=props })
  useLayoutEffect(()=>{
    session.receive({type:'privacy',value:!!props.private})
  },[session,props.private])
  useImperativeHandle(props.ref,()=>({
    get element(){return root.current},
    pointer:session.pointer,
    receive(event){
      session.receive(event)
      if(event.type!=='edge')return
      slide.current?.cancel()
      if(event.offsetX&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
        slide.current=surface.current?.animate(
          [{transform:`translateX(${event.offsetX}px)`},{transform:'translateX(0)'}],
          {duration:540,easing:'ease-out'})??null
      }
    },
    toy(x=.72,y=.81){
      setYarn({x,y})
      session.receive({type:'action',id:'toy'})
      window.clearTimeout(timer.current)
      timer.current=window.setTimeout(()=>setYarn(null),2800)
    }
  }),[session])
  useLayoutEffect(()=>()=>{
    window.clearTimeout(timer.current)
    slide.current?.cancel()
  },[])
  useLayoutEffect(()=>{
    if(status==='error') region?.message(message.current)
  },[status,region])
  useLayoutEffect(()=>{
    const canvas=surface.current!
    setArriving(true)
    setStatus('loading')
    region?.clear()
    let frame=0, active=true, first=true
    function error(reason:unknown) {
      if(!active)return
      console.error(reason)
      session.stop()
      setStatus('error')
    }
    function loop(now:number) {
      if(!active)return
      try {
        if(!document.hidden && session.tick(now,latest.current)){
          if(first){
            first=false
            setStatus('ready')
            arrival.current?.finish()
          }
          region?.sample(canvas,yarnElement.current,review?root.current?.getBoundingClientRect():undefined,
            arrival.current?'arriving':'ready')
        }
      } catch(reason){error(reason);return}
      frame=requestAnimationFrame(loop)
    }
    document.addEventListener('visibilitychange',session.resetClock)
    session.load(()=>cat.load(),pack=>pack.mount(canvas,mode)).then(started=>{
      if(!started||!active)return
      frame=requestAnimationFrame(loop)
    },error)
    return ()=>{
      active=false
      document.removeEventListener('visibilitychange',session.resetClock)
      cancelAnimationFrame(frame)
      session.stop()
      region?.clear()
    }
  },[session,cat.id,mode,version,review,region])

  return <div ref={root} className="pet-stage" data-state={status}
    onDragOver={e=>e.preventDefault()} onDrop={e=>{
      e.preventDefault()
      if(e.dataTransfer.getData('application/x-pet-toy')!=='yarn')return
      const box=e.currentTarget.getBoundingClientRect()
      props.onDropToy?.((e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height)
    }}>
    <canvas key={loadKey} ref={surface} aria-label={cat.name[props.settings.language]}
      data-vertical-padding={desktop ? cat.verticalPadding : undefined}/>
    {arriving && status!=='error' && <CatArrival key={'arrival'+loadKey} ref={arrival} cat={cat.id}
      style={props.settings.catLoadingStyle} padding={desktop?cat.verticalPadding:0}
      label={t('catComing').replace('{cat}',cat.name[props.settings.language])} onDone={endArrival}/>}
    {yarn&&<span ref={yarnElement} className="yarn on-stage" style={{left:yarn.x*100+'%',top:yarn.y*100+'%'}} aria-hidden="true"/>}
    {status==='error'&&<div ref={message} className="stage-message" role="status">{t('error')} <Button size="sm" onClick={()=>retry(n=>n+1)}>{t('retry')}</Button></div>}
  </div>
}
