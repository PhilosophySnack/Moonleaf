import {useId} from 'react'
import type {SealProps} from '@ui/picker/seals/types'
import Silver, {bead, enamel, grey, line, type Brush} from '@ui/picker/seals/Silver'
import {SilverPaw, milgrain, star} from '@ui/picker/seals/RibbonSeal'

// Earlier samples are only used in the material comparison.
export function PrintedBrooch({phase, onClose, miniature}: SealProps) {
  const uid = useId()
  const id = (name: string) => uid + '-brooch-' + name
  const href = (name: string) => '#' + id(name)
  const paint = (name: string) => 'url(' + href(name) + ')'

  const jewel = (
    <svg className="brooch-jewel" viewBox="-56 -56 112 112" width="56" height="56" fill="none"
      strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id('silver')}>
          <stop stopColor="#595965"/><stop offset=".16" stopColor="#d5d6e2"/>
          <stop offset=".34" stopColor="#fffdf4"/><stop offset=".54" stopColor="#d6d3d1"/>
          <stop offset=".76" stopColor="#838493"/><stop offset=".9" stopColor="#eee8df"/>
          <stop offset="1" stopColor="#777381"/>
        </linearGradient>
        <linearGradient id={id('rim')} x2=".46" y2="1">
          <stop stopColor="#fffef0"/><stop offset=".28" stopColor="#b8b9c9"/>
          <stop offset=".5" stopColor="#f9f6f4"/><stop offset=".68" stopColor="#716e7a"/>
          <stop offset=".9" stopColor="#eae4dc"/><stop offset="1" stopColor="#8e8b9c"/>
        </linearGradient>
        <radialGradient id={id('amber')} cx=".61" cy=".82" r=".88">
          <stop stopColor="#fff4a6"/><stop offset=".29" stopColor="#ffb232"/>
          <stop offset=".61" stopColor="#cd580d"/><stop offset="1" stopColor="#591f06"/>
        </radialGradient>
        <linearGradient id={id('shine')}>
          <stop stopColor="white" stopOpacity="0"/><stop offset=".48" stopColor="white"/>
          <stop offset="1" stopColor="white" stopOpacity="0"/>
        </linearGradient>

        {/* Two matching chased pins pivot independently under the stone. */}
        <path id={id('stem')} d="M0 -58C-2 -51 -8 -50 -8 -44Q-8 -39 -4 -35
          Q-1 -32 -4.7 -19L-3.6 29Q-5 36 -4 41L0 58L4 41Q5 36 3.6 29L4.7 -19
          Q1 -32 4 -35Q8 -39 8 -44C8 -50 2 -51 0 -58Z"/>
        <g id={id('needle')}>
          <use href={href('stem')} stroke="#37333f" strokeWidth="2" fill={paint('silver')}/>
          <path d="M0 -54Q-2 -49 -5 -46Q-8 -43 0 -36Q8 -43 5 -46Q2 -49 0 -54Z"
            fill="#4e4b57" stroke="#f8f5ed" strokeWidth="1.1"/>
          <path d="M0 -49Q-6 -43 0 -40Q6 -43 0 -49Z" fill={paint('silver')}/>
          <path d="M0 -30L2 -17L0 -11L-1 -17ZM0 14L1.5 32L0 42L-1.5 32Z" fill="#585460"/>
          <path d="M-2 41L0 55L.3 43L3 38L0 40Z" fill="#fffbf0"/>
          <path d="M-5 -35H5M-4 -31H4M-4 32H4" stroke="#45414e" strokeWidth="3"/>
          <path d="M-5 -36H5M-4 -32H4M-4 31H4" stroke={paint('silver')} strokeWidth="2.1"/>
        </g>
        <clipPath id={id('cross')}>
          <use href={href('stem')} transform="rotate(45)"/>
          <use href={href('stem')} transform="rotate(-45)"/>
        </clipPath>
      </defs>

      <g className="brooch-pin"><use href={href('needle')}/></g>
      <g className="brooch-pin brooch-opposite"><use href={href('needle')}/></g>
      {!miniature && <g clipPath={paint('cross')}>
        <g transform="rotate(17)">
          <rect className="brooch-sheen" x="-17" y="-68" width="34" height="136" fill={paint('shine')}/>
        </g>
      </g>}
      <g className="brooch-stone">
        <path d="M0 -18L5 -13L12 -12L13 -5L17 0L13 5L12 12L5 13L0 18
          L-5 13L-12 12L-13 5L-17 0L-13 -5L-12 -12L-5 -13Z"
          fill={paint('rim')} stroke="#423942" strokeWidth="1.8"/>
        <path d="M0 -14L10 -10L13 0L10 10L0 14L-10 10L-13 0L-10 -10Z" fill="#413840"/>
        <g className="brooch-amber">
          <path d="M0 -12L8 -8L10.5 0L8 8L0 12L-8 8L-10.5 0L-8 -8Z"
            fill={paint('amber')} stroke="#ffdc90" strokeWidth="1.3"/>
          <path d="M0 -12L5 -4L8 -8ZM-8 8L-5 3L0 12L4 5L8 8L0 12Z" fill="#ffde73"/>
          <path d="M-10.5 0L-5 3L0 12L-8 8ZM8 -8L5 -4L8 8L10.5 0Z" fill="#963609" opacity=".68"/>
          <path d="M-8 -8L-1 -8L-6 -2L-9 -1Z" fill="#fff5cf"/>
          <circle cx="4" cy="6.5" r="1.35" fill="#fffad4"/>
        </g>
      </g>
      {!miniature && <path className="brooch-flash" fill="#fff8d6"
        d="M0 -34Q1 -1 27 0Q1 1 0 34Q-1 1 -27 0Q-1 -1 0 -34Z"/>}
    </svg>
  )

  if (miniature) return <span className="brooch-seal" aria-hidden="true">{jewel}</span>
  return (
    <button type="button" className="brooch-seal" aria-label="复古银饰，关闭魔法书"
      onClick={onClose} disabled={phase !== 'idle'} data-phase={phase}>
      {jewel}
    </button>
  )
}

