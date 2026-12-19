import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { createPetWindow } from '../apps/desktop/main/pet-window.ts'
import { createPetRegistry } from '../apps/desktop/main/pet-registry.ts'
import { logicalFrame, windowFrame } from '../packages/engine/src/pet-frame.ts'
import { petSize } from '../packages/engine/src/settings.ts'
import huangyue from '../characters/huangyue/manifest.json' with {type:'json'}

const size = { width: 304, height: 231 }
const display = { workArea: { x: -1280, y: 10, width: 1280, height: 760 } }
const cursor = { x: -720, y: 410 }
const shape = [{ x: 30, y: 40, width: 190, height: 120 }]

function fixture({ win = true, pending = false, position = null, verticalPadding = 0 } = {}) {
  const messages = []
  const statuses = []
  const snapshots = []
  let hidden = false
  const screen = {
    getDisplayMatching: () => display,
    getDisplayNearestPoint: () => display,
    getCursorScreenPoint: () => cursor
  }
  const window = Object.assign(new EventEmitter(), {
    box: windowFrame({ x: position?.[0] ?? -800, y: position?.[1] ?? 330, ...size }, verticalPadding),
    getBounds() { return { ...this.box } },
    getContentBounds() { return this.getBounds() },
    getPosition() { return [this.box.x, this.box.y] },
    setBounds(box) { this.box = box },
    setShape(rects) { this.shape = rects },
    setIgnoreMouseEvents(value) { this.ignored = value },
    setAlwaysOnTop(on) { this.top = on },
    isDestroyed() { return false },
    isMinimized() { return false },
    isVisible() { return this.visible },
    showInactive() { this.visible = true },
    hide() { this.visible = false }
  })
  const pet = createPetWindow(window, { id: '1', cat: 'ginkgo', number: 1, dockEdge: null, pending, position }, {
    screen, win, verticalPadding, settings: {}, size: () => size, save: () => snapshots.push(pet.snapshot()),
    input: event => messages.push(event), hidden: () => hidden, statusChanged: () => statuses.push(pet.status)
  })
  return { window, pet, messages, snapshots, statuses, setHidden(value) { hidden = value } }
}

test('rapid put-away removes residents before acknowledgement even when closed arrives late',()=>{
  const changes=[]
  const registry=createPetRegistry(()=>changes.push(registry.residents().map(p=>p.id)))
  function add(id,deferred){
    const {pet,window}=fixture()
    pet.id=id
    window.webContents={}
    window.destroy=()=>{if(!deferred)window.emit('closed')}
    registry.register(pet)
    return pet
  }
  const first=add('one',true),second=add('two',false)
  registry.putAway(first)
  assert.deepEqual(registry.residents(),[second])
  assert.equal(registry.bySender.has(first.window.webContents),false)
  registry.putAway(second)
  registry.putAway(second)
  assert.deepEqual(registry.residents(),[])
  assert.equal(registry.bySender.size,0)
  const replacement=add('one',false)
  first.window.emit('closed')
  assert.deepEqual(registry.residents(),[replacement])
  assert.deepEqual(changes,[['two'],[]])
  replacement.window.emit('closed')
  assert.equal(registry.pets.size,0)
  assert.deepEqual(changes,[['two'],[],[]])
})

test('Windows leaves the arrival art unclipped while only the cat receives clicks',()=>{
  const {window,pet}=fixture()
  window.emit('ready-to-show')
  pet.region([],size.width,null,'loading')
  assert.equal(window.ignored,true)
  pet.region(shape,size.width,null,'arriving')
  assert.equal(pet.status,'visible')
  assert.deepEqual(window.shape,[])
  assert.equal(window.ignored,false)
  pet.macHit({x:window.box.x+1,y:window.box.y+1})
  assert.equal(window.ignored,true)
  pet.macHit(cursor)
  assert.equal(window.ignored,false)
  pet.region(shape,size.width,null,'ready')
  assert.deepEqual(window.shape,shape)
  pet.macHit({x:window.box.x+1,y:window.box.y+1})
  assert.equal(window.ignored,false)
})

test('a delivery extends the native mask and mouse hit test only until the letter is dismissed',()=>{
  const {pet,window}=fixture()
  window.emit('ready-to-show')
  pet.region(shape,size.width)
  const letter={x:238,y:60,width:56,height:56}
  const cursor={x:window.box.x+248,y:window.box.y+70}
  assert.equal(pet.over(cursor),false)
  pet.setLetter(letter)
  pet.region(shape,size.width)
  assert.deepEqual(window.shape,[...shape,letter])
  assert.equal(pet.over(cursor),true)
  pet.setLetter(null)
  assert.deepEqual(window.shape,shape)
  assert.equal(pet.over(cursor),false)
})

test('only a shown pet with a drawn frame counts as visible, including after retry and fullscreen',()=>{
  const {window,pet,statuses,setHidden}=fixture()
  assert.equal(pet.status,'loading')
  window.emit('ready-to-show')
  pet.region([],size.width,null,'loading')
  assert.equal(pet.status,'loading')
  pet.region(shape,size.width)
  pet.region(shape,size.width)
  setHidden(true)
  pet.visibility()
  setHidden(false)
  pet.visibility()
  window.hide()
  window.emit('hide')
  pet.visibility()
  pet.region([],size.width)
  pet.region(shape,size.width,null,'error')
  pet.region([],size.width,null,'loading')
  pet.region(shape,size.width)
  assert.deepEqual(statuses,['visible','fullscreen','visible','hidden','visible','hidden','error','loading','visible'])
  assert.ok(!('status' in pet.snapshot()))
})

