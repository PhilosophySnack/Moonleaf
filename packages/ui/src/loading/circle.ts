import type {PaintLoader} from './types'

import type {Brush} from '../silver'
const tau = Math.PI*2
const {sin,cos,pow} = Math
const smooth = (t:number) => {
  const n = Math.max(0,Math.min(1,t))
  return n*n*(3-2*n)
}
const fraction = (n:number) => n-Math.floor(n)
const star = new Path2D('M0 -1Q.1 -.12 .79 0Q.1 .12 0 1Q-.1 .12 -.79 0Q-.1 -.12 0 -1Z')

function sprite(radius:number, draw:(c:Brush)=>void) {
  const el=new OffscreenCanvas(radius*6,radius*6)
  const c=el.getContext('2d')!
  c.setTransform(3,0,0,3,radius*3,radius*3)
  c.lineJoin='round'
  c.lineCap='round'
  draw(c)
  return el
}
function stamp(c:Brush,el:OffscreenCanvas) {
  const r=el.width/6
  c.drawImage(el,-r,-r,2*r,2*r)
}
function line(c:Brush,p:Path2D,color:string|CanvasGradient,size:number) {
  c.lineWidth=size
  c.strokeStyle=color
  c.stroke(p)
}
function disc(c:Brush,x:number,y:number,r:number,color:string|CanvasGradient) {
  c.fillStyle=color
  c.beginPath()
  c.arc(x,y,r,0,tau)
  c.fill()
}
function ring(r:number) {
  const p=new Path2D()
  p.arc(0,0,r,0,tau)
  return p
}
function tint(c:Brush,r:number,stops:string[]) {
  const g=c.createLinearGradient(-r*.64,-r*.72,r*.64,r*.72)
  stops.forEach((color,i)=>g.addColorStop(i/(stops.length-1),color))
  return g
}
function light(c:Brush,x:number,y:number,r:number,color:string) {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color)
  g.addColorStop(1,color.slice(0,7)+'00')
  disc(c,x,y,r,g)
}
function flare(c:Brush,x:number,y:number,r:number,gold:string) {
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  c.fillStyle=gold
  c.fill(star)
  c.scale(.52,.52)
  c.fillStyle='#fffcf0'
  c.fill(star)
  c.restore()
}

// Parts of the astrolabe are engraved in their own local plane. The thin
// second stroke catches the light along one side of the oxidised silver.
function engrave(c:Brush,p:Path2D,width:number,base:string,shine:string|CanvasGradient) {
  line(c,p,base,width+1.1)
  line(c,p,shine,width)
}
function dial(outer:boolean,bright:boolean,gold:string) {
  const base=bright?'#473f50cc':'#211c2fbc'
  const silver=tintColours(bright)
  return sprite(116,c=>{
    const sheen=tint(c,107,silver)
    if(outer) {
      for(const r of [108,105,89,85]) engrave(c,ring(r),r===108?2.1:1.2,base,sheen)
      c.setLineDash([.6,2.62])
      line(c,ring(87),gold,1.45)
      c.setLineDash([])
      for(let i=0;i<96;i++) {
        c.save()
        c.rotate(i*tau/96)
        const tick=new Path2D('M0 -104v'+(i%3===0?'4':'2'))
        line(c,tick,i%3===0?gold:bright?'#463f56':'#efebf3',1.05)
        c.restore()
      }
      const moon=new Path2D('M-1 -101A5 5 0 1 0 4 -94Q-3 -93 -1 -101Z')
      for(let i=0;i<24;i++){
        c.save()
        c.rotate(i*tau/24)
        if(i%3===0) {
          const diamond = new Path2D('M0 -114L6 -106L0 -91L-6 -106Z')
          c.fillStyle=base
          c.fill(diamond)
          engrave(c,diamond,1.3,base,gold)
          c.translate(0,-105)
          c.scale(3.8,7)
          c.fillStyle='#fff6de'
          c.fill(star)
        } else {
          if(i%3===2)c.scale(-1,1)
          line(c,moon,base,2)
          c.fillStyle=bright?'#fffaf0':gold
          c.fill(moon)
          disc(c,12,-95,1.4,bright?'#60596b':'#fdf5d9')
        }
        c.restore()
      }
      return
    }
    // A single openwork star echoes the glint on the crescent pendant.
    const glint=new Path2D('M0 -71C4 -16 16 -4 71 0C16 4 4 16 0 71C-4 16 -16 4 -71 0C-16 -4 -4 -16 0 -71Z')
    engrave(c,glint,1.65,base,sheen)
    for(let i=0;i<4;i++){
      disc(c,38,38,2.6,base)
      disc(c,38,38,1.9,gold)
      c.rotate(tau/4)
    }
  })
}
function tintColours(bright:boolean) {
  return bright
    ? ['#65555c','#fff6de','#484151','#f4eff0','#b39d87','#fff9ed','#534857']
    : ['#fffffd','#958691','#fff4d6','#a69da9','#f7f5ff','#938595','#fff8eb']
}

