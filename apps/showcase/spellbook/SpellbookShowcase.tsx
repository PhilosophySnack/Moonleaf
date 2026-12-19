import {useState, type CSSProperties} from 'react'
import metadata from '../../../package.json'
import seal from '@desktop/moonleaf.png'
import CatPicker from '@ui/picker/CatPicker'
import SpellbookSurface from '@ui/picker/SpellbookSurface'
import CardSilverGlint from '@ui/picker/CardSilverGlint'
import CardTilt from '@ui/picker/CardTilt'
import CatCardFaces from '@ui/picker/CatCardFaces'
import {cardPaintings} from '@ui/card-paintings'
import {translate} from '@ui/strings'
import {useBookPlayback, type View} from './useBookPlayback'
import ginkgo from '@characters/ginkgo/manifest.json'
import huangyue from '@characters/huangyue/manifest.json'
import ginkgoPortrait from '@characters/ginkgo/card.png'
import huangyuePortrait from '@characters/huangyue/card.png'
import './spellbook-showcase.css'

const catalog = [{...ginkgo, portrait:ginkgoPortrait}, {...huangyue, portrait:huangyuePortrait}]
const t = (key: string) => translate(key, 'zh')
const parts = [
  {id:'cover', name:'封面', detail:'黑珐琅月眠徽章'},
  {id:'rear', name:'背封', detail:'追星 · 旧银浮雕'},
  {id:'spread', name:'展开书页', detail:'星轨压纹与月牙扣'},
  {id:'pearl', name:'雾银卡背', detail:'雾银底与旧银浮雕'},
  {id:'graphite', name:'石墨卡背', detail:'旧石墨底与旧金浮雕'},
  {id:'ginkgo', name:'银杏卡面', detail:'冬日客厅 · 全息闪卡'},
  {id:'huangyue', name:'黄月卡面', detail:'檐下相望 · 全息闪卡'}
] as const
const hash = location.hash.slice(1)
const initialView = hash === 'sequence' ? hash : parts.find(p => p.id === hash)?.id ?? 'cover'
const sec = (ms: number) => (ms / 1000).toFixed(2)
const progress = (value: number) => ({'--progress': value + '%'} as CSSProperties)
const isCard = (view: View) => view === 'pearl' || view === 'graphite'

function Part({id, mini = false}: {id: View, mini?: boolean}) {
  if (mini && cardPaintings[id]) return <img src={cardPaintings[id]} alt="" draggable={false} />
  if (id === 'spread') return <><SpellbookSurface surface="page" leftPage /><SpellbookSurface surface="page" /></>
  if (isCard(id)) return (
    <CardTilt>
      <SpellbookSurface key={id} surface={id} />
      {id === 'pearl' && <CardSilverGlint finish="pearl" />}
    </CardTilt>
  )
  if (id === 'cover' || id === 'rear') return <SpellbookSurface key={id} surface={id} />
  return null
}

