import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {AnimationMixer,Group,OrthographicCamera,PropertyBinding,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {idleAt,idleRig,idleRound} from '../characters/ginkgo/art/idle.js'
import {bindTypingRig} from '../characters/ginkgo/art/desk/typing-rig.js'
import {typingSession} from '../characters/ginkgo/art/desk/typing.js'
import {mouseSession} from '../characters/ginkgo/art/desk/mouse.js'
import {bindPickup} from '../characters/ginkgo/art/pickup-rig.js'
import {createCarry} from '../characters/ginkgo/carry.js'
import {bindEdgePeek} from '../characters/ginkgo/edge-peek.js'
import {frameDesk} from '../characters/ginkgo/art/desk/view.js'

async function seatedRig(){
  const loader=new GLTFLoader()
  async function asset(name){
    const data=await readFile(new URL('../characters/ginkgo/art/ginkgo-face-'+name+'.glb',import.meta.url))
    return loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  }
  const [sit,run]=await Promise.all([asset('sit'),asset('run')])
  const root=sit.scene,mixer=new AnimationMixer(root),clip=sit.animations.find(c=>c.name==='SoftSitSlow')
  const coat=PropertyBinding.sanitizeNodeName('Ginkgo | torso and four paws')
  const pickup=bindPickup(root,root.getObjectByName(coat))
  const action=mixer.clipAction(clip);action.play();action.paused=true;action.time=clip.duration;mixer.update(0)
  root.updateMatrixWorld(true);run.scene.updateMatrixWorld(true)
  const idle=idleRig(root,root.getObjectByName(coat),run.scene.getObjectByName(coat))
  const rig=bindTypingRig(root,root.getObjectByName('Ginkgo seated idle coat'))
  const desk={seat:{x:.228,z:.133},travel:.009,press(){},indexMouse:{pose(x,z,l,r,out){out.set(x-.294,.06,z-.139)}},
    keys:new Map([['KeyJ',{top:new Vector3(.2,.06,.08),width:.05}],['Escape',{top:new Vector3(.52,.06,.16),width:.05}]])}
  return {root,rig,desk,pickup,idle}
}

test('the seated idle round drives and releases the authored ear morphs at the desk',async()=>{
  const {root,rig,desk,idle}=await seatedRig()
  const round=idleRound(undefined,()=>.35),keyboard=typingSession(desk,'upright')
  const ears=round.gestures.filter(e=>e.kind==='ear')
  assert.equal(ears.length,3)
  for(const event of ears){
    const time=event.start+.24*event.duration,pose=idleAt(30+time,round,time)
    const mesh=root.getObjectByName(pose.ear.index?'Ginkgo_Ear_Fold_L':'Ginkgo_Head')
    const ids=Object.entries(mesh.morphTargetDictionary).filter(([name])=>name.startsWith('Pinna ')).map(([,id])=>id)
    const read=()=>ids.map(id=>mesh.morphTargetInfluences[id]),before=read()
    idle.apply(time,pose,false);rig.apply(keyboard.step(1/30),1/30,'upright')
    assert.ok(read().some((v,i)=>Math.abs(v-before[i])>.01))
    rig.restore();idle.restore()
    assert.deepEqual(read(),before)
  }
})

test('the two ears twitch in sequence on all four edges without displacing the settled grips',async()=>{
  const {root}=await seatedRig()
  const peek=bindEdgePeek(root,()=>.5)
  const ears=['Ginkgo_Head','Ginkgo_Ear_Fold_L'].map(name=>{
    const mesh=root.getObjectByName(name)
    const ids=Object.entries(mesh.morphTargetDictionary).filter(([key])=>key.startsWith('Pinna ')).map(([,id])=>id)
    return ()=>ids.map(id=>mesh.morphTargetInfluences[id])
  })
  const base=ears.map(read=>read())
  const paws=['ForePawL','ForePawR'].map(name=>root.getObjectByName(name))
  for(const side of ['left','right','top','bottom']){
    const camera=new OrthographicCamera(-1,1,1,-1,.01,20)
    peek.begin(camera,side)
    const peaks=[0,0],peakTimes=[0,0]
    let grip,checkedRelease=false
    for(let frame=1;frame<=110;frame++){
      const t=frame/60
      peek.apply(camera,1/60)
      const weights=ears.map((read,i)=>Math.max(...read().map((w,k)=>Math.abs(w-base[i][k]))))
      for(let i=0;i<2;i++)if(weights[i]>peaks[i]){peaks[i]=weights[i];peakTimes[i]=t}
      if(t<.70)assert.deepEqual(weights,[0,0])
      if(t>.6){
        const contact=paws.map(p=>p.getWorldPosition(new Vector3()))
        grip??=contact
        assert.ok(contact.every((p,i)=>p.distanceTo(grip[i])<1e-8))
      }
      peek.restore()
      assert.deepEqual(ears.map(read=>read()),base)
      if(!checkedRelease && Math.max(...weights)>.25){
        peek.leave(camera)
        peek.release(camera,.04)
        const fade=ears.map((read,i)=>Math.max(...read().map((w,k)=>Math.abs(w-base[i][k]))))
        assert.ok(Math.max(...fade)>0 && Math.max(...fade)<Math.max(...weights))
        peek.restoreRelease(camera)
        assert.deepEqual(ears.map(read=>read()),base)
        checkedRelease=true
      }
    }
    const lead=side==='left'?0:1
    assert.ok(checkedRelease && peaks[lead]>.5 && peaks[1-lead]>.25,side)
    assert.ok(peakTimes[1-lead]-peakTimes[lead]>.20,side)
  }
})

test('returning from any screen edge leaves the visible keyboard stationary',async()=>{
  const {root}=await seatedRig()
  const peek=bindEdgePeek(root),camera=new OrthographicCamera(-1,1,1,-1,.01,20),board=new Group()
  const corner=()=>board.localToWorld(new Vector3(.53,.08,.18)).project(camera)
  for(const side of ['left','right','top','bottom']){
    frameDesk(camera,board)
    peek.begin(camera,side)
    peek.apply(camera,.6)
    peek.restore()
    peek.leave(camera)
    frameDesk(camera,board,.3,.08)
    const home=corner()
    for(const t of [.225,.25,.31,.34]){
      peek.release(camera,t,board)
      const at=corner()
      assert.ok(Math.hypot(at.x-home.x,at.y-home.y)<1e-6,side)
      peek.restoreRelease(camera)
      assert.ok(corner().distanceTo(home)<1e-6,side)
    }
  }
})

test('same-side chords keep both paws on their own caps in either press order',async()=>{
  const {root,rig,desk}=await seatedRig()
  // Cap centres and widths in the mounted keyboard's world coordinates.
  for(const [code,x,z,width] of [
    ['KeyW',.471858,.045822,.051184],['KeyA',.509454,-.010189,.051184],
    ['Digit1',.555523,.095479,.051184],['Escape',.598767,.147254,.078131],
    ['ArrowLeft',-.049308,-.102499,.050069],['ArrowRight',-.157095,-.09685,.050069],
    ['Power',-.128793,.185384,.078131],['Backspace',-.118144,.130784,.105078]
  ])desk.keys.set(code,{top:new Vector3(x,.066772,z),width})
  const shoulders=['L','R'].map(side=>root.getObjectByName('ShoulderGlide'+side))
  const rest=shoulders.map(b=>b.position.clone())
  for(const style of ['upright','centered','teleport']){
    for(const [a,b] of [['KeyW','KeyA'],['Digit1','Escape'],['ArrowLeft','ArrowRight'],['Power','Backspace']]){
      for(const [first,second] of [[a,b],[b,a]])for(const delay of [0,.13,.65]){
        const keyboard=typingSession(desk,style)
        rig.resetBlend()
        keyboard.down(first)
        if(delay)keyboard.step(delay)
        keyboard.down(second)
        const state=keyboard.step(.55)
        rig.apply(state,1/30,style)
        const contacts=rig.contacts(),label=[style,first,second,delay].join(' ')
        assert.equal(state.lanes.length,2)
        assert.ok(contacts.L[0]>contacts.R[0],label)
        for(const lane of state.lanes){
          assert.ok(lane.goal.distanceTo(new Vector3(...contacts[lane.actor]))<1e-6,label)
          assert.ok(Math.abs(lane.goal.x-lane.key.top.x)<lane.key.width/2,label)
        }
        shoulders.forEach((b,i)=>assert.ok(b.position.distanceTo(rest[i])<.067001,label))
        rig.restore()
        keyboard.up(first)
        assert.deepEqual(keyboard.step(.35).lanes.map(s=>s.code),[second])
      }
    }
  }
})

test('the seated pelvis and both hind paws keep the same world position across desk poses',async()=>{
  const {root,rig,desk}=await seatedRig(),mouse=mouseSession(desk)
  let reference
  function frame(state,source){
    rig.apply(state,1/60,source)
    const supports=rig.supports().flat()
    reference??=supports
    supports.forEach((value,i)=>assert.ok(Math.abs(value-reference[i])<1e-7,source+' displaced a seated support'))
    const contacts=['ForePawL','ForePawR'].flatMap(name=>root.getObjectByName(name).getWorldPosition(new Vector3()).toArray())
    assert.ok(contacts.every(Number.isFinite))
    rig.restore()
    return contacts
  }
  for(const style of ['upright','centered','teleport']){
    const keyboard=typingSession(desk,style)
    frame(keyboard.step(1/60),style)
    keyboard.down('KeyJ')
    for(let i=0;i<55;i++)frame(keyboard.step(1/60),style)
    keyboard.up('KeyJ');keyboard.down('Escape')
    for(let i=0;i<40;i++)frame(keyboard.step(1/60),style)
    mouse.move(-.6,.2,1)
    for(let i=0;i<45;i++)frame(mouse.step(1/60),'mouse')
    const before=frame(mouse.step(1/60),'mouse')
    const after=frame(keyboard.step(1/60),style)
    assert.ok(Math.hypot(...after.map((v,i)=>v-before[i]))<.012,'paw jumped on mouse-to-key handoff')
    keyboard.up('Escape')
    for(let i=0;i<80;i++)frame(keyboard.step(1/60),style)
    mouse.reset()
  }
})

test('pickup leaves and returns to the displayed desk pose in both grips',async()=>{
  const {root,rig,desk,pickup}=await seatedRig()
  const camera=new OrthographicCamera(-1,1,1,-1,.01,20),props=new Group()
  const joints=['Pelvis','Head','ForePawL','ForePawR','HindPawL','HindPawR'].map(n=>root.getObjectByName(n))
  const projected=p=>{p.project(camera);return [352*p.x,267.5*p.y]}
  const pose=()=>joints.map(b=>projected(b.getWorldPosition(new Vector3())))
  const board=()=>[[-.35,.06,-.15],[.52,.09,.13]].map(p=>projected(props.localToWorld(new Vector3(...p))))
  const gap=(a,b)=>Math.max(...a.map(([x,y],i)=>Math.hypot(x-b[i][0],y-b[i][1])))
  for(const style of ['upright','centered','teleport','mouse']){
    const session=style==='mouse'?mouseSession(desk):typingSession(desk,style)
    if(style==='mouse')session.move(.5,.2,1)
    else session.down('KeyJ')
    let work
    for(let i=0;i<40;i++)work=session.step(1/60)
    for(const roll of [.2,.8]){
      const carry=createCarry(()=>roll),m=carry.motion
      rig.resetBlend();rig.apply(work,1/60,style);frameDesk(camera,props)
      const seated=pose(),keyboard=board();rig.restore()
      carry.drag('start',8,3,231)
      function sample(){
        props.position.set(0,0,0);props.scale.setScalar(1)
        rig.apply(work,1/60,style)
        const extension=Math.max(0,Math.min(1,m.hang.x))
        rig.releaseForPickup(extension);pickup.apply(m,carry.grip,0,desk.seat)
        frameDesk(camera,props,extension,m.height.x)
        const points=pose()
        assert.ok(gap(board(),keyboard)<1e-6,'desk moved under the cat')
        pickup.restore();rig.restore()
        return points
      }
      carry.advance(.09)
      assert.ok(gap(sample(),seated)<1e-4,'pickup changed the starting pose')
      carry.advance(1/120)
      const first=sample(),planted=[0,1,4,5]
      assert.ok(gap(planted.map(i=>first[i]),planted.map(i=>seated[i]))<3,'the head or haunches jumped on lift-off')
      for(let i=0;i<50;i++)m.advance(1/60)
      assert.ok(gap(sample(),seated)>15,'the cat did not lift')
      carry.drag('end')
      m.advance(.10)
      const falling=sample()
      carry.drag('start',0,0,231)
      assert.ok(gap(sample(),falling)<1e-4,'re-grabbing reset the pose')
      carry.drag('end')
      for(let i=0;i<180&&m.active;i++)m.advance(1/60)
      assert.ok(!m.active)
      assert.ok(gap(sample(),seated)<.5,'landing jumped back to the desk')
    }
  }
})
