export type Brush = Omit<OffscreenCanvasRenderingContext2D, 'canvas'>
export type Stamp = (ctx:Brush)=>void

export const grey = (n:number) => 'rgb('+n+','+n+','+n+')'
export function line(ctx:Brush, shape:Path2D, width:number, light:number) {
  ctx.lineWidth=width
  ctx.strokeStyle=grey(light)
  ctx.stroke(shape)
}
export function enamel(ctx:Brush, shape:Path2D, light:number) {
  ctx.fillStyle=grey(light)
  ctx.fill(shape)
}
export function bead(ctx:Brush, x:number, y:number, rx:number, ry:number, angle=0) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle*Math.PI/180)
  ctx.scale(rx,ry)
  const g=ctx.createRadialGradient(0,0,0,0,0,1)
  for(const [r,n] of [[0,236],[.25,230],[.5,212],[.75,175],[.91,132],[1,72]])
    g.addColorStop(r,grey(n))
  ctx.fillStyle=g
  ctx.beginPath()
  ctx.arc(0,0,1,0,2*Math.PI)
  ctx.fill()
  ctx.restore()
}

export const clamp=(v:number)=>Math.max(0,Math.min(1,v))
const soft=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)}
const band=(x:number,a:number,b:number,blur:number)=>soft((x-a)/blur)*soft((b-x)/blur)

// A shared reflection chart for the silverwork. Wide windows, a dark flag and a
// warm bounce below the horizon give the stamped edges different reflections.
function makeChart() {
  const chart=new Uint8ClampedArray(512*512*3)
  for(let i=0;i<512*512;i++){
    const x=(i%512-256)/170,y=((i>>9)-256)/170
    const v=y+.23*x+.11*Math.sin(4*x+.6)
    const u=x-.27*y
    let light=157-38*v
      +82*band(v,-.73,-.09,.26)
      -107*band(v,.045,.47,.135)
      +94*band(v,.41,.96,.26)
      -61*band(v,.79,1.21,.1)
    light+=66*band(u,-.6,-.31,.14)-77*band(u,.37,.64,.16)
    light+=68*band(v,-.28,-.10,.07)+103*band(u,.64,.78,.08)
    light+=52*band(v,.25,.34,.045)
    const edge=soft((Math.hypot(x,y)-.78)/.25)
    light=light*(1-edge)+edge*(170+56*Math.sin(9*x-5*y))
    const tint=10*Math.sin(5*v+.2)-1
    chart[i*3]=light+tint
    chart[i*3+1]=light+.8
    chart[i*3+2]=light-tint*.84+3
  }
  return chart
}
// A broad, soft key and narrow edge reflections suit burnished silver. Leave
// the brightest whites for the worn shoulders of the relief.
function makeAntiqueChart() {
  const chart=new Uint8ClampedArray(512*512*3)
  const spot=(x:number,y:number)=>Math.exp(-x*x-y*y)
  for(let i=0;i<512*512;i++) {
    const u=(i%512-256)/170,v=((i>>9)-256)/170
    const z=Math.sqrt(Math.max(0,1-u*u-v*v))
    const a=u*.8-v*.6, b=v*.8+u*.6
    const key=Math.max(0,.66*z-.72*b)
    const warm=spot((u-.28)/.58,(v-.64)/.15)
    const high=spot((a+.07)/.39,(b+.39)/.105)
    const light=70+112*key+61*spot(a/.74,(b+.27)/.34)
      +136*high+102*warm+128*spot((a-.71)/.086,(b+.15)/.51)
      +89*spot((a+.5)/.29,(b+.19)/.062)-54*spot(a/.7,(b-.11)/.16)
      +102*spot((a-.17)/.52,(b-.45)/.063)
      +63*spot((a-.49)/.058,(b+.27)/.35)
      +44*spot((a+.73)/.14,b/.71)-34*spot((b-.31)/.18,a/.85)
      +65*soft((Math.hypot(u,v)-.85)/.16)
    chart[i*3]=light+2+8*warm
    chart[i*3+1]=light+2
    chart[i*3+2]=light+3-7*warm+8*high
  }
  return chart
}
let chart:Uint8ClampedArray|undefined
let antiqueChart:Uint8ClampedArray|undefined

// Draw the two-dimensional die once. Neighbouring ink values control which
// part of the chart is visible, so changing the light never repaints the paths.
type Surface = CanvasImageSource & {
  width:number
  height:number
  getContext(kind:'2d', options:{willReadFrequently:boolean}):Brush|null
}
export function stamp(surface:Surface, draw:Stamp, scale:number, rotation:number, antique:boolean) {
  const {width:w,height:h}=surface
  const c=surface.getContext('2d',{willReadFrequently:true})!
  c.save()
  c.clearRect(0,0,w,h)
  c.scale(scale,scale)
  c.lineJoin='round'
  c.lineCap='round'
  draw(c)
  c.restore()
  const pixels=c.getImageData(0,0,w,h)
  const out=pixels.data
  c.save()
  c.filter='blur('+Math.max(.8,scale*(antique ? .16 : .29))+'px)'
  c.globalCompositeOperation='copy'
  c.drawImage(surface,0,0)
  c.restore()
  const ink=c.getImageData(0,0,w,h).data
  const index=new Uint32Array(w*h),addresses=new Uint32Array(w*h)
  const shade=new Float32Array(w*h)
  const chartRGB=antique ? (antiqueChart??=makeAntiqueChart()) : (chart??=makeChart())
  const co=Math.cos(rotation),si=Math.sin(rotation)
  const delta=Math.max(1,Math.round(scale*(antique ? .16 : .28)))
  const slope=scale/(210*delta)
  let count=0
  for(let j=0;j<out.length;j+=4) {
    if(!out[j+3])continue
    const x=(j/4%w)/w-.5, y=Math.floor(j/4/w)/h-.5
    const dx=((ink[j-4*delta]||0)-(ink[j+4*delta]||0))*slope+x*.34
    const dy=((ink[j-w*4*delta]||0)-(ink[j+w*4*delta]||0))*slope+y*.34
    const len=1/Math.sqrt(1+dx*dx+dy*dy)
    const u=(dx*co-dy*si)*len,v=(dx*si+dy*co)*len
    const tone=out[j]
    const patina=soft((tone-14)/121)
    const grain=Math.sin(j*1.317)*7365.1
    index[count]=j
    if(antique) {
      const wear=soft((tone-24)/147)
      const p=(j/4%w)/scale,q=Math.floor(j/4/w)/scale
      const fleck=Math.sin(13*p+Math.sin(7*q))*Math.sin(9*q+3*Math.sin(4*p))
      const grit=(grain-Math.floor(grain))-.5
      const rough=(grit*.057+fleck*.014)*(1.34-1.07*wear)
      addresses[count]=Math.round(254+(u+rough)*170)+Math.round(257+(v-rough*.7)*170)*512
      shade[count]=(.18+.82*Math.pow(wear,.75))*(1+.058*grit+rough-.08*v)
    } else {
      addresses[count]=Math.round(240+u*170)+Math.round(245+v*170)*512
      shade[count]=(.22+.78*patina)*(.93+.10*(tone/255)-.075*v+(grain%1)*.024)
    }
    count++
  }
  return (x:number,y:number)=>{
    const offset=Math.round(32*x)+512*Math.round(38*y)
    for(let i=0;i<count;i++){
      const a=index[i],b=3*(addresses[i]+offset),s=shade[i]
      out[a]=chartRGB[b]*s
      out[a+1]=chartRGB[b+1]*s
      out[a+2]=chartRGB[b+2]*s
    }
    c.putImageData(pixels,0,0)
  }
}
