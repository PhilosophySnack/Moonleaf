// Cross sections follow each separate raised silver stroke, including the curved
// last stroke. Its bevel must stay perpendicular to the curve all the way to the tip.
const strokes = [
  [193.8,285,198.1,293.2,202.9,302,208.1,309.2,2.25],
  [217,326.7,222.3,337.6,229.8,350.1,237.8,361,2.65],
  [247.4,380.5,256.5,396.4,271.9,419.7,284.7,434,3.45],
  [295.6,450.8,306.5,467.3,325,490.6,339.7,505,4.25],
  [350.0,516.8,397.0,574.8,474.7,632.8,565.8,690.8,4.95]
]

const profiles=strokes.map(([x0,y0,x1,y1,x2,y2,x3,y3,width],i)=>{
  const sections=[],count=i===strokes.length-1?36:16
  for(let j=0;j<=count;j++){
    const t=j/count,s=1-t
    const x=s*s*s*x0+3*s*s*t*x1+3*s*t*t*x2+t*t*t*x3
    const y=s*s*s*y0+3*s*s*t*y1+3*s*t*t*y2+t*t*t*y3
    const dx=s*s*(x1-x0)+2*s*t*(x2-x1)+t*t*(x3-x2)
    const dy=s*s*(y1-y0)+2*s*t*(y2-y1)+t*t*(y3-y2)
    const radius=width*.5*Math.sin(Math.PI*t)**.76/Math.hypot(dx,dy)
    sections.push({x,y,nx:-dy*radius,ny:dx*radius})
  }
  return sections
})

function band(left: number, right: number) {
  const pt=(p: typeof profiles[number][number], n: number)=>(p.x+n*p.nx).toFixed(2)+' '+(p.y+n*p.ny).toFixed(2)
  return profiles.map(row=>'M'+row.map(p=>pt(p,left)).join('L')+'L'+
    row.slice().reverse().map(p=>pt(p,right)).join('L')+'Z').join('')
}

export const trailBands=[
  {path:band(-1,1),fill:'#9c8b82'},
  {path:band(-1,.70),fill:'#c6b5aa'},
  {path:band(-.95,.40),fill:'#e3d4c8'},
  {path:band(-.78,.08),fill:'#f9efe7'},
  {path:band(-.57,-.14),fill:'#fff8f1'}
]
