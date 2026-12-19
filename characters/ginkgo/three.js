import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import loadPoses from 'virtual:ginkgo-poses'
import {bindFace,createFaceFollow,blinkPulse} from './art/face.js'
import {ginkgoEyeStyle} from './eyes.js'
import {makePaint} from './art/paint.js'
import {bodyTouch} from './art/body-touch.js'
import {applyDeskEars,idleAt,idleDuration,idleRig,idleRound} from './art/idle.js'
import {bindStretch,stretchDuration} from './art/stretch.js'
import {bindBellyRub,bellyRubDuration,approachAt} from './art/belly-rub.js'
import {stretchChestPigment} from './art/chest-pigment.js'
import {bindLoaf,loafDuration,loafLoopStart} from './art/loaf.js'
import {createCarry} from './carry.js'
import {bindPickup} from './art/pickup-rig.js'
import {createLandingDust} from './art/landing-dust.js'
import {loadDesk} from './art/desk/placement.js'
import {frameDesk} from './art/desk/view.js'
import {typingSession} from './art/desk/typing.js'
import {mouseSession} from './art/desk/mouse.js'
import {bindTypingRig} from './art/desk/typing-rig.js'
import {bindDeskInput} from '../../packages/engine/src/desk-input.ts'
import {createIdlePlayback} from '../../packages/engine/src/idle-playback.ts'
import {createDeskEars} from '../../packages/engine/src/desk-ears.ts'
import {bindEdgePeek} from './edge-peek.js'
import {bindTissue} from './soft-tissue.js'
import {bindWalk} from './walk.js'
import {ginkgoWalk} from '../../packages/engine/src/cat-walk.ts'
import {loadSolidTemplates} from './art/tissue/tissue-solid.js'
import templateUrl from './art/tissue/ginkgo-tissue-adaptive.bin?url'

const clips={new:'SoftSitSlow',quick:'SoftSitQuick',rise:'SoftRise',run:'SoftGallop',ears:'EarStudy',sleep:'SleepWake'}
const seated=new Set(['touch','idle','pickup','hen','loaf','edge'])
const runModes=new Set(['stand','run','walk','ears'])
const durations={stand:4,walk:4*ginkgoWalk.period,stretch:stretchDuration,belly:bellyRubDuration,loaf:loafDuration,hen:loafDuration}
const quietSeat={gestures:[],tails:[]}
const deskModes=new Set(['touch','idle','pickup'])
const idleSequences=[['loaf'],['sleep'],['rise','stretch','belly'],['rise','run','quick']]

