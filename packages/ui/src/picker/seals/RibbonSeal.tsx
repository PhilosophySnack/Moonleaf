import type {SealProps} from './types'
import Silver, {bead, enamel, line, useSilverLight, type Brush} from './Silver'
import {Chain, Eyelet} from './Chain'
import './ribbon-seal.css'

const paw = 'M28 70C23 65.5 16.8 69 16.4 75.6C10.2 74 6.1 80.5 9.6 87.2Q11 90.3 14.2 91.6C11.2 100.1 17.5 106 24.2 103.6Q28 102 31.8 103.6C38.5 106 44.8 100.1 41.8 91.6Q45 90.3 46.4 87.2C49.9 80.5 45.8 74 39.6 75.6C39.2 69 33 65.5 28 70Z'
const cushion = 'M28 83.3C31 83.3 32.4 85.8 34.5 88.4C37.2 91 39.4 93.2 38.4 96.5C37.2 100.4 33.1 100.6 30.7 99.5Q28 98.2 25.3 99.5C22.9 100.6 18.8 100.4 17.6 96.5C16.6 93.2 18.8 91 21.5 88.4C23.6 85.8 25 83.3 28 83.3Z'
export const star = 'M0-4Q.35-.42 3.35 0Q.35.42 0 4Q-.35.42-3.35 0Q-.35-.42 0-4Z'
const toes = [[14.75,83,-28],[22.55,75.8,-10],[33.45,75.8,10],[41.25,83,28]]

// Oxide in the cuts, a burnished crest on the silver wire. Leave the
// background transparent between the tendrils and around each pad.
function wire(ctx:Brush, path:Path2D, w:number) {
  line(ctx,path,w+.42,40)
  line(ctx,path,w,140)
  line(ctx,path,w*.64,199)
  line(ctx,path,w*.28,221)
}

export function milgrain(ctx:Brush, path:Path2D, pitch:number, diameter:number) {
  ctx.save()
  ctx.setLineDash([.01,pitch-.01])
  line(ctx,path,diameter+.16,66)
  line(ctx,path,diameter,172)
  line(ctx,path,diameter*.64,220)
  line(ctx,path,diameter*.3,244)
  ctx.restore()
}

function antiquePaw(ctx:Brush) {
  ctx.translate(-.35,-60)
  const bail=new Path2D()
  bail.ellipse(28.35,67.6,2.87,3.95,0,0,Math.PI*2)
  wire(ctx,bail,1.87)
  milgrain(ctx,bail,.87,.58)
  const rim=new Path2D(paw)
  ctx.save()
  ctx.translate(.84,1.3)
  line(ctx,rim,2.1,56)
  line(ctx,rim,1.4,129)
  line(ctx,rim,.64,159)
  ctx.restore()
  line(ctx,rim,2.45,52)
  line(ctx,rim,2.17,171)
  line(ctx,rim,1.91,216)
  line(ctx,rim,1.35,87)
  line(ctx,rim,1.21,39)
  milgrain(ctx,rim,1.35,.93)
  // Paired scrolls bridge the open spaces. The small central trefoil
  // carries the hanging loop, and the two lower coils hold the bezel.
  for(const flip of [1,-1]) {
    ctx.save()
    if(flip<0){ctx.translate(56,0);ctx.scale(-1,1)}
    for(const d of [
      'M27.9 70Q26.2 74.7 28 76Q29.3 79.7 25.3 81.8Q22.3 83.6 20.7 80.3',
      'M17 76Q16.1 80.9 19.8 82.8C22.6 84.3 22.6 87.1 19.6 87.8',
      'M14 91.4C18.7 91.2 17 87.8 19 87Q20.7 86.2 21.3 89.3',
      'M15 90.7Q15.8 87.3 13.4 87.8Q11.98 88.4 12.95 89.3',
      'M14.2 95Q16.8 90.8 18.8 94.4',
      'M14.3 95.7Q16.4 91.6 17.8 95.6C18 97.4 15 96 15.8 98.8C16.5 101.3 20.4 100.7 20 98.6',
      'M20.3 99.3C22.6 102.6 17.1 104 16 101.6',
      'M20 104C24 103.5 21.6 100.3 24.6 100.2Q27.7 100.5 25.9 101.9Q24.5 102.8 24 101.5',
      'M28 103.2Q26.4 100.5 28 98.4',
    ]) wire(ctx,new Path2D(d),.85)
    for(const [x,y,r] of [[20.6,84.6,.94],[15.8,91.7,.88],[12.95,89.3,.61],[16.35,98.3,.78],[23.87,101.4,.6],[25,81.7,.85]]) {
      bead(ctx,x,y,r,r)
    }
    ctx.restore()
  }
  for(const [x,y,rx,ry] of [[28,72.7,1.33,2],[28,76.8,.82,.87],[28,81,1.6,2.48],[28,102,1.12,.95]]) {
    bead(ctx,x,y,rx,ry)
  }
  for(const [x,y,angle] of toes) {
    const socket=new Path2D()
    socket.ellipse(x,y+.4,4.02,5.26,angle*Math.PI/180,0,Math.PI*2)
    enamel(ctx,socket,36)
    wire(ctx,socket,.72)
    bead(ctx,x-.13,y-.09,3.63,4.87,angle)
  }

  const pad=new Path2D(cushion)
  ctx.save()
  ctx.translate(.52,.96)
  line(ctx,pad,1.26,118)
  enamel(ctx,pad,38)
  ctx.restore()
  enamel(ctx,pad,238)
  wire(ctx,pad,.84)
  ctx.save()
  ctx.clip(pad)
  for(let i=35;i>0;i--) {
    const t=i/35
    line(ctx,pad,13.5*t,Math.round(65+178*Math.sqrt(1-(1-t)**2)))
  }
  // Engraved rays around the four-point star.
  ctx.translate(28,92)
  for(let i=0;i<4;i++) {
    ctx.rotate(Math.PI/2)
    const leaf=new Path2D('M1.84 1.84Q3.9 2.31 4.2 4.2Q2.31 3.9 1.84 1.84Z')
    line(ctx,leaf,.43,226)
    enamel(ctx,leaf,57)
    line(ctx,new Path2D('M2 2L3.3 3.3'),.25,210)
    bead(ctx,4.79,4.79,.37,.37)
  }
  ctx.scale(1.59,1.54)
  const mark=new Path2D(star)
  line(ctx,mark,.79,249)
  line(ctx,mark,.47,103)
  enamel(ctx,mark,24)
  ctx.restore()
  const bezel=new Path2D()
  bezel.arc(28,92,2.17,0,Math.PI*2)
  wire(ctx,bezel,.58)
}

export function SilverPaw({miniature=false}:{miniature?:boolean}) {
  return <span className="silver-paw">
    <Silver draw={antiquePaw} antique w={56} h={50} scale={miniature?5:12}/>
    <span className="paw-jewel"/>
  </span>
}

export default function RibbonSeal({phase,onClose,miniature,label}:SealProps){
  const ref=useSilverLight(!miniature&&phase==='idle')
  const art=<span className="ml-ribbon-art" aria-hidden="true">
    <SilverPaw miniature={miniature}/>
    <Chain miniature={miniature}/>
  </span>
  if(miniature)return <span className="ml-ribbon-mini" aria-hidden="true">{art}</span>
  return <button ref={ref} type="button" className="ml-ribbon-seal set-chain" aria-label={label ?? '银链书签，关闭魔法书'}
    onClick={onClose} disabled={phase!=='idle'} data-phase={phase}>
    <Eyelet/>
    <span className="ml-ribbon-pull">{art}</span>
  </button>
}
