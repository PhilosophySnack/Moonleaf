import {paintCircle} from './circle'
import {paintMoon} from './moon'
import {paintPaws} from './paws'
import {exitSeconds,type Playback,type CatId,type PaintLoader} from './types'

const styles={circle:paintCircle,moon:paintMoon,paws:paintPaws}
let paint:PaintLoader
let ctx:OffscreenCanvasRenderingContext2D
let cat:CatId
let reduced=false, painted=false
let start=0, finish:number|undefined

// Keep the ornament moving even during synchronous WebGL setup.
function draw() {
  const now=performance.now()
  const time=reduced ? 1.85 : (now-start)/1000
  const exit=finish===undefined ? 0 : (now-finish)/(1000*exitSeconds)
  ctx.clearRect(0,0,320,240)
  if(exit>=1) {
    postMessage('done')
    return
  }
  ctx.save()
  paint(ctx,{time,exit,cat,light:false})
  ctx.restore()
  if(!painted) {
    painted=true
    postMessage('painted')
  }
  if(!reduced) requestAnimationFrame(draw)
}

self.onmessage=({data}:MessageEvent<Playback>)=>{
  switch(data.type){
    case 'start': {
      ctx=data.canvas.getContext('2d')!
      ctx.setTransform(data.canvas.width/320,0,0,data.canvas.height/240,0,0)
      cat=data.cat
      reduced=data.reduced
      start=performance.now()
      break
    }
    case 'style':
      if(finish!==undefined) return
      paint=styles[data.style]
      if(!painted || reduced) draw()
      break
    case 'finish':
      finish=performance.now()
      break
  }
}
