import type { Edge, Box, Point } from '../../contracts/src/core.ts'
import {boundPosition} from './settings.ts'

type Insets={left:number;right:number}
type Step={box:Box;edge:Edge|null;offsetX?:number;carry?:{phase:'start'|'move'|'end';dx:number;dy:number}}

export const edgeSides:Edge[]=['left','right','top','bottom']
const normalAxis:Record<Edge,'x'|'y'>={left:'x',right:'x',top:'y',bottom:'y'}
const inward={left:1,right:-1,top:1,bottom:-1}
function gaps(box:Box,area:Box){
  return {left:box.x-area.x,right:area.x+area.width-box.x-box.width,
    top:box.y-area.y,bottom:area.y+area.height-box.y-box.height}
}

export function horizontalInsets(rects:Pick<Box,'x'|'width'>[],width:number){
  let left=width,right=0
  for(const r of rects){
    if(r.x+r.width<=0 || r.x>=width)continue
    left=Math.min(left,r.x);right=Math.max(right,r.x+r.width)
  }
  if(right<=left)return {left:0,right:0}
  return {left:Math.max(0,left),right:Math.max(0,width-right)}
}

// Transparent canvas margins may leave the desktop. A docked pose, however,
// places its paws on the canvas edge, so that edge must meet the work area.
function freeArea(area:Box,insets?:Insets|null){
  if(!insets)return area
  return {...area,x:area.x-insets.left,width:area.width+insets.left+insets.right}
}
export function pinToEdge(box:Box,area:Box,edge:Edge|null,insets?:Insets|null){
  const pos=boundPosition(box,edge?area:freeArea(area,insets))
  if(edge==='left')pos.x=area.x
  if(edge==='right')pos.x=area.x+area.width-box.width
  if(edge==='top')pos.y=area.y
  if(edge==='bottom')pos.y=area.y+area.height-box.height
  return {...box,...pos}
}

// Work-area and cursor coordinates are desktop DIP (or CSS pixels in the review).
export function edgeDrag(origin:Point,box:Box,initialEdge:Edge|null=null,canPeek=true){
  let anchor={...origin},base=box,previous=origin,heldEdge=initialEdge,detachedEdge:Edge|null=null,lifted=false
  return (cursor:Point,area:Box,end=false,insets?:Insets|null):Step=>{
    const last=previous;previous=cursor
    const inwardStep=(edge:Edge)=>(cursor[normalAxis[edge]]-last[normalAxis[edge]])*inward[edge]
    if(heldEdge){
      const axis=normalAxis[heldEdge]
      const pull=(cursor[axis]-anchor[axis])*inward[heldEdge]
      if(Math.abs(gaps(base,area)[heldEdge])<=1){
        if(pull<28){
          // Count the inward pull from the furthest outward point, also when the cursor overshoots.
          if(pull<0)anchor[axis]=cursor[axis]
          return {box:pinToEdge({...base,x:base.x+cursor.x-anchor.x,y:base.y+cursor.y-anchor.y},area,heldEdge),edge:heldEdge}
        }
        // The first 28 DIP loosen the grip. Only the remaining distance moves the window.
        anchor[axis]+=28*inward[heldEdge]
      }
      detachedEdge=heldEdge;heldEdge=null;lifted=false
    }
    const dx=cursor.x-anchor.x,dy=cursor.y-anchor.y
    const raw={...base,x:base.x+dx,y:base.y+dy}
    const available=freeArea(area,insets)
    const pos={...raw,...boundPosition(raw,available,end&&!canPeek)}
    if(canPeek){
      const gap=gaps(raw,available)
      const touching=(edge:Edge)=>gap[edge]<=0 && inwardStep(edge)<0
      const candidates=edgeSides.filter(edge=>touching(edge)||(end && gap[edge]<32 && edge!==detachedEdge))
      candidates.sort((a,b)=>gap[a]-gap[b] || inwardStep(a)-inwardStep(b))
      if(candidates.length){
        heldEdge=candidates[0];detachedEdge=null
        base=pinToEdge(raw,area,heldEdge);anchor={...cursor}
        return {box:base,edge:heldEdge,offsetX:pos.x-base.x}
      }
    }
    const phase=end?'end':lifted?'move':'start'
    lifted=true
    return {box:pos,edge:null,carry:{phase,dx,dy}}
  }
}
