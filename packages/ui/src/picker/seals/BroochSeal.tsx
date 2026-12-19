import {useId} from 'react'
import type {SealProps} from './types'
import Silver, {bead, enamel, grey, line, type Brush, useSilverLight} from './Silver'
import './brooch-seal.css'

function pin(ctx:Brush) {
  ctx.translate(12,62)
  const shaft=new Path2D('M0 -58C-2 -51 -8 -50 -8 -44Q-8 -39 -4 -35Q-1 -32 -4.7 -19L-3.6 29Q-5 36 -4 41L0 58L4 41Q5 36 3.6 29L4.7 -19Q1 -32 4 -35Q8 -39 8 -44C8 -50 2 -51 0 -58Z')
  line(ctx,shaft,2.1,51)
  line(ctx,shaft,1.3,141)
  const g=ctx.createLinearGradient(-5,0,5,0)
  ;[57,112,149,175,189,200,189,175,149,112,57].forEach((v,i)=>g.addColorStop(i/10,grey(v)))
  ctx.fillStyle=g
  ctx.fill(shaft)
  const leaf=new Path2D('M0 -56Q-2 -51 -6.4 -46Q-9 -42 0 -35Q9 -42 6.4 -46Q2 -51 0 -56Z')
  line(ctx,leaf,2.5,129)
  line(ctx,leaf,1.65,203)
  enamel(ctx,leaf,52)
  line(ctx,leaf,1.2,149)
  bead(ctx,0,-44,3.4,5.3)
  const groove=new Path2D('M0 -30L1.9 -20L0 -13L-1.9 -20ZM0 11L1.55 30L0 39L-1.55 30Z')
  line(ctx,groove,1.3,213)
  enamel(ctx,groove,67)
  ctx.save()
  ctx.clip(shaft)
  line(ctx,new Path2D('M0 41L0 59'),2.4,143)
  line(ctx,new Path2D('M0 41L0 59'),.9,221)
  ctx.restore()
  for(const [y,w] of [[-35,5.8],[-31,4.5],[31,4.6],[39,4.4]]) {
    const cuff=new Path2D('M-'+w+' '+y+'q'+w+' 2 '+w*2+' 0')
    line(ctx,cuff,3.9,43);line(ctx,cuff,2.8,146);line(ctx,cuff,1.35,202)
  }
}

function collet(ctx:Brush) {
  ctx.translate(24,24)
  const outline=new Path2D('M0 -20L6 -15L14 -14L15 -6L19 0L15 6L14 14L6 15L0 20L-6 15L-14 14L-15 6L-19 0L-15 -6L-14 -14L-6 -15Z')
  line(ctx,outline,2.5,48)
  line(ctx,outline,1.3,161)
  enamel(ctx,outline,94)
  const bezel=new Path2D('M0 -15.2L10.6 -11.4L14.3 0L10.6 11.4L0 15.2L-10.6 11.4L-14.3 0L-10.6 -11.4Z')
  for(const [w,c] of [[5.8,74],[4.6,149],[3.5,197],[2.3,203],[1.15,167]])line(ctx,bezel,w,c)
  enamel(ctx,bezel,41)
  for(let i=0;i<8;i++) {
    bead(ctx,0,-17.25,1.72,2.23)
    ctx.rotate(Math.PI/4)
  }
}

function prongs(ctx:Brush) {
  ctx.translate(24,24)
  ctx.rotate(Math.PI/4)
  for(let i=0;i<4;i++) {
    const tab=new Path2D('M-1.2-17H1.2L1.15-12Q0-10.5-1.15-12Z')
    line(ctx,tab,1.4,40)
    line(ctx,tab,.84,149)
    enamel(ctx,tab,189)
    bead(ctx,0,-13.9,1.17,2.52)
    ctx.rotate(Math.PI/2)
  }
}

