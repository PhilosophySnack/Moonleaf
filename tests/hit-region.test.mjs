import test from 'node:test'
import assert from 'node:assert/strict'
import {alphaRegion} from '../packages/renderer-three/src/hit-region.ts'
import {petSize} from '../packages/engine/src/settings.ts'
import huangyue from '../characters/huangyue/manifest.json' with {type:'json'}

test('native regions preserve transparent gaps, holes and margins',()=>{
  const columns=11,rows=10,width=32,height=28
  const pixels=new Uint8ClampedArray(columns*rows*4)
  const hit=(r,x,y)=>r.some(s=>x>=s.x&&x<s.x+s.width&&y>=s.y&&y<s.y+s.height)
  assert.deepEqual(alphaRegion(pixels,columns,rows,width,height),[])
  for(let y=1;y<=8;y++)for(let x=1;x<=9;x++){
    if(x===1||x===9||y===1||y===8)pixels[(y*columns+x)*4+3]=255
  }
  const r=alphaRegion(pixels,columns,rows,width,height)
  assert.ok(hit(r,4,14));assert.ok(hit(r,28,14));assert.ok(hit(r,13,4))
  assert.equal(hit(r,16,14),false);assert.equal(hit(r,0,0),false)
  assert.ok(r.every(s=>s.x>=0&&s.y>=0&&s.x+s.width<=width&&s.y+s.height<=height))
})
test('canonical dimensions at every scale are independent of monitor rounding',()=>{
  assert.deepEqual(petSize(100),{width:304,height:231})
  assert.deepEqual(petSize(60),{width:182,height:138})
  assert.deepEqual(petSize(160),{width:486,height:369})
})
test('Huangyue uses 60% of the chosen desktop size throughout the scale slider',()=>{
  for(const scale of [60,100,160]){
    assert.deepEqual(petSize(scale,huangyue.baseScale),petSize(scale*.6))
  }
})