// The floating sign echoes the cat, curled tail and crescent on Moonleaf's cover.
function sigil(bright:boolean,gold:string) {
  return sprite(56,c=>{
    c.scale(.41,.41)
    c.translate(-128,-128)
    const cat=new Path2D('M116 208C78 192 87 157 109 134Q119 126 110 119Q98 109 105 96L104 79Q105 76 121 90Q128 86 135 90L150 78Q153 79 151 98Q163 113 145 125Q145 130 154 140C181 171 175 198 151 208Z')
    const moon=new Path2D('M157 41C74 17 10 105 46 173C75 236 174 242 205 181C230 127 183 120 176 150Q177 155 184 152C211 137 201 202 142 204C45 211 30 40 157 41Z')
    const silver=c.createLinearGradient(54,54,167,218)
    ;['#726785','#fffdf5','#ded2b7','#8d8195','#f1e6df','#fff','#968684','#fff9da','#a8a4bb','#fff'].forEach((v,i)=>silver.addColorStop(i/9,v))
    const shade=c.createLinearGradient(107,82,155,211)
    shade.addColorStop(0,'#312c47ed')
    shade.addColorStop(.45,'#51475cf5')
    shade.addColorStop(1,'#261e33e6')
    line(c,cat,'#201628aa',8)
    c.fillStyle=shade
    c.fill(cat)
    line(c,cat,silver,3.5)
    line(c,new Path2D('M107 90L108 84L117 93M140 93L148 84L147 92'),gold,2)
    line(c,new Path2D('M110 125Q127 135 145 125'),'#ceae78',2.25)
    line(c,new Path2D('M110 128Q127 141 145 128'),'#fbf2d2',1.15)
    flare(c,128,139,8.4,gold)
    line(c,moon,'#2a1f37ce',6.1)
    c.fillStyle=silver
    c.fill(moon)
    line(c,moon,'#fff8e5',1.65)
    for(let i=0;i<45;i++){
      const a=1.85+2.43*i/44
      const x=127+84*cos(a),y=128+84*sin(a)
      disc(c,x,y,1.49,'#655061')
      disc(c,x,y-.95,1.16,'#fffaec')
    }
    const charm=new Path2D('M60 105Q63 122 72 127Q64 132 62 148Q60 134 51 128Q60 119 60 105Z')
    line(c,charm,'#524154',2.8)
    c.fillStyle=gold
    c.fill(charm)
    line(c,charm,'#fff2cf',1)
    const inlay=new Path2D('M60 118L65 128L62 139L57 128Z')
    line(c,inlay,'#664057',1.3)
    c.fillStyle=bright?'#9d6841':'#ffe5b4'
    c.fill(inlay)
  })
}

function makeParts(bright:boolean,amber:boolean) {
  const gold=amber?'#ffbb62':'#f5dfac'
  return {gold, outer:dial(true,bright,gold), inner:dial(false,bright,gold), crest:sigil(bright,gold)}
}
const cache=new Map<number,ReturnType<typeof makeParts>>()

