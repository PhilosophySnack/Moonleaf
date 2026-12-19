import {useEffect, useLayoutEffect, useRef, useState, type CSSProperties} from 'react'
import {createRoot} from 'react-dom/client'
import logo from '@desktop/moonleaf.png'
import {paintPaws} from '@ui/loading/paws'
import {paintMoon} from '@ui/loading/moon'
import {paintCircle} from '@ui/loading/circle'
import {landscape} from './landscape'
import {exitSeconds,type CatId} from '@ui/loading/types'
import ginkgo from './ginkgo.webp'
import huangyue from './huangyue.webp'
import './stage.css'

const designs=[
  {title:'银爪足迹',paint:paintPaws,verb:'唤醒'},
  {title:'月相流转',paint:paintMoon,verb:'唤醒'},
  {title:'魔法召唤阵',paint:paintCircle,verb:'召唤'}
]
const names={ginkgo:'银杏',huangyue:'黄月'}
const film={ginkgo:new Image(),huangyue:new Image()}
film.ginkgo.src=ginkgo
film.huangyue.src=huangyue
const end=6.6, arrive=4.5
const clamp=(x:number)=>Math.min(1,Math.max(0,x))
const ease=(x:number)=>clamp(x)**2*(3-2*clamp(x))
const icons={
  play:'M7 4l12 8-12 8Z',pause:'M7 5h3v14H7ZM14 5h3v14h-3Z',
  replay:'M4 10a8 8 0 1 1 1.2 6M4 4v6h6',sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  moon:'M20.5 15.3A9 9 0 0 1 8.7 3.5a9 9 0 1 0 11.8 11.8Z',
  plain:'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM3 18L18 3M8 21L21 8M14 21l7-7',
  expand:'M4 10V4h6M14 4h6v6M4 14v6h6M14 20h6v-6',
  close:'M5 5l14 14M19 5L5 19',
  type:'M4 8V5h16v3M12 5v14M9 19h6',slow:'M15 5a8 8 0 1 1-6 0M12 12l-4-5M10 2h4',
  back:'M4 4h6v16H4ZM14 4h6v16h-6Z',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7'
}
function Icon({id}:{id:keyof typeof icons}){
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={icons[id]} fill={id==='play'||id==='pause'?'currentColor':'none'}/>
  </svg>
}

function Portrait({cat}:{cat:CatId}){
  const ref=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const ctx=ref.current!.getContext('2d')!
    const img=film[cat]
    const face=cat==='ginkgo'?[96,0,268,214]:[8,0,196,159]
    ctx.drawImage(img,face[0],face[1],face[2],face[3],0,0,84,68)
  },[cat])
  return <canvas width="84" height="68" ref={ref} aria-hidden="true"/>
}

// Both 6 × 8 sheets are actual transparent desktop frames at 24 fps.
// Draw the same frame in all three views, with the keyboard at the foot of the seal.
function drawCat(ctx:CanvasRenderingContext2D,cat:CatId,t:number,day:boolean) {
  const alpha=ease((t-arrive-.13)/.49)*(1-ease((t-end)/.27))
  if(!alpha)return
  const img=film[cat]
  const i=Math.min(47,Math.max(0,Math.floor((t-arrive-.1)*24)))
  const w=img.width/6,h=img.height/8
  const size=cat==='ginkgo'?148:126
  const y=184-size
  ctx.save()
  ctx.globalAlpha=alpha
  if(!day){
    const rim=ctx.createRadialGradient(160,117,8,160,117,112)
    rim.addColorStop(0,cat==='ginkgo'?'#ffe1b486':'#f5c98831')
    rim.addColorStop(1,'#ffe1b400')
    ctx.fillStyle=rim
    ctx.fillRect(0,0,320,240)
  }
  ctx.shadowColor=day?'#23193241':'#0903139c'
  ctx.shadowBlur=8
  ctx.shadowOffsetY=3
  ctx.drawImage(img,(i%6)*w,Math.floor(i/6)*h,w,h,160-size*w/h/2,y,size*w/h,size)
  ctx.restore()
}

