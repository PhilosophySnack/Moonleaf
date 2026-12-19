import assert from 'node:assert/strict'
import test from 'node:test'
import {catLoadingStyles} from '../packages/contracts/src/core.ts'
import {normalize, profileVersion, restorePreferences} from '../packages/engine/src/settings.ts'
import {translate} from '../packages/ui/src/strings.js'

const catalog=[{id:'ginkgo'}, {id:'huangyue'}]

test('cat arrival defaults to the summoning circle without changing the book seal',()=>{
  for(const catLoadingStyle of [undefined,null,'chain',1,['moon'],'constructor']){
    const prefs=normalize({catLoadingStyle,bookCloseStyle:'chain'},catalog)
    assert.equal(prefs.catLoadingStyle,'circle')
    assert.equal(prefs.bookCloseStyle,'chain')
  }
})

test('all three arrival styles survive cat selection and relaunch as a global preference',()=>{
  assert.deepEqual(catLoadingStyles,['paws','moon','circle'])
  for(const catLoadingStyle of catLoadingStyles){
    const {prefs,profiles}=restorePreferences(catalog,profileVersion,{catLoadingStyle})
    const next=profiles.select(prefs,'huangyue')
    assert.equal(next.catLoadingStyle,catLoadingStyle)
    const byCat=profiles.snapshot(next)
    for(const data of Object.values(byCat)) assert.ok(!('catLoadingStyle' in data))
    const restored=restorePreferences(catalog,profileVersion,next,byCat)
    assert.equal(restored.profiles.select(restored.prefs,'ginkgo').catLoadingStyle,catLoadingStyle)
    const key='loader-'+catLoadingStyle
    assert.notEqual(translate(key,'zh'),translate(key,'en'))
  }
  assert.equal(translate('catComing','zh').replace('{cat}','银杏'),'银杏正在赶来…')
  assert.equal(translate('catComing','zh').replace('{cat}','黄月'),'黄月正在赶来…')
})
