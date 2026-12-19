const compare=require('./compare-frames.cjs')
const manifest=require('../characters/ginkgo/manifest.json')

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
  const pixels=new Uint8Array(canvas.width*canvas.height*4)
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
    samples.push({label,action:canvas.dataset.action,pose:canvas.dataset.deskPose,grip:canvas.dataset.grip,
      reaction:canvas.dataset.reaction,visible,hash:Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')})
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
    for(const id of ['idle','stretch','loaf','belly','run']){
      cat.action(id)
      for(let i=0;i<18;i++)step(1/30)
      drain()
      const count=id==='run'?45:90,begin=clock(),times=[]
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
  if(!quick){
    for(const [index,{id,duration}] of actions.entries()){
      if(id==='pickup')forceRandom=.25
      cat.action(id)
      forceRandom=null
      if(canvas.dataset.action!==id)throw Error('Action not selected: '+id)
      let last=0
      for(const f of [.04,.28,.55,.83,.99]){
        await sample(id+'-'+f,duration*(f-last),f===.55?index:-1)
        if(canvas.dataset.action!==id)throw Error('Unexpected transition at '+id+' '+f)
        last=f
      }
      if(id==='pickup'){
        if(canvas.dataset.grip!=='underarm')throw Error('Underarm lift not reached')
        await sample('landing',1.6)
      }
    }
    cat.action('touch')
    await sample('rest',.4)
    // Use the real hit test. Recompute the zone after every change of pose.
    for(const [part,reaction] of [['head','purr'],['chin','chin'],['body','body'],['tail','tail']]){
      const box=canvas.getBoundingClientRect()
      let hit
      for(let y=6;y<box.height&&!hit;y+=10)for(let x=6;x<box.width;x+=10){
        const e={clientX:box.left+x,clientY:box.top+y}
        cat.pointer('probe',e)
        if(canvas.dataset.region===part){hit=e;break}
      }
      if(!hit)throw Error('Missing contact zone: '+part)
      cat.pointer('down',hit);cat.pointer('tap',hit)
      await sample('tap-'+part,.3)
      if(canvas.dataset.reaction!==reaction)throw Error('Unexpected reaction to '+part)
      await sample('after-'+part,1.8)
    }
    forceRandom=.75
    cat.drag('start',0,0)
    forceRandom=null
    await sample('scruff',.38)
    if(canvas.dataset.grip!=='scruff')throw Error('Scruff lift not reached')
    cat.drag('move',32,-40)
    await sample('drag',.22)
    cat.drag('end',0,0)
    await sample('drop',.23)
    await sample('settle',1.6)
    for(const style of ['upright','centered','teleport']){
      state.typingStyle=style;state.keys.add('KeyJ');state.transitions=[{type:'key',code:'KeyJ',down:true}]
      await sample('press-'+style,.14)
      if(canvas.dataset.deskPose!==style)throw Error('Typing inactive: '+style)
      state.keys.clear();state.transitions=[{type:'key',code:'KeyJ',down:false}]
      await sample('release-'+style,.52)
    }
    state.mouseActive=state.mouseIntent=true
    state.deskPointer=state.pointer={x:.45,y:.22,buttons:1}
    state.transitions=[{type:'buttons',pointer:state.deskPointer}]
    await sample('mouse',.4)
    if(canvas.dataset.deskPose!=='mouse')throw Error('Mouse inactive')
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
      await sample('edge-'+side,.55)
      cat.dock(null)
      await sample('undock-'+side,.52)
    }
  }
  cat.dispose()
  return {samples,mountMs:Math.round(mounted-start),readyMs:Math.round(ready-start),sheet:quick?null:sheet.toDataURL()}
}

const durations={stand:4,ears:6.9,new:3.27,quick:1.67,rise:2.29,run:4.3,walk:6.4,idle:5,touch:2,
  stretch:8.4,belly:8.6,pickup:1.05,hen:18,loaf:18,sleep:12.8}
const actions=manifest.actions['3D'].map(id=>({id,label:manifest.labels[id].zh,duration:durations[id]}))

compare(manifest.id,capture,actions)
