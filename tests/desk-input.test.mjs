import test from 'node:test'
import assert from 'node:assert/strict'
import {createInteraction} from '../packages/engine/src/interaction.ts'
import {bindDeskInput} from '../packages/engine/src/desk-input.ts'
import {createCarry} from '../characters/ginkgo/carry.js'
import {typingSession} from '../characters/ginkgo/art/desk/typing.js'
import {mouseSession} from '../characters/ginkgo/art/desk/mouse.js'
import {Vector3,Group,Object3D,AnimationClip,NumberKeyframeTrack} from 'three'
import {bindAssetDesk} from '../packages/renderer-three/src/asset-desk.js'
import * as native from '../apps/desktop/main/physical-keys.ts'

test('native positions preserve side, physical layout and keypad identity',()=>{
  assert.deepEqual(native.keycaps('28,284,29,285,36','win32'),['Enter','NumpadEnter','ControlLeft','ControlRight','KeyJ'])
  assert.deepEqual(native.keycaps('36,76,59,62,38','darwin'),['Enter','NumpadEnter','ControlLeft','ControlRight','KeyJ'])
})

function desk(){
  const key={top:new Vector3(.24,.05,.14),width:.06,depth:0}
  return {keys:new Map([['KeyJ',key]]),seat:{x:.23,z:.13},travel:.01,press(k,d){k.depth=d},
    indexMouse:{pose(x,z,l,r,out){out.set(x,.06,z)}}}
}
test('landing takes the typing-ready pose and waits for fresh desk input',()=>{
  for(const roll of [.2,.8]){
    const props=desk(),carry=createCarry(()=>roll),input=createInteraction()
    const binding=bindDeskInput(typingSession(props,'centered'),mouseSession(props))
    let now=0,impacts=0
    const pointer=(buttons,moved)=>input.accept({type:'pointer',x:.3,y:.4,buttons,moved,desk:{x:.3,y:.4,buttons}},now)
    function step(){
      now+=1000/30;carry.advance(1/30)
      if(carry.takeImpact())impacts++
      return binding.advance(carry.deskFrame(input.frame('',now)),1/30)
    }
    pointer(1,true)
    for(let i=0;i<30;i++)step()
    assert.ok(step().pointing.mouse.reach>.95)
    carry.drag('start',8,0,230)
    for(let i=0;i<20;i++)step()
    carry.drag('end');binding.reset(true)
    const ready=typingSession(props,'centered').step(0)
    input.accept({type:'caps',codes:['KeyJ']})
    while(carry.motion.active){
      pointer(1,true)
      const {pointing,typing}=step()
      assert.equal(pointing.mouse.reach,0);assert.deepEqual(typing,ready)
    }
    assert.equal(impacts,1);assert.equal(carry.takeImpact(),0)
    pointer(0,false)
    for(let i=0;i<60;i++)assert.equal(step().pointing.mouse.reach,0)
    input.accept({type:'caps',codes:[]});input.accept({type:'caps',codes:['KeyJ']})
    const typing=step()
    assert.equal(typing.typing.lanes.length,1);assert.equal(typing.pointing.mouse.reach,0)
    pointer(1,false);pointer(0,false)
    assert.ok(step().pointing.mouse.reach>0)
  }
})
test('a complete tap between frames reaches the authored cap in each posture',()=>{
  for(const style of ['upright','centered','teleport']){
    const props=desk(),d=bindDeskInput(typingSession(props,style),mouseSession(props)),input=createInteraction()
    input.accept({type:'caps',codes:['KeyJ']});input.accept({type:'caps',codes:[]})
    let peak=0
    for(let i=0;i<100;i++){d.advance(input.frame(''),1/60);peak=Math.max(peak,props.keys.get('KeyJ').depth)}
    assert.ok(peak>.98);assert.equal(props.keys.get('KeyJ').depth,0)
  }
})
test('desktop and focused pad share contacts, privacy discards pending animation and clicks',()=>{
  const input=createInteraction(),props=desk(),d=bindDeskInput(typingSession(props,'upright'),mouseSession(props))
  input.accept({type:'caps',codes:['KeyJ']});input.accept({type:'key',code:'KeyJ',down:true})
  input.accept({type:'padReset'})
  const f=input.frame('');assert.deepEqual(f.transitions,[{type:'key',code:'KeyJ',down:true}]);d.advance(f,.03)
  for(const buttons of [1,0])input.accept({type:'pointer',x:0,y:0,buttons,desk:{x:.5,y:-.2,buttons}})
  let depth=0
  for(let i=0;i<70;i++){const state=d.advance(input.frame(''),1/60);depth=Math.max(depth,state.pointing.mouse.left)}
  assert.ok(depth>.95)
  input.accept({type:'privacy',value:true});input.accept({type:'caps',codes:['KeyJ']})
  const state=d.advance(input.frame(''),1/30)
  assert.equal(state.typing.lanes.length,0);assert.equal(state.pointing.mouse.reach,0)
})

test('an asset-only cat binds named keycaps, clips and switches without custom input code',()=>{
  const model=new Group()
  const part=name=>{const n=new Object3D();n.name=name;model.add(n);return n}
  const paw=part('Paw'),cap=part('NamedCap'),mount=part('Mouse'),button=part('Left')
  const clip=new AnimationClip('TapA',.3,[new NumberKeyframeTrack('Paw.position[y]',[0,.3],[0,1])])
  const rig=bindAssetDesk(model,[clip],{keyboard:{nodes:{KeyA:'NamedCap'},clips:{KeyA:'TapA'},depth:.01},mouse:{node:'Mouse',left:'Left'}})
  const input=createInteraction()
  input.accept({type:'caps',codes:['KeyA']});input.accept({type:'pointer',x:.5,y:.5,buttons:1})
  rig.frame(.1,input.frame(''))
  assert.equal(cap.position.y,-.01);assert.ok(paw.position.y>.3)
  assert.equal(mount.position.x,.02);assert.equal(button.position.y,-.002)
  input.accept({type:'reset'});rig.frame(.1,input.frame(''))
  assert.equal(cap.position.y,0);assert.equal(button.position.y,0);assert.equal(mount.position.x,0)
  rig.dispose()
})
