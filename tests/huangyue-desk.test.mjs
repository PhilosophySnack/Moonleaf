import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sampleAction,createDeskInput,KEY_LAYOUT,configureRig} from '../characters/huangyue/art/动作/actions.mjs'
import {world,len,sub} from '../characters/huangyue/art/动作/limbs.mjs'
import {BOARD_SCALE,BOARD_DEPTH,KEYBOARD_ORIGIN} from '../characters/huangyue/art/动作/keyboard-layout.mjs'
import {mouseContact} from '../characters/huangyue/art/动作/mouse-contact.mjs'

configureRig(JSON.parse(readFileSync(new URL('../characters/huangyue/art/rig.json',import.meta.url))))
const poses=['typeUpright','typeLean','typeHop']

test('both elbows follow a continuous arc onto the ledge and land on the grips',()=>{
  let previous=sampleAction('edge',0,{})
  for(let i=1;i<=60;i++){
    const frame=sampleAction('edge',i/120,{})
    for(const side of ['L','R']){
      const joint='foreLower.'+side
      assert.ok(len(sub(world(frame,joint).p,world(previous,joint).p))<.021,side+' '+i)
      if(i>=48){
        const pad=frame.contacts['fore.'+side]
        assert.ok(pad.support&&pad.error<1e-6)
      }
    }
    previous=frame
  }
})

test('typing stays inside the shoulder reach budget and keeps the paws in order',()=>{
  for(const codes of [['KeyW','KeyA'],['KeyA','KeyW'],['ShiftLeft','KeyA'],['ArrowLeft','ArrowUp'],
    ['KeyJ','Enter'],['Backquote','ArrowRight'],['Escape','Power'],['Enter','Backspace']]){
    for(const delay of [0,.13,.4]){
      const input=createDeskInput()
      input.key(codes[0],true,0)
      input.key(codes[1],true,delay)
      const desk=input.sample(delay+.45)
      const left=desk.strokes.find(s=>s.actor==='L'),right=desk.strokes.find(s=>s.actor==='R')
      assert.ok(left.target[0]>=right.target[0],codes.join('+'))
      if(codes.includes('KeyW'))assert.ok(left.target[0]-right.target[0]>.06)
      for(const stroke of desk.strokes){
        const cap=KEY_LAYOUT.find(k=>k.code===stroke.code)
        assert.ok(Math.abs(stroke.target[0]-cap.x)<cap.width/2)
      }
      for(const pose of poses){
        const frame=sampleAction(pose,delay+.45,{desk})
        for(const side of ['L','R']){
          const travel=frame.bones['scapula.'+side]?.t??[0,0,0]
          assert.ok(len(travel)<.04,pose+' '+codes.join('+'))
          const contact=frame.contacts['fore.'+side]
          assert.ok(contact.support&&contact.error<1e-6)
        }
      }
      input.key(codes[0],false,delay+.46)
      assert.equal(input.sample(delay+.75).keys[codes[1]],1)
      input.key(codes[1],false,delay+.76)
      assert.equal(input.sample(delay+1.1).strokes.length,0)
    }
  }
})

test('rapid changes keep the elbows on a continuous arc through key handoffs',()=>{
  for(const pose of poses)for(const [a,b] of [['ArrowLeft','ArrowUp'],['KeyJ','Enter'],['KeyW','KeyA']]){
    const input=createDeskInput()
    const events=[[0,a,true],[.065,a,false],[.24,b,true],[.56,b,false]]
    let previous
    for(let i=0;i<=54;i++){
      const t=i/60
      while(events.length&&events[0][0]<=t){
        const [at,key,down]=events.shift()
        input.key(key,down,at)
      }
      const frame=sampleAction(pose,t,{desk:input.sample(t)})
      for(const side of ['L','R']){
        const elbow='foreLower.'+side
        if(previous){
          // A flip can move the elbow by two upper-arm lengths in one frame.
          assert.ok(len(sub(world(frame,elbow).p,world(previous,elbow).p))<.06,pose+' '+a+' '+b+' '+t)
        }
        assert.ok(frame.contacts['fore.'+side].error<1e-6)
      }
      previous=frame
    }
  }
})

test('Huangyue lands on the pressed cap of the shared 78-key model in all typing poses',()=>{
  const glb=readFileSync(new URL('../assets/keyboard-study.glb',import.meta.url))
  const {nodes,meshes,accessors}=JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)))
  const board=nodes.find(n=>n.name==='Keyboard Study')
  const caps=board.children.map(i=>nodes[i]).filter(n=>n.name!=='Housing')
  assert.equal(caps.length,78)
  assert.deepEqual(caps.map(c=>c.name).sort(),KEY_LAYOUT.map(k=>k.code).sort())
  for(const key of KEY_LAYOUT){
    const cap=caps.find(c=>c.name===key.code)
    const shell=cap.children.map(i=>meshes[nodes[i].mesh].primitives[0]).find(p=>p.attributes.COLOR_0!=null)
    const {min,max}=accessors[shell.attributes.POSITION]
    const input=createDeskInput()
    input.key(key.code,true,0)
    const desk=input.sample(.5)
    for(const pose of poses){
      const {props,contacts}=sampleAction(pose,.5,{desk})
      const paw=contacts['fore.'+props.strokes[0].actor]
      assert.equal(props.keys[key.code],1)
      assert.ok(paw.error<1e-6)
      assert.ok(Math.abs(paw.actual[1]-(key.y-key.travel))<1e-6)
      for(const axis of [0,2]){
        const mm=(KEYBOARD_ORIGIN[axis]-paw.actual[axis])/(axis===0?BOARD_SCALE:BOARD_DEPTH)
        assert.ok(mm>min[axis]&&mm<max[axis],pose+' '+key.code)
      }
    }
    input.key(key.code,false,.51)
    assert.equal(input.sample(1).strokes.length,0)
  }
})

test('Huangyue can reach same-side chords and both far corners of the wider keyboard',()=>{
  for(const codes of [['ShiftLeft','KeyA'],['KeyW','KeyA'],['ArrowLeft','ArrowUp'],['Escape','Power']]){
    const input=createDeskInput()
    for(const code of codes)input.key(code,true,0)
    const desk=input.sample(.6)
    for(const pose of poses){
      const {contacts,props}=sampleAction(pose,.6,{desk})
      for(const code of codes){
        assert.equal(props.keys[code],1)
        const stroke=props.strokes.find(s=>s.code===code)
        const contact=contacts['fore.'+stroke.actor]
        assert.ok(contact.support && contact.error<1e-6,pose+' '+codes.join('+'))
      }
    }
  }
})

test('Huangyue tracks the moving mouse surface through left, right and simultaneous presses',()=>{
  for(const x of [-1,0,1])for(const z of [-1,0,1])for(const buttons of [0,1,2,3]){
    const input=createDeskInput()
    input.mouse(x,z,buttons,0)
    const desk=input.sample(.6)
    const {props,contacts}=sampleAction('mouse',.6,{desk})
    assert.equal(props.mouse.left,buttons&1)
    assert.equal(props.mouse.right,buttons>>1)
    const target=mouseContact(desk.mouse)
    assert.ok(contacts['fore.R'].actual.every((v,i)=>Math.abs(v-target[i])<1e-6))
    input.mouse(x,z,0,.7)
    const released=input.sample(1).mouse
    assert.equal(released.left+released.right,0)
  }
})
