import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {packGlbs} from '../scripts/pack-glb.mjs'
import {unpackGlbs} from '../packages/renderer-three/src/unpack-glb.js'

test('the production archive restores every byte of both independent Ginkgo rigs',async()=>{
  const originals=['sit','run'].map(phase=>readFileSync(new URL('../characters/ginkgo/art/ginkgo-face-'+phase+'.glb',import.meta.url)))
  const archive=packGlbs(originals)
  assert.ok(archive.length<originals.reduce((n,file)=>n+file.length,0)/2)
  const stream=new Response(archive).body.pipeThrough(new DecompressionStream('gzip'))
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer())
  const models=unpackGlbs(bytes)
  assert.equal(models.length,2)
  assert.notEqual(models[0],models[1])
  for(const [i,model] of models.entries())assert.ok(originals[i].equals(new Uint8Array(model)))
  assert.throws(()=>unpackGlbs(bytes.subarray(0,-1)),/Invalid model block/)
})

test('invalid input cannot be published as a pose archive',()=>{
  assert.throws(()=>packGlbs([Buffer.alloc(24)]),/Expected a GLB/)
})