export const paintCircle: PaintLoader = (ctx, {time:t,exit,cat,light:bright}) => {
  if(exit>=1)return
  const key=Number(bright)*2+Number(cat==='huangyue')
  if(!cache.has(key))cache.set(key,makeParts(bright,cat==='huangyue'))
  const {gold,outer,inner,crest}=cache.get(key)!
  const luminance=bright?'#94673e':gold
  const from=smooth(t/.46)
  const alpha=from*(1-smooth((exit-.47)/.53))
  const lit=smooth((t-.09)/.46)*(1-smooth(exit/.31))
  const turn=t+.137*sin(t*1.85)+exit*.65
  const a=.27*turn
  const pulse=.5+.5*sin(t*2.44)
  const size=.62+.38*from+.09*exit
  const sealY=94+3.1*sin(t*2.9)+15*(1-lit)
  const base=ctx.globalAlpha

  ctx.save()
  ctx.globalAlpha=base*alpha
  ctx.translate(160,181)
  ctx.imageSmoothingQuality='medium'
  ctx.scale(size,size*.35)
  light(ctx,0,0,115,bright?'#61556f5c':gold+'3f')
  ctx.rotate(a)
  stamp(ctx,outer)
  ctx.rotate(-a-.39*turn)
  stamp(ctx,inner)
  ctx.restore()

  ctx.globalAlpha=base*alpha
  for(let i=0;i<8;i++){
    const angle=a+i*tau/8
    const x=160+105*size*cos(angle),y=181+36.75*size*sin(angle)
    const glint=pow(.5+.5*cos(angle*3-4*t),8)
    light(ctx,x,y,4+glint*7,gold+'b0')
    flare(ctx,x,y,2+glint*5.6,gold)
  }
  ctx.save()
  ctx.translate(160,181)
  ctx.scale(1,.26)
  light(ctx,0,0,52+11*pulse+22*exit,gold+'a0')
  light(ctx,0,0,28+12*pulse,'#fff9ddd0')
  ctx.restore()
  flare(ctx,160,181,5+3*pulse,gold)

  // Each mote rises from a point on the orbit. Independent phases keep the
  // field continuous under seeks and when playing the animation at half speed.
  for(let i=0;i<54;i++){
    const f=fraction(i*.618+t*(.32+.2*fraction(i*.487)))
    const az=i*1.934+.4*t
    const lift=pow(f,.9)
    const spread=24+62*fraction(i*.819)
    const x=160+cos(az)*spread*(1-.28*lift)+sin(az+f*5)*6
    const y=181+sin(az)*spread*.34*(1-f)-lift*(59+89*fraction(i*.253))
    const shimmer=.5+.5*sin(i+5*t)
    ctx.globalAlpha=base*alpha*sin(f*Math.PI)*(.55+.45*shimmer)*(1-exit)
    if(i%8===0)flare(ctx,x,y,2.4+shimmer*2.6,luminance)
    else disc(ctx,x,y,.48+.68*shimmer,bright?'#8e633b':i%3?gold:'#fffceb')
  }
  if(lit>0){
    ctx.save()
    ctx.imageSmoothingQuality='medium'
    ctx.globalAlpha=base*lit
    ctx.translate(160,sealY)
    const s=.8+.2*lit
    ctx.scale(s,s)
    light(ctx,0,0,64,bright?'#96755335':gold+'21')
    stamp(ctx,crest)
    // A travelling reflection follows the left rim rather than spinning
    // the pendant itself. Only the cusp catches a full flash.
    const shine=fraction(t*.47)
    const arc=1.85+2.39*shine
    const x=-.41+34.1*cos(arc),y=34.1*sin(arc)
    const glint=pow(sin(Math.PI*shine),3)
    if(glint>.01) {
      light(ctx,x,y,glint*10,'#fffbefaa')
      flare(ctx,x,y,glint*5.6,'#fffefa')
    }
    const twinkle=.5+.5*cos(t*3.9)
    light(ctx,15,-27,12+twinkle*6,gold+'83')
    flare(ctx,15,-27,6.3+twinkle*2.9,gold)
    for(let i=0;i<4;i++){
      const phase=i*tau/4-t*.27
      const x=47*cos(phase),y=46*sin(phase)
      flare(ctx,x,y,1.6+3.9*pow(.5+.5*cos(i*1.27-t*3.3),3),luminance)
    }
    ctx.restore()
  }
}
