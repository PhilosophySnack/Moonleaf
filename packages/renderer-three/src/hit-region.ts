import type { Box, PetRenderState } from '../../contracts/src/index.ts'
// Coordinates are in window CSS pixels (Electron DIP). One sample covers at
// most three DIP. Each run is padded one DIP to keep antialiased edges visible.
const step=3
export function alphaRegion(rgba:ArrayLike<number>,columns:number,rows:number,width:number,height:number){
  const rects:Box[]=[]
  let previous=new Map<number,Box>()
  for(let row=0;row<rows;row++){
    const current=new Map<number,Box>(),y=Math.max(0,row*step-1),bottom=Math.min(height,(row+1)*step+1)
    let start=-1
    for(let col=0;col<=columns;col++){
      const opaque=col<columns && rgba[(row*columns+col)*4+3]>=8
      if(opaque && start===-1) start=col
      if(opaque || start===-1) continue
      const x=Math.max(0,start*step-1),right=Math.min(width,col*step+1)
      const key=start*(columns+1)+col
      let rect=previous.get(key)
      if(rect)rect.height=bottom-rect.y
      else {rect={x,y,width:right-x,height:bottom-y};rects.push(rect)}
      current.set(key,rect);start=-1
    }
    previous=current
  }
  return rects
}

export function createHitRegion(publish:(rects:Box[],state:PetRenderState)=>void){
  const mask=document.createElement('canvas')
  const ctx=mask.getContext('2d',{willReadFrequently:true})
  let last=''
  function send(rects:Box[],state:PetRenderState='ready'){
    const signature=state+JSON.stringify(rects)
    if(signature!==last){last=signature;publish(rects,state)}
  }
  return {
    clear(){send([],'loading')},
    message(element:HTMLElement|null){
      if(!element){send([],'error');return}
      const r=element.getBoundingClientRect()
      send([{x:Math.floor(r.x),y:Math.floor(r.y),width:Math.ceil(r.width),height:Math.ceil(r.height)}],'error')
    },
    sample(canvas:HTMLCanvasElement,toy:HTMLElement|null,viewport?:DOMRectReadOnly,state:'arriving'|'ready'='ready'){
      const width=viewport?Math.round(viewport.width):window.innerWidth,height=viewport?Math.round(viewport.height):window.innerHeight
      if(!width||!height||!ctx)return
      const left=viewport?.left??0,top=viewport?.top??0
      const columns=Math.ceil(width/step),rows=Math.ceil(height/step)
      if(mask.width!==columns||mask.height!==rows){mask.width=columns;mask.height=rows}
      ctx.clearRect(0,0,columns,rows)
      const r=canvas.getBoundingClientRect()
      const scale=Math.min(r.width/canvas.width,r.height/canvas.height)
      const w=canvas.width*scale,h=canvas.height*scale
      // Copy immediately after drawing, before WebGL discards the frame buffer.
      ctx.drawImage(canvas,(r.x-left+(r.width-w)/2)/step,(r.y-top+(r.height-h)/2)/step,w/step,h/step)
      if(toy){
        const t=toy.getBoundingClientRect()
        ctx.beginPath();ctx.ellipse((t.x-left+t.width/2)/step,(t.y-top+t.height/2)/step,t.width/(2*step),t.height/(2*step),0,0,Math.PI*2);ctx.fill()
      }
      const data=ctx.getImageData(0,0,columns,rows).data
      send(alphaRegion(data,columns,rows,width,height),state)
    }
  }
}
