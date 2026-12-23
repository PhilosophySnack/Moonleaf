import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {readManifest} from '../packages/contracts/src/manifest.ts'
import {normalize,profileVersion,restorePreferences,startupRoster,typingChoices} from '../packages/engine/src/settings.ts'

const dir=new URL('../characters/',import.meta.url)
const catalog=readdirSync(dir,{withFileTypes:true}).filter(f=>f.isDirectory()).map(({name})=>
  readManifest(JSON.parse(readFileSync(new URL(name+'/manifest.json',dir),'utf8')),name))
test('bundled characters share a valid manifest and all their controls have labels',()=>{
  for(const cat of catalog) {
    const prefs=normalize({cat:cat.id},catalog)
    assert.equal(prefs.cat,cat.id)
    assert.ok(cat.modes.includes(prefs.mode))
    for(const action of cat.actions[prefs.mode]) {
      assert.ok(cat.labels[action].zh)
      assert.ok(cat.labels[action].en)
    }
  }
  assert.equal(normalize({cat:'ginkgo'},catalog).eyeStyle,'amber')
})

test('startup loads Huangyue alone even when Ginkgo was selected at exit',()=>{
  const ginkgo={id:'a',cat:'ginkgo',number:1}
  const moon={id:'b',cat:'huangyue',number:1,position:[164,230],dockEdge:'left'}
  const second={...moon,id:'c',number:2,position:[300,200]}
  assert.equal(restorePreferences(catalog).prefs.cat,'huangyue')
  assert.deepEqual(startupRoster(catalog,[ginkgo,moon],'a'),[moon])
  assert.deepEqual(startupRoster(catalog,[moon,second],'c'),[second])
  assert.deepEqual(startupRoster(catalog,[ginkgo]),[{cat:'huangyue'}])
  assert.deepEqual(startupRoster(catalog,[]),[])
  assert.deepEqual(startupRoster(catalog.filter(cat=>cat.id==='ginkgo'),[ginkgo,moon]),[ginkgo])
})

test('typing rotation is the default and fixed postures survive a profile round trip',()=>{
  for(const cat of catalog){
    const ids=typingChoices(cat,'3D')
    assert.deepEqual(ids,['random','upright','centered','teleport'])
    assert.equal(normalize({cat:cat.id},catalog).typingStyle,'random')
    for(const typingStyle of ids){
      const restored=restorePreferences(catalog,profileVersion,{cat:cat.id,typingStyle})
      assert.equal(restored.prefs.typingStyle,typingStyle)
      assert.equal(restored.profiles.snapshot(restored.prefs)[cat.id].typingStyle,typingStyle)
    }
  }
})

test('old automatic upright settings migrate once, preserving custom poses and scale',()=>{
  const old=restorePreferences(catalog,3,{cat:'huangyue',typingStyle:'upright',scale:90},{
    ginkgo:{typingStyle:'centered',scale:75},huangyue:{typingStyle:'upright'}
  })
  assert.equal(old.prefs.typingStyle,'random')
  assert.equal(old.prefs.scale,90)
  const ginkgo=old.profiles.select(old.prefs,'ginkgo')
  assert.equal(ginkgo.typingStyle,'centered')
  assert.equal(ginkgo.scale,75)
  const saved=old.profiles.snapshot({...ginkgo,typingStyle:'upright'})
  const fresh=restorePreferences(catalog,profileVersion,old.prefs,saved)
  assert.equal(fresh.profiles.select(fresh.prefs,'ginkgo').typingStyle,'upright')
})

test('mismatched IDs, duplicate actions and unknown part controls fail at the boundary',()=>{
  const cat=catalog[0]
  assert.throws(()=>readManifest(cat,'other'),/id/)
  for(const verticalPadding of [-1,NaN,Infinity,.51,'0.25']){
    assert.throws(()=>readManifest({...cat,verticalPadding},cat.id),/verticalPadding/)
  }
  assert.throws(()=>readManifest({...cat,actions:{'3D':['walk','walk']}},cat.id),/actions/)
  const partControls={'3D':[{label:'face',options:['absent']}]}
  assert.throws(()=>readManifest({...cat,partControls},cat.id),/partControls/)
})
