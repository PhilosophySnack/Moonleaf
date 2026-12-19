import test from 'node:test'
import assert from 'node:assert/strict'
import {createIdlePlayback} from '../packages/engine/src/idle-playback.ts'
import {createInteraction} from '../packages/engine/src/interaction.ts'

const rest={pointer:{buttons:0},keys:new Set(),transitions:[]}
test('long idle checks are spaced, rotate the available sequences and run their steps in order',()=>{
  const rolls=[.9,.4,0,.3,0,.3,0]
  const idle=createIdlePlayback([['rise','stretch','belly'],['sleep']],()=>rolls.shift())
  assert.equal(idle.advance(59,rest),null)
  assert.equal(idle.advance(1,rest),null)
  assert.equal(idle.advance(19,rest),null)
  assert.equal(idle.advance(1,rest),'rise')
  assert.equal(idle.advance(500,rest),null)
  assert.equal(idle.next(),'stretch');assert.equal(idle.next(),'belly')
  assert.equal(idle.next(),'rest')
  assert.equal(idle.advance(59,rest),null);assert.equal(idle.advance(1,rest),'sleep')
  assert.equal(idle.next(),'rest')
  assert.equal(idle.advance(60,rest),'rise')
})

test('activity cancels the whole sequence while the same input is available to the desk',()=>{
  const input=createInteraction(),idle=createIdlePlayback([['stretch','belly']],()=>0)
  for(const event of [
    {type:'caps',codes:['KeyA']},
    {type:'pointer',x:.2,y:0,moved:true,buttons:0,desk:null},
    {type:'pointer',x:.2,y:0,moved:false,buttons:1,desk:null},
    {type:'pointer',x:.2,y:0,moved:false,buttons:0,desk:null,systemActive:true},
    {type:'privacy',value:true}
  ]){
    input.accept({type:'privacy',value:false});input.accept({type:'reset'})
    const quiet=input.frame('pollen',0)
    assert.equal(idle.advance(60,quiet),'stretch')
    input.accept(event,1)
    if(event.type==='caps')input.accept({type:'caps',codes:[]},2)
    const frame=input.frame('pollen',3)
    assert.equal(idle.advance(.033,frame),'rest')
    if(event.type==='caps')assert.deepEqual(frame.transitions.map(e=>e.down),[true,false])
    assert.ok(!idle.playing)
    assert.equal(idle.advance(59,quiet),null)
    idle.reset()
  }
  assert.equal(idle.advance(120,rest,true),null)
  assert.equal(idle.quiet,0)
})

test('stationary pointer snapshots leave the idle clock running',()=>{
  const input=createInteraction(),idle=createIdlePlayback([['sleep']],()=>0)
  for(let i=0;i<60;i++){
    input.accept({type:'pointer',x:0,y:0,u:.4,v:.5,moved:false,buttons:0,desk:null,systemActive:false},i*1000)
    assert.equal(idle.advance(1,input.frame('',i*1000)),i===59?'sleep':null)
  }
})