test('placement previews do not push transient states to the panel',()=>{
  const {window,pet,statuses}=fixture({pending:true})
  window.emit('ready-to-show')
  pet.region(shape,size.width)
  assert.deepEqual(statuses,[])
  pet.finishPlacement(true)
  assert.equal(pet.status,'visible')
})

test('Huangyue keeps the original desktop frame throughout the size slider', () => {
  const {baseScale,verticalPadding} = huangyue
  for (let scale = 60; scale <= 160; scale++) {
    const box = {x:-1060,y:337,...petSize(scale,baseScale)}
    const padded = windowFrame(box,verticalPadding)
    assert.ok(box.y - padded.y > .22 * box.height)
    assert.deepEqual(logicalFrame(padded,verticalPadding),box)
    assert.equal(padded.y + padded.height/2,box.y + box.height/2)
  }
})

test('motion margins use native coordinates for hits and logical coordinates for dragging and docking', () => {
  const {pet,window,snapshots} = fixture({verticalPadding:huangyue.verticalPadding})
  assert.deepEqual(pet.bounds(),{x:-800,y:330,...size})
  pet.region([{x:65,y:7,width:50,height:25}],size.width)
  assert.equal(pet.over({x:-720,y:window.box.y+10}),true)
  assert.equal(pet.over({x:-720,y:340}),false)
  pet.gesture('start',cursor,true)
  pet.gesture('move',{x:-700,y:420},true)
  pet.gesture('end',{x:-700,y:420},true)
  assert.deepEqual(snapshots[0].position,[-780,340])
  pet.resize()
  assert.deepEqual(pet.bounds(),{x:-780,y:340,...size})
  pet.gesture('start',cursor,true)
  pet.gesture('end',{x:-720,y:80},true)
  assert.equal(pet.edge,'top')
  assert.equal(pet.bounds().y,display.workArea.y)
  assert.deepEqual(snapshots[1].position,[-780,display.workArea.y])
})

test('saved transparent margins survive the first measured frame and rounded OS bounds do not accumulate', () => {
  const { pet, window } = fixture({ position: [-1300, 120] })
  pet.constrain()
  assert.equal(window.box.x, -1280)
  assert.deepEqual(pet.snapshot().position, [-1300, 120])
  pet.region(shape, size.width)
  assert.equal(window.box.x, -1300)
  window.box.width++
  window.box.height++
  pet.constrain()
  assert.deepEqual(window.box, { x: -1300, y: 120, ...size })
})

test('a pending Windows pet stays click-through until dropped and rejects malformed shapes', () => {
  const { pet, window, messages } = fixture({ pending: true })
  pet.region(shape, size.width)
  assert.equal(window.ignored, true)
  assert.equal(pet.over(cursor), false)
  pet.gesture('start', cursor, true)
  assert.equal(pet.dragging, false)
  pet.finishPlacement(false)
  assert.equal(window.ignored, false)
  assert.equal(pet.over(cursor), true)
  assert.equal(window.top, false)
  for (const invalid of [null, [null], [{ ...shape[0], width: 0 }], [{ ...shape[0], x: 1.5 }], Array(8001).fill(shape[0])]) {
    pet.region(invalid, size.width)
    assert.deepEqual(window.shape, shape)
  }
  pet.region([], size.width)
  assert.equal(window.ignored, true)
  assert.deepEqual(messages, [])
})

test('macOS hit testing follows visible pixels, with fullscreen hiding applied before first show', () => {
  const { pet, window, setHidden } = fixture({ win: false })
  setHidden(true)
  window.emit('ready-to-show')
  assert.equal(window.visible, false)
  setHidden(false)
  pet.visibility()
  assert.equal(window.visible, true)
  pet.region(shape, size.width)
  assert.equal(window.ignored, false)
  pet.macHit({ x: window.box.x, y: window.box.y })
  assert.equal(window.ignored, true)
  pet.macHit(cursor)
  assert.equal(window.ignored, false)
  assert.equal(window.shape, undefined)
})

test('cancelled carrying releases the pose and a completed dock persists on the correct display', () => {
  const { pet, messages, snapshots } = fixture()
  pet.gesture('start', cursor, true)
  pet.gesture('move', { x: -700, y: 420 }, true)
  pet.gesture('cancel', cursor, true)
  assert.deepEqual(messages, [
    { type: 'carry', phase: 'start', dx: 20, dy: 10 }, { type: 'carry', phase: 'end' }
  ])
  assert.equal(snapshots.length, 1)
  pet.gesture('start', cursor, true)
  pet.gesture('end', { x: -1250, y: 410 }, true)
  assert.equal(pet.dragging, false)
  assert.equal(pet.edge, 'left')
  assert.equal(messages.at(-1).type, 'edge')
  assert.equal(snapshots[1].dockEdge, 'left')
  assert.deepEqual(snapshots[1].position, [-1280, 340])
})
