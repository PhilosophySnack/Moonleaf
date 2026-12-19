import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {PropertyBinding,Scene,ShaderLib} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {bindTissue} from '../characters/ginkgo/soft-tissue.js'
import {bindStretch} from '../characters/ginkgo/art/stretch.js'
import {makePaint} from '../characters/ginkgo/art/paint.js'
import {unpackSolids} from '../characters/ginkgo/art/tissue/tissue-solid.js'

const asset=file=>new Uint8Array(readFileSync(new URL('../characters/ginkgo/art/'+file,import.meta.url))).buffer
const bytes=asset('tissue/ginkgo-tissue-adaptive.bin')

test('Ginkgo uses the graded body, head and folded ear of the adaptive preview',()=>{
  assert.equal(createHash('sha256').update(new Uint8Array(bytes)).digest('hex').slice(0,16),'fe0b9b576b1f6a42')
  const parts=unpackSolids(bytes)
  for(const [name,tets] of Object.entries({coat:5160,head:864,ear:648})){
    const part=parts[name]
    assert.equal(part.tet.length,4*tets)
    assert.equal(part.atlasNeighbors,4)
    assert.equal(part.atlasWeights.length,4*part.dims.reduce((a,b)=>a*b))
  }
})

test('both Ginkgo rigs get regional support and restore authored surfaces even on render failure',async()=>{
  const scene=new Scene(),loader=new GLTFLoader()
  const [sit,run]=await Promise.all(['sit','run'].map(async name=>{
    const {scene:root}=await loader.parseAsync(asset('ginkgo-face-'+name+'.glb'),'')
    scene.add(root)
    root.traverse(m=>{if(m.isMesh)m.material=makePaint(m.material)})
    return root
  }))
  const coatOf=root=>root.getObjectByName(PropertyBinding.sanitizeNodeName('Ginkgo | torso and four paws'))
  const draw=bindTissue(unpackSolids(bytes),[coatOf(run),coatOf(sit)])
  const stretch=bindStretch(sit,coatOf(run))
  stretch.apply(4.8)
  for(const root of [sit,run]){
    const coat=coatOf(root),head=root.getObjectByName('Ginkgo_Head'),ear=root.getObjectByName('Ginkgo_Ear_Fold_L')
    const before=[coat,head,ear].map(mesh=>({mesh,g:mesh.geometry,m:mesh.material}))
    const restored=()=>{
      for(const {mesh,g,m} of before){
        assert.equal(mesh.geometry===g,true)
        assert.equal(mesh.material===m,true)
      }
    }
    const clock={mode:root===sit?'stretch':'stand',time:4.8,playing:false,seek:true}
    const renderer={render(){
      for(const {mesh} of before)assert.ok(mesh.geometry.hasAttribute('volumeMaterialPosition'))
      // The adaptive pass samples the shared solver on the CPU. Its final
      // shader consumes the regional field, not the shared pass's attributes.
      assert.ok(coat.geometry.hasAttribute('tissueMaterialRegion'))
      assert.equal(coat.geometry.attributes.volumeMaterialNormal.itemSize,4)
      const shader={...ShaderLib.phong,uniforms:{}}
      coat.material.onBeforeCompile(shader)
      assert.equal(shader.uniforms.materialHasHead.value,1)
      assert.equal(shader.uniforms.materialHull.value.length,54)
      assert.ok(shader.uniforms.tissueTailEnd.value>=1)
      assert.ok(shader.uniforms.solidField.value.image.data.every(Number.isFinite))
      assert.match(shader.vertexShader,/transformed=constrainTail/)
      assert.match(shader.vertexShader,/transformed=surfaceContact/)
      throw Error('test interrupted render')
    }}
    assert.throws(()=>draw(renderer,scene,null,root,coat,clock),/test interrupted render/)
    restored()
    draw({render:restored},scene,null,root,coat,clock,true)
    restored()
  }
  stretch.restore()
})
