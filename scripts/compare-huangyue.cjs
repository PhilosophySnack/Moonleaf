const compare=require('./compare-frames.cjs')
const assert=require('node:assert/strict')
const manifest=require('../characters/huangyue/manifest.json')

async function capture(modulePath,actions,quick,benchmark){
  const clock=performance.now.bind(performance)
  let time=0,seed=173,forceRandom=null
  Math.random=()=>forceRandom??((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  Object.defineProperty(performance,'now',{value:()=>time*1000})
  const canvas=document.createElement('canvas')
  canvas.style='width:704px;height:535px'
  document.body.append(canvas)
  const {mount}=await import(modulePath)
  const start=clock(),cat=await mount(canvas),mounted=clock()
  const gl=canvas.getContext('webgl2')
  let pixels
  const sheet=document.createElement('canvas')
  sheet.width=4*238;sheet.height=Math.ceil(actions.length/4)*203
  const ctx=sheet.getContext('2d')
  ctx.fillStyle='#eef1f6';ctx.fillRect(0,0,sheet.width,sheet.height)
  const samples=[]
  const state={skin:'pollen',keys:new Set(),pointer:{x:0,y:0,buttons:0},deskPointer:null,
    transitions:[],generation:0,private:false,mouseIntent:false,mouseActive:false,userActive:false,
    typingStyle:'upright',deskFinish:'original',followEyes:true,volume:0}
  function step(dt){
    time+=dt
    cat.frame(dt,state)
    state.transitions=[]
  }
  async function sample(label,seconds,index=-1){
    // Advance at ordinary frame deltas, including the elapsed time between samples.
    while(seconds>1/15){step(1/15);seconds-=1/15}
    step(seconds)
    // The WebGL renderer sets its drawing-buffer size during the first frame.
    const length=canvas.width*canvas.height*4
    if(pixels?.length!==length)pixels=new Uint8Array(length)
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error at '+label)
    let visible=0
    for(let i=3;i<pixels.length;i+=4)if(pixels[i]>10)visible++
    if(visible<500)throw Error('Empty frame at '+label)
    if(index>=0){
      const x=index%4*238,y=Math.floor(index/4)*203
      ctx.drawImage(canvas,x,y,238,181)
      ctx.fillStyle='#324158';ctx.textAlign='center';ctx.font='14px "Microsoft YaHei", sans-serif'
      ctx.fillText(actions[index].label,x+119,y+194)
    }
    const hash=await crypto.subtle.digest('SHA-256',pixels)
    samples.push({label,action:canvas.dataset.action,edge:canvas.dataset.edge,carry:canvas.dataset.carry,
      width:canvas.width,height:canvas.height,visible,hash:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')})
  }
  await sample('initial',.033)
  const ready=clock()
  if(benchmark){
    // Drain the queue at the ends of a batch, rather than forcing every
    // frame to wait for readback. Include the normal desk, seated and run rigs.
    const timings={}
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    const gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)
    const drain=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    for(const id of ['sitIdle','stretch','loaf','roll','run']){
      cat.action('play-'+id)
      for(let i=0;i<18;i++)step(1/30)
      drain()
      const count=60,begin=clock(),times=[]
      for(let i=0;i<count;i++){
        const t=clock()
        step(1/30)
        times.push(clock()-t)
        if(canvas.dataset.action!==id)throw Error('Unexpected action in benchmark: '+id)
      }
      drain()
      const mean=(clock()-begin)/count
      times.sort((a,b)=>a-b)
      timings[id]={count,batchMsPerFrame:mean,submitMedianMs:times[Math.floor(count/2)],submitP95Ms:times[Math.floor(count*.95)]}
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL error in benchmark: '+id)
    }
    cat.dispose()
    return {samples,mountMs:Math.round(mounted-start),readyMs:Math.round(ready-start),gpu,timings}
  }
  function expect(clip){
    if(canvas.dataset.action!==clip)throw Error('Expected '+clip+', got '+canvas.dataset.action)
  }
  if(!quick){
    for(const [index,{id,duration}] of actions.entries()){
      const clip=id.startsWith('play-')?id.slice(5):null
      if(!clip){
        // Give each part control a stable neutral body and release the prior override.
        cat.action('play-sitIdle')
        cat.action('face-auto');cat.action('ears-auto');cat.action('tail-auto')
        for(let n=0;n<8;n++)step(1/15)
      }
      if(id==='play-pickup')forceRandom=.75
      cat.action(id)
      forceRandom=null
      let last=0
      for(const f of [.05,.27,.51,.79,.98]){
        await sample(id+'-'+f,duration*(f-last),f===.51?index:-1)
        expect(clip??'sitIdle')
        last=f
      }
    }
    cat.action('face-auto');cat.action('ears-auto');cat.action('tail-auto')
    cat.action('play-stand')
    await sample('standing',.65)
    const bounds=canvas.getBoundingClientRect()
    for(const y of [.28,.34,.4,.46,.52]){
      const event={clientX:bounds.left+bounds.width*.5,clientY:bounds.top+bounds.height*y}
      cat.pointer('down',event);cat.pointer('tap',event)
      step(1/30)
      if(canvas.dataset.action==='touch')break
    }
    expect('touch')
    await sample('tap',.36)
    await sample('after-tap',2.6)
    for(const [grip,random] of [['underarm',.75],['scruff',.25]]){
      forceRandom=random
      cat.drag('start',0,0)
      forceRandom=null
      await sample('pickup-'+grip,.42)
      expect('pickup')
      cat.drag('move',30,-36)
      await sample('drag-'+grip,.5)
      if(canvas.dataset.carry!=='held')throw Error('Lost hold: '+grip)
      cat.drag('end',30,-36)
      await sample('release-'+grip,.24)
      expect('land')
      await sample('settle-'+grip,1.45)
      expect('typeUpright')
    }
    for(const [style,clip] of [['upright','typeUpright'],['centered','typeLean'],['teleport','typeHop']]){
      state.typingStyle=style
      state.keys.add('KeyJ');state.transitions=[{type:'key',code:'KeyJ',down:true}]
      await sample('press-'+style,.14)
      expect(clip)
      await sample('hold-'+style,.36)
      state.keys.clear();state.transitions=[{type:'key',code:'KeyJ',down:false}]
      await sample('release-'+style,.52)
    }
    state.mouseActive=state.mouseIntent=true
    state.deskPointer=state.pointer={x:.45,y:.22,buttons:1}
    state.transitions=[{type:'buttons',pointer:state.deskPointer}]
    await sample('mouse',.5)
    expect('mouse')
    state.mouseActive=state.mouseIntent=false
    state.pointer={x:0,y:0,buttons:0};state.deskPointer=null
    state.transitions=[{type:'buttons',pointer:state.pointer}]
    await sample('mouse-up',.5)
    state.pointer={x:.75,y:-.5,buttons:0}
    await sample('gaze',.65)
    state.private=true
    await sample('privacy',.5)
    state.private=false
    for(const side of ['left','top','right','bottom']){
      cat.dock(side)
      await sample('edge-start-'+side,.25)
      await sample('edge-'+side,.64)
      expect('edge')
      if(canvas.dataset.edge!==side)throw Error('Incorrect edge: '+side)
      cat.dock(null)
      await sample('undock-'+side,.52)
      expect('typeHop')
    }
  }
  cat.dispose()
  return {samples,mountMs:Math.round(mounted-start),readyMs:Math.round(ready-start),sheet:quick?null:sheet.toDataURL()}
}

// Sample the authored clip, allowing several strides for repeating locomotion.
// The short ear/tail impulses use a narrower window to catch their peak.
const durations={stand:3.8,sitSlow:2.7,sitFast:1.15,rise:1.73,run:3.3,walk:6.8,ears:5.6,sitIdle:12,
  loaf:3.2,tuck:3.6,sleep:4.5,wake:2.23,stretch:5.15,sideSleep:4,roll:3.8,pickup:3.8,land:1.24,
  touch:2.75,edge:7.2,typeUpright:7.6,typeLean:7.6,typeHop:7.6,mouse:4.25}
const actions=manifest.actions['3D'].map(id=>{
  const duration=id.startsWith('play-')?durations[id.slice(5)]:
    id.startsWith('ears-twitch-')||id==='tail-tap' ? .9:id.startsWith('tail-')?3.6:1.4
  assert.ok(duration,'Missing duration for '+id)
  return {id,label:manifest.labels[id].zh,duration}
})

compare(manifest.id,capture,actions)
