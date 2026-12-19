import {mount} from '@characters/ginkgo/three.js'
import manifest from '@characters/ginkgo/manifest.json'
import {createInteraction} from '@engine/interaction'
import {selectSource,sync} from './transport.js'
import {orbitCamera} from './orbit.js'
import {ginkgoWalk} from '@engine/cat-walk'
import type { PointerEvent as DragEvent } from 'react'

export const sizes=__MODEL_BYTES__
export const saved=((1-sizes[1]/sizes[0])*100).toFixed(2)
const timing:Record<string,number>={stand:4,ears:6.9,new:3.27,quick:1.67,rise:2.29,run:5.79,walk:4*ginkgoWalk.period,idle:24,touch:16,stretch:8.4,belly:8.6,pickup:2.85,hen:18,loaf:18,sleep:12.8}
export const actions=manifest.actions['3D'].map(id=>({id,label:manifest.labels[id as keyof typeof manifest.labels].zh,duration:timing[id]}))
export const modes=[['pair','并排对照'],['wipe','滑动对照'],['solo','仅优化版']]
export const backgrounds=[['mist','月雾'],['cream','暖白'],['blue','暮蓝']]
export const views:[string,number,number|null][]=[['回正',0,null],['左侧',90,0],['背面',180,0],['右侧',-90,0],['俯视',0,90]]
type Actor=Awaited<ReturnType<typeof mount>>
type Orbit={id:number;i:number;x:number;y:number;yaw:number;pitch:number;scale:number;onCat:boolean}
type Divider={id:number;x:number;width:number;start:number}

