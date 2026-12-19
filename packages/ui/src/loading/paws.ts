import {bead, enamel, line, stamp, type Brush} from '../silver'
import {exitSeconds, type PaintLoader} from './types'

const turn = Math.PI * 2
const steps = [[104,124,-16], [160,98,7], [216,120,21]]
const star = 'M0-1 Q.076-.09 .74 0 Q.076.09 0 1 Q-.076.09-.74 0 Q-.076-.09 0-1 Z'
const smooth = (t:number) => {
  const x = Math.max(0, Math.min(1, t))
  return x*x*(3-2*x)
}
const pulse = (t:number, center:number, width:number) => Math.exp(-(((t-center)/width)**2))

// Keep air between the four toe impressions. The low edge of the pad has
// three lobes, with a much shallower notch between the two upper lobes.
function die(ctx:Brush) {
  ctx.translate(26,26)
  for (const [x,y,rx,ry,angle] of [
    [-16.4,-5.2,4.3,5.9,-28], [-5.85,-13,4.55,6.36,-12],
    [5.6,-13.8,4.52,6.48,9], [16.3,-6.35,4.3,5.98,29]
  ]) {
    const setting = new Path2D()
    setting.ellipse(x,y,rx,ry,angle*turn/360,0,turn)
    line(ctx,setting,2.05,38)
    line(ctx,setting,1.61,159)
    line(ctx,setting,1.15,229)
    line(ctx,setting,.48,55)
    enamel(ctx,setting,56)
    bead(ctx,x,y,rx-.3,ry-.3,angle)
  }
  const pad = new Path2D('M0 -2 C-5.4 -4.1 -7.6 -.1 -10.6 4.7 C-13.5 9 -17.4 12.3 -14.3 17.4 Q-12.1 21 -7.3 19.2 Q-5.3 18.4 -3.5 19.8 Q0 22.6 3.6 19.8 Q5.5 18.4 7.8 19.4 Q12.1 21.1 14.5 17.1 C17.6 12.3 13.1 8.2 10.5 4.5 C7.7 .4 5.5 -4.2 0 -2Z')
  line(ctx,pad,2.4,42)
  line(ctx,pad,1.91,151)
  line(ctx,pad,1.44,219)
  line(ctx,pad,1,49)
  enamel(ctx,pad,235)
  ctx.save()
  ctx.clip(pad)
  for (let i=40;i>0;i--) {
    const u=i/40
    line(ctx,pad,17*u,Math.round(61+175*Math.sqrt(1-(1-u)**2)))
  }
  ctx.restore()
  ctx.save()
  ctx.setLineDash([.01,1.46])
  for (const [w,tone] of [[1.08,93],[.9,156],[.71,221],[.42,242]]) line(ctx,pad,w,tone)
  ctx.restore()
  // Matched foliate cuts with raised silver lips around the centre star.
  ctx.translate(0,9.4)
  for (const sign of [1,-1]) {
    ctx.save()
    ctx.scale(sign,1)
    for (const d of [
      'M2.6 -2.5 Q3.9 -7.3 6.7 -5.1 Q6.8 -2.4 2.6 -2.5Z',
      'M2.3 2.3 C7.5 .6 11 2.4 10.1 5.1 Q9.7 6.6 8.2 5.9 Q7 5 8.3 4.2',
      'M2.3 2.4 Q5.2 3.1 5.8 5.8 Q3.3 6.1 2.3 2.4Z'
    ]) {
      const cut=new Path2D(d)
      line(ctx,cut,.96,245)
      line(ctx,cut,.61,65)
      if(d.endsWith('Z')) enamel(ctx,cut,78)
    }
    bead(ctx,8.5,-.2,.85,.85)
    ctx.restore()
  }
  const mark = new Path2D(star)
  ctx.scale(7.9,8.8)
  line(ctx,mark,.19,245)
  line(ctx,mark,.095,74)
  enamel(ctx,mark,33)
}

