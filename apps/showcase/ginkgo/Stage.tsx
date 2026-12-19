import {useEffect,useState,useSyncExternalStore,type CSSProperties} from 'react'
import {actions,backgrounds,createPlayer,modes,saved,sizes,views} from './player'
import Icon from './Icon'
import Sky from './Sky'
import logo from '@desktop/moonleaf.png'

export default function Stage(){
  const [player]=useState(createPlayer)
  useEffect(player.connect,[player])
  const {mode,tone,zoom,split,full,compareOld,angles,turning,selected,current,time,
    rate,playing,loop,ready,loading,failure,progress,interactive,elevation}=useSyncExternalStore(player.subscribe,player.snapshot)
  const labels=compareOld?['旧版 · 原有动作','新版 · 分区软组织']:['原始模型 · 分区软组织','无损还原 · 分区软组织']
  const bearing='水平 '+Math.round(angles.yaw)+'°   '+(elevation<0?'仰视 ':'俯视 ')+Math.round(Math.abs(elevation))+'°'
  const pct=Math.min(100,time/current.duration*100)
  const hint=mode==='wipe'?'拖动画面旋转视角，拖动白线对照':interactive?'拖动旋转 · 单击触摸 · 按字母键打字':'拖动旋转 · 空格暂停 · 方向键切换动作'
  const {set,choose}=player
  return <main className={'studio '+tone}>
    <header>
      <div className="identity">
        <img src={logo} alt=""/>
        <div className="wordmark">银月猫典<small>MOONLEAF</small></div>
        <i/><h1>银杏<span>动作展示台</span></h1>
      </div>
      <nav aria-label="查看方式">{modes.map(([id,label])=>
        <button key={id} aria-pressed={mode===id} onClick={()=>set({mode:id})}><Icon name={id}/>{label}</button>)}
      </nav>
      {document.fullscreenEnabled&&<button className="expand" title={full?'退出全屏':'全屏查看'} onClick={player.fullscreen}><Icon name={full?'exit':'full'}/></button>}
    </header>
    <div className="player">
      <section className={['screen',mode,zoom&&'zoom',turning&&'turning'].filter(Boolean).join(' ')} aria-label="银杏双版本预览">
        {labels.map((label,i)=><div className={'pane '+(i?'after':'before')} key={i} style={mode==='wipe'&&i?{clipPath:'inset(0 0 0 '+split+'%)'}:{}}
          onPointerDown={e=>player.beginOrbit(e,i)} onPointerMove={e=>player.moveOrbit(e,i)} onPointerUp={player.finishOrbit}
          onPointerCancel={player.cancelOrbit} onLostPointerCapture={player.cancelOrbit} onPointerLeave={e=>player.leave(e,i)}>
          <Sky i={i}/>
          <div className="model">
            <canvas ref={el=>{if(el)player.canvases[i]=el}} aria-label={'银杏'+label+'，拖动旋转视角'}/>
          </div>
        </div>)}
        {mode==='pair'&&<div className="seam"><Icon name="sparkle"/></div>}
        {mode==='wipe'&&<div className="wipe-line" style={{'--split':split+'%'} as CSSProperties}>
          <span>‹ ›</span><input aria-label="拖动对比分界线" type="range" min="0" max="100" value={split}
            onChange={e=>set({split:e.target.valueAsNumber})} onPointerDown={player.startDivider} onPointerMove={player.moveDivider}
            onLostPointerCapture={player.clearDivider} onPointerCancel={player.clearDivider} onPointerUp={player.clearDivider}/>
        </div>}
        <div className="legend original" style={{display:mode==='solo'?'none':undefined}}><b>A</b>{labels[0]}{!compareOld&&<span>{(sizes[0]/1e6).toFixed(2)} MB</span>}</div>
        <div className="legend optimized"><b>B</b>{labels[1]}{!compareOld&&<><span>{(sizes[1]/1e6).toFixed(2)} MB</span><em><Icon name="arrow"/>{saved}%</em></>}</div>
        <div className="swatches" aria-label="展示台背景">{backgrounds.map(([id,name])=>
          <button key={id} className={id} title={name+'背景'} aria-pressed={tone===id} onClick={()=>set({tone:id})}/>)}
        </div>
        <button className="zoom-button" title={zoom?'还原大小':'放大细节'} onClick={()=>set({zoom:!zoom})}><Icon name={zoom?'minimize':'zoom'}/>{zoom?'1.4×':'1×'}</button>
        <div className="inspection" style={{display:turning?'none':undefined}} role="group" aria-label="软组织对照">
          <button disabled={!ready} aria-pressed={compareOld} onClick={player.toggleOld} title="左侧切换接入前的动作，右侧始终使用分区软组织">{compareOld?'返回无损对照':'对比旧版'}</button>
          <button disabled={!ready} onClick={player.inspectStretch} title="并排查看伸懒腰时尾根的褶皱"><Icon name="stretch"/>尾根 4.80 秒</button>
        </div>
        {turning&&<output className="bearing">{bearing}</output>}
        {!ready&&<div className="loading">
          <img src={logo} alt="银月猫典"/>
          <strong>{failure?'无法载入展示台':loading}</strong>
          {!failure?<div><i style={{width:progress+'%'}}/></div>:<p>请使用支持 WebGL 2 的新版 Chrome 或 Edge 打开。{failure}</p>}
        </div>}
      </section>
      <fieldset className="controls" disabled={!ready}>
        <button title="上个动作（←）" onClick={()=>choose(selected-1)}><Icon name="prev"/></button>
        <button className="primary" title={playing?'暂停（空格）':'继续（空格）'} onClick={player.play}><Icon name={playing?'pause':'play'}/></button>
        <button title="下个动作（→）" onClick={()=>choose(selected+1)}><Icon name="next"/></button>
        <div className="name"><span>{current.label}</span><small>{String(selected+1).padStart(2,'0')} / {actions.length}</small></div>
        <div className="timeline">
          <span>{time.toFixed(2)}</span>
          <input type="range" min="0" max="1000" aria-label="播放进度" value={pct*10} style={{'--progress':pct+'%'} as CSSProperties}
            onPointerDown={player.startSeek} onPointerCancel={player.endSeek} onChange={e=>player.seek(e.target.value)} onPointerUp={e=>e.currentTarget.blur()}/>
          <span>{current.duration.toFixed(2)} s</span>
        </div>
        <button onClick={()=>choose(selected)} title="从头重播"><Icon name="restart"/></button>
        <button onClick={player.single} title="向前一帧"><Icon name="step"/></button>
        <select aria-label="播放速度" value={rate} onChange={e=>{set({rate:Number(e.target.value)});e.target.blur()}}>{[.25,.5,1,1.5].map(n=><option key={n} value={n}>{n}×</option>)}</select>
        <button className="loop" onClick={()=>set({loop:!loop})} title={loop?'切换为顺序播放':'切换为单个循环'}><Icon name={loop?'loop':'list'}/>{loop?'单个循环':'顺序播放'}</button>
      </fieldset>
    </div>
    <section className="actions" aria-label="动作选择">
      <div className="section-heading">
        <h2>动作库 <span>{actions.length}</span></h2><p>{hint}</p>
        <div className="views" role="group" aria-label="切换视角">{views.map(([label,yaw,pitch])=>
          <button key={label} aria-pressed={angles.yaw===yaw&&angles.pitch===pitch} disabled={!ready}
            onClick={()=>player.setView(yaw,pitch)}>{pitch===null&&<Icon name="restart"/>}{label}</button>)}
        </div>
      </div>
      <div className="choices">{actions.map((a,i)=><button key={a.id} disabled={!ready} aria-pressed={selected===i} onClick={()=>choose(i)}>
        <Icon name={a.id}/>{a.label}{selected===i&&<i/>}
      </button>)}</div>
    </section>
  </main>
}
