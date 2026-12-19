import test from 'node:test'
import assert from 'node:assert/strict'
import {normalize,boundPosition,createCatProfiles} from '../packages/engine/src/settings.ts'
import {createInteraction} from '../packages/engine/src/interaction.ts'
import {keycaps,byCode} from '../packages/renderer-three/src/keyboard.js'
const cats=[{id:'a',modes:['3D','2.5D']},{id:'b',modes:['3D']}]
test('catalog selects installed cats and supported modes, repairs stale values',()=>{
  const p=normalize({cat:'gone',scale:800,uiVolume:'oops',mode:'2.5D'},cats)
  assert.equal(p.cat,'a');assert.equal(p.mode,'3D');assert.equal(p.scale,160);assert.equal(p.uiVolume,30)
  assert.equal(normalize({...p,cat:'b'},cats).mode,'3D')
})
test('dock uses selected monitor work area including negative coordinates',()=>{
  assert.deepEqual(boundPosition({x:-321,y:858,width:304,height:226},{x:-1600,y:0,width:1600,height:1080},true),{x:-304,y:854})
})
test('switching to a 3D-only cat preserves the previous cat options across relaunch',()=>{
  const catalog=[{...cats[0],eyeStyles:['gold','amber']},cats[1]]
  const profiles=createCatProfiles(catalog)
  const original=normalize({cat:'a',mode:'2.5D',eyeStyle:'amber',followEyes:false,scale:85},catalog)
  const next=profiles.select(original,'b')
  assert.equal(next.mode,'3D');assert.equal(next.scale,100)
  const restored=createCatProfiles(catalog,JSON.parse(JSON.stringify(profiles.entries))).select({...next,scale:95},'a')
  assert.deepEqual(restored,original)
})
test('a shared legacy scale migrates once and both cat sizes survive editing and restart',()=>{
  const old=normalize({cat:'a',scale:60,uiVolume:45},cats)
  const profiles=createCatProfiles(cats,{b:{mode:'3D'}},old.scale)
  assert.equal(profiles.forCat(old,'b').scale,60)
  const a={...old,scale:100}
  const b=profiles.select(a,'b')
  assert.equal(b.scale,60)
  const edited={...b,scale:75,uiVolume:50}
  const saved=JSON.parse(JSON.stringify(profiles.snapshot(edited)))
  const reloaded=createCatProfiles(cats,saved)
  assert.equal(reloaded.forCat(edited,'a').scale,100)
  assert.equal(reloaded.forCat(edited,'a').uiVolume,50)
  assert.equal(reloaded.select(reloaded.select(edited,'a'),'b').scale,75)
})
test('legacy 2.5D saves and inactive profiles open in 3D and retain compatible accessories',()=>{
  const catalog=cats.map(cat=>({...cat,eyeStyles:['gold','amber'],deskFinishes:{'3D':['original','sage','ink']},typingStyles:{'3D':['upright']}}))
  const saved={mode:'2.5D',keyboard:'sage',eyeStyle:'amber',followEyes:false,scale:90}
  const active=normalize({...saved,cat:'a',uiVolume:48},catalog)
  assert.equal(active.mode,'3D')
  assert.equal(active.deskFinish,'sage')
  const profiles=createCatProfiles(catalog,{b:{...saved,deskFinish:'ink',typingStyle:'retired',scale:75}})
  assert.equal(profiles.snapshot(active).b.mode,'3D')
  const next=profiles.select(active,'b')
  assert.equal(next.deskFinish,'ink')
  assert.equal(next.typingStyle,'upright')
  assert.equal(next.eyeStyle,'amber')
  assert.equal(next.followEyes,false)
  assert.equal(next.scale,75)
  assert.equal(next.uiVolume,48)
  assert.deepEqual(profiles.select(next,'a'),active)
})
test('chords and numpad retain physical identity, privacy and blur clear contacts',()=>{
  assert.equal(keycaps.length,byCode.size)
  const input=createInteraction(),key=(code,down)=>input.accept({type:'key',code,down})
  key('Digit1',true);key('Numpad1',true);key('Digit1',false)
  assert.deepEqual([...input.frame('ink').keys],['Numpad1'])
  input.accept({type:'privacy',value:true});key('KeyA',true)
  input.accept({type:'pointer',buttons:1,x:1,y:1})
  assert.equal(input.frame('ink').keys.size,0);assert.equal(input.frame('ink').pointer.buttons,0)
  input.accept({type:'privacy',value:false});key('KeyA',true);input.accept({type:'reset'})
  assert.equal(input.frame('ink').keys.size,0)
})

test('existing profiles acquire eye controls and supported choices survive reload',()=>{
  const installed=[{...cats[0],eyeStyles:['gold','amber']}]
  assert.equal(normalize({},installed).eyeStyle,'gold')
  assert.equal(normalize({},installed).followEyes,true)
  const value=normalize({eyeStyle:'amber',followEyes:false},installed)
  assert.equal(normalize(value,installed).eyeStyle,'amber')
  assert.equal(normalize(value,installed).followEyes,false)
  assert.equal(normalize({eyeStyle:'missing'},installed).eyeStyle,'gold')
})
test('out-of-window gaze coordinates stay distinct from bounded mouse accessory travel',()=>{
  const input=createInteraction()
  input.accept({type:'pointer',x:7,y:-4,u:3,v:-1,buttons:0})
  assert.deepEqual(input.frame('pollen').pointer,{x:1,y:-1,u:3,v:-1,buttons:0})
  input.accept({type:'privacy',value:true})
  assert.deepEqual(input.frame('pollen').pointer,{x:0,y:0,buttons:0})
})
