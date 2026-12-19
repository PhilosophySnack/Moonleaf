import {useLayoutEffect, useRef, useState, type PointerEvent} from 'react'
import {OrthographicCamera, Vector3, MathUtils} from 'three'
import {mount as mountGinkgo} from '@characters/ginkgo/three.js'
import {mount as mountHuangyue} from '@characters/huangyue/index.js'
import {walkCycle, ginkgoWalk, huangyueWalk} from '@engine/cat-walk'
import type {FrameInput, CharacterSession} from '@contracts'
import {selectSource, sync} from '../ginkgo/transport.js'
import Icon from '../ginkgo/Icon'
import logo from '@desktop/moonleaf.png'
import './walk.css'

const actors = [
  {name: '银杏', en: 'GINKGO', motion: ginkgoWalk, z: -.44, y: .51, span: 1.36},
  {name: '黄月', en: 'HUANGYUE', motion: huangyueWalk, z: -.18, y: .461, span: 1.25}
]
const views = [['正面',0,5],['斜侧',-56,7],['侧面',-90,0],['后方',180,6],['俯视',0,90]] as const
const paws = ['左后','左前','右后','右前']
type Angle = {yaw: number, pitch: number}
type Drag = Angle & {id: number, x: number, y: number, width: number}

// Both actors share orbit angles. Ginkgo has a separate presentation camera so
// orbiting it does not alter the camera used by the original motion solver.
function cameraFor({z, y, span, motion}: typeof actors[number], angle: Angle) {
  const center = new Vector3(0, y, z)
  const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 20)
  function update(base: OrthographicCamera) {
    const view = motion === ginkgoWalk ? camera : base
    const h = span * (1 + .32 * Math.abs(Math.sin(MathUtils.degToRad(angle.pitch)))) / 2
    view.top = h
    view.bottom = -h
    view.right = h * 704 / 535
    view.left = -view.right
    view.rotation.set(-MathUtils.degToRad(angle.pitch), MathUtils.degToRad(angle.yaw), 0, 'YXZ')
    view.position.set(0, 0, 3).applyQuaternion(view.quaternion).add(center)
    view.updateProjectionMatrix()
    view.updateMatrixWorld()
  }
  return {loopWalk: true, camera, update}
}

