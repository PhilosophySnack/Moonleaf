import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector2} from 'three'
import {createFaceFollow,blinkPulse} from '../characters/ginkgo/art/face.js'
import {ginkgoEyeStyle} from '../characters/ginkgo/eyes.js'
import ginkgo from '../characters/ginkgo/manifest.json' with {type:'json'}
import {normalize,createCatProfiles} from '../packages/engine/src/settings.ts'

test('Ginkgo previews and new profiles use amber and preserve a saved flat gold choice',()=>{
  const catalog=[ginkgo,{id:'huangyue',modes:['3D']}]
  for(const eyeStyle of [undefined,'','unknown','amber','gold']){
    const expected=eyeStyle==='gold'?'gold':'amber'
    assert.equal(ginkgoEyeStyle(eyeStyle),expected)
    assert.equal(normalize({cat:'ginkgo',eyeStyle},catalog).eyeStyle,expected)
  }
  const other=normalize({cat:'huangyue'},catalog)
  assert.equal(createCatProfiles(catalog).forCat(other,'ginkgo').eyeStyle,'amber')
  assert.equal(createCatProfiles(catalog,{ginkgo:{eyeStyle:'gold'}}).forCat(other,'ginkgo').eyeStyle,'gold')
})

test('the eyes acquire a target before the head at the authored rates',()=>{
  const target=new Vector2(1,-.8)
  for(const rate of [30,60]){
    const tracking=createFaceFollow()
    for(let frame=0;frame<rate/10;frame++)tracking.advance(target,1/rate)
    assert(tracking.eye.distanceTo(target.clone().multiplyScalar(1-Math.exp(-.1/.062)))<1e-9)
    assert(tracking.head.distanceTo(target.clone().multiplyScalar(1-Math.exp(-.1/.23)))<1e-9)
    tracking.advance(new Vector2(-1,.8),.05)
    assert(tracking.eye.x<0&&tracking.head.x>0)
    for(let frame=0;frame<rate*2;frame++)tracking.advance(new Vector2(),1/rate)
    assert.equal(tracking.head.length()+tracking.eye.length(),0)
  }
})

test('the authored blink closes, briefly holds, then reopens',()=>{
  assert.equal(blinkPulse(-1),0)
  assert.equal(blinkPulse(.12),1)
  assert(Math.abs(blinkPulse(.0525)-.5)<1e-9)
  assert(Math.abs(blinkPulse(.2525)-.5)<1e-9)
  assert.equal(blinkPulse(.36),0)
})