// Both rigs advance in lockstep, with the same simulation clock and random draw per frame.
export function createPlayer(){
  const s={
    mode:'pair',tone:'mist',zoom:false,split:50,full:false,compareOld:false,
    angles:{yaw:0,pitch:null as number|null},turning:false,selected:actions.findIndex(a=>a.id==='idle'),
    time:0,rate:1,playing:true,loop:true,ready:false,loading:'正在读取银杏模型',failure:'',progress:8
  }
  const current=()=>actions[s.selected]
  const interactive=()=>['touch','idle'].includes(current().id)
  const elevation=()=>s.angles.pitch??(['idle','pickup','touch'].includes(current().id)?6:Math.atan2(.38,2.79)*180/Math.PI)
  const canvases:HTMLCanvasElement[]=[],cats:Actor[]=[],input=createInteraction()
  let tick=0,elapsed=0,drawId=0,last=0,scrubbing=false,wasPlaying=false,disposed=false
  let drag:Orbit|null=null,divider:Divider|null=null,viewDirty=false

  const snapshot=()=>({...s,angles:{...s.angles},elevation:elevation(),current:current(),interactive:interactive()})
  let state=snapshot()
  const listeners=new Set<()=>void>()
  function publish(){state=snapshot();listeners.forEach(fn=>fn())}
  function update<T extends unknown[]>(fn:(...args:T)=>void){
    return (...args:T)=>{fn(...args);publish()}
  }
  function both(fn:(actor:Actor,index:number)=>void){
    const key=(++tick*2654435761)>>>0
    cats.forEach((cat,i)=>{sync(elapsed,key);fn(cat,i)})
  }
  function advance(dt:number,seek=false){
    viewDirty=false
    elapsed+=dt;s.time+=dt
    const state={...input.frame('pollen',elapsed*1000),typingStyle:'upright',deskFinish:'original',followEyes:true,volume:0,idleElapsed:0,playing:s.playing,seek}
    both(cat=>cat.frame(dt,state))
  }
  function reset(){
    s.time=0
    input.accept({type:'reset'})
    both(cat=>cat.action(current().id))
    advance(0)
  }
  function choose(i:number,autoplay=true){
    if(!s.ready)return
    if(current().id==='stretch'&&actions[i]?.id!=='stretch')s.zoom=false
    s.selected=(i+actions.length)%actions.length
    reset()
    s.playing=autoplay
    last=performance.now()
  }
  function step(dt:number){
    const end=current().duration
    if(s.time>=end-.00001){choose(s.selected+(s.loop?0:1),s.playing);return}
    advance(Math.min(end-s.time,dt))
  }
  function frame(now:number){
    if(disposed)return
    if(s.playing&&!scrubbing&&!document.hidden&&now-last>=1000/32){
      step(Math.min(.09,(now-last)/1000)*s.rate)
      last=now
      publish()
    }else if(viewDirty&&!s.playing){advance(0);publish()}
    drawId=requestAnimationFrame(frame)
  }
  function play(){last=performance.now();s.playing=!s.playing}
  function single(){s.playing=false;step(1/30)}
  function seek(value:string){
    if(!s.ready)return
    const target=current().duration*Number(value)/1000
    if(target<s.time)reset()
    // The spring simulation must also pass through grab and release when scrubbing.
    if(current().id==='pickup')while(target-s.time>1/15)advance(1/15)
    advance(Math.max(0,target-s.time),true)
    last=performance.now()
  }
  function toggleOld(){
    s.compareOld=!s.compareOld
    if(s.mode==='solo')s.mode='pair'
    advance(0)
  }
  function inspectStretch(){
    s.mode='pair'
    s.compareOld=true
    setView(68,12)
    choose(actions.findIndex(a=>a.id==='stretch'),false)
    s.zoom=true
    advance(4.8,true)
  }
  function startSeek(){scrubbing=true;wasPlaying=s.playing;s.playing=false}
  function endSeek(){if(scrubbing){scrubbing=false;s.playing=wasPlaying;last=performance.now();publish()}}
  function key(e:KeyboardEvent,down:boolean){
    if(!s.ready||e.metaKey||e.ctrlKey||e.altKey)return
    if(!(e.target instanceof Element)||e.target.matches('select')||e.target.matches('input')&&e.code!=='Space')return
    if(['ArrowLeft','ArrowRight','Space'].includes(e.code)){
      e.preventDefault()
      if(!down||e.repeat)return
      if(e.code==='Space')play()
      else choose(s.selected+(e.code==='ArrowRight'?1:-1))
    }else if(interactive()&&/^Key[A-Z]$/.test(e.code)){
      if(down&&!s.playing)play()
      input.accept({type:'key',code:e.code,down},elapsed*1000)
    }
  }
  const press=(e:KeyboardEvent)=>{key(e,true);publish()},release=(e:KeyboardEvent)=>key(e,false)
  function clearInput(){cancelOrbit();divider=null;input.accept({type:'reset'});endSeek();publish()}
  function setView(yaw:number,pitch:number|null){
    s.angles.yaw=yaw;s.angles.pitch=pitch
    if(pitch===null)s.zoom=false
    viewDirty=true
  }
  function beginOrbit(e:DragEvent<HTMLDivElement>,i:number){
    if(!s.ready||drag||divider||!e.isPrimary||e.button!==0)return
    const pane=e.currentTarget
    drag={id:e.pointerId,i,x:e.clientX,y:e.clientY,yaw:s.angles.yaw,pitch:elevation(),
      scale:Math.min(pane.clientWidth,pane.clientHeight*1.4),onCat:e.target===canvases[i]}
    pane.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  function moveOrbit(e:DragEvent<HTMLDivElement>,i:number){
    if(!drag){
      if(e.target===canvases[i]&&!e.buttons&&s.playing)point('hover',e,i)
      return
    }
    if(drag.id!==e.pointerId)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    if(!s.turning&&Math.hypot(dx,dy)<4)return
    s.turning=true
    const yaw=drag.yaw-300*dx/drag.scale
    setView(((yaw+180)%360+360)%360-180,Math.min(90,Math.max(-90,drag.pitch+220*dy/drag.scale)))
  }
  function finishOrbit(e:DragEvent<HTMLDivElement>){
    if(drag?.id!==e.pointerId)return
    moveOrbit(e,drag.i)
    if(!s.turning&&drag.onCat&&interactive()){
      point('down',e,drag.i);point('tap',e,drag.i)
    }
    cancelOrbit()
  }
  function cancelOrbit(){drag=null;s.turning=false}
  function leave(e:DragEvent<HTMLDivElement>,i:number){
    if(!drag&&s.playing)point('leave',e,i)
  }
  function startDivider(e:DragEvent<HTMLInputElement>){
    if(!e.isPrimary||e.button!==0||drag)return
    e.preventDefault()
    const box=e.currentTarget.parentElement!.getBoundingClientRect()
    divider={id:e.pointerId,x:e.clientX,width:box.width,start:s.split}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function moveDivider(e:DragEvent<HTMLInputElement>){
    if(e.pointerId!==divider?.id)return
    s.split=Math.max(0,Math.min(100,divider.start+100*(e.clientX-divider.x)/divider.width))
  }
  function point(kind:'hover'|'down'|'tap'|'leave',e:DragEvent<HTMLDivElement>,index:number){
    if(!s.ready||!interactive())return
    const rect=canvases[index].getBoundingClientRect()
    const u=(e.clientX-rect.left)/rect.width,v=(e.clientY-rect.top)/rect.height
    if(kind==='leave')input.accept({type:'reset'})
    else input.accept({type:'pointer',x:u*2-1,y:v*2-1,u,v,buttons:0,desk:null},elapsed*1000)
    if(kind==='down'&&!s.playing)play()
    both((cat,i)=>{
      const r=canvases[i].getBoundingClientRect()
      cat.pointer(kind,{clientX:r.left+u*r.width,clientY:r.top+v*r.height})
    })
  }
  function setFull(){s.full=!!document.fullscreenElement;publish()}
  async function fullscreen(){
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }
  const waitPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  async function start(){
    try{
      for(const [i,name] of ['original','packed'].entries()){
        s.loading=i?'正在还原无损模型':'正在加载原版模型'
        s.progress=i?58:21
        publish();await waitPaint()
        if(disposed)return
        sync(0,173)
        selectSource(name)
        const view:ReturnType<typeof orbitCamera>&{showBase?:()=>boolean}=orbitCamera(s.angles)
        if(i===0)view.showBase=()=>s.compareOld
        const cat=await mount(canvases[i],'3D',view)
        if(disposed){cat.dispose();return}
        cats.push(cat)
      }
      s.loading='正在同步动作';s.progress=95
      publish();await waitPaint()
      if(disposed)return
      s.ready=true
      if(location.hash==='#stretch')inspectStretch()
      else if(location.hash==='#walk'){setView(-62,7);choose(actions.findIndex(a=>a.id==='walk'))}
      else reset()
      last=performance.now()
      publish();drawId=requestAnimationFrame(frame)
    }catch(error){
      console.error(error)
      s.failure=error instanceof Error?error.message:'模型加载失败'
      publish()
    }
  }
  function connect(){
    if(document.readyState==='loading')window.addEventListener('DOMContentLoaded',start,{once:true})
    else start()
    document.addEventListener('fullscreenchange',setFull)
    window.addEventListener('keydown',press);window.addEventListener('keyup',release)
    window.addEventListener('blur',clearInput);window.addEventListener('pointerup',endSeek)
    return ()=>{
      window.removeEventListener("DOMContentLoaded",start)
      disposed=true;cancelAnimationFrame(drawId)
      for(const cat of cats)cat.dispose()
      window.removeEventListener('keydown',press);window.removeEventListener('keyup',release)
      window.removeEventListener('blur',clearInput);window.removeEventListener('pointerup',endSeek)
      document.removeEventListener('fullscreenchange',setFull)
    }
  }
  return {
    subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}},
    snapshot:()=>state,connect,canvases,fullscreen,
    set:(patch:Partial<Pick<typeof s,'zoom'|'mode'|'tone'|'split'|'loop'|'rate'>>)=>{Object.assign(s,patch);publish()},
    beginOrbit,moveOrbit:update(moveOrbit),finishOrbit:update(finishOrbit),leave,cancelOrbit:update(cancelOrbit),
    startDivider,moveDivider:update(moveDivider),clearDivider(){divider=null},
    choose:update(choose),toggleOld:update(toggleOld),inspectStretch:update(inspectStretch),
    play:update(play),single:update(single),startSeek:update(startSeek),endSeek,seek:update(seek),setView:update(setView)
  }
}