// Build the engraved surface once. Only the direction of its reflection
// changes as the foot rolls forward and the narrow glint crosses it.
function makePrint() {
  const scale=6
  const surface=new OffscreenCanvas(52*scale,52*scale)
  const polish=stamp(surface,die,scale,0,true)
  const c=surface.getContext('2d')!
  c.scale(scale,scale)
  const flare=new Path2D(star)
  const amber=c.createRadialGradient(25.5,34.7,.05,26,35.4,1.95)
  for (const [i,color] of ['#fffef7','#ffe19f','#c28a44','#75401e','#ffdd92'].entries())
    amber.addColorStop(i/4,color)
  return {surface,flare,render(t:number,angle:number) {
    const phase=t*turn/1.5
    polish(.72*Math.sin(phase-.5)-angle*.9, .66*Math.cos(phase+.78))
    c.save()
    c.beginPath()
    c.arc(26,35.4,1.86,0,turn)
    c.lineWidth=.76
    c.strokeStyle='#fff8d3'
    c.stroke()
    c.fillStyle=amber
    c.fill()
    if (t<.76) {
      const x=(t-.264)*110
      const shine=c.createLinearGradient(x-8,9,x+19,0)
      shine.addColorStop(0,'#fff0')
      shine.addColorStop(.43,'#fffbee40')
      shine.addColorStop(.53,'#fffcf2b8')
      shine.addColorStop(.71,'#fffaed30')
      shine.addColorStop(1,'#fff0')
      c.globalCompositeOperation='source-atop'
      c.fillStyle=shine
      c.fillRect(0,0,52,52)
    }
    c.restore()
  }}
}
let print:ReturnType<typeof makePrint>|undefined

export const paintPaws: PaintLoader = (ctx,frame) => {
  const {time,exit,light,cat}=frame
  if (exit>=1) return
  const metal=print??=makePrint()
  const accent=cat==='ginkgo'?'#ffdc9b':'#ffc672'
  for (const [i,[x,y,deg]] of steps.entries()) {
    const age=time-exit*exitSeconds-i*.5
    // Before the first contact, leave a faint impression at rest. Don't
    // borrow a sparkle or a landing from the end of an imaginary cycle.
    const t=(Math.max(-.2,age)+1.5)%1.5
    const end=smooth((exit-i*.115)/.68)
    const contact=pulse(t,.175,.061)
    const lift=pulse(t,.052,.083)+pulse(t,1.552,.083)
    const raised=pulse(t,.305,.099)
    const live=smooth((t-.032)/.14)*(1-smooth((t-.54)/.81))
    const angle=(deg+lift*(i===1?4:-4))*turn/360
    const opacity=(.52+.48*smooth(age/.2))*(.68+.32*live)
    const scale=(.966+.124*lift+.057*raised+.039*live)*(1-end*.32)
    ctx.save()
    ctx.translate(x,y-lift*6+contact*1.23-raised*.92-12*end)
    ctx.rotate(angle)
    ctx.scale(scale*(1+.05*contact),scale*(1-.115*contact))
    ctx.globalAlpha=opacity*(1-end)
    metal.render(t,angle)
    ctx.save()
    const transform=ctx.getTransform()
    const ratio=Math.hypot(transform.a,transform.b)
    ctx.shadowBlur=ratio*(2.15+lift*2.4)
    ctx.shadowOffsetY=ratio*(1.48+lift*3)
    ctx.shadowColor=light?'#211833ab':'#030109e6'
    ctx.drawImage(metal.surface,-26,-26,52,52)
    ctx.restore()
    // A tiny glint travels between two bezels, then releases flecks on exit.
    for (const [px,py,phase] of [[-5.9,-18,.35],[12.6,-7,.51],[0,9.4,.57]]) {
      const ray=pulse(t,phase,.063)*(1-end)
      if (ray<.02) continue
      ctx.save()
      ctx.translate(px,py)
      ctx.scale(ray*5,ray*6.6)
      ctx.shadowBlur=5*ratio
      ctx.shadowColor=accent
      ctx.fillStyle='#fffef5'
      ctx.fill(metal.flare)
      ctx.restore()
    }
    ctx.restore()
    // The final toe glints keep drifting while the prints turn to dust.
    const drift=(t+exit*exitSeconds-.15)/.67
    for(let k=0;k<(exit>0?14:7);k++) {
      const dust=k>=7
      const progress=(dust?1.144*end:drift)-(k%7)*.024
      if (progress<=0||progress>=1) continue
      const phi=k*2.4+i
      const distance=(dust?9:21)+progress*15
      const shimmer=Math.sin(progress*Math.PI)
      ctx.save()
      ctx.translate(x+Math.sin(phi)*distance,y+Math.cos(phi)*distance-(dust?36:12)*progress)
      const r=shimmer*(k%3===0?3.22:.85)
      ctx.scale(r,r)
      ctx.globalAlpha=shimmer*(light ? .82 : .96)
      ctx.fillStyle=light?'#aa7942':k%2?accent:'#fff7e5'
      if(k%3===0)ctx.fill(metal.flare)
      else{ctx.beginPath();ctx.arc(0,0,1,0,turn);ctx.fill()}
      ctx.restore()
    }
  }
}
