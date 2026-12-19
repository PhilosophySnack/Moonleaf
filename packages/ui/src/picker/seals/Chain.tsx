import {useLayoutEffect, useRef} from 'react'
import {linkHeight, linkWidth, makeSetting} from './CrystalLink'
import {bailLength, linkCount, pitch, pivot, rest, swingChain} from './ribbon-motion'
import Silver, {bead, enamel, line, stamp, type Brush} from './Silver'

function oval(x:number,y:number,rx:number,ry:number) {
  const p=new Path2D()
  p.ellipse(x,y,rx,ry,0,0,2*Math.PI)
  return p
}

function silverEye(ctx:Brush) {
  const base=oval(9,6.8,7.1,3.99)
  enamel(ctx,base,38)
  line(ctx,base,1.22,73)
  const flange=oval(9,5.93,6.85,3.87)
  enamel(ctx,flange,155)
  for(const [width,light] of [[1.56,79],[1.15,182],[.64,219]])line(ctx,flange,width,light)
  bead(ctx,9,6.1,6.34,3.47)
  const opening=oval(9,6.8,2.67,1.74)
  for(const [width,light] of [[2.25,112],[1.92,167],[1.3,217],[.68,180]])line(ctx,opening,width,light)
  enamel(ctx,opening,19)
}

export function Eyelet() {
  return <span aria-hidden="true" className="chain-eye"><Silver draw={silverEye} antique w={18} h={12} scale={10}/></span>
}

function jumpRing(scale:number) {
  const sprite=document.createElement('canvas')
  sprite.width=6*scale
  sprite.height=8*scale
  const polish=stamp(sprite,(ctx:Brush)=>{
    const ring=oval(3,4,1.35,2.33)
    for(const [w,c] of [[2.16,42],[1.88,126],[1.4,182],[.86,211],[.48,231]])line(ctx,ring,w,c)
  },scale,0,true)
  return {sprite,polish}
}

export function Chain({miniature=false}:{miniature?:boolean}) {
  const canvas=useRef<HTMLCanvasElement>(null)
  const scale=miniature?4:10
  useLayoutEffect(()=>{
    const surface=canvas.current!
    const ctx=surface.getContext('2d')!
    const paw=surface.parentElement!.querySelector<HTMLElement>('.silver-paw')!
    const links=Array.from({length:linkCount},(_,i)=>makeSetting(i,scale))
    const join=jumpRing(scale)
    let angles=rest,lightX=0,lightY=0
    ctx.setTransform(scale,0,0,scale,0,0)
    function paint() {
      ctx.clearRect(0,0,56,90)
      let x=pivot.x,y=pivot.y
      const poses=links.map((link,i)=>{
        const angle=angles[i]
        const dx=Math.sin(angle)*pitch,dy=Math.cos(angle)*pitch
        link.illuminate(lightX*.65+.31*Math.sin(i*2.9)+angle,lightY*.59+.35*Math.cos(i*2.4)+angle)
        const pose={x:x+dx*.5,y:y+dy*.5,angle,sprite:link.sprite}
        x+=dx
        y+=dy
        return pose
      })
      function drawLink(p:typeof poses[number],front=0) {
        ctx.save()
        ctx.translate(p.x,p.y)
        ctx.rotate(-p.angle)
        if(front) {
          // Show one shoulder above the next ring, the other below it.
          ctx.beginPath()
          ctx.rect(front>0?0:-7,pitch*.5-3.1,7,6.7)
          ctx.clip()
        }
        ctx.drawImage(p.sprite,-linkWidth/2,-linkHeight/2,linkWidth,linkHeight)
        ctx.restore()
      }
      poses.forEach(p=>drawLink(p))
      for(let i=0;i<poses.length-1;i++)drawLink(poses[i],i%2?-1:1)

      const a=angles[linkCount]
      const dx=bailLength*Math.sin(a),dy=bailLength*Math.cos(a)
      join.polish(lightX,lightY)
      ctx.save()
      ctx.translate(x+dx*.56,y+dy*.56)
      ctx.rotate(-a)
      ctx.drawImage(join.sprite,-3,-4,6,8)
      ctx.restore()
      paw.style.transform='translate('+(x+dx-28)+'px,'+(y+dy-64)+'px) rotate('+(-a)+'rad)'
    }
    paint()
    const root=surface.closest('button')
    if(!root||miniature)return
    const stop=swingChain(root,next=>{
      angles=next
      paint()
    })
    function reflect(e:Event) {
      const light=(e as CustomEvent<[number,number]>).detail
      lightX=light[0]
      lightY=light[1]
      if(angles===rest)paint()
    }
    root.addEventListener('silverlight',reflect)
    return ()=>{
      stop()
      root.removeEventListener('silverlight',reflect)
    }
  },[scale,miniature])
  return <canvas className="silver-chain" ref={canvas} width={56*scale} height={90*scale}/>
}