// The table, pavilion reflections and polished facets have independent colours.
// Only the reflected light travels across the stone, never the cut lines.
const vertices=Array.from({length:8},(_,i)=>{
  const a=i*Math.PI/4
  return [13*Math.sin(a),-14.2*Math.cos(a)]
})
const point=(i:number,r=1)=>vertices[i%8].map(x=>x*r).join(',')
const facet=['#ee8420','#72220d','#e87a0a','#ffbf42','#ffec94','#ce4c05','#641708','#feb963']
const edge=['#7c2306','#ffbc3d','#571404','#ffcf52','#a53003','#ffc345','#b7410b','#fff8c0']
function Amber() {
  const id=useId()
  const paint=(name:string)=>'url(#'+id+name+')'
  return <svg viewBox="-24 -24 48 48" className="cut-amber" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id={id+'honey'} cx=".59" cy=".81" r=".91">
        <stop stopColor="#fff4a3"/><stop offset=".23" stopColor="#ffb827"/>
        <stop offset=".48" stopColor="#eb6804"/><stop offset=".77" stopColor="#872307"/>
        <stop offset="1" stopColor="#44130c"/>
      </radialGradient>
      <linearGradient id={id+'table'} x1=".28" y1="0" x2=".56" y2="1">
        <stop stopColor="#561207" stopOpacity=".95"/><stop offset=".46" stopColor="#bd3c02" stopOpacity=".48"/>
        <stop offset=".8" stopColor="#ffb624" stopOpacity=".25"/><stop offset="1" stopColor="#fff291" stopOpacity=".55"/>
      </linearGradient>
      <linearGradient id={id+'sky'} x1=".16" y1=".06" x2=".73" y2=".78">
        <stop stopColor="#fff"/><stop offset=".39" stopColor="#fff8cf" stopOpacity=".95"/>
        <stop offset=".42" stopColor="#fff8d1" stopOpacity=".24"/><stop offset="1" stopColor="#fff" stopOpacity="0"/>
      </linearGradient>
      <radialGradient id={id+'flare'}>
        <stop stopColor="#fffcd2"/><stop offset=".46" stopColor="#ffcb35" stopOpacity=".62"/><stop offset="1" stopColor="#ff6800" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id={id+'girdle'} cx=".5" cy=".54" r=".5">
        <stop offset=".52" stopColor="#f3ac14" stopOpacity="0"/>
        <stop offset=".77" stopColor="#7a1801" stopOpacity=".17"/>
        <stop offset=".94" stopColor="#330802" stopOpacity=".67"/>
        <stop offset="1" stopColor="#4c1805" stopOpacity=".9"/>
      </radialGradient>
      <radialGradient id={id+'spark'}>
        <stop stopColor="#fffffd"/><stop offset=".18" stopColor="#fffadc" stopOpacity=".92"/>
        <stop offset=".4" stopColor="#ffe085" stopOpacity=".69"/><stop offset="1" stopColor="#ff8a10" stopOpacity="0"/>
      </radialGradient>
      <clipPath id={id+'cut'}><polygon points={vertices.join(' ')}/></clipPath>
    </defs>
    <polygon points={vertices.join(' ')} fill={paint('honey')} stroke="#fab54e" strokeWidth=".8"/>
    <g clipPath={paint('cut')}>
      <g className="amber-fire">
        {vertices.map((_,i)=><polygon key={i} points={point(i,1.22)+' '+point(i+1,1.25)+' -1,1'} fill={edge[(i+2)%8]} opacity=".63"/>)}
        <ellipse cx="2" cy="5.5" rx="10" ry="9" fill={paint('flare')}/>
      </g>
      <polygon points={vertices.map((_,i)=>point(i,.61)).join(' ')} fill={paint('table')}/>
      {vertices.map((_,i)=><g key={i}>
        <polygon points={[point(i),point(i+1),point(i,.61)].join(' ')} fill={facet[i]} opacity=".89"/>
        <polygon points={[point(i+1),point(i,.61),point(i+1,.61)].join(' ')} fill={edge[i]} opacity=".82"/>
      </g>)}
      <polygon points={vertices.join(' ')} fill={paint('girdle')}/>
      <polygon points={vertices.map((_,i)=>point(i,.61)).join(' ')} fill={paint('table')} opacity=".56" stroke="#ffdf94" strokeWidth=".22"/>
      <g className="amber-fire">
        <path d="M-7 5L-1 10L8 4L1 11L-1 10Z" fill="#ffe170"/>
        <ellipse cx="1.8" cy="6.3" rx="7.6" ry="5.9" fill={paint('spark')} opacity=".82"/>
        <circle cx="4.3" cy="6.7" r=".72" fill="#fffbd5"/>
      </g>
      <path d="M-11 -4L-9 -9L0 -14L-7 -9ZM-8 10L-1 11L6 9L0 12ZM10 0L7 4L9 4Z" fill="#fff7c2" opacity=".72"/>
      <path className="amber-window" d="M-12 -4L-5 -12L3 -10L-6 1L-11 2ZM3 -10L7 -9L-4 3L-6 2Z" fill={paint('sky')}/>
      <g className="amber-flare">
        <circle cx="-5.3" cy="-7" r="5.4" fill={paint('spark')} opacity=".54"/>
        <path d="M-10 -4L-5 -10L-1 -8L-6 -4Z" fill="#fffdf2"/>
        <path d="M-5 -12L-4.65 -7.4L-.1 -7L-4.65 -6.6L-5 -2L-5.35 -6.6L-10 -7L-5.35 -7.4Z" fill="white"/>
      </g>
    </g>
  </svg>
}

export default function BroochSeal({phase,onClose,miniature,label}:SealProps) {
  const ref=useSilverLight(!miniature&&phase==='idle')
  const scale=miniature?2:6
  const jewel=<span className="brooch-jewel chased" aria-hidden="true">
    {[45,-45].map(a=><span key={a} className={'brooch-pin'+(a<0?' brooch-opposite':'')}>
      <Silver draw={pin} w={24} h={124} angle={a} scale={scale}/>
    </span>)}
    <span className="brooch-stone">
      <Silver draw={collet} w={48} h={48} scale={scale}/>
      <Amber/>
      <Silver draw={prongs} w={48} h={48} scale={scale}/>
    </span>
    <span className="brooch-flash"/>
  </span>
  if(miniature)return <span className="brooch-seal" aria-hidden="true">{jewel}</span>
  return <button ref={ref} type="button" className="brooch-seal" aria-label={label ?? '复古银饰，关闭魔法书'}
    onClick={onClose} disabled={phase!=='idle'} data-phase={phase}>{jewel}</button>
}
