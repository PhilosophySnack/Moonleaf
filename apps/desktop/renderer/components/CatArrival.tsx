import {useImperativeHandle,useLayoutEffect,useRef,useState,type Ref} from 'react'
import type {CatLoadingStyle} from '@contracts/core'
import {exitSeconds,type Playback} from '@ui/loading/types'

export interface ArrivalHandle { finish():void }
interface Props {
  ref:Ref<ArrivalHandle>
  cat:string
  style:CatLoadingStyle
  label:string
  padding?:number
  onDone:()=>void
}

export default function CatArrival({ref,cat,style,label,padding=0,onDone}:Props){
  const host=useRef<HTMLDivElement>(null)
  const worker=useRef<Worker|null>(null)
  const finish=useRef(()=>{})
  const [slow,setSlow]=useState(false)
  const [fallback,setFallback]=useState(false)
  useImperativeHandle(ref,()=>({finish:()=>finish.current()}),[])

  useLayoutEffect(()=>{
    const surface=document.createElement('canvas')
    const density=Math.min(3,Math.max(1.5,devicePixelRatio))
    surface.width=320*density
    surface.height=240*density
    const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
    const prompt=window.setTimeout(()=>setSlow(true),3000)
    let painted=false, ending=false, timeout:number|undefined
    function fail(){
      worker.current?.terminate()
      worker.current=null
      if(ending) onDone()
      else setFallback(true)
    }
    try {
      const canvas=surface.transferControlToOffscreen()
      host.current!.append(surface)
      const player=new Worker(new URL('../../../../packages/ui/src/loading/arrival.worker.ts',import.meta.url),{type:'module'})
      worker.current=player
      player.onmessage=({data})=>{
        if(data==='painted') painted=true
        if(data==='done') onDone()
      }
      player.onerror=fail
      player.postMessage({type:'start',canvas,cat:cat==='huangyue'?'huangyue':'ginkgo',reduced} satisfies Playback,[canvas])
    } catch { fail() }
    finish.current=()=>{
      ending=true
      window.clearTimeout(prompt)
      setSlow(false)
      if(reduced || !worker.current || !painted) return onDone()
      worker.current.postMessage({type:'finish'} satisfies Playback)
      // A hidden window may stop receiving worker animation frames.
      timeout=window.setTimeout(onDone,exitSeconds*1000+200)
    }
    return ()=>{
      window.clearTimeout(prompt)
      window.clearTimeout(timeout)
      worker.current?.terminate()
      worker.current=null
      surface.remove()
    }
  },[cat,onDone])

  useLayoutEffect(()=>{
    worker.current?.postMessage({type:'style',style} satisfies Playback)
  },[style])

  return <div className="cat-arrival" style={{insetBlock:padding/(1+2*padding)*100+'%'}}>
    <div className="arrival-art" ref={host} aria-hidden="true" data-fallback={fallback}/>
    {slow && <span role="status">{label}</span>}
  </div>
}
