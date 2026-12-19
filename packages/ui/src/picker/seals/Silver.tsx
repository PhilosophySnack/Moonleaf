import {useLayoutEffect, useRef} from 'react'

import {clamp,stamp,type Stamp} from '../../silver'
export {bead,enamel,grey,line,stamp,type Brush,type Stamp} from '../../silver'

interface Props {
  draw:Stamp
  w:number
  h:number
  scale:number
  antique?:boolean
  angle?:number
}

export default function Silver({draw,w,h,scale,angle=0,antique=false}:Props) {
  const ref=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const canvas=ref.current!
    const paint=stamp(canvas,draw,scale,angle*Math.PI/180,antique)
    paint(0,0)
    const parent=canvas.closest('button[data-phase]')
    if(!parent)return
    function reflect(e:Event){
      const [x,y]=(e as CustomEvent<[number,number]>).detail
      paint(x,y)
    }
    parent.addEventListener('silverlight',reflect)
    return ()=>parent.removeEventListener('silverlight',reflect)
  },[draw,w,h,scale,angle,antique])
  return <canvas aria-hidden="true" ref={ref} width={w*scale} height={h*scale}/>
}

// The whole ornament shares one moving light. Stop requesting frames as soon
// as the pointer and the swing have settled. No work for static miniatures.
export function useSilverLight(active:boolean) {
  const ref=useRef<HTMLButtonElement>(null)
  useLayoutEffect(()=>{
    const root=ref.current
    if(!root||!active)return
    const reduced=window.matchMedia('(prefers-reduced-motion:reduce)')
    let x=0,y=0,u=0,v=0,frame=0,last=0,start=0
    function render(dx:number,dy:number){
      root!.dispatchEvent(new CustomEvent('silverlight',{detail:[dx,dy]}))
      root!.style.setProperty('--light-x',dx.toFixed(3))
      root!.style.setProperty('--light-y',dy.toFixed(3))
    }
    function step(now:number){
      const t=Math.max(0,(now-start)/780)
      const rush=t<1 ? Math.sin(t*8)*Math.pow(1-t,2) : 0
      const blend=1-Math.exp(-Math.max(0,now-last)/58)
      x+=(u-x)*blend
      y+=(v-y)*blend
      last=now
      if(t>=1 && Math.abs(u-x)+Math.abs(v-y)<.004) {
        frame=0
        render(x=u,y=v)
        return
      }
      render(x+.65*rush,y+.51*rush)
      frame=requestAnimationFrame(step)
    }
    function aim(event:PointerEvent|FocusEvent){
      if(reduced.matches)return
      if(event.type==='pointerleave'||event.type==='blur'){u=0;v=0;start=-1000}
      else {
        const b=root!.getBoundingClientRect()
        if(event.type==='pointerenter'||event.type==='focus')start=performance.now()
        u=event instanceof PointerEvent ? (clamp((event.clientX-b.left)/b.width)-.5)*1.4+.13 : .38
        v=event instanceof PointerEvent ? (clamp((event.clientY-b.top)/b.height)-.5)*1.15-.10 : -.29
      }
      if(!frame){last=performance.now();frame=requestAnimationFrame(step)}
    }
    const events=['pointerenter','pointermove','pointerleave','focus','blur'] as const
    for(const type of events) root.addEventListener(type,aim)
    return ()=>{
      for(const type of events)root.removeEventListener(type,aim)
      cancelAnimationFrame(frame)
      render(0,0)
    }
  },[active])
  return ref
}
