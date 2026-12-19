// Particle colors, travel and falloff from Ginkgo's pickup study, in model units.
export function createLandingDust(){
  const stamp=document.createElement('canvas')
  stamp.width=stamp.height=64
  const ctx=stamp.getContext('2d'),gradient=ctx.createRadialGradient(32,32,4,32,32,31)
  gradient.addColorStop(0,'rgba(146,139,129,.90)')
  gradient.addColorStop(.55,'rgba(165,152,135,.72)')
  gradient.addColorStop(1,'rgba(188,170,149,0)')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64)
  let born=0,puffs=[]
  return {stamp,clear(){puffs=[]},emit(pads,speed,now){
    born=now
    const floor=Math.min(...pads.map(p=>p.y))
    const feet=pads.filter(p=>p.y<floor+.055)
    const center=feet.reduce((sum,p)=>sum+p.x,0)/feet.length
    const strength=Math.min(1,.28+.37*speed)
    puffs=Array.from({length:14},(_,i)=>{
      const foot=feet[i%feet.length],angle=2.39996*i
      const side=feet.length>1?Math.sign(foot.x-center)||1:(i%2?1:-1)
      return {x:foot.x+side*(.026+.008*(i%3)),z:foot.z+.012*Math.cos(angle),
        dx:side*(.62+.38*Math.abs(Math.cos(angle)))*(.16+.25*strength),
        dz:Math.sin(angle)*(.14+.13*strength),life:.29+.17*(i%5)/4+.07*strength,
        rise:(.052+.018*(i%4))*strength,size:(.045+.011*(i%4))*strength}
    })
  },draw(now,paint){
    let alive=false
    puffs.forEach((p,i)=>{
      const u=(now-born)/p.life
      if(u<0||u>=1)return
      alive=true
      const across=(1-Math.exp(-2.1*u))*p.life
      paint(i,p.x+p.dx*across,.012+p.rise*(1-Math.exp(-3*u)),p.z+p.dz*across,
        p.size*(.62+1.1*u),.74*(1-u)**1.35)
    })
    if(!alive&&puffs.length)puffs=[]
  }}
}
