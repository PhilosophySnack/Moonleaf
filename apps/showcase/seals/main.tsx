import {useState, useEffect, type CSSProperties} from 'react'
import {createRoot} from 'react-dom/client'
import logo from '@desktop/moonleaf.png'
import StarSeal from '@ui/picker/seals/StarSeal'
import RibbonSeal from '@ui/picker/seals/RibbonSeal'
import BroochSeal from '@ui/picker/seals/BroochSeal'
import {PrintedBrooch, SilkBookmark} from './OriginalSeals'
import BookStage from './BookStage'
import type {SealProps} from '@ui/picker/seals/types'
import './stage.css'

const designs = [
  {id:1, name:'星芒封印', note:'悬停时星芒化为 X，轻点收成星光', Seal:StarSeal},
  {id:3, name:'银链书签', note:'悬停时银链轻摆，轻点猫爪收书', Seal:RibbonSeal},
  {id:4, name:'复古银饰', note:'悬停时琥珀亮起，轻点合拢双针', Seal:BroochSeal},
]
type Phase = SealProps['phase']
function Constellation() {
  // Deterministic positions keep the field still while the design changes.
  const fraction = (i:number) => Math.sin(i*132.11)*.5+.5
  return <svg className="sky-engraving" viewBox="0 0 1000 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><path id="north-star" d="M0 -9Q.5 -.6 7 0Q.5 .6 0 9Q-.5 .6 -7 0Q-.5 -.6 0 -9Z"/></defs>
    <g fill="currentColor">
      {Array.from({length:178},(_,i)=><circle key={i} cx={(i*137.416)%1000}
        cy={((i+7)*314.987+fraction(i)*197)%600} r={.24+fraction(i+15)**5*.89} opacity={.14+.48*fraction(i*2)}/>)}
      {[[201,187,.82],[112,315,.5],[303,92,.7],[762,417,.7],[851,249,.86],[749,121,.5],[230,414,.75],[913,474,.65]].map(([x,y,s])=>
        <use key={x} href="#north-star" transform={'translate('+x+' '+y+') scale('+s+')'} opacity=".74"/>)}
    </g>
  </svg>
}
function Astrolabe() {
  return <svg className="astrolabe" viewBox="-390 -390 780 780" aria-hidden="true">
    <g fill="none" stroke="currentColor">
      <circle r="310" strokeWidth=".7" opacity=".25"/>
      <circle r="302" strokeWidth=".55" opacity=".24"/>
      <circle r="333" strokeDasharray="1 9.46" opacity=".34"/>
      <ellipse rx="430" ry="157" transform="rotate(-18)" strokeWidth=".65" opacity=".22"/>
      <ellipse rx="440" ry="157" transform="rotate(-18)" strokeWidth=".5" opacity=".17"/>
      {Array.from({length:120},(_,i)=><path key={i} d={'M0 -310v'+(i%10===0?15:i%5===0?9:4)}
        transform={'rotate('+i*3+')'} opacity={i%10===0?.5:.24} strokeWidth=".9"/>)}
      {[0,90,180,270].map(a=><g key={a} transform={'rotate('+a+') translate(0 -306)'}>
        <path d="M0 -14L7 0L0 14L-7 0Z" opacity=".6" strokeWidth=".8" />
        <use href="#north-star" fill="currentColor" stroke="none" />
      </g>)}
    </g>
  </svg>
}
function Comparison({choose}:{choose:(d:typeof designs[number])=>void}) {
  return <>
    <div className="material-pair">
      {designs.filter(d=>d.id!==1).map(d=>
        <section key={d.id} className="material" aria-label={d.name}>
          <h2><small>0{d.id}</small>{d.name}</h2>
          <div className="samples">
            {[true,false].map(original=>
              <figure key={String(original)}>
                <div className="detail">
                  <div className="magnify" inert={original}>
                    {original
                      ? (d.id===3 ? <SilkBookmark/> : <PrintedBrooch phase="idle" onClose={()=>choose(d)}/>)
                      : <d.Seal phase="idle" onClose={()=>choose(d)}/>}
                  </div>
                </div>
                <figcaption>{d.id===3?(original?'上版 · 织带':'新版 · 镶石银链'):(original?'原版':'新版')}</figcaption>
              </figure>
            )}
          </div>
          <button type="button" className="try-design" onClick={()=>choose(d)}>在魔法书上试用 <span>→</span></button>
        </section>
      )}
    </div>
    <p className="direction"><i/>在新版饰件上移动鼠标，观察反光<i/></p>
  </>
}