const rest = {
  body:'M17.5 -5V6 C17.5 15 18.6 20 17.8 30 C17.14 39 17.6 46 18 55h20 C37.6 46 37.14 39 37.8 30 C38.6 20 37.5 15 37.5 6V-5Z',
  hem:'M18.1 -5V6 C18.1 15 19.2 20 18.4 30 C17.74 39 18.2 46 18.6 55'
}

function crimp(ctx:Brush) {
  ctx.translate(-14,-49)
  const cap=new Path2D('M17 51.5H39V56L28 61.2L17 56Z')
  line(ctx,cap,1.15,45)
  const g=ctx.createLinearGradient(17,0,39,0)
  ;[59,122,158,180,193,198,193,180,158,122,59].forEach((v,i)=>g.addColorStop(i/10,grey(v)))
  ctx.fillStyle=g
  ctx.fill(cap)
  for(const d of ['M17 52H39','M17.6 55.5L28 60.4L38.4 55.5']) {
    const edge=new Path2D(d)
    line(ctx,edge,1.92,60)
    line(ctx,edge,1.49,157)
    line(ctx,edge,.78,235)
  }
  const ring=new Path2D()
  ring.ellipse(28,62,2.4,4.8,0,0,Math.PI*2)
  for(const [w,c] of [[2.55,29],[1.98,112],[1.48,183],[.79,229]])line(ctx,ring,w,c)
}

function engravedClasp(ctx:Brush) {
  crimp(ctx)
  milgrain(ctx,new Path2D('M17.6 52.1H38.4'),1.07,.75)
  for(let i=0;i<2;i++) {
    ctx.save()
    if(i){ctx.translate(56,0);ctx.scale(-1,1)}
    const leaf=new Path2D('M20.3 54.2Q24.2 53.1 26.9 56.6Q22.8 57 20.3 54.2Z')
    line(ctx,leaf,.44,213)
    enamel(ctx,leaf,52)
    line(ctx,new Path2D('M21.45 54.54Q23.65 54.8 26.03 56.15'),.34,212)
    bead(ctx,18.84,54.6,.61,.61)
    ctx.restore()
  }
  bead(ctx,28,54.8,.85,1.18)
}

