import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3,Quaternion} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {walkCycle,ginkgoWalk,huangyueWalk} from '../packages/engine/src/cat-walk.ts'
import {bindWalk} from '../characters/ginkgo/walk.js'
import {Performance} from '../characters/huangyue/art/预览/performance.mjs'

const asset=path=>readFileSync(new URL('../characters/'+path,import.meta.url))
const key=f=>f.kind+'.'+f.side
for(const [cat,profile,id] of [['ginkgo',ginkgoWalk,'walk'],['huangyue',huangyueWalk,'play-walk']]){
  test(cat+' has a four-beat walk with two or three supporting feet and constant stance speed',()=>{
    const manifest=JSON.parse(asset(cat+'/manifest.json'))
    assert.ok(manifest.actions['3D'].includes(id))
    assert.equal(manifest.labels[id].zh,'四肢慢走')
    const n=1000,dt=profile.period/n,contacts=[]
    let previous=walkCycle(profile,-dt).feet
    for(let i=0;i<n;i++){
      const {feet}=walkCycle(profile,i*dt)
      const count=feet.filter(f=>f.support).length
      assert.ok(count===2||count===3)
      for(const [j,paw] of feet.entries()){
        if(paw.support){
          assert.equal(paw.height,0)
          if(!previous[j].support)contacts.push(key(paw))
          else assert.ok(Math.abs(paw.travel-previous[j].travel+profile.stride/n)<1e-9)
        }else assert.ok(paw.height>=0)
      }
      previous=feet
    }
    assert.deepEqual(contacts,['hind.L','fore.L','hind.R','fore.R'])
    assert.deepEqual(walkCycle(profile,0),walkCycle(profile,profile.period))
  })
}

test('Ginkgo reaches the pad paths on the real four limb chains and restores its neutral bones',async()=>{
  const file=asset('ginkgo/art/ginkgo-face-run.glb')
  const {scene}=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
  const walk=bindWalk(scene),rest=[]
  scene.traverse(b=>{if(b.isBone)rest.push([b,b.position.clone(),b.quaternion.clone()])})
  const feet=walkCycle(ginkgoWalk,0).feet.map(f=>{
    const fore=f.kind==='fore'
    const bone=scene.getObjectByName((fore?'Fore':'Hind')+'Paw'+f.side)
    const pad=bone.getWorldPosition(new Vector3())
    pad.y=0;pad.z+=fore?.023:.008
    return {bone,pad,local:bone.worldToLocal(pad.clone()),orientation:bone.getWorldQuaternion(new Quaternion())}
  })
  const poses=[]
  for(let i=0;i<=120;i++){
    const t=ginkgoWalk.period*i/120
    walk.apply(t)
    scene.updateMatrixWorld(true)
    for(const [j,f] of walkCycle(ginkgoWalk,t).feet.entries()){
      const {bone,pad,local,orientation}=feet[j]
      const actual=bone.localToWorld(local.clone())
      assert.ok(Math.abs(actual.y-f.height)<1e-6)
      assert.ok(Math.abs(actual.z-pad.z-f.travel)<1e-6)
      if(f.support){
        assert.ok(bone.getWorldQuaternion(new Quaternion()).angleTo(orientation)<1e-5)
        assert.ok(Math.abs(actual.x-pad.x+f.sign*(f.kind==='fore'?.011:.014))<1e-6)
      }
    }
    if(i===0||i===120)poses.push(rest.map(([bone])=>bone.matrixWorld.clone()))
    walk.restore()
    for(const [bone,p,q] of rest)assert.ok(bone.position.equals(p)&&bone.quaternion.equals(q))
  }
  poses[0].forEach((pose,i)=>assert.ok(pose.equals(poses[1][i])))
})

test('Huangyue reaches every support point without borrowing flight shapes or lifting the body off the floor',()=>{
  const perf=new Performance(JSON.parse(asset('huangyue/art/rig.json')),'walk')
  for(let i=0;i<150;i++){
    const state=perf.update(huangyueWalk.period/75)
    assert.equal(state.pose,0)
    assert.equal(state.props.airborne,false)
    assert.equal(state.strideWeights,null)
    assert.equal(state.floorLift,0)
    assert.equal(Object.keys(state.contacts).length,4)
    for(const c of Object.values(state.contacts)){
      assert.ok(c.error<1e-6)
      if(c.support)assert.ok(Math.abs(c.actual[1])<1e-6)
    }
  }
  perf.change('run');perf.update(.6)
  assert.ok(perf.current.strideWeights)
  perf.change('walk');perf.update(.6)
  assert.equal(perf.current.strideWeights,null)
  perf.change('typeUpright');perf.update(.6)
  assert.equal(perf.current.pose,1)
})
