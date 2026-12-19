import test from 'node:test'
import assert from 'node:assert/strict'
import * as placement from '../apps/desktop/main/pet-placement.ts'
const {atCursor,defaultSpot}=placement
const area={x:-800,y:40,width:800,height:560}
const size={width:304,height:231}
test('automatic additions fill the bottom row from the right, then use a higher row',()=>{
  const boxes=[]
  for(let i=0;i<3;i++)boxes.push(defaultSpot(area,size,boxes))
  assert.deepEqual(boxes.map(b=>[b.x,b.y]),[[-316,357],[-632,357],[-316,114]])
})
test('placement uses the existing windows’ actual sizes and skips other displays',()=>{
  const small={width:182,height:138}
  const first=defaultSpot(area,small,[{x:30,y:80,...size}])
  const next=defaultSpot(area,size,[first])
  assert.equal(first.x,-194)
  assert.equal(next.x+next.width+12,first.x)
  assert.equal(next.y+next.height,first.y+first.height)
})
test('explicit placement anchors the paws at the pointer and stays within its work area',()=>{
  assert.deepEqual(atCursor(area,size,{x:-400,y:400}),{x:-552,y:197,...size})
  assert.deepEqual(atCursor(area,size,{x:-798,y:42}),{x:-800,y:40,...size})
  assert.deepEqual(atCursor(area,size,{x:-1,y:599}),{x:-304,y:369,...size})
})
test('a full desktop still gives a bounded deterministic placement',()=>{
  const full=[{...area}]
  assert.deepEqual(defaultSpot(area,size,full),{x:-316,y:357,...size})
})