function Silk() {
  const id=useId()
  const paint=(part:string)=>'url(#'+id+part+')'
  const body='#'+id+'body'
  const hem='#'+id+'hem'
  return <svg className="silk" viewBox="0 0 56 112" aria-hidden="true">
    <defs>
      <path id={id+'body'} className="silk-body" d={rest.body}/>
      <path id={id+'hem'} className="silk-hem" d={rest.hem}/>
      <clipPath id={id+'cut'}><use href={body}/></clipPath>
      <linearGradient id={id+'warp'}>
        {['#070919','#51577a','#202543','#434970','#2c3256','#212748','#1b203e','#30365c','#131932','#494d72','#0c0b1e']
          .map((v,i)=><stop key={i} offset={i/10} stopColor={v}/>)}
      </linearGradient>
      <linearGradient id={id+'wave'} x1="0" y1="0" x2=".46" y2="1" gradientUnits="objectBoundingBox">
        {[[0,'#050716',1],[.13,'#000216',.8],[.25,'#8586ac',.3],[.32,'#c0c5ef',.51],
          [.42,'#616186',.32],[.56,'#010115',.66],[.69,'#0b0e29',.18],[.8,'#b3b4dd',.47],[1,'#030317',.96]]
          .map(([offset,c,a])=><stop key={offset} offset={offset} stopColor={String(c)} stopOpacity={a}/>)}
      </linearGradient>
      <pattern className="silk-weave" id={id+'twill'} patternUnits="userSpaceOnUse" width="1.36" height="1.36">
        <path d="M-1 1L1 -1M0 1.36L1.36 0M.36 2.36L2.36 .36" stroke="#f1ecff" strokeWidth=".22" opacity=".24"/>
        <path d="M.25 0V1.36M.94 0V1.36" stroke="#040413" strokeWidth=".23" opacity=".31"/>
        <path d="M.17 .51H.73M.84 1.19H1.35" stroke="#dfd9ff" strokeWidth=".18" opacity=".31"/>
      </pattern>
      <linearGradient id={id+'wire'} x1="0" y1="0" x2=".78" y2=".94">
        {['#69667e','#ebe8df','#9694a8','#fff4c9','#a89b82','#f9f5e7','#a69d80'].map((c,i)=>
          <stop key={i} offset={i/6} stopColor={c}/>)}
      </linearGradient>
      <linearGradient id={id+'shine'} x1="0" y1="0" x2=".14" y2="1">
        <stop stopColor="white" stopOpacity="0"/><stop offset=".5" stopColor="#acaeff" stopOpacity=".5"/>
        <stop offset="1" stopColor="white" stopOpacity="0"/>
      </linearGradient>
    </defs>
    <use href={body} fill={paint('warp')} stroke="#090c20" strokeWidth=".72"/>
    <g clipPath={paint('cut')}>
      <use href={body} fill={paint('wave')} />
      <path d="M17 0Q28 35 23 56M36 0Q32 23 34 56" stroke="#090c23" opacity=".28" strokeWidth="1.35" fill="none"/>
      <use href={body} fill={paint('twill')}/>
      <rect className="silk-shine" x="16" y="2" width="25" height="27" fill={paint('shine')}/>
      {[0,19].map(x=><g key={x} transform={'translate('+x+' 0)'} fill="none">
        <use href={hem} stroke="#0c1026" strokeWidth="1.85"/>
        <use href={hem} stroke="#9998b3" strokeWidth=".66"/>
        <use href={hem} transform={'translate('+(x?-1.57:1.57)+' 0)'} stroke="#141529" strokeWidth="1.16"/>
        <use href={hem} transform={'translate('+(x?-1.57:1.57)+' 0)'} stroke={paint('wire')} strokeWidth=".64" strokeDasharray="1.15 .42"/>
      </g>)}
      <g className="silk-design" fill={paint('wire')} stroke="#120e1c" strokeWidth=".26">
        <path d="M28.5 19.2A5.4 5.4 0 1 0 33 26A4.95 4.95 0 0 1 28.5 19.2Z"/>
        <path d={star} transform="translate(30.7 22) scale(.65)"/>
        <path d={star} transform="translate(27.3 37) scale(.61)"/>
        <circle cx="28" cy="13.7" r=".67"/><circle cx="27.4" cy="44" r=".67"/>
      </g>
    </g>
  </svg>
}

export function SilkBookmark() {
  return <button type="button" className="ml-ribbon-seal" aria-label="织带书签" data-phase="idle">
    <span className="ml-ribbon-pull">
      <span className="ml-ribbon-art" aria-hidden="true">
        <Silk/>
        <span className="ribbon-clasp"><Silver draw={engravedClasp} antique w={28} h={21} scale={9}/></span>
        <SilverPaw/>
      </span>
    </span>
  </button>
}