export async function mount(canvas,_mode,viewer){
  const loader=new GLTFLoader()
  const [[sit,run],desk,templates]=await Promise.all([loadPoses(loader),loadDesk(loader),loadSolidTemplates(templateUrl)])
  const sleepKeys=sit.parser.json.animations.find(clip=>clip.name===clips.sleep).extras.attention
  function sleepAttention(t){
    for(let i=1;i<sleepKeys.length;i++){
      const [end,b]=sleepKeys[i]
      if(t>end)continue
      const [start,a]=sleepKeys[i-1],u=Math.max(0,(t-start)/(end-start))
      return a+(b-a)*u*u*(3-2*u)
    }
    return sleepKeys.at(-1)[1]
  }
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true})
  renderer.setSize(704,535,false);renderer.setClearColor(0,0)
  const scene=new THREE.Scene(),root=sit.scene,materials=new Set(),paints=new Map()
  const light=new THREE.Vector3(-.22,.87,.78)
  const pigment=stretchChestPigment(root,light)
  const coatName=THREE.PropertyBinding.sanitizeNodeName('Ginkgo | torso and four paws')
  const coat=root.getObjectByName(coatName),runCoat=run.scene.getObjectByName(coatName)
  const rigs=[sit,run].map(asset=>{
    scene.add(asset.scene)
    asset.scene.traverse(n=>{
      if(!n.isMesh)return
      const original=n.material
      materials.add(original)
      if(!paints.has(original))paints.set(original,makePaint(original,light))
      n.material=paints.get(original);n.frustumCulled=false
    })
    return {mixer:new THREE.AnimationMixer(asset.scene),face:bindFace(asset),asset}
  })
  const drawTissue=bindTissue(templates,[runCoat,coat])
  const walk=bindWalk(run.scene)
  const stretch=bindStretch(root,runCoat),belly=bindBellyRub(root,stretch)
  const camera=new THREE.OrthographicCamera(-.89,.89,.68,-.68,.01,20)
  // The showcase may orbit a copy. The animation still owns its original camera.
  const display=viewer?.camera??camera
  const touch=bodyTouch(canvas,display,root),carry=createCarry(),motion=carry.motion
  const playback=createIdlePlayback(idleSequences)
  const deskEars=createDeskEars()
  const pickup=bindPickup(root,coat)
  const dust=createLandingDust(),dustMap=new THREE.CanvasTexture(dust.stamp)
  dustMap.colorSpace=THREE.SRGBColorSpace
  const puffs=Array.from({length:14},()=>{
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:dustMap,transparent:true,depthWrite:false}))
    sprite.visible=false;scene.add(sprite);return sprite
  })
  function paintPuff(i,x,y,z,size,opacity){
    const sprite=puffs[i]
    sprite.visible=true;sprite.position.set(x,y,z);sprite.scale.setScalar(size);sprite.material.opacity=opacity
  }
  const sleepingHead=root.getObjectByName('Ginkgo_Head'),headOnScreen=new THREE.Vector3()
  sleepingHead.geometry.computeBoundingSphere()
  scene.add(desk.group)
  let keyboard,deskInput,style,finish,typingRig,overCat=false
  const mouse=mouseSession(desk)
  const capsToRestore=new Set()
  function clearDesk(keepMousePosition=false){
    deskInput?.reset(keepMousePosition)
    for(const cap of capsToRestore)desk.press(cap,0)
    capsToRestore.clear()
  }
  function deskPose(dt,s){
    if(s.typingStyle!==style||!keyboard){
      clearDesk();style=s.typingStyle
      keyboard=typingSession(desk,style)
      deskInput=bindDeskInput(keyboard,mouse)
    }
    for(const cap of capsToRestore)desk.press(cap,0)
    capsToRestore.clear()
    const frame=carry.deskFrame(overCat?{...s,mouseIntent:false,mouseActive:false,transitions:s.transitions.filter(e=>e.type!=='buttons')}:s)
    const {typing,pointing}=deskInput.advance(frame,dt)
    // Physical contact moves the cap immediately, even when all three effectors are occupied.
    for(const code of frame.keys){
      const cap=desk.keys.get(code)
      if(cap){desk.press(cap,1);capsToRestore.add(cap)}
    }
    const usingMouse=pointing.mouse.reach>0&&!typing.lanes.some(lane=>lane.actor==='R')
    if(usingMouse&&typing.lanes.length){
      return {...pointing,lanes:typing.lanes,activity:Math.max(typing.activity,pointing.activity)}
    }
    return usingMouse?pointing:typing
  }
  const deskFace={}
  function aimDeskFace(pose,state,dt){
    const target={attention:1-.93*state.activity,pitch:.19*state.activity,yaw:.09*state.head,
      tilt:-.065*state.head,eyeX:.23*state.sway,eyeY:-.48*state.activity}
    if(state.centered){
      target.yaw+=.10*state.leanSide;target.eyeX+=.42*state.leanSide
      if(state.upright){
        target.pitch=.16*state.activity-.07*state.leanForward
        target.eyeY+=.12*state.leanForward
      }else{
        target.attention=0;target.pitch=.14+.045*state.activity-.10*state.leanForward
        target.eyeY=-.70+.16*state.leanForward
      }
    }
    const weight=1-Math.exp(-dt/.065)
    for(const key of ['pitch','yaw','tilt','eyeX','eyeY','attention']){
      deskFace[key]=THREE.MathUtils.lerp(deskFace[key]??target[key],target[key],weight)
      if(key==='attention')pose[key]*=deskFace[key]
      else pose[key]+=deskFace[key]
    }
  }
  const tracking=createFaceFollow(),wanted=new THREE.Vector2(),ndc=new THREE.Vector2()
  const plane=new THREE.Plane(),ray=new THREE.Raycaster(),eyeCenter=new THREE.Vector3(),point=new THREE.Vector3()
  function gazeTarget(s){
    if(!s.followEyes||s.private)return wanted.set(0,0)
    if(s.pointer.buttons)return wanted
    if(s.pointer.u===undefined)return wanted.set(s.pointer.x,-s.pointer.y)
    const anchor=active.face.attachment
    anchor.localToWorld(eyeCenter.set(0,.68,-.05))
    plane.setFromNormalAndCoplanarPoint(display.getWorldDirection(point),eyeCenter)
    ray.setFromCamera(ndc.set(2*s.pointer.u-1,1-2*s.pointer.v),display)
    if(!ray.ray.intersectPlane(plane,point))return wanted.set(0,0)
    anchor.worldToLocal(point)
    return wanted.set(Math.tanh(point.x/.18),Math.tanh((point.y-.68)/.14))
  }
  let mode,active,action,time=0,age=0,duration=0,round=idleRound(),tissueSeek=true
  let blinkStart=-Infinity,nextBlink=3.4+Math.random()*2.2
  let idle,loaf,peek,releaseAge=Infinity,demo=false,privateLast=false,seatMode='touch',seatTime=0,gestureTime=0

  function select(id,automatic=false){
    if(!seated.has(id)&&!clips[id]&&!(id in durations))return
    tissueSeek=true
    touch.reset();overCat=false;idle?.setVisible(false);motion.reset();demo=false
    deskEars.reset()
    action?.stop()
    const atDesk=deskModes.has(id)
    if(!atDesk)dust.clear()
    if(!(atDesk&&deskModes.has(mode))){
      clearDesk(automatic);typingRig?.resetBlend();seatTime=0;seatMode='touch'
    }
    if(id==='touch'||id==='idle')seatMode=id
    mode=id;canvas.dataset.action=id;delete canvas.dataset.carry;delete canvas.dataset.grip;time=0
    run.scene.visible=runModes.has(id);root.visible=!run.scene.visible
    active=rigs[Number(run.scene.visible)]
    const clipName=seated.has(id)?clips.new:clips[id]
    const clip=clipName&&THREE.AnimationClip.findByName(active.asset.animations,clipName)
    action=clip?active.mixer.clipAction(clip):null
    if(action){
      action.reset().setLoop(THREE.LoopOnce,1);action.clampWhenFinished=true;action.play()
      action.paused=true;action.time=seated.has(id)?clip.duration:0;active.mixer.update(0)
    }
    root.updateMatrixWorld(true)
    if(id==='edge'){
      peek??=bindEdgePeek(root)
      desk.group.visible=false
      return
    }
    desk.group.visible=id!=='walk'
    if(atDesk&&!idle)idle=idleRig(root,coat,runCoat)
    if(id==='hen'||id==='loaf')loaf??=bindLoaf(root,coat,{wristLed:true,stabilize:true})
    duration=durations[id]??clip?.duration??0
    if(atDesk||playback.playing){
      frameDesk(camera,desk.group)
      if(!atDesk){
        // The full-body rigs solve at the model origin. Shift the view and props
        // together so their origin projects onto the existing desk seat.
        desk.group.position.set(-desk.seat.x,0,-desk.seat.z)
        camera.position.add(desk.group.position);camera.updateMatrixWorld()
      }
      return
    }
    desk.group.position.set(0,0,0)
    const half=(id==='belly'||id==='stretch')?.74:.68
    const center=.53
    camera.top=half;camera.bottom=-half;camera.right=half*704/535;camera.left=-camera.right
    camera.position.set(0,center+.38,2.4);camera.lookAt(0,center,-.39)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
  }
  select('touch')

  function pointer(kind,e){
    if(kind==='down'&&playback.reset())select('touch',true)
    if(mode==='touch'||mode==='idle'){
      touch.pointer(kind,e)
      overCat=kind!=='leave'&&kind!=='cancel'&&!!canvas.dataset.region
      return false
    }
    if(!playback.playing&&(kind==='hover'||kind==='tap')&&((mode==='stretch'&&time>=duration)||(mode==='belly'&&time<approachAt))){
      const b=canvas.getBoundingClientRect()
      const dx=e.clientX-b.left-(1+headOnScreen.x)*b.width/2
      const dy=e.clientY-b.top-(1-headOnScreen.y)*b.height/2
      if(Math.hypot(dx,dy)<.20*b.height/(camera.top-camera.bottom)){
        if(mode==='stretch')select('belly')
        time=approachAt
      }
      return false
    }
  }
  function drag(phase,dx,dy){
    if(phase==='start'){
      playback.reset()
      if(mode!=='pickup')select('pickup')
      demo=false
    }
    if(mode==='pickup'){
      if(phase==='end'&&motion.phase==='held')clearDesk(true)
      carry.drag(phase,dx,dy,canvas.clientHeight)
    }
  }
  function requestAction(id){
    if(mode==='pickup'&&motion.phase==='held'&&!demo)return
    if(id==='toy'){if(playback.reset()||mode==='touch')select('ears');return}
    if(!seated.has(id)&&!clips[id]&&!(id in durations))return
    playback.reset()
    select(id)
    if(id==='pickup'){
      demo=true;carry.drag('start',0,0,canvas.clientHeight)
    }
  }
  function dock(side){
    if(!side){
      delete canvas.dataset.edge
      if(mode==='edge'){peek.leave(camera);releaseAge=0;select('touch')}
      return
    }
    if(canvas.dataset.edge===side)return
    playback.reset();releaseAge=Infinity;select('edge');peek.begin(camera,side)
    canvas.dataset.edge=side
  }
  return {pointer,drag,dock,action:id=>{if(mode!=='edge')requestAction(id)},
    frame(dt,s){
      age+=dt;time+=dt
      const resting=mode==='touch'||mode==='idle'
      const manual=!resting&&!playback.playing
      const next=playback.advance(s.idleElapsed??dt,s,manual||canvas.dataset.reaction!=='rest')
      if(next)select(next==='rest'?'touch':next,true)
      else if(playback.playing){
        const end=mode==='run'?duration*Math.ceil(5/duration):mode==='loaf'?duration+loafLoopStart/2:duration
        if(time>=end){
          const following=playback.next()
          select(following==='rest'?'touch':following,true)
        }
      }else if(manual&&mode!=='pickup'&&mode!=='edge'&&!(mode==='walk'&&viewer?.loopWalk)
          &&time>duration*(mode==='run'?3:1)+(mode==='stretch'?5:.22))select(mode==='walk'&&!viewer?'quick':'touch')
      if(action&&!seated.has(mode)){action.time=mode==='run'?time%duration:Math.min(duration,time);active.mixer.update(0)}
      if(s.private&&!privateLast)touch.reset()
      privateLast=s.private;touch.setGain(s.volume)
      if(s.deskFinish!==finish){finish=s.deskFinish;desk.finish(finish)}
      const isRest=mode==='touch'||mode==='idle',loafing=mode==='loaf'||mode==='hen'
      const ground=mode==='belly'?belly:mode==='stretch'?stretch:null
      const carrying=mode==='pickup'
      if(carrying){
        if(demo&&time>=1.1&&motion.phase==='held')drag('end',0,0)
        carry.advance(dt)
      }
      let pose=null,work=null
      if(isRest||carrying){
        seatTime+=dt
        const gestures=isRest&&(playback.quiet>=3||seatMode==='idle')
        if(gestures&&gestureTime===0)round=idleRound(round)
        gestureTime=gestures?gestureTime+dt:0
        if(gestureTime>=idleDuration){gestureTime%=idleDuration;round=idleRound(round)}
        pose=idleAt(seatTime,gestures?round:quietSeat,gestureTime)
        work=deskPose(dt,s)
        typingRig??=bindTypingRig(root,root.getObjectByName('Ginkgo seated idle coat'))
        aimDeskFace(pose,work,dt)
        if(isRest)touch.pose(pose,seatTime,false)
        // Quiet idle already owns a 24-second ear score. Finish an ongoing
        // desk flick as it starts, but never layer two flicks onto one ear.
        const free=mode==='touch'&&!viewer&&canvas.dataset.reaction==='rest'&&releaseAge>=.34
        applyDeskEars(pose,deskEars.advance(dt,free?s:null,!gestures))
        idle.setVisible(isRest);idle.apply(seatTime,pose,false)
        typingRig.apply(work,dt,work.mouse?'mouse':carrying&&motion.phase!=='held'?'landing':style)
      }else if(mode==='walk'){
        // Ease into the three-quarter view only for the finite desktop
        // preview. Orbit viewers control their own camera and loop uncut.
        const amount=viewer?1:THREE.MathUtils.smootherstep(Math.min(time,duration+.18-time),0,.57)
        if(!viewer){
          const yaw=-1.02*amount,center=.53-.02*amount,z=-.39-.05*amount
          camera.position.set(2.79*Math.sin(yaw),center+.38-.07*amount,z+2.79*Math.cos(yaw))
          camera.lookAt(0,center,z);camera.updateMatrixWorld()
        }
        pose=walk.apply(time,amount)
      }else if(mode==='edge'){
        pose=peek.apply(camera,dt)
      }else if(loafing){
        const loafTime=playback.playing&&time>duration?Math.max(0,loafLoopStart-2*(time-duration)):time
        pose=loaf.apply(loafTime,mode==='loaf')
      }
      else if(ground){pose=ground.apply(Math.min(time,duration));pigment.apply()}
      if(carrying){
        // The hanging spine is longer than the seated silhouette. Frame that
        // pose inside the existing window, independently of drag distance.
        const extension=THREE.MathUtils.clamp(motion.hang.x,0,1)
        frameDesk(camera,desk.group,extension,motion.height.x)
        typingRig.releaseForPickup(extension)
        pickup.apply(motion,carry.grip,0,desk.seat)
        const impact=carry.takeImpact()
        if(impact)dust.emit(pickup.paws(),impact,age)
        canvas.dataset.grip=carry.grip
        canvas.dataset.carry=motion.phase
        const suspended=THREE.MathUtils.smoothstep(extension,0,.82)
        for(const k of ['yaw','pitch','eyeX','tilt','eyeY'])pose[k]*=1-suspended
        pose.attention=THREE.MathUtils.lerp(pose.attention,1-.6*extension,suspended)
        pose.tilt-=.23*motion.lean.x;pose.eyeY-=.32*extension
        pose.curious=motion.curiosity;pose.dizzy=motion.dizzy;pose.spin=motion.clock*3.6
      }
      if(age>=nextBlink){blinkStart=age;nextBlink=age+3.4+Math.random()*2.2}
      releaseAge+=dt
      const releasing=releaseAge<.34&&(isRest||carrying)
      if(releasing){
        desk.group.visible=releaseAge>.22
        peek.release(camera,releaseAge,desk.group.visible?desk.group:null)
      }
      else if(isRest||carrying)desk.group.visible=true
      const blink=blinkPulse(age-blinkStart)
      viewer?.update(camera,mode)
      tracking.advance(gazeTarget(s),dt)
      const base={eye:tracking.eye,head:tracking.head,blink,happy:0,curious:0,angry:0,interest:0,tension:0,amber:ginkgoEyeStyle(s.eyeStyle)==='amber'}
      if(s.private)pose={...pose,blink:1,purrShut:1,attention:0,eyeX:0,eyeY:0}
      else if(isRest||carrying||mode==='edge'||mode==='walk')pose.blink=Math.max(pose.blink??0,blink)
      active.face.apply(base,pose?.attention??(mode==='sleep'?sleepAttention(time):null),pose)
      canvas.dataset.deskPose=work?.mouse?'mouse':work?.lanes.length?style:'rest'
      for(const sprite of puffs)sprite.visible=false
      dust.draw(age,paintPuff)
      drawTissue(renderer,scene,display,active.asset.scene,run.scene.visible?runCoat:coat,
        {mode,time:carrying?motion.clock:time,playing:s.playing!==false,seek:tissueSeek||!!s.seek},viewer?.showBase?.())
      tissueSeek=false
      if(ground)sleepingHead.localToWorld(headOnScreen.copy(sleepingHead.geometry.boundingSphere.center)).project(display)
      if(isRest)touch.capture()
      active.face.restore()
      if(mode==='walk')walk.restore()
      if(releasing)peek.restoreRelease(camera)
      if(mode==='edge')peek.restore()
      if(carrying){
        pickup.restore()
        desk.group.position.set(0,0,0);desk.group.scale.setScalar(1)
      }
      if(work){typingRig.restore();idle.restore()}
      if(loafing)loaf.restore()
      if(ground){pigment.restore();ground.restore()}
      if(carrying&&!motion.active)select(seatMode)
    },
    dispose(){
      touch.dispose();pigment.dispose()
      for(const sprite of puffs){scene.remove(sprite);sprite.material.dispose()}
      dustMap.dispose()
      for(const {mixer,asset} of rigs){mixer.stopAllAction();mixer.uncacheRoot(asset.scene)}
      scene.traverse(n=>{n.geometry?.dispose();n.skeleton?.dispose();if(n.material)materials.add(n.material)})
      for(const m of [...materials,...paints.values()])m.dispose()
      for(const m of materials)for(const value of Object.values(m))if(value?.isTexture)value.dispose()
      renderer.dispose();renderer.forceContextLoss()
    }}
}