function FrameCorners(){
  return <>{[0,1,2,3].map(i=>
    <svg key={i} aria-hidden="true" className={'corner c'+i} viewBox="0 0 74 74">
      <g stroke="currentColor" fill="none" strokeWidth=".85">
        <path d="M5 73V29Q5 22 12 22Q22 22 22 12Q22 5 29 5H73M5 18Q17 17 18 5"/>
        <path d="M9 45V32Q9 26 16 25Q24 24 25 16Q26 9 32 9H45"/>
        <path d="M8 27Q28 28 27 8" opacity=".5"/>
      </g>
      <path fill="currentColor" d="M8 2Q8 8 14 8Q8 8 8 14Q8 8 2 8Q8 8 8 2M22 18Q22 22 26 22Q22 22 22 26Q22 22 18 22Q22 22 22 18"/>
    </svg>
  )}</>
}

interface SceneProps{
  index:number
  cat:CatId
  day:boolean
  prompts:boolean
  focused:boolean
  choose:()=>void
  register:(i:number,render:((time:number)=>void)|null)=>void
}

function Scene({index,cat,day,prompts,focused,choose,register}:SceneProps){
  const scene=useRef<HTMLCanvasElement>(null)
  const sky=useRef<HTMLCanvasElement>(null)
  const caption=useRef<HTMLSpanElement>(null)
  const {title,verb,paint}=designs[index]
  useLayoutEffect(()=>{
    const art=scene.current!,ctx=art.getContext('2d')!
    const backdrop=sky.current!
    const fit=()=>landscape(backdrop,index,day)
    const observer=new ResizeObserver(fit)
    observer.observe(backdrop)
    function render(time:number) {
      ctx.setTransform(art.width/320,0,0,art.height/240,0,0)
      ctx.clearRect(0,0,320,240)
      const exit=clamp((time-arrive)/exitSeconds)
      if(exit<1){
        ctx.save()
        paint(ctx,{time,exit,light:day,cat})
        ctx.restore()
      }
      drawCat(ctx,cat,time,day)
      caption.current!.style.opacity=String(prompts?(1-ease(exit*3))*ease((time+.06)*4):0)
    }
    register(index,render)
    return ()=>{observer.disconnect();register(index,null)}
  },[cat,index,day,paint,prompts,register,focused])
  return <button type="button" className="scene" onClick={choose} aria-label={focused?'返回并排对比':'放大查看'+title} title={focused?'返回并排对比':'放大查看'+title}>
    <canvas className="landscape" ref={sky} aria-hidden="true"/>
    <span className="rim"><FrameCorners/></span>
    <span className="scene-caption"><span className="serial">0{index+1}</span><span className="name">{title}</span></span>
    <span className="view"><Icon id={focused?'close':'expand'}/></span>
    <span className="illustration">
      <canvas className="art" width={focused?1280:960} height={focused?960:720} ref={scene} aria-hidden="true"/>
      <span className="loading-text" ref={caption}>正在{verb}{names[cat]}<span>…</span></span>
    </span>
  </button>
}