export default function SpellbookShowcase() {
  const {
    view, zoom, pan, dragging, playing, time, duration, speed, viewport, sequence, specimen,
    isPicker, inspectCards, resetView, seek, togglePlay, changeSpeed, inspect, zoomTo, down, move, up,
    thumbnailMove, leaveStage, leaveThumbnail
  } = useBookPlayback(initialView)
  const [background, setBackground] = useState('graphite')
  const [specimenBack, setSpecimenBack] = useState(false)
  const part = parts.find(p => p.id === view)
  const paintedCat = catalog.find(cat => cat.id === view && cardPaintings[cat.id])
  const label = playing ? '暂停' : '播放选猫动画'
  const stops = [{t:350,n:'正封'},{t:1100,n:'翻书'},{t:1540,n:'翻转升起'},{t:1900,n:'展开成弧'},{t:duration,n:'悬停'}]
  const showPart = (id: View) => {
    if (id !== view) setSpecimenBack(false)
    inspect(id)
  }

  return (
    <main className="atelier">
      <header className="mast">
        <div className="studio-name"><img className="seal" src={seal} alt="" draggable={false} />{metadata.productName}</div>
        <span className="mast-rule" aria-hidden="true" />
        <span className="mast-type">交互展示台</span>
      </header>
      <div className="worktop">
        <div className="workspace">
          <div ref={viewport} className={dragging ? 'viewport dragging' : 'viewport'} data-ground={background}
            tabIndex={0} aria-label="魔法书预览，空格播放或暂停，左右键逐帧查看"
            onPointerDown={down} onPointerMove={move} onPointerLeave={leaveStage}
            onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
            <div className="stage-label"><span />{part?.name ?? '选猫动画'}{part && <small>{part.detail}</small>}</div>
            <div className="world" style={{transform: 'translate('+pan.x+'px,'+pan.y+'px) scale('+zoom/100+')'}}>
              <div ref={sequence} className={['picker-layer', isPicker && 'shown', view === 'spread' && 'spread-only'].filter(Boolean).join(' ')}>
                <CatPicker catalog={catalog} language="zh" t={t} inspect inspectCards={inspectCards} />
              </div>
              {paintedCat ? (
                <button ref={node => { specimen.current = node }} key={view} type="button"
                  className="specimen card-specimen painted-specimen cat-card" data-cat={view}
                  aria-label={paintedCat.name.zh+'，单击翻面'} aria-pressed={specimenBack}
                  onClick={() => setSpecimenBack(!specimenBack)}>
                  <CatCardFaces cat={paintedCat} language="zh" back={specimenBack}
                    finish={catalog.indexOf(paintedCat) % 2 ? 'graphite' : 'pearl'} />
                </button>
              ) : !isPicker && (
                <div ref={node => { specimen.current = node }} className={isCard(view) ? 'specimen card-specimen' : 'specimen'}>
                  <Part id={view} />
                </div>
              )}
            </div>
            <span className="stage-hint">{paintedCat ? '移动光标看流光 · 单击翻面 · 拖动空白处平移' :
              inspectCards ? '单击猫卡翻面 · 拖动空白处平移' : '移动光标看银光 · 拖动画面平移'}</span>
          </div>
          <section className="transport" aria-label="动画控制">
            <div className="transport-head"><h2>选猫动画</h2><div className="steps">
              <button aria-label="上一帧" title="上一帧" onClick={() => seek(time - 1000 / 60)}>‹</button>
              <span className="time"><b>{sec(time)}</b> / {sec(duration)} s</span>
              <button aria-label="下一帧" title="下一帧" onClick={() => seek(time + 1000 / 60)}>›</button>
            </div></div>
            <div className="timeline-row">
              <button className="play" type="button" aria-label={label} title={label} onClick={togglePlay}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={playing ? 'M6 5h4v14H6zm8 0h4v14h-4z' : 'M7 4.6q0-1 1-.5L20 11.4q1 .6 0 1.2L8 19.9q-1 .5-1-.5Z'} />
                </svg>
              </button>
              <input className="scrub" type="range" aria-label="动画进度" aria-valuetext={sec(time)+' 秒'}
                min="0" max={duration} step="1" value={time} style={progress(time / duration * 100)}
                onChange={e => seek(e.target.valueAsNumber)} />
              <label className="speed">
                <select value={speed} onChange={e => changeSpeed(Number(e.target.value))} aria-label="播放速度">
                  {[.25, .5, 1].map(s => <option key={s} value={s}>{s}×</option>)}
                </select>
              </label>
            </div>
            <div className="segments">{stops.map(stop => <button key={stop.n} onClick={() => seek(stop.t)}>{stop.n}</button>)}</div>
          </section>
        </div>
        <aside className="inspector">
          <h1>银魔法书</h1>
          <section className="part-section">
            <h2>部件细看</h2>
            <div className="parts">
              {parts.map(p => (
                <button key={p.id} className="part-button" aria-pressed={view === p.id} onClick={() => showPart(p.id)}
                  onPointerMove={thumbnailMove} onPointerLeave={leaveThumbnail}>
                  <span className={p.id === 'spread' ? 'mini pair' : isCard(p.id) ? 'mini mini-card' : 'mini'}>
                    <Part id={p.id} mini />
                  </span>
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          </section>
          <section className="view-controls">
            <div className="control-line"><h2>放大细节</h2><output>{zoom}%</output></div>
            <div className="zoom-line">
              <button aria-label="缩小" disabled={zoom <= 60} onClick={() => zoomTo(zoom - 20)}>−</button>
              <input type="range" aria-label="展示缩放" min="60" max="240" step="5" value={zoom}
                style={progress((zoom - 60) / 1.8)} onChange={e => zoomTo(e.target.valueAsNumber)} />
              <button aria-label="放大" disabled={zoom >= 240} onClick={() => zoomTo(zoom + 20)}>＋</button>
            </div>
            <div className="control-line ground"><h2>展台底色</h2><div className="swatches">
              {[{id:'graphite',name:'石墨灰'},{id:'silver',name:'雾银白'}].map(g => (
                <button key={g.id} data-color={g.id} aria-label={g.name} title={g.name}
                  aria-pressed={background === g.id} onClick={() => setBackground(g.id)} />
              ))}
            </div></div>
            <button className="reset" onClick={resetView}>复位视图</button>
          </section>
        </aside>
      </div>
    </main>
  )
}