function App() {
  const [design,setDesign] = useState(()=>designs.find(d=>String(d.id)===location.hash.slice(1))??designs[0])
  const [phase,setPhase] = useState<Phase>('idle')
  const [compare,setCompare] = useState(()=>!designs.some(d=>location.hash==='#'+d.id))
  const [slow,setSlow] = useState(false)
  const [day,setDay] = useState(false)
  const {Seal,id} = design
  const busy = phase!=='idle'
  function choose(d:typeof design) {
    setCompare(false)
    setDesign(d)
    setPhase('idle')
  }
  function close() { if (!busy) setPhase('closing') }
  useEffect(()=>{
    const keydown = (e:KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const d = designs.find(item=>String(item.id)===e.key)
      if(d) choose(d)
      if(e.key==='Escape') setPhase('idle')
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  },[])
  return <main className="seal-room" data-mode={compare?'compare':'stage'} data-theme={day?'day':'night'} data-phase={phase}
    style={{'--pace':slow?2:1} as CSSProperties}>
    <Constellation/>
    <header className="room-header">
      <div className="identity"><img src={logo} alt="" /><span>银月猫典</span><i/><h1>{compare?'材质对比':'收书试演'}</h1></div>
      <div className="view-tools">
        <button type="button" aria-label={day?'切换到深色背景':'切换到浅色背景'} onClick={()=>setDay(!day)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{day?<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z"/>:<>
            <circle r="4.5" cx="12" cy="12" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/></>}</svg>
          <span>{day?'深色':'浅色'}</span>
        </button>
        <button type="button" className={compare?'play':''} onClick={()=>{setCompare(!compare);setPhase('idle')}}>
          {compare?'收书试演':'材质对比'}
        </button>
        {!compare&&<>
        <button type="button" disabled={busy} aria-pressed={slow} onClick={()=>setSlow(!slow)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 19a9 9 0 1 1 12 0M12 14l-4-5M12 4v2M5 12h1m12 0h1"/><circle cx="12" cy="14" r="1.4"/></svg>
          半速
        </button>
        <button type="button" className="play" onClick={busy?()=>setPhase('idle'):close}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{busy?<path d="M5 5h14v14H5z"/>:<path d="M7 4l12 8-12 8z"/>}</svg>
          {busy?'复位':'试收书'}
        </button>
        </>}
      </div>
    </header>
    {compare?<Comparison choose={choose}/>:<>
    <section className="seal-stage" aria-label="选猫魔法书">
      <div className="instrument"><Astrolabe/></div>
      <BookStage phase={phase} pace={slow?2:1} next={setPhase} />
      <div className={'clasp '+(id===3?'hanging':'floating')} key={id}>
        <Seal phase={phase} onClose={close}/>
      </div>
    </section>
    <footer className="design-rail">
      <p className="direction" aria-live="polite"><i/>{phase==='idle'?design.note:phase==='closing'?'卡片归位，魔法书合拢':phase==='closed'?'封印完成':'重新展开魔法书'}<i/></p>
      <div className="design-options" role="group" aria-label="选择收书方式">
        {designs.map(d=><button key={d.id} aria-pressed={id===d.id} type="button"
          onClick={()=>choose(d)} aria-keyshortcuts={String(d.id)}>
          <span className="sample"><d.Seal phase="idle" onClose={close} miniature /></span>
          <span className="option-copy"><small>0{d.id}</small><strong>{d.name}</strong></span>
        </button>)}
      </div>
    </footer>
    </>}
  </main>
}
createRoot(document.getElementById('showcase')!).render(<App/>)
