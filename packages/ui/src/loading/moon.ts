import {bead, grey, line, stamp, type Brush} from '../silver'
import type {PaintLoader} from './types'

const tau = Math.PI*2, radius = 44, scale = 4, tile = 96
const sparkle = new Path2D('M0 -1 C.11 -.24 .2 -.13 .84 0 C.2 .13 .11 .24 0 1 C-.11 .24 -.2 .13 -.84 0 C-.2 -.13 -.11 -.24 0 -1Z')
const dot = (n:number) => (Math.sin(n*12.9898)*43758.5453 % 1 + 1) % 1
function ease(x:number) {
  x = Math.min(1,Math.max(0,x))
  return x*x*(3-2*x)
}

// Chase the relief just once. Neutral tones represent heights in the die.
function relief(c:Brush) {
  c.translate(tile/2,tile/2)
  const disk = new Path2D()
  disk.arc(0,0,radius,0,tau)
  const convex = c.createRadialGradient(0,-1,0,0,0,radius)
  for (const [r,b] of [[0,218],[.35,212],[.6,200],[.8,178],[.9,157],[.96,128],[1,92]])
    convex.addColorStop(r,grey(b))
  c.fillStyle = convex
  c.fill(disk)
  c.clip(disk)

  // Small hammer marks and shallow lunar pits. Leave the metal uninterrupted
  // along the limbs where the crescent is thinnest.
  for (let i=0;i<128;i++) {
    const a = dot(i+50)*tau, r = Math.sqrt(dot(i+92))*32
    const x = Math.cos(a)*r, y = Math.sin(a)*r
    const size=.18+dot(i+19)**9*2.15
    const pit=c.createRadialGradient(x,y,0,x,y,size)
    pit.addColorStop(0,'#1118')
    pit.addColorStop(.6,'#1115')
    pit.addColorStop(.81,'#fffb')
    pit.addColorStop(1,'#fff0')
    c.fillStyle=pit
    c.fillRect(x-size,y-size,2*size,2*size)
  }
  // A bright arris around the edge, then a pair of engraved sprigs.
  for (const [w,tone] of [[4,86],[3,213],[1.35,182],[.55,84]]) line(c,disk,w,tone)
  for (const side of [-1,1]) {
    c.save()
    c.scale(side,side)
    const sprig = new Path2D('M-4 39 Q19 40 30 23 Q41 6 36 -9')
    line(c,sprig,1.8,65)
    line(c,sprig,.86,225)
    for(let j=0;j<9;j++) {
      c.save()
      c.rotate(1.45-j*.198)
      c.translate(37.9,0)
      const s = Math.sin(.24+j/9*Math.PI)
      c.scale(j%2 ? .65 : -1, .75+s*.3)
      const leaf = new Path2D('M0 0 Q-2 -3 5 -8 Q7 -2 0 0Z')
      c.fillStyle = grey(194)
      c.fill(leaf)
      line(c,leaf,1.4,77)
      line(c,leaf,.65,223)
      line(c,new Path2D('M0 0L3.7 -5.9'),.48,98)
      c.restore()
    }
    for (let j=0;j<18;j++){
      const a = .42+j*.049
      const r = .35 + .53*Math.sin(j*Math.PI/17)
      bead(c,Math.cos(a)*40.5,-Math.sin(a)*40.5,r,r)
    }
    c.restore()
  }
  for (const [x,y,r] of [[-14,9,4],[-8,1,1.6],[8,18,2.6],[19,-7,4.2],[24,-16,1.7],[-3,-24,2.4]]) {
    c.save()
    c.translate(x,y)
    c.scale(r,r)
    c.fillStyle=grey(123)
    c.fill(sparkle)
    line(c,sparkle,.48/r,228)
    c.restore()
  }
}

function mint() {
  const surface = new OffscreenCanvas(scale*tile,scale*tile)
  return {surface,polish:stamp(surface,relief,scale,0,true)}
}
let silver:ReturnType<typeof mint> | undefined

function star(c:Brush,x:number,y:number,r:number,warm:boolean,light:boolean) {
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  const halo=c.createRadialGradient(0,0,.05,0,0,1.8)
  halo.addColorStop(0,warm?'#ffd98899':'#d1eaff9e')
  halo.addColorStop(1,warm?'#f8bf5000':'#709bff00')
  c.fillStyle=halo
  c.fillRect(-2,-2,4,4)
  const g=c.createLinearGradient(-.42,-.64,.35,.73)
  const stops=warm ? ['#fae6ba','#fff9df','#e4af63','#fff3b7','#d58f49']
    : ['#adb5d3','#fff','#abb6d6','#fff','#bcc9dc']
  stops.forEach((s,i)=>g.addColorStop(i/4,s))
  c.lineWidth=(light ? .95 : .6)/r
  c.strokeStyle=light ? (warm?'#815123':'#56516a'):'#fffaddba'
  c.stroke(sparkle)
  c.fillStyle=g
  c.fill(sparkle)
  c.restore()
}