function Gallery(){
  const [cat,setCat]=useState<CatId>('ginkgo')
  const [day,setDay]=useState(false)
  const [plain,setPlain]=useState(false)
  const [prompts,setPrompts]=useState(true)
  const [focus,setFocus]=useState<number|null>(null)
  const [playing,play]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [slow,half]=useState(false)
  const seek=useRef<HTMLInputElement>(null)
  const clock=useRef<HTMLOutputElement>(null)
  const time=useRef(playing?0:1.85)
  const views=useRef<(((v:number)=>void)|null)[]>([])
  const [register]=useState(()=> (index:number, render:((v:number)=>void)|null)=>{
    views.current[index]=render
    render?.(time.current)
  })
  function draw(v:number) {
    time.current=Math.max(0,v)
    for(const render of views.current)render?.(time.current)
    const input=seek.current!
    const position=Math.min(end,time.current)
    input.value=String(position)
    input.style.setProperty('--pos',(position/end*100)+'%')
    clock.current!.textContent=position.toFixed(1)
  }
  function replay(){draw(0);play(true)}
  function toggle(){play(v=>!v)}
  function next(direction:number){
    setFocus(i=>i===null?null:(i+direction+3)%3)
  }
  useLayoutEffect(()=>{
    draw(Math.min(time.current,end))
    if(!playing)return
    let frame=0,last=performance.now()
    function step(now:number) {
      const dt=Math.max(0,Math.min(.09,(now-last)/1000))
      last=now
      // Fade only during the loop seam. Seeking to the very end holds the cat.
      if(!document.hidden)draw((time.current+dt*(slow?.5:1))%(end+.27))
      frame=requestAnimationFrame(step)
    }
    frame=requestAnimationFrame(step)
    return ()=>cancelAnimationFrame(frame)
  },[playing,slow,focus,cat,day])
  useEffect(()=>{
    function key(e:KeyboardEvent) {
      if(e.altKey||e.metaKey||e.ctrlKey)return
      if(e.key==='Escape')setFocus(null)
      if(['1','2','3'].includes(e.key))setFocus(Number(e.key)-1)
      if(e.key==='0')setFocus(null)
      if(e.key.toLowerCase()==='r')replay()
      if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible'))){e.preventDefault();toggle()}
      if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&e.target!==seek.current){
        e.preventDefault()
        const direction=e.key==='ArrowLeft'?-1:1
        if(focus!==null)next(direction)
        else {play(false);draw(Math.min(end,time.current+direction/24))}
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[focus])

  return <main data-theme={day?'day':'night'} data-plain={plain} className={focus!==null?'in-focus':''}>
    <div className="desk">
      <header>
        <div className="brand"><img src={logo} alt=""/><div><strong>银月猫典</strong><small>MOONLEAF</small></div></div>
        <h1>唤猫试演</h1>
        <div className="modes">
          <button className="toggle" aria-pressed={prompts} onClick={()=>setPrompts(!prompts)} title="显示或隐藏载入文字" aria-label="提示文字"><Icon id="type"/><span>提示文字</span></button>
          <button className="toggle" aria-pressed={plain} onClick={()=>setPlain(!plain)} title="使用相同的纯色背景" aria-label="纯色"><Icon id="plain"/><span>纯色</span></button>
          <button className="toggle" onClick={()=>setDay(!day)} aria-label={day?'切换到深色背景':'切换到浅色背景'} title={day?'切换到深色背景':'切换到浅色背景'}><Icon id={day?'moon':'sun'}/><span>{day?'深色':'浅色'}</span></button>
        </div>
      </header>
      <div className="gallery" aria-label="载入动效对比">
        {focus!==null&&<button className="prev" aria-label="上一款" onClick={()=>next(-1)}><Icon id="left"/></button>}
        {designs.map((_,i)=>(focus===null||focus===i)&&
          <Scene key={i} index={i} cat={cat} day={day} prompts={prompts} focused={focus!==null}
            choose={()=>setFocus(focus===i?null:i)} register={register}/>)}
        {focus!==null&&<button className="next" aria-label="下一款" onClick={()=>next(1)}><Icon id="right"/></button>}
      </div>
      <footer>
        <div className="cast" role="group" aria-label="选择出场的猫咪">
          {(['ginkgo','huangyue'] as const).map(id=>
            <button key={id} type="button" aria-pressed={cat===id} onClick={()=>setCat(id)}>
              <Portrait cat={id}/>{names[id]}
            </button>)}
        </div>
        <div className="player">
          <button className="control" aria-label="重播" title="从头重播 (R)" onClick={replay}><Icon id="replay"/></button>
          <button className="play" aria-label={playing?'暂停':'播放'} title="播放或暂停 (空格)" onClick={toggle}><Icon id={playing?'pause':'play'}/></button>
          <div className="rail" style={{'--cue':arrive/end*100+'%'} as CSSProperties}>
            <input ref={seek} type="range" aria-label="试演时间（秒）" min="0" max={end} step=".01"
              defaultValue={time.current} onPointerDown={()=>play(false)}
              onChange={e=>{play(false);draw(Number(e.currentTarget.value))}}/>
            <span className="cue" aria-hidden="true">出场</span>
          </div>
          <div className="time"><output ref={clock} aria-live="off"/> <span>/ 6.6 s</span></div>
          <button className="toggle" aria-pressed={slow} title="半速播放" onClick={()=>half(!slow)}><Icon id="slow"/>半速</button>
        </div>
        <div className="help">{focus===null?
          <span><Icon id="expand"/> 点击画面放大</span>:
          <button className="toggle" onClick={()=>setFocus(null)}><Icon id="back"/>并排对比</button>}</div>
      </footer>
    </div>
  </main>
}
void Promise.all(Object.values(film).map(img=>img.decode())).then(()=>{
  createRoot(document.getElementById('showcase')!).render(<Gallery/>)
})
