// Coordinates are local to the 56 × 128 bookmark, independent of preview zoom.
export const pitch=12.6
export const linkCount=6
export const bailLength=4.05
export const pivot={x:28,y:2.55}
export const rest=Array<number>(linkCount+1).fill(0)
const spans=[...Array<number>(linkCount).fill(pitch),bailLength+24]
// Integrate at a fixed rate so the wave travels at the same speed on
// different displays. Gravity is in local pixels per second squared.
const dt=1/180
const gravity=3160
const drag=Math.exp(-4.1*dt)

function vertical() {
  let y=0
  return [0,...spans].map((length,i)=>{
    y+=length
    const invMass=i===0 ? 0 : i===spans.length ? .47 : 1
    return {x:0,y,lastX:0,lastY:y,invMass}
  })
}

export function createChainMotion() {
  let nodes=vertical()
  let accumulator=0
  function integrate() {
    for(let i=1;i<nodes.length;i++) {
      const p=nodes[i]
      const dx=(p.x-p.lastX)*drag,dy=(p.y-p.lastY)*drag
      p.lastX=p.x
      p.lastY=p.y
      p.x+=dx
      p.y+=dy+gravity*dt*dt
    }
    for(let pass=0;pass<18;pass++) {
      for(let i=0;i<spans.length;i++) {
        const p=nodes[i],q=nodes[i+1]
        const dx=q.x-p.x,dy=q.y-p.y
        const error=(1-spans[i]/Math.hypot(dx,dy))/(p.invMass+q.invMass)
        p.x+=dx*error*p.invMass
        p.y+=dy*error*p.invMass
        q.x-=dx*error*q.invMass
        q.y-=dy*error*q.invMass
      }
    }
  }
  function push(y:number,strength:number) {
    // A brush bends the nearest links first. A tap on the paw turns it
    // around its bail, giving the last few links a small counter-impulse.
    const contact=Math.max(1.65,Math.min(linkCount,(y-pivot.y)/pitch))
    const onPaw=y>=pivot.y+pitch*linkCount+bailLength
    for(let i=1;i<nodes.length;i++) {
      const p=nodes[i]
      const weight=Math.exp(-.5*((i-contact)/1.25)**2)
      const impulse=i>linkCount ? (onPaw ? 245 : 0) : weight*(onPaw ? -125 : 380)
      const speed=(p.x-p.lastX)/dt+strength*impulse
      p.lastX=p.x-Math.max(-420,Math.min(420,speed))*dt
    }
  }
  function advance(seconds:number) {
    accumulator+=seconds
    while(accumulator>=dt) {integrate();accumulator-=dt}
    if(nodes.every(p=>Math.abs(p.x)+16*Math.abs(p.x-p.lastX)<.055)) {
      nodes=vertical()
      accumulator=0
      return rest
    }
    return spans.map((_,i)=>Math.atan2(nodes[i+1].x-nodes[i].x,nodes[i+1].y-nodes[i].y))
  }
  return {push,advance}
}

export function swingChain(root:HTMLButtonElement,render:(angles:number[])=>void) {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let motion=createChainMotion()
  let frame=0,last=0,lastImpulse=-Infinity,fromX=0,fromY=0
  function step(now:number) {
    const elapsed=Math.max(0,Math.min((now-last)/1000,.1))
    last=now
    if(reduced.matches)motion=createChainMotion()
    const angles=motion.advance(elapsed)
    render(angles)
    frame=angles===rest ? 0 : requestAnimationFrame(step)
  }
  function nudge(event:PointerEvent|FocusEvent) {
    if(reduced.matches||root.disabled)return
    if(event.type==='focus'&&(!root.matches(':focus-visible')||root.matches(':hover')))return
    const box=root.getBoundingClientRect()
    const x=event instanceof PointerEvent ? (event.clientX-box.left)*56/box.width-pivot.x : 0
    const y=event instanceof PointerEvent ? (event.clientY-box.top)*128/box.height : 43
    const now=performance.now()
    const moving=event.type==='pointermove'
    if(moving) {
      // Ignore jitter. A new stroke through the chain can redirect a swing.
      if(now-lastImpulse<155||Math.abs(x)>22)return
      if(Math.abs(x-fromX)<12&&Math.abs(y-fromY)<25)return
    }
    const direction=moving&&Math.abs(x-fromX)>4 ? Math.sign(x-fromX) : x>0 ? -1 : 1
    // Rate-limit added momentum, without delaying or resetting the swing.
    const force=(moving ? .68 : 1)*Math.min(1,(now-lastImpulse)/480)
    motion.push(y,direction*force)
    fromX=x
    fromY=y
    lastImpulse=now
    if(!frame){last=now;frame=requestAnimationFrame(step)}
  }
  root.addEventListener('pointerenter',nudge)
  root.addEventListener('pointermove',nudge)
  root.addEventListener('focus',nudge)
  return ()=>{
    cancelAnimationFrame(frame)
    root.removeEventListener('pointerenter',nudge)
    root.removeEventListener('pointermove',nudge)
    root.removeEventListener('focus',nudge)
  }
}
