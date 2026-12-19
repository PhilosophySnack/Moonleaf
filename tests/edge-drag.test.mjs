import test from 'node:test'
import assert from 'node:assert/strict'
import {edgeDrag,horizontalInsets,pinToEdge} from '../packages/engine/src/edge-drag.ts'

const area={x:-1000,y:30,width:1000,height:700}
const box={x:-650,y:240,width:220,height:170},o={x:-550,y:290}
test('transparent margins come from the union of the visible cat and accessories in window DIP',()=>{
  assert.deepEqual(horizontalInsets([{x:68,width:80},{x:51,width:10},{x:110,width:83}],220),{left:51,right:27})
  assert.deepEqual(horizontalInsets([],220),{left:0,right:0})
  assert.deepEqual(horizontalInsets([{x:-2,width:230}],220),{left:0,right:0})
})
test('each transparent window edge can cross the desktop while the visible pet remains freely draggable',()=>{
  const insets={left:68,right:51}
  for(const [side,sign,oldLimit] of [['left',-1,-350],['right',1,430]]){
    const at=dx=>({...o,x:o.x+oldLimit+sign*dx})
    const step=edgeDrag(o,box)
    const free=step(at(10),area,false,insets)
    assert.equal(free.edge,null)
    assert.equal(free.box.x,box.x+oldLimit+sign*10)
    assert.deepEqual(pinToEdge(free.box,area,null,insets),free.box) // Restore/resize use the same free limits.
    assert.equal(step(at(10),area,true,insets).edge,null)
    const reach=edgeDrag(o,box)
    assert.equal(reach(at(insets[side]-1),area,false,insets).edge,null)
    const grip=reach(at(insets[side]),area,false,insets)
    assert.equal(grip.edge,side)
    assert.equal(grip.box.x,box.x+oldLimit)
    assert.equal(grip.offsetX,sign*insets[side])
    assert.equal(reach(at(insets[side]-27),area,false,insets).edge,side)
    assert.equal(reach(at(insets[side]-28),area,true,insets).edge,null)
    const drop=distance=>edgeDrag(o,box)(at(insets[side]-distance),area,true,insets)
    assert.equal(drop(32).edge,null)
    assert.equal(drop(31).edge,side)
  }
})
test('drop at each edge on an offset monitor keeps the whole window reachable',()=>{
  for(const [side,dx,dy] of [['left',-345,0],['right',420,0],['top',0,-200],['bottom',0,315]]){
    const step=edgeDrag(o,box),p={x:o.x+dx,y:o.y+dy}
    assert.equal(step(p,area).carry.phase,'start')
    const result=step(p,area,true)
    assert.equal(result.edge,side)
    assert.deepEqual(result.box,pinToEdge(result.box,area,side))
    assert.equal(result.carry,undefined)
  }
})
test('contact grips before mouse-up; overshooting and sliding preserve the grip until an inward pull',()=>{
  for(const [side,axis,at,sign] of [['left','x',-350,-1],['right','x',430,1],['top','y',-210,-1],['bottom','y',320,1]]){
    const step=edgeDrag(o,box),p={...o,[axis]:o[axis]+at},tangent=axis==='x'?'y':'x'
    assert.equal(step(p,area).edge,side)
    const far={...p,[axis]:p[axis]+sign*38,[tangent]:p[tangent]+12}
    assert.equal(step(far,area).edge,side)
    assert.equal(step({...far,[axis]:far[axis]-sign*27},area).edge,side)
    const inside={...far,[axis]:far[axis]-sign*28}
    const lift=step(inside,area)
    assert.equal(lift.carry.phase,'start')
    assert.equal(lift.box[axis],pinToEdge(lift.box,area,side)[axis])
    assert.equal(step(inside,area,true).edge,null)
  }
})
test('crossing a monitor seam releases the old edge; cats without a peek retain ordinary carrying and snapping',()=>{
  const atRight=pinToEdge(box,area,'right'),from={x:-2,y:300}
  const step=edgeDrag(from,atRight,'right')
  const crossed=step({x:4,y:300},{...area,x:0})
  assert.equal(crossed.edge,null);assert.equal(crossed.box.x,0)
  const ordinary=edgeDrag(o,box,null,false),p={x:o.x-351,y:o.y}
  assert.equal(ordinary(p,area).carry.phase,'start')
  const drop=ordinary(p,area,true)
  assert.equal(drop.edge,null);assert.equal(drop.carry.phase,'end');assert.equal(drop.box.x,area.x)
})
test('slide along a ledge, pull in to lift, then release as a normal drop',()=>{
  const docked=pinToEdge(box,area,'left'),step=edgeDrag(o,docked,'left')
  assert.equal(step({x:o.x+4,y:o.y+46},area).edge,'left')
  assert.equal(step({x:o.x+28,y:o.y+46},area).carry.phase,'start')
  assert.equal(step({x:o.x+29,y:o.y+47},area,true).edge,null)
})
test('corner picks one edge and an interior release produces no dock',()=>{
  const step=edgeDrag(o,box)
  assert.equal(step({x:o.x-380,y:o.y-215},area,true).edge,'left')
  const end=edgeDrag(o,box)({x:o.x+75,y:o.y},area,true)
  assert.equal(end.edge,null);assert.equal(end.carry.phase,'end')
})
