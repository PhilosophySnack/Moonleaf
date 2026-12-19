import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createDeskEars} from '../packages/engine/src/desk-ears.ts'
import {applyDeskEars} from '../characters/ginkgo/art/idle.js'
import {Performance} from '../characters/huangyue/art/预览/performance.mjs'

const rig=JSON.parse(readFileSync(new URL('../characters/huangyue/art/rig.json',import.meta.url)))
const rest={keys:new Set(),transitions:[],private:false,mouseIntent:false,mouseActive:false,deskPointer:null}
const typing={...rest,keys:new Set(['KeyA'])}
const mouse={...rest,mouseActive:true,deskPointer:{x:.5,y:.2,buttons:0}}
function random(seed){
  return ()=>((seed=1664525*seed+1013904223>>>0)/4294967296)
}

test('desk ear gestures have quiet gaps, both sides and less frequent motion during work',()=>{
  const counts=[]
  for(const input of [rest,mouse,typing]){
    const ears=createDeskEars(random(9)),moves=new Set(),starts=[]
    let active=false,previous,end=0
    for(let i=0;i<30*60*30;i++){
      const beat=ears.advance(1/30,input)
      if(beat&&!active){
        assert.ok(i/30-end>3)
        assert.ok(beat.kind!=='airplane'||previous!=='airplane')
        assert.ok(beat.strength<=(input===rest?.94:.80))
        previous=beat.kind
        moves.add(beat.kind+(['listen','flick'].includes(beat.kind)?beat.side:''))
        starts.push(i)
      }
      if(!beat&&active)end=i/30
      active=!!beat
    }
    assert.equal(moves.size,6)
    assert.ok(starts.length>=150&&starts.length<300)
    counts.push(starts.length)
  }
  assert.ok(counts[0]>counts[1]&&counts[1]>counts[2])
})

test('quiet idle can finish a running ear motion while a touch or private mode interrupts it',()=>{
  const ears=createDeskEars(()=>.5)
  for(let i=0;i<140;i++)ears.advance(1/30,rest)
  const beat=ears.advance(1/30,typing,false)
  assert.equal(beat.kind,'listen')
  assert.equal(ears.advance(1/30,null),null)
  for(let i=0;i<300;i++)assert.equal(ears.advance(1/30,rest,false),null)
  assert.equal(ears.advance(1/30,rest),null)
  for(let i=0;i<140;i++)ears.advance(1/30,rest)
  assert.equal(ears.advance(1/30,{...mouse,private:true}),null)
  assert.equal(ears.advance(1/30,rest),null)
})

test('Huangyue listens at the desk without changing head, paw targets or the manual ear selection',()=>{
  for(const id of ['typeUpright','typeLean','typeHop','mouse']){
    const perf=new Performance(rig,id),original=new Performance(rig,id)
    perf.demo=original.demo=false
    perf.deskEars=createDeskEars(()=>.5)
    const input=id==='mouse'?mouse:typing
    let peak=0
    for(let i=0;i<220;i++){
      for(const p of [perf,original]){
        if(input===mouse)p.mouse(.5,.2,0)
        else if(i===0)p.key('KeyA',true)
      }
      perf.update(1/30,false,input)
      original.update(1/30,false)
      const frame=perf.current
      peak=Math.max(peak,Math.abs(frame.ears.listen??0))
      assert.deepEqual(frame.contacts,original.current.contacts)
      assert.deepEqual(frame.bones.head,original.current.bones.head)
      assert.deepEqual(frame.eyeWeights,original.current.eyeWeights)
    }
    assert.ok(peak>.4&&peak<.8,id)
    perf.setPartPreview('ears','airplane')
    for(let i=0;i<250;i++){
      perf.update(1/30,false,input)
      assert.equal(perf.current.ears.listen,undefined)
    }
    assert.ok(Math.abs(perf.current.bones['ear.L'].r[2])>.57)
  }
})

test('Ginkgo preserves the original pinna beats and uses the correct shape for each ear',()=>{
  const pose={ear:{index:1,phase:.3,strength:1}},original=structuredClone(pose)
  const beat={kind:'flick',side:-1,phase:.2,strength:.8,echoPhase:0,weight:.6}
  applyDeskEars(pose,beat)
  assert.deepEqual(pose,original)
  const pointed={},folded={}
  applyDeskEars(pointed,beat)
  applyDeskEars(folded,{...beat,side:1})
  assert.equal(pointed.ear.index,0)
  assert.equal(folded.ear.index,1)
  assert.ok(folded.ear.strength>pointed.ear.strength)
  const attention={}
  applyDeskEars(attention,{...beat,kind:'listen'})
  assert.ok(attention.earListen<0)
  assert.equal(attention.eyeX,undefined)
})
