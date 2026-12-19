import assert from 'node:assert/strict'
import test from 'node:test'
import {bailLength, createChainMotion, linkCount, pitch, rest} from '../packages/ui/src/picker/seals/ribbon-motion.ts'

function measure(angles) {
  let x=0,y=0
  const chain=angles.slice(0,linkCount).map(angle=>{
    x+=pitch*Math.sin(angle)
    y+=pitch*Math.cos(angle)
    return [x,y]
  })
  const bend=Math.max(...chain.map(([cx,cy])=>Math.abs(cx*y-cy*x)/Math.hypot(x,y)))
  const paw=x+(bailLength+24)*Math.sin(angles[linkCount])
  return {bend,paw}
}

test('a brush bends the middle before the pendant follows',()=>{
  const motion=createChainMotion()
  motion.push(43,1)
  const angles=motion.advance(.05)
  const first=measure(angles)
  assert(angles[0]>0 && angles[linkCount-1]<0)
  assert(first.bend>6)
  assert(Math.abs(first.paw)<first.bend/2)
  assert(measure(motion.advance(.25)).paw>9)
})

test('a tap on the pendant travels up the chain, with the book end moving last',()=>{
  const motion=createChainMotion()
  motion.push(105,1)
  const early=motion.advance(.05)
  assert(early[linkCount]>.2)
  assert(Math.abs(early[0])<.05)
  assert(measure(motion.advance(.1)).bend>3)
})

test('pendant reverses, settles vertically and behaves symmetrically at different frame rates',()=>{
  const a=createChainMotion(),b=createChainMotion()
  a.push(43,1)
  b.push(43,-1)
  let left=false,positive=false
  for(let i=0;i<120;i++){
    const angles=a.advance(1/30)
    let opposite
    for(let j=0;j<4;j++)opposite=b.advance(1/120)
    assert(angles.every((value,k)=>Math.abs(value+opposite[k])<1e-5))
    const {paw}=measure(angles)
    if(paw>8)positive=true
    if(positive&&paw<-2)left=true
  }
  assert(left)
  assert.deepEqual(a.advance(1/60),rest)
  assert.deepEqual(b.advance(1/60),rest)
})
