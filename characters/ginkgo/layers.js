import {CatEarMotion,GinkgoExpression,GinkgoGrooming,createGinkgoTail,prepareGinkgoLayers,drawGinkgo,drawGinkgoLayers,paintGinkgoLimb,makeGinkgoLegBackplate,ginkgoTailLayer,ginkgoHeadProjection,GINKGO_HEAD,GINKGO_VIEW as view} from 'virtual:ginkgo-layers'
import {createCarry} from './carry.js'
import {createEdgeEars} from './edge-ears.js'
import {ginkgoEyeStyle} from './eyes.js'
import {createLandingDust} from './art/landing-dust.js'
import bodyUrl from './art/ginkgo-body-layer.png?url'
import {keyPosition,paintDesk} from '../../packages/renderer-three/src/keyboard.js'
import {createIdlePlayback} from '../../packages/engine/src/idle-playback.ts'

export async function mount(canvas) {
  const body = new Image()
  body.src = bodyUrl
  await body.decode()
  canvas.width=view.width; canvas.height=view.height
  const ctx=canvas.getContext('2d'), room=document.createElement('canvas')
  const layers=prepareGinkgoLayers(body), ears=new CatEarMotion(), tail=createGinkgoTail()
  const face=new GinkgoExpression(), groom=new GinkgoGrooming(), reaching=new GinkgoGrooming()
  const torso=layers.torso.getContext('2d').getImageData(0,0,layers.torso.width,layers.torso.height)
  const carry=createCarry(),motion=carry.motion
  const playback=createIdlePlayback([['groom'],['sleep','wake']])
  function playIdle(id){
    if(id==='rest')delete canvas.dataset.idleAction
    else canvas.dataset.idleAction=id
    if(id==='rest'){
      groom.finish();face.select('neutral',true);ears.select('relaxed');tail.restCommand=null
    }else if(id==='groom')groom.start()
    else{
      face.select(id);ears.select(id==='sleep'?'relaxed':'upright')
      tail.restCommand=id==='sleep'?{lift:0,curl:1.06,sweep:-.92}:{lift:.22,curl:.3}
    }
  }
  function interruptIdle(){
    if(playback.reset())playIdle('rest')
  }
  const dust=createLandingDust(),dustScale=view.height/1.36
  let dustFloor=0
  function paintPuff(i,x,y,z,size,opacity){
    const width=size*dustScale
    ctx.globalAlpha=opacity
    ctx.drawImage(dust.stamp,x*dustScale-width/2,dustFloor-(y+.12*z)*dustScale-width/2,width,width)
  }
  const suspended={mix:0,torso:makeGinkgoLegBackplate(layers.legBackplates[0],1),
    paws:new GinkgoGrooming().legs.map(leg=>({leg,contact:0}))}
  let edge=null,edgeAge=0,releaseSide=null,releaseAge=0,releaseAmount=0
  const edgeEars=createEdgeEars()
  const orientations={bottom:[0,.5,1],top:[Math.PI,.5,0],left:[Math.PI/2,0,.5],right:[-Math.PI/2,1,.5]}
  function ease(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)}
  function edgeTransform(side,mix){
    const [angle,u,v]=orientations[side]
    const {width,height,scale,centerX,centerY}=view
    const x=width/2+(581-centerX)*scale,y=height/2+(602-centerY)*scale
    ctx.translate(x+(u*width-x)*mix,y+(v*height-y)*mix)
    ctx.rotate(angle*mix);ctx.translate(-x,-y)
  }
  function dock(side){
    if(side===edge)return
    releaseSide=side?null:edge;releaseAge=0;releaseAmount=ease(edgeAge/.54)
    edge=side;edgeAge=0;motion.reset();interruptIdle()
    taps.clear();target=null;reaction='rest';canvas.dataset.reaction='rest'
    groom.finish();face.select(side?'curious':'neutral');ears.select(side?'upright':'relaxed')
    if(side){canvas.dataset.edge=side;edgeEars.reset(side)}
    else delete canvas.dataset.edge
    delete canvas.dataset.carry;delete canvas.dataset.grip
  }
  function drawPeek(dt,s){
    edgeAge+=dt
    const mix=ease(edgeAge/.54)
    const [angle,u,v]=orientations[edge]
    const {width,height,scale,centerX,centerY}=view,cx=581,lip=602
    const dx=s.pointer.u===undefined?s.pointer.x:(s.pointer.u-u)*width/(460*scale)
    const dy=s.pointer.v===undefined?s.pointer.y:(s.pointer.v-v)*height/(345*scale)
    face.follow=s.followEyes&&!s.private;face.amber=ginkgoEyeStyle(s.eyeStyle)==='amber'
    face.point(dx*Math.cos(angle)+dy*Math.sin(angle),-dx*Math.sin(angle)+dy*Math.cos(angle)+(s.pointer.v===undefined?0:.58))
    for(const beat of edgeEars.advance(dt))if(beat.onset)ears.flick(beat.index,beat.strength,beat.offset)
    face.advance(dt);ears.advance(dt)
    if(s.private){face.lid=0;face.pose.arch=0}
    ctx.clearRect(0,0,width,height);ctx.save()
    edgeTransform(edge,mix);ctx.translate(width/2,height/2);ctx.scale(scale,scale);ctx.translate(-centerX,-centerY)
    ctx.lineCap=ctx.lineJoin='round'
    suspended.mix=mix
    for(const {leg} of suspended.paws){
      const lift=Math.max(0,Math.min(1,(edgeAge-(leg.side+1)*.035)/.44))
      const f=lift*lift*(3-2*lift)
      leg.reach({x:leg.planted.x+(cx+leg.side*277-leg.planted.x)*f,y:leg.planted.y+(lip-23-leg.planted.y)*f,z:36+55*f},.61*f)
    }
    drawGinkgoLayers(ctx,layers,ears,face,null,suspended)
    for(const paw of suspended.paws)paintGinkgoLimb(ctx,paw,false,mix)
    ctx.restore()
  }
  function drag(phase,dx,dy){
    if(phase==='end')taps.clear()
    if(phase==='start'){
      interruptIdle()
      pressed=lastStroke=null;groom.finish();face.select('neutral')
      reaction='rest';canvas.dataset.reaction='rest';tail.restCommand=null
    }
    carry.drag(phase,dx,dy,canvas.clientHeight)
  }
  let target=null,reaction='rest',elapsed=0,pressed=null,lastStroke=null
  let mouse={x:982,y:988},limb=groom,bounce=0
  canvas.dataset.reaction='rest'
  function region(e){
    const rect=canvas.getBoundingClientRect(),scale=Math.min(rect.width/view.width,rect.height/view.height)
    const x=view.centerX+(e.clientX-rect.left-rect.width/2)/(scale*view.scale)
    const screenY=view.centerY+(e.clientY-rect.top-rect.height/2)/(scale*view.scale)
    const y=screenY-bounce/view.scale
    if((screenY>=884&&screenY<=1088&&x>=263&&x<=950)||(Math.abs(x-mouse.x)<23&&Math.abs(screenY-mouse.y)<38))return null
    const px=Math.floor(x-250),py=Math.floor(y-323)
    const body=px>=0&&px<torso.width&&py>=0&&py<torso.height&&torso.data[4*(py*torso.width+px)+3]>32
    if(y<GINKGO_HEAD.height+40){
      const pose=ginkgoHeadProjection(face,limb,limb?.contact??0)
      const {left,top,neckX,neckY}=GINKGO_HEAD,dx=x-neckX-pose.dx,dy=y-neckY-pose.dy
      const hx=neckX+dx*Math.cos(pose.roll)+dy*Math.sin(pose.roll)
      const hy=neckY-dx*Math.sin(pose.roll)+dy*Math.cos(pose.roll)
      const pic=pose.frontal?layers.head:layers.turned
      if(hx>=left&&hx<left+pic.width&&hy>=top&&hy<top+pic.height&&pic.getContext('2d').getImageData(Math.floor(hx-left),Math.floor(hy-top),1,1).data[3]>32)
        return hy>=530&&hx>397&&hx<779?'chin':'head'
    }
    if(body)return 'body'
    if(ginkgoTailLayer.outline&&ctx.isPointInPath(ginkgoTailLayer.outline,x,y))return 'tail'
    return null
  }
  function react(zone){
    if(!zone)return
    if(zone!=='tail')tail.restCommand=null
    reaction=zone==='head'?'purr':zone;elapsed=0;canvas.dataset.reaction=reaction
    if(zone==='tail'){tail.action=null;tail.restCommand={lift:.52,curl:1.3,sweep:-1.0}}
    if(zone==='head'||zone==='chin')face.select('happy')
  }
  function pointer(kind,e){
    if(motion.active||edge)return
    if(kind==='down')interruptIdle()
    if(kind==='leave'||kind==='cancel'){lastStroke=null;if(kind==='cancel')pressed=null;return}
    const zone=region(e);canvas.dataset.region=zone||''
    if(kind==='down')pressed=zone
    if(kind==='tap'){if(pressed===zone)react(zone);pressed=null}
    if(kind==='hover'&&(zone==='head'||zone==='chin')){
      if(lastStroke?.zone===zone&&Math.hypot(e.clientX-lastStroke.x,e.clientY-lastStroke.y)>4)react(zone)
      lastStroke={zone,x:e.clientX,y:e.clientY}
    }else lastStroke=null
  }
  reaching.place=()=>{
    const leg=reaching.leg
    leg.reach({x:target.x,y:target.y-10,z:45},.35)
  }
  const taps=new Map()
  let generation=-1,clock=0
  function drawDesk(s){
    ctx.save();ctx.translate(view.width/2,view.height/2);ctx.scale(view.scale,view.scale);ctx.translate(-view.centerX,-view.centerY)
    paintDesk(ctx,s.skin,s.keys,s.deskPointer??{x:0,y:0,buttons:0})
    if(target)paintGinkgoLimb(ctx,reaching,false,1)
    ctx.restore()
  }
  return {pointer,drag,dock,
    frame(dt,s) {
      if(edge){drawPeek(dt,s);return}
      carry.advance(dt);clock+=dt
      const next=playback.advance(s.idleElapsed??dt,s,motion.active||reaction!=='rest'||(groom.active&&!playback.playing))
      if(next)playIdle(next)
      else if(playback.playing&&!groom.active&&
        (face.state==='neutral'||(face.state==='sleep'&&face.age>=9)))playIdle(playback.next())
      s=carry.deskFrame(s)
      if(generation!==s.generation){generation=s.generation;taps.clear()}
      for(const e of s.transitions)if(e.type==='key'&&e.down)taps.set(e.code,clock+.09)
      for(const [code,until] of taps)if(until<=clock)taps.delete(code)
      if(taps.size)s={...s,keys:new Set([...s.keys,...taps.keys()])}
      const carried=motion.active
      if(carried){
        canvas.dataset.carry=motion.phase;canvas.dataset.grip=carry.grip
      }else if(canvas.dataset.carry){
        delete canvas.dataset.carry;delete canvas.dataset.grip
      }
      const activeKey=keyPosition([...s.keys].at(-1),s.skin)
      mouse={x:982+20*(s.deskPointer?.x??0),y:988+24*(s.deskPointer?.y??0)}
      target=s.private||carried?null:activeKey || (s.mouseActive?mouse:null)
      canvas.dataset.deskPose=target?(activeKey?'typing':'mouse'):'rest'
      if (target) {reaching.active=true;reaching.index=target.x<580?0:1}
      elapsed+=dt
      if(reaction!=='rest'&&(s.private||elapsed>(reaction==='body'?.85:1.5))){
        reaction='rest';canvas.dataset.reaction='rest';tail.restCommand=null;face.select('neutral')
      }
      face.follow=s.followEyes&&!s.private;face.amber=ginkgoEyeStyle(s.eyeStyle)==='amber'
      if(s.pointer.u===undefined)face.point(s.pointer.x,s.pointer.y)
      else{
        const x=view.centerX+(s.pointer.u-.5)*view.width/view.scale
        const y=view.centerY+(s.pointer.v-.5)*view.height/view.scale
        face.point((x-588)/460,(y-397)/345)
      }
      face.advance(dt); if(s.private) {face.lid=0;face.pose.arch=14}
      ears.advance(dt);tail.advance(dt,s.private?0:s.pointer.x*.3);groom.advance(dt)
      ctx.clearRect(0,0,canvas.width,canvas.height)
      releaseAge+=dt
      if(releaseAge>=.34)releaseSide=null
      const releasing=releaseSide?releaseAmount*(1-ease(releaseAge/.34)):0
      const aboveDesk=carried&&motion.height.x>.075
      if(aboveDesk&&releasing<.2)drawDesk(s)
      limb=carried?null:target?reaching:groom
      ctx.save()
      if(releasing)edgeTransform(releaseSide,releasing)
      bounce=reaction==='body'?-12*Math.sin(14*elapsed)*Math.exp(-4.5*elapsed):0
      ctx.translate(0,bounce)
      if(carried){
        const hang=Math.max(0,Math.min(1,motion.hang.x))
        const scruff=carry.grip==='scruff'
        suspended.mix=Math.min(1,hang*2)
        for(const {leg} of suspended.paws){
          // The nape grip preserves the seated shoulder width and tips the wrists down.
          const spread=scruff?0:leg.side*34
          const x=leg.planted.x+hang*(spread+motion.arm.x*66),y=leg.planted.y+hang*(scruff?0:-140)
          leg.reach({x:x+(581+leg.side*277-x)*releasing,y:y+(579-y)*releasing,
            z:(36*(1-hang)+(scruff?0:45*hang))*(1-releasing)+91*releasing},(scruff?.61:.18)*hang+motion.wrist.x*.32+.61*releasing)
        }
        suspended.mix=Math.max(suspended.mix,releasing)
        // Shift the airborne pivot to the support point, then back to the feet on landing.
        const pivotY=view.height*(.87-(scruff?.62:.40)*hang),pivotX=view.width*.45
        ctx.translate(pivotX,pivotY-motion.height.x*100)
        ctx.rotate(-motion.lean.x*(scruff?.68:.55))
        ctx.scale(1+motion.squash.x*.45,1+(scruff?.075:.044)*hang-motion.squash.x)
        ctx.translate(-pivotX,-pivotY)
        const impact=carry.takeImpact()
        if(impact){
          const transform=ctx.getTransform()
          const feet=suspended.paws.map(({leg})=>transform.transformPoint({
            x:view.width/2+(leg.planted.x-view.centerX)*view.scale,
            y:view.height/2+(leg.planted.y-view.centerY)*view.scale}))
          dustFloor=Math.max(...feet.map(p=>p.y))
          dust.emit(feet.map(p=>({x:p.x/dustScale,y:(dustFloor-p.y)/dustScale,z:0})),impact,clock)
        }
      }
      drawGinkgo(ctx,room,layers,ears,tail,null,false,face,limb,carried?suspended:null)
      ctx.restore()
      ctx.save();dust.draw(clock,paintPuff);ctx.restore()
      if(!aboveDesk&&releasing<.2)drawDesk(s)
    },
    action(id) {
      if(edge)return
      if(['greet','groom','toy'].includes(id))interruptIdle()
      if(id==='groom')groom.start()
      if(id==='greet'||id==='toy'||(id==='dock'&&!motion.active)){ears.select('upright');tail.startAction('greeting')}
    },dispose(){}
  }
}
