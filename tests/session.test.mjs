import test from 'node:test'
import assert from 'node:assert/strict'
import {createPetSession} from '../packages/engine/src/session.ts'
import {defaults} from '../packages/engine/src/settings.ts'

const display={skin:'pollen',settings:{...defaults,eyeStyle:'amber'}}
function actor(){
  const log=[]
  return {log,frame(dt,s){log.push(['frame',dt,{...s,keys:[...s.keys]}])},
    pointer(kind){log.push(['pointer',kind])},action(id){log.push(['action',id])},
    dock(edge){log.push(['dock',edge])},drag(...args){log.push(['drag',...args])},
    dispose(){log.push(['dispose'])}}
}
const mount=(session,renderer)=>session.load(async()=>renderer,async result=>result)

test('a stale renderer never paints after changing cats, and each instance is released once',async()=>{
  const pet=createPetSession(),old=actor(),next=actor()
  const pending=Promise.withResolvers()
  const started=Promise.withResolvers()
  const load=pet.load(async()=>old,async()=>{started.resolve();return pending.promise})
  await started.promise
  pet.receive({type:'edge',side:'left'})
  assert.equal(await mount(pet,next),true)
  pending.resolve(old)
  assert.equal(await load,false)
  assert.deepEqual(old.log,[['dispose']])
  assert.deepEqual(next.log,[['dock','left']])
  pet.receive({type:'edge',side:null})
  pet.receive({type:'carry',phase:'start'})
  pet.receive({type:'action',id:'walk'})
  pet.stop();pet.stop()
  assert.equal(pet.tick(400,display),false)
  assert.deepEqual(next.log.slice(1),[['dock',null],['drag','start',0,0],['action','walk'],['dispose']])
})

test('unmount before load skips canvas creation; rejected assets are retryable',async()=>{
  const pet=createPetSession()
  const load=pet.load(async()=>({}),async()=>assert.fail('unexpected mount'))
  pet.stop()
  assert.equal(await load,false)
  await assert.rejects(pet.load(async()=>{throw Error('missing')},async()=>actor()),/missing/)
  assert.equal(await mount(pet,actor()),true)
  pet.stop()
})

test('random typing draws all three poses before repeating, preserving chords and quick taps',async()=>{
  const pet=createPetSession(),cat=actor()
  await mount(pet,cat)
  const poses=['upright','centered','teleport']
  const state={...display,cat:{typingStyles:{'3D':poses}},mode:'3D',settings:{...defaults,typingStyle:'random'}}
  function tick(t){
    assert.ok(pet.tick(t,state))
    return cat.log.at(-1)[2].typingStyle
  }
  let previous
  for(let round=0;round<4;round++){
    const drawn=new Set()
    for(let i=0;i<3;i++){
      const t=100+(round*3+i)*8000
      pet.receive({type:'caps',codes:['KeyW']})
      const pose=tick(t)
      assert.ok(poses.includes(pose))
      assert.notEqual(pose,previous)
      drawn.add(pose)
      previous=pose
      assert.equal(tick(t+2600),pose)
      pet.receive({type:'caps',codes:['KeyW','KeyA']})
      assert.equal(tick(t+2700),pose)
      pet.receive({type:'caps',codes:[]})
      assert.equal(tick(t+2900),pose)
      for(const down of [true,false])pet.receive({type:'key',code:'KeyS',down})
      assert.equal(tick(t+4800),pose)
      assert.equal(tick(t+7400),pose)
    }
    assert.equal(drawn.size,3)
  }
  for(const down of [true,false])pet.receive({type:'key',code:'KeyD',down})
  assert.notEqual(tick(97000),previous)
  for(const style of poses){
    state.settings.typingStyle=style
    for(const t of [100000,104000,108000]){
      for(const down of [true,false])pet.receive({type:'key',code:'KeyD',down})
      assert.equal(tick(t+poses.indexOf(style)*12000),style)
    }
  }
  assert.equal(state.settings.typingStyle,'teleport')
  pet.stop()
})

test('two sessions keep keys, privacy, gaze and animation time separate',async()=>{
  const first=createPetSession(),second=createPetSession(),a=actor(),b=actor()
  await Promise.all([mount(first,a),mount(second,b)])
  first.receive({type:'key',code:'KeyX',down:true})
  first.receive({type:'pointer',x:.8,y:.15,buttons:1})
  second.receive({type:'privacy',value:true})
  second.receive({type:'key',code:'Space',down:true})
  second.pointer('down',{clientX:0,clientY:0})
  assert.equal(first.tick(100,display),true)
  assert.equal(second.tick(100,display),true)
  assert.deepEqual(a.log[0][2].keys,['KeyX'])
  assert.equal(a.log[0][2].eyeStyle,'amber')
  assert.equal(a.log[0][2].pointer.x,.8)
  assert.equal(b.log[0][2].private,true)
  assert.deepEqual(b.log[0][2].keys,[])
  assert.equal(b.log[0][2].pointer.x,0)
  second.pointer('cancel',{clientX:0,clientY:0})
  assert.deepEqual(b.log[1],['pointer','cancel'])
  assert.equal(first.tick(120,display),false)
  assert.equal(first.tick(1100,display),true)
  assert.equal(a.log[1][1],.09)
  assert.equal(a.log[1][2].idleElapsed,1)
  first.resetClock()
  first.tick(3100,display)
  assert.equal(a.log[2][2].idleElapsed,0)
  first.stop();second.stop()
})
