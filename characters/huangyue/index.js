import binUrl from './art/model.bin?url'
import rigUrl from './art/rig.json?url'
import eyesUrl from './art/eyes.json?url'
import parts from './art/parts.json'
import {Performance,byId} from './art/预览/performance.mjs'
import {makeProps} from './art/预览/props.mjs'
import {makeStage} from './stage.js'
import {createLandingInput} from '../../packages/engine/src/landing-input.ts'
import {createIdlePlayback} from '../../packages/engine/src/idle-playback.ts'

const styleIds={upright:'typeUpright',centered:'typeLean',teleport:'typeHop'}
const pickGrip=()=>Math.random()<.5?'scruff':'underarm'
const clamp=n=>Math.max(-1,Math.min(1,n))
async function loadAsset(url,binary=false){
  const response=await fetch(url)
  if(!response.ok)throw Error('Unable to load Huangyue asset: '+response.status)
  return binary?response.arrayBuffer():response.json()
}
export async function mount(canvas,_mode,viewer){
  const [bin,rig,eyes,props]=await Promise.all([loadAsset(binUrl,true),loadAsset(rigUrl),loadAsset(eyesUrl),makeProps()])
  const perf=new Performance(rig,viewer?.loopWalk?'walk':'typeUpright')
  // The author's review scene traces gestures. Desktop input only drives the current frame.
  perf.record=()=>{}
  perf.demo=false
  const view=makeStage(canvas,perf,parts,bin,eyes.parts,props,viewer)
  const landing=createLandingInput()
  const idle=createIdlePlayback([['ears'],['loaf','tuck','sleep','wake'],['stretch','sideSleep','roll'],['run']])
  let side=null,carried=false,preview=false,generation,style='typeUpright',lastX=0,lastY=0,pressed=null,stroke=null,grip=null
  function rest(){
    preview=false;perf.demo=false
    perf.change(style)
  }
  function dock(edge){
    if(side===edge)return
    side=edge;preview=false;carried=false;pressed=stroke=grip=null;idle.reset();perf.demo=false
    if(edge){perf.change('edge',{edge},'attach-edge');canvas.dataset.edge=edge}
    else {delete canvas.dataset.edge;rest()}
  }
  function drag(phase,dx,dy){
    if(side)return
    if(phase==='start'){
      idle.reset();carried=true;preview=false;perf.demo=false;lastX=lastY=0
      perf.change('pickup',{grip:pickGrip()},'physical-grab')
    }
    if(!carried)return
    perf.drag=[clamp((dx-lastX)*.06),clamp((dy-lastY)*.06)]
    lastX=dx;lastY=dy
    if(phase==='end'){
      carried=false;landing.release();perf.change('land',{},'release')
      perf.resumeAfterDrop=style
    }
  }
  function action(id){
    if(id.startsWith('face-')){perf.setExpression(id.slice(5));return}
    for(const part of ['ears','tail']){
      if(id.startsWith(part+'-')){perf.setPartPreview(part,id.slice(part.length+1));return}
    }
    if(side||carried)return
    idle.reset()
    if(id==='toy'){perf.touch('head',1,'rub');return}
    if(!id.startsWith('play-'))return
    const clip=id.slice(5)
    if(!byId.has(clip))return
    preview=true;perf.demo=true;perf.seenDesk=false
    const opts=clip==='pickup'?{grip:pickGrip()}:clip==='touch'?{region:'head',pose:1}:{}
    perf.change(clip,opts)
  }
  function pointer(kind,e){
    if(carried||side)return
    if(kind==='cancel'||kind==='leave'){pressed=stroke=null;return}
    const hit=view.hit(e,kind==='down')
    if(kind==='down'){pressed=hit;grip=hit?.surface;stroke=null;return}
    if(kind==='tap'){
      if(pressed&&pressed.region===hit?.region){idle.reset();preview=false;perf.demo=false;perf.touch(hit.region,hit.side)}
      pressed=grip=null
    }else if(kind==='hover'&&hit&&['head','chin'].includes(hit.region)){
      const dx=stroke?e.clientX-stroke.x:0,sign=Math.sign(dx)
      if(stroke?.region===hit.region&&sign&&stroke.sign&&sign!==stroke.sign&&Math.abs(dx)>2&&perf.time-stroke.at<.55){
        if(perf.id!=='touch'||perf.local>.62){idle.reset();perf.touch(hit.region,hit.side,'rub')}
      }
      if(dx||!stroke)stroke={x:e.clientX,region:hit.region,sign,at:perf.time}
    }else if(kind==='hover')stroke=null
  }
  function desk(input){
    const presses=input.transitions.some(e=>e.type==='key'&&e.down)
    if(presses||input.keys.size){
      if(perf.id!==style)perf.change(style)
      preview=false;perf.demo=false
    }else if(input.mouseIntent&&input.deskPointer&&!preview){
      if(perf.id!=='mouse')perf.change('mouse')
    }
    for(const e of input.transitions){
      if(e.type==='key')perf.key(e.code,e.down)
      else if(e.type==='buttons'&&perf.id==='mouse')perf.mouse(e.pointer.x,-e.pointer.y,e.pointer.buttons)
    }
    for(const code of input.keys)if(!perf.held.has(code))perf.key(code,true)
    if(perf.id==='mouse'&&input.deskPointer){
      const p=input.deskPointer;perf.mouse(p.x,-p.y,p.buttons)
    }else if(perf.id==='mouse'&&!preview)perf.desk.leave(perf.time)
  }
  function frame(dt,input){
    const nextStyle=styleIds[input.typingStyle]??'typeUpright'
    if(style!==nextStyle){style=nextStyle;if(!preview&&perf.id.startsWith('type'))rest()}
    if(generation!==input.generation){
      perf.desk.cancel(perf.time);perf.held.clear();perf.blocked.clear();generation=input.generation
    }
    const s=landing.frame(input,carried||perf.id==='land')
    perf.gaze=[s.pointer.x,-s.pointer.y];perf.pointerActive=!!s.followEyes&&!s.private
    const locked=side||carried||perf.id==='land'
    const idleAction=idle.advance(s.idleElapsed??dt,s,!!locked||preview||perf.id==='touch')
    if(idleAction==='rest')rest()
    else if(idleAction)perf.change(idleAction)
    if(!locked&&!s.private)desk(s)
    perf.demo=preview&&!s.private
    const id=perf.id
    perf.update(dt,!idle.playing,viewer||locked||preview||idle.playing?null:s)
    if(idle.playing&&perf.local>=byId.get(id).duration*(id==='run'?6:1)){
      const next=idle.next();if(next==='rest')rest();else perf.change(next)
    }else if(preview&&(perf.id!==id||perf.local>=byId.get(id).duration*(id==='run'||id==='walk'?5:1))){
      if(perf.id===id&&id==='pickup'){perf.change('land');perf.resumeAfterDrop=style}
      else if(perf.id===id)rest()
      preview=false;perf.demo=false
    }
    if(!preview&&!idle.playing&&!locked&&perf.id==='sitIdle'&&id!==perf.id)rest()
    if(!carried){perf.drag[0]*=Math.exp(-8*dt);perf.drag[1]*=Math.exp(-8*dt)}
    view.draw(dt,side,s.private,carried?grip:null)
    canvas.dataset.action=perf.id
    if(carried)canvas.dataset.carry='held'
    else if(perf.id==='land')canvas.dataset.carry='landing'
    else delete canvas.dataset.carry
  }
  return {frame,pointer,drag,dock,action,dispose:view.dispose}
}