export default function Walk() {
  const [angle, setAngle] = useState({yaw: -56, pitch: 7})
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const canvases = useRef<(HTMLCanvasElement | null)[]>([])
  const drag = useRef<Drag | null>(null)
  const orbit = useRef({...angle})
  const clock = useRef({last: 0, dirty: false, playing: true, speed: 1})
  const manualStep = useRef<(() => void) | null>(null)

  function play() {
    clock.current.playing = !clock.current.playing
    clock.current.last = performance.now()
    setPlaying(clock.current.playing)
  }
  function step() {
    clock.current.playing = false
    setPlaying(false)
    manualStep.current?.()
  }
  function aim(yaw: number, pitch: number) {
    Object.assign(orbit.current, {yaw, pitch})
    setAngle({yaw, pitch})
    clock.current.dirty = true
  }
  function begin(e: PointerEvent<HTMLDivElement>) {
    if (!ready || !e.isPrimary || e.button !== 0) return
    drag.current = {id: e.pointerId, x: e.clientX, y: e.clientY, ...orbit.current, width: e.currentTarget.clientWidth}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function turn(e: PointerEvent<HTMLDivElement>) {
    const start = drag.current
    if (!start || start.id !== e.pointerId) return
    const h = start.yaw - 300 * (e.clientX - start.x) / start.width
    const v = start.pitch + 220 * (e.clientY - start.y) / start.width
    aim(((h + 180) % 360 + 360) % 360 - 180, MathUtils.clamp(v, -90, 90))
  }

  useLayoutEffect(() => {
    const input: FrameInput = {
      skin: 'pollen', keys: new Set(), pointer: {x: 0, y: 0, buttons: 0}, deskPointer: null,
      transitions: [], generation: 0, private: false, mouseIntent: false, mouseActive: false, userActive: false,
      typingStyle: 'upright', deskFinish: 'original', eyeStyle: 'amber', followEyes: false, volume: 0, idleElapsed: 0
    }
    const pets: CharacterSession[] = []
    const timer = clock.current
    let raf = 0, disposed = false, seed = 0, seconds = 0

    function show(dt: number) {
      timer.dirty = false
      seconds += dt
      sync(seconds, ++seed)
      for (const pet of pets) pet.frame(dt, input)
      setElapsed(seconds)
    }
    function frame(now: number) {
      if (disposed) return
      if (!document.hidden && timer.playing && now - timer.last >= 1000 / 32) {
        show(Math.min((now - timer.last) * .001, .10) * timer.speed)
        timer.last = now
      } else if (timer.dirty) show(0)
      raf = requestAnimationFrame(frame)
    }
    function shortcut(e: KeyboardEvent) {
      if (e.altKey || e.metaKey || e.ctrlKey) return
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) play()
      }
      if (e.code === 'ArrowRight') {
        e.preventDefault()
        step()
      }
    }
    async function start() {
      const [left, right] = canvases.current
      if (!left || !right) return
      try {
        selectSource('packed')
        const results = await Promise.allSettled([
          mountGinkgo(left, '3D', cameraFor(actors[0], orbit.current)),
          mountHuangyue(right, '3D', cameraFor(actors[1], orbit.current))
        ])
        for (const result of results) {
          if (result.status === 'fulfilled') pets.push(result.value)
        }
        const failure = results.find(result => result.status === 'rejected')
        if (failure) throw failure.reason
        if (disposed) {
          for (const pet of pets) pet.dispose()
          return
        }
        pets[0].action?.('walk')
        show(0)
        manualStep.current = () => show(1 / 30)
        setReady(true)
        window.addEventListener('keydown', shortcut)
        timer.last = performance.now()
        raf = requestAnimationFrame(frame)
      } catch (reason) {
        for (const pet of pets.splice(0)) pet.dispose()
        if (!disposed) setError(reason instanceof Error ? reason.message : String(reason))
        console.error(reason)
      }
    }
    // The inert model blocks follow the entry script in the standalone file.
    if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', start, {once: true})
    else void start()
    return () => {
      disposed = true
      manualStep.current = null
      cancelAnimationFrame(raf)
      window.removeEventListener('DOMContentLoaded', start)
      window.removeEventListener('keydown', shortcut)
      for (const pet of pets) pet.dispose()
    }
  }, [])

  return (
    <main>
      <header>
        <img src={logo} alt="" /><div className="brand">银月猫典<small>MOONLEAF</small></div>
        <h1>四肢慢走</h1>
        <div className="views">
          {views.map(([name, h, v]) => (
            <button key={name} onClick={() => aim(h, v)} aria-pressed={angle.yaw === h && angle.pitch === v}>{name}</button>
          ))}
        </div>
      </header>
      <section>
        {actors.map((actor, i) => (
          <article key={actor.name}>
            <div className="title"><i /><h2>{actor.name}</h2><span>{actor.en}</span><b>{actor.motion.period.toFixed(2) + ' 秒 / 轮'}</b></div>
            <div className="art" onPointerDown={begin} onPointerMove={turn} onLostPointerCapture={() => { drag.current = null }}>
              <div className="shadow" style={{opacity: Math.max(0, 1 - Math.abs(angle.pitch) / 40)}} />
              <canvas ref={el => { canvases.current[i] = el }} aria-label={actor.name + '慢走，拖动旋转'} />
            </div>
            <div className="paws">
              {walkCycle(actor.motion, elapsed).feet.map((paw, j) => (
                <span key={j} className={paw.support ? 'down' : ''}><i />{paws[j]}</span>
              ))}
            </div>
          </article>
        ))}
        {!ready && <div className="load">{error || '正在加载银杏和黄月…'}</div>}
      </section>
      <footer>
        <fieldset disabled={!ready}>
          <button className="play" title={playing ? '暂停（空格）' : '继续（空格）'} onClick={play}>
            <Icon name={playing ? 'pause' : 'play'} />{playing ? '暂停' : '继续'}
          </button>
          <button title="向前一帧（→）" onClick={step}><Icon name="step" />逐帧</button>
          <div className="rates">
            {[.25, .5, 1].map(rate => (
              <button key={rate} aria-pressed={speed === rate} onClick={() => {
                clock.current.speed = rate
                setSpeed(rate)
              }}>{rate + '×'}</button>
            ))}
          </div>
        </fieldset>
        <span>拖动画面转动视角 <em>·</em> 实心圆表示落爪支撑</span>
      </footer>
    </main>
  )
}
