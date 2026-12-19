import {useLayoutEffect,useRef,useState,type PointerEvent} from 'react'
import type {Box, Character, Edge, Point, Settings} from '@contracts'
import {edgeDrag,pinToEdge,horizontalInsets} from '@engine/edge-drag'
import PetStage, {type PetStageHandle} from './PetStage'
import './edge-review.css'

interface Props {cat:Character; settings:Settings; t:(key:string)=>string}
type Gesture={id:number;from:Point;moved:boolean;step:ReturnType<typeof edgeDrag>}
const sides:[Edge|null,string][]=[['left','左'],['right','右'],['top','上'],['bottom','下'],[null,'回到中央']]
const point=(e:PointerEvent)=>({x:e.clientX,y:e.clientY})

export default function EdgeReview({cat,settings,t}:Props) {
  const board=useRef<HTMLDivElement>(null)
  const stage=useRef<PetStageHandle>(null)
  const gesture=useRef<Gesture|null>(null)
  const insets=useRef<ReturnType<typeof horizontalInsets>|null>(null)
  const current=useRef<{edge:Edge|null;box:Box}>({edge:'bottom',box:{x:0,y:0,width:0,height:0}})
  const [{edge,box},render]=useState(current.current)
  function area() {
    return {x:0,y:0,width:board.current!.clientWidth,height:board.current!.clientHeight}
  }
  function place(side:Edge|null){
    gesture.current=null
    const a=area(),w=Math.min(450,a.width*.76,a.height*.62*704/535)*(cat.baseScale??1),h=w*535/704
    const box=pinToEdge({width:w,height:h,x:(a.width-w)/2,y:(a.height-h)/2},a,side)
    render(current.current={box,edge:side})
    stage.current?.receive({type:'edge',side})
  }
  function press(e:PointerEvent<HTMLDivElement>){
    if(e.button!==0||!e.isPrimary)return
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current={id:e.pointerId,from:point(e),moved:false,step:edgeDrag(point(e),current.current.box,current.current.edge)}
  }
  function move(e:PointerEvent,end=false){
    const g=gesture.current
    if(!g||g.id!==e.pointerId)return
    if(!g.moved && Math.hypot(e.clientX-g.from.x,e.clientY-g.from.y)<=4)return
    g.moved=true
    const next=g.step(point(e),area(),end,insets.current)
    if(current.current.edge!==next.edge)stage.current?.receive({type:'edge',side:next.edge,offsetX:next.offsetX})
    render(current.current={box:next.box,edge:next.edge})
    if(next.carry)stage.current?.receive({type:'carry',...next.carry})
  }
  function release(e:PointerEvent){
    if(gesture.current?.id!==e.pointerId)return
    if(e.type==='pointerup')move(e,true)
    else if(gesture.current.moved&&!current.current.edge)stage.current?.receive({type:'carry',phase:'end'})
    gesture.current=null
  }
  function look(e:PointerEvent){
    const rect=stage.current?.element?.getBoundingClientRect()
    if(!rect?.width)return
    const u=(e.clientX-rect.left)/rect.width,v=(e.clientY-rect.top)/rect.height
    stage.current?.receive({type:'pointer',u,v,x:2*u-1,y:2*v-1,buttons:e.buttons,desk:null})
  }
  useLayoutEffect(()=>{
    place('bottom')
    const observer=new ResizeObserver(()=>place(current.current.edge))
    observer.observe(board.current!)
    return ()=>observer.disconnect()
  },[cat.baseScale])
  return <main className="edge-review">
    <header><h1>银杏 · 贴边</h1></header>
    <div className="edge-board" ref={board} onPointerMove={look}>
      <div className="edge-pet" style={{left:box.x,top:box.y,width:box.width,height:box.height}}
        onPointerDown={press} onPointerMove={e=>move(e)} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
        <PetStage ref={stage} review cat={cat} mode={settings.mode} skin={settings.keyboard} settings={settings} t={t}
          onFootprint={rects=>{if(rects.length)insets.current=horizontalInsets(rects,current.current.box.width)}}/>
      </div>
    </div>
    <footer><div className="edge-choices">{sides.map(([side,label])=><button key={side??'center'} aria-pressed={edge===side} onClick={()=>place(side)}>{label}</button>)}</div><p>拖到边缘，银杏会伸爪扒住。抓住头或爪往里拖，就能拎回来。</p></footer>
  </main>
}