// The lunar terminator is a projected semicircle. Stretch it continuously
// through quarter phase (a straight line) to gibbous and full.
function phasePath(angle:number) {
  const limb = Math.sin(angle)>=0 ? -1 : 1
  const lit = new Path2D()
  lit.arc(0,0,radius,-Math.PI/2,Math.PI/2,limb<0)
  const edge = new Path2D()
  const x = limb*Math.cos(angle)
  edge.ellipse(0,0,Math.abs(x)*radius,radius,0,Math.PI/2,-Math.PI/2,x>=0)
  lit.ellipse(0,0,Math.abs(x)*radius,radius,0,Math.PI/2,-Math.PI/2,x>=0)
  lit.closePath()
  return {lit,edge}
}

export const paintMoon:PaintLoader = (ctx,frame) => {
  const {time:t,exit,light}=frame
  if (exit>=1) return
  const angle=t*tau/4.5 + 1.04
  const fullness=(1-Math.cos(angle))*.5
  const flare = Math.sin(Math.PI*ease(exit/.6))
  const opacity=ctx.globalAlpha
  const remaining=1-ease((exit-.18)/.52)
  ctx.translate(160,112+1.9*Math.cos(t*tau/4.5))
  ctx.globalAlpha=opacity*remaining
  const gold=frame.cat==='huangyue'
  const halo=ctx.createRadialGradient(0,0,25,0,0,83)
  halo.addColorStop(0,gold?'#ffd59552':'#c8d1f062')
  halo.addColorStop(1,gold?'#ffca7800':'#a8b6fa00')
  ctx.fillStyle=halo
  ctx.fillRect(-84,-84,168,168)
  ctx.save()
  ctx.rotate(-.36)
  const {surface,polish}=silver??=mint()
  polish(.35*Math.cos(angle),.28*Math.sin(angle))
  const {lit,edge}=phasePath(angle)
  const disc=new Path2D()
  disc.arc(0,0,radius,0,tau)
  // Reflected earthlight leaves a suggestion of the opposite limb.
  ctx.save()
  ctx.globalAlpha*=light ? .21 : .16
  ctx.drawImage(surface,-48,-48,96,96)
  ctx.restore()
  ctx.lineWidth=.7
  ctx.strokeStyle=light?'#5f5a7890':'#e2ebff7c'
  ctx.stroke(disc)
  ctx.save()
  ctx.shadowColor='#171329ab'
  ctx.shadowBlur=4
  ctx.shadowOffsetY=2
  ctx.fillStyle='#292838'
  ctx.fill(lit)
  ctx.restore()
  ctx.save()
  ctx.clip(lit)
  ctx.drawImage(surface,-48,-48,96,96)
  const wash=ctx.createLinearGradient(0,-44,0,43)
  wash.addColorStop(0,'#fff0c435')
  wash.addColorStop(.53,'#fff0')
  wash.addColorStop(1,'#79609036')
  ctx.fillStyle=wash
  ctx.fillRect(-45,-45,90,90)
  ctx.globalAlpha*=Math.sin(Math.PI*fullness)**.4
  ctx.strokeStyle='#262139af'
  ctx.lineWidth=4.2
  ctx.stroke(edge)
  ctx.strokeStyle='#fff5d7'
  ctx.lineWidth=2
  ctx.stroke(edge)
  ctx.restore()
  ctx.restore()

  for(let i=0;i<20;i++) {
    const a=tau*dot(i+148)+.24*Math.sin(angle+i)
    const d=48+dot(i+28)*27
    ctx.globalAlpha=opacity*remaining*(.3+.7*Math.cos(angle*2+i*1.1)**4)
    ctx.fillStyle=light?'#756046':'#fff1c7'
    ctx.beginPath()
    ctx.arc(Math.cos(a)*d,Math.sin(a)*d*.93,.42+.82*dot(i),0,tau)
    ctx.fill()
  }
  ctx.globalAlpha=opacity*remaining
  star(ctx,56,-29,7.6+3*Math.cos(angle),true,light)
  star(ctx,68,-16,2.5+Math.sin(2*angle),false,light)
  star(ctx,-54,20,5-1.6*Math.cos(2*angle),gold,light)
  star(ctx,-62,8,2.5+.94*Math.sin(angle),false,light)
  star(ctx,34,40,3.4+Math.cos(angle),false,light)
  const newMoon=1-ease(fullness/.48)
  if(newMoon>.001){
    ctx.globalAlpha*=newMoon
    star(ctx,16*Math.sin(angle),-8-5*Math.sin(angle),14+2*Math.cos(angle*2),true,light)
  }
  if(exit<=0)return
  ctx.globalAlpha=opacity*flare
  star(ctx,0,0,28+exit*35,true,light)
  for(let i=0;i<48;i++){
    const age=ease((exit-dot(i)*.25)/.72)
    if(age===0||age===1)continue
    const a=dot(30+i)*tau
    const r=8+dot(i+73)*29+age*(26+dot(i+317)*42)
    ctx.globalAlpha=opacity*Math.sin(Math.PI*age)
    star(ctx,Math.cos(a)*r,Math.sin(a)*r*.76-26*age,1.1+dot(i+215)**4*4,gold||i%3===0,light)
  }
}
