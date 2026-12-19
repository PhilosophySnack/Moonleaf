import {enamel, line, stamp, type Brush} from './Silver'

const tau=Math.PI*2
export const linkWidth=14
export const linkHeight=20
const count=12
type Point=[number,number]
function point(i:number,r=1):Point {
  const a=i*tau/count
  const size=r*(1-.03*Math.cos(a*6))
  return [2.92*Math.sin(a)*size,-3.19*Math.cos(a)*size]
}
function polygon(c:Brush,color:string,...corners:Point[]) {
  c.beginPath()
  for(const [x,y] of corners)c.lineTo(x,y)
  c.closePath()
  c.fillStyle=color
  c.fill()
}

function surface(scale:number) {
  const image=document.createElement('canvas')
  image.width=linkWidth*scale
  image.height=linkHeight*scale
  return image
}

// A small oval brilliant. The alternating kite facets reflect warmer silver
// on the girdle and cooler light towards the clear centre.
function cutCrystal(scale:number,index:number) {
  const image=surface(scale)
  const c=image.getContext('2d')!
  c.setTransform(scale,0,0,scale,linkWidth*scale/2,linkHeight*scale/2)
  const colors=['#d3dfeb','#788090','#e1e1dc','#a5adbb','#4c4a4c','#eee6dc',
    '#76859a','#d1dce6','#ffffff','#a69c97','#656775','#e1e9ee']
  const inner:Point[]=[]
  const table:Point[]=[]
  const shift=[1,8,6,2,11,5][index]
  const tint=(i:number)=>colors[(i+shift)%count]
  for(let i=0;i<count;i++){
    inner.push(point(i+.5,.71))
    const [x,y]=point(i,.52)
    table.push([x-.16,y-.14])
  }
  polygon(c,'#cbd4e4',...inner)
  for(let i=0;i<count;i++){
    const j=(i+1)%count
    polygon(c,tint(i),point(i),point(j),inner[i])
    polygon(c,tint(i+5),point(j),inner[j],inner[i])
    polygon(c,tint(2*i+3),inner[i],table[i],table[j])
    polygon(c,tint(i+2),inner[i],inner[j],table[j])
    polygon(c,tint(i+7),table[i],table[j],[.21,.5])
  }
  const window=c.createLinearGradient(-1.6,-2,.95,1.75)
  window.addColorStop(0,'#ffffffec')
  window.addColorStop(.43,'#f7faff98')
  window.addColorStop(.445,'#6b819e7a')
  window.addColorStop(.94,'#afbdcedb')
  c.beginPath()
  for(const [x,y] of table)c.lineTo(x,y)
  c.closePath()
  c.fillStyle=window
  c.fill()
  c.strokeStyle='#ffffffa6'
  c.lineWidth=.083
  c.stroke()
  return image
}

// A single heavy strand runs around the crystal and turns back at each
// tip. The neighbouring link passes through the gap above the stone.
function mount(c:Brush,side:number) {
  c.translate(linkWidth/2,linkHeight/2)
  const bed=new Path2D()
  bed.ellipse(0,0,3.49,3.57,0,0,tau)
  enamel(c,bed,36)
  line(c,bed,.96,75)
  line(c,bed,.61,171)
  line(c,bed,.34,205)
  const rim=new Path2D(
    'M0-7.42C1.68-7.42 1.75-5.34 3.06-3.83C4.95-1.64 4.95 1.64 3.06 3.83'+
    'C1.75 5.34 1.68 7.42 0 7.42C-1.68 7.42-1.75 5.34-3.06 3.83'+
    'C-4.95 1.64-4.95-1.64-3.06-3.83C-1.75-5.34-1.68-7.42 0-7.42Z')
  c.save()
  c.transform(1,0,side*.105,1,0,0)
  c.save()
  c.translate(.24,.41)
  line(c,rim,2.63,53)
  c.restore()
  // Round wire, with a narrow dark underside and a broad polished shoulder.
  line(c,rim,2.78,61)
  for(let i=20;i>=1;i--){
    const r=i/20
    line(c,rim,r*2.59,Math.round(107+124*Math.sqrt(1-r*r)))
  }
  c.restore()
}

export function makeSetting(index:number,scale:number) {
  const sprite=surface(scale)
  const side=index%2?-1:1
  const polish=stamp(sprite,c=>mount(c,side),scale,-.065*index,true)
  const gem=cutCrystal(scale,index)
  const c=sprite.getContext('2d')!
  c.setTransform(scale,0,0,scale,linkWidth*scale/2,linkHeight*scale/2)
  const glint=c.createRadialGradient(0,0,0,0,0,1.6)
  glint.addColorStop(0,'#fff')
  glint.addColorStop(.31,'#ffffffbc')
  glint.addColorStop(1,'#edf7ff00')
  function illuminate(x:number,y:number) {
    polish(x,y)
    c.drawImage(gem,-linkWidth/2,-linkHeight/2,linkWidth,linkHeight)
    c.save()
    // A shifting window reflection crosses a different pair of facets on
    // each stone. The outline, table and claws remain fixed in the cup.
    for(let i=0;i<count;i++){
      const angle=(i+index*.75)*tau/count
      const catchlight=Math.cos(angle+x*2.45-y*1.37)
      if(Math.abs(catchlight)<.82)continue
      c.globalAlpha=(Math.abs(catchlight)-.82)*3.2
      polygon(c,catchlight>0?'#ffffff':'#4a4a52',point(i),point(i+1),point(i+.5,.49))
    }
    c.globalAlpha=1
    c.translate(-.98+x*1.04,-1.6+y*.97)
    c.fillStyle=glint
    c.fillRect(-1.6,-1.6,3.2,3.2)
    c.restore()
  }
  return {sprite,illuminate}
}
