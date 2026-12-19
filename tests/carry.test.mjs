import test from 'node:test'
import assert from 'node:assert/strict'
import {createCarry} from '../characters/ginkgo/carry.js'

test('each grounded pickup draws independently; motion, release and midair re-grabs retain the grip',()=>{
  const samples=[0,.4999,.5,.9999]
  const carry=createCarry(()=>{assert(samples.length);return samples.shift()})
  for(const expected of ['underarm','underarm','scruff','scruff']){
    carry.drag('start',8,0,230)
    assert.equal(carry.grip,expected)
    carry.drag('move',90,-12,230)
    for(let i=0;i<18;i++)carry.motion.advance(1/30)
    carry.drag('end')
    assert.equal(carry.motion.phase,'fall')
    carry.drag('start',12,0,230)
    assert.equal(carry.grip,expected)
    carry.drag('end')
    for(let i=0;i<90;i++){
      carry.motion.advance(1/30)
      assert.equal(carry.grip,expected)
    }
    assert.equal(carry.motion.phase,'ground')
  }
  assert.equal(samples.length,0)
})

test('desktop travel lifts even on horizontal and downward drags, then lands once',()=>{
  for(const [dx,dy] of [[120,0],[0,150],[-160,-130]]){
    const {motion,drag}=createCarry()
    drag('start',dx,dy,230)
    for(let i=0;i<20;i++)motion.advance(1/30)
    assert.equal(motion.phase,'held')
    assert(motion.hang.x>.85&&motion.height.x>.1)
    drag('end')
    const phases=new Set()
    for(let i=0;i<90;i++){motion.advance(1/30);phases.add(motion.phase)}
    assert.deepEqual([...phases],['fall','land','ground'])
    assert.equal(motion.active,false)
  }
})

test('resuming a drag during a fall keeps the current pose and changes direction',()=>{
  const {motion,drag}=createCarry()
  drag('start',10,0,230);drag('move',60,-40,230)
  for(let i=0;i<15;i++)motion.advance(1/30)
  drag('end');motion.advance(.05)
  const at=motion.height.x
  drag('start',-7,1,230)
  assert.equal(motion.height.x,at)
  assert.equal(motion.phase,'held')
  drag('move',-70,20,230)
  assert(motion.tx<motion.x.x)
})

test('dust is emitted once at floor contact, including after a midair re-grab',()=>{
  const carry=createCarry()
  function advance(frames){
    let impacts=0
    for(let i=0;i<frames;i++){
      carry.advance(1/30)
      if(carry.takeImpact()){
        assert.equal(carry.motion.phase,'land')
        assert.equal(carry.motion.height.x,0)
        impacts++
      }
    }
    return impacts
  }
  carry.drag('start',6,0,231);carry.drag('end')
  assert.equal(advance(40),0)
  carry.drag('start',6,0,231);assert.equal(advance(25),0)
  carry.drag('end');assert.equal(advance(1),0)
  carry.drag('start',0,0,231);assert.equal(advance(10),0)
  carry.drag('end');assert.equal(advance(90),1)
})
