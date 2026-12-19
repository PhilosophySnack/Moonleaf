import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BufferAttribute, BufferGeometry, Group, OrthographicCamera, Vector3 } from 'three'
import { Performance } from '../characters/huangyue/art/预览/performance.mjs'
import { bindSkin } from '../characters/huangyue/art/预览/skin.mjs'
import { createActionFrame } from '../characters/huangyue/action-frame.js'
import { logicalFrame, windowFrame } from '../packages/engine/src/pet-frame.ts'
import { petSize } from '../packages/engine/src/settings.ts'
import cat from '../characters/huangyue/manifest.json' with {type:'json'}

function scene(scale, padded = true) {
  const box = {x:0,y:0,...petSize(scale,cat.baseScale)}
  const padding = padded ? cat.verticalPadding : 0
  const frame = windowFrame(box,padding)
  const {width,height} = frame
  const units = Math.max(1.18 / logicalFrame(frame,padding).height,1.42 / width)
  const w = width*units/2, h = height*units/2
  const camera = new OrthographicCamera(-w,w,h,-h,.015,20)
  camera.position.set(0,.79,2.75)
  camera.lookAt(0,.43,-.065)
  camera.updateMatrixWorld()
  const actor = new Group()
  // Extremes of the ear and hind paw in the hanging pose, in view space.
  const silhouette = [[-.38,.598,0],[.36,.54,0],[-.16,-.598,0],[.22,-.59,0]]
  const skins = silhouette.map(v=>new Float32Array(v))
  actor.quaternion.copy(camera.quaternion)
  const fit = createActionFrame(camera,actor,skins)
  function position(x,y) {
    actor.position.set(x,y,-2.8).applyMatrix4(camera.matrixWorld)
  }
  function check() {
    fit(true,height)
    actor.updateMatrixWorld()
    for(const point of silhouette){
      const v = new Vector3(...point).applyMatrix4(actor.matrixWorld).project(camera)
      assert.ok(Math.abs(v.x) < 1-2/width && Math.abs(v.y) < 1-2/height)
    }
  }
  return {camera,actor,fit,height,position,check}
}

test('a normal grip and the landing rebound keep the same screen anchor and size',()=>{
  for(const scale of [60,90,100,160]){
    const {camera,actor,position,check} = scene(scale)
    for(const y of [-.17,0,.25]){
      position(0,y)
      const before = actor.position.clone()
      check()
      assert.equal(camera.zoom,1)
      assert.ok(before.equals(actor.position))
    }
  }
})

test('standing up from a corner grip keeps the entire silhouette inside the frame',()=>{
  const {camera,position,check} = scene(90)
  for(const x of [-.62,.62])for(const y of [-.48,.48]){
    position(x,y)
    check()
    assert.equal(camera.zoom,1)
  }
})

test('the animated head stays in view through side sleep, rolling and stretching',()=>{
  const asset=name=>readFileSync(new URL('../characters/huangyue/art/'+name,import.meta.url))
  const rig=JSON.parse(asset('rig.json')),bytes=asset('model.bin')
  const head=JSON.parse(asset('parts.json')).find(part=>part.name==='头部')
  function attribute([offset,size],Type){
    return new BufferAttribute(new Type(bytes.buffer,bytes.byteOffset+offset,size/Type.BYTES_PER_ELEMENT),3)
  }
  const poses=head.poses.map(p=>({
    position:attribute(p.positions,Float32Array),normal:attribute(p.normals,Int16Array)
  }))
  const geo=new BufferGeometry(),skin=bindSkin(geo,poses,rig.parts[head.name])
  const {camera,height}=scene(90)
  const actor=new Group(),fit=createActionFrame(camera,actor,[skin.output])
  for(const action of ['sideSleep','roll','stretch']){
    const perf=new Performance(rig,action)
    for(let i=0;i<60;i++){
      perf.update(.05,false)
      skin.update(perf.current.pose,perf.skeleton.palette)
      actor.position.set(0,0,0)
      fit(true,height)
      geo.computeBoundingBox()
      const {min,max}=geo.boundingBox
      assert.ok(min.x+actor.position.x>camera.left/camera.zoom,action+' left '+i)
      assert.ok(max.x+actor.position.x<camera.right/camera.zoom,action+' right '+i)
      assert.equal(camera.zoom,1)
    }
  }
})

test('an unpadded preview fits a tall pose and restores the original projection afterwards',()=>{
  const {camera,position,check,fit,height} = scene(90,false)
  const original = camera.projectionMatrix.clone()
  position(.2,-.25)
  check()
  assert.ok(camera.zoom < 1)
  fit(false,height)
  assert.ok(original.equals(camera.projectionMatrix))
})
