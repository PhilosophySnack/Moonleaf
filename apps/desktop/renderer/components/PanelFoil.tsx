import {useLayoutEffect, useRef} from 'react'
import fragmentSource from './panel-foil.frag.glsl?raw'
import reflectionUrl from '@assets/foil-reflectance.png'

const vertexSource = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`
function createFoil(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let program: WebGLProgram | null = null
  let tiltUniform: WebGLUniformLocation | null = null
  let sizeUniform: WebGLUniformLocation | null = null
  let frame = 0, lastTime = 0
  const reflection = new Image()
  let lightMap: WebGLTexture | null = null
  let x = 0, y = 0, targetX = 0, targetY = 0

  function draw(now: number) {
    frame = 0
    if (!program || document.hidden) return
    // Reflected light changes slowly. Leave high-refresh frames available to the controls.
    if (lastTime && now-lastTime < 1000/60 - 1) { schedule(); return }
    const step = 1 - Math.exp(-Math.min(lastTime ? now-lastTime : 16, 60)/85)
    lastTime = now
    x += (targetX-x)*step
    y += (targetY-y)*step
    const moving = Math.max(Math.abs(targetX-x), Math.abs(targetY-y)) > .001
    if (!moving) { x=targetX; y=targetY; lastTime=0 }
    gl.uniform2f(tiltUniform, x, y)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (!canvas.hasAttribute('data-ready')) canvas.dataset.ready = ''
    if (moving) schedule()
  }
  function schedule() {
    if (program && lightMap && !document.hidden && !frame) frame = requestAnimationFrame(draw)
  }
  function resize() {
    if (!program) return
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    // Only the soft reflectance map uses this buffer. The fine print has its own native-resolution layer.
    const texels = (reflection.naturalWidth || 329) * (reflection.naturalHeight || 713)
    const scale = Math.min(devicePixelRatio || 1, 1, Math.sqrt(texels/(w*h)), 1080/Math.max(w,h))
    const width = Math.max(1, Math.round(w*scale)), height = Math.max(1, Math.round(h*scale))
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    gl.viewport(0, 0, width, height)
    gl.uniform2f(sizeUniform, width, height)
    schedule()
  }
  function uploadReflection() {
    if (!program || !reflection.complete || !reflection.naturalWidth || lightMap) return
    lightMap = gl.createTexture()
    if (!lightMap) return
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, lightMap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, reflection)
    gl.uniform1i(gl.getUniformLocation(program,'uReflection'), 0)
    resize()
  }
  function initialize() {
    const next = gl.createProgram()
    if (!next) return
    for (const [type, source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]] as const) {
      const shader = gl.createShader(type)
      if (!shader) { gl.deleteProgram(next); return }
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(next, shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(next)
    if (!gl.getProgramParameter(next, gl.LINK_STATUS)) {
      console.warn('Panel foil shader:', gl.getProgramInfoLog(next))
      gl.deleteProgram(next)
      return
    }
    program = next
    gl.useProgram(program)
    tiltUniform = gl.getUniformLocation(program, 'uTilt')
    sizeUniform = gl.getUniformLocation(program, 'uResolution')
    resize()
    uploadReflection()
  }
  function point(event: PointerEvent) {
    if (motion.matches || !program || event.pointerType === 'touch') return
    targetX = Math.max(-1, Math.min(1, event.clientX/innerWidth*2-1))
    targetY = Math.max(-1, Math.min(1, 1-event.clientY/innerHeight*2))
    if (targetX !== x || targetY !== y) schedule()
  }
  function neutral() {
    targetX = targetY = 0
    if (motion.matches) x = y = 0
    schedule()
  }
  function stopFrame() {
    cancelAnimationFrame(frame)
    frame = lastTime = 0
  }
  function visibility() {
    if (document.hidden) stopFrame()
    else neutral()
  }
  function lost(event: Event) {
    event.preventDefault()
    stopFrame()
    program = null
    lightMap = null
    delete canvas.dataset.ready
  }

  reflection.onload = uploadReflection
  reflection.src = reflectionUrl
  initialize()
  const bounds = new ResizeObserver(resize)
  bounds.observe(canvas)
  window.addEventListener('pointermove', point, {passive:true})
  document.documentElement.addEventListener('pointerleave', neutral)
  window.addEventListener('blur', neutral)
  document.addEventListener('visibilitychange', visibility)
  motion.addEventListener('change', neutral)
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', initialize)
  return () => {
    stopFrame()
    bounds.disconnect()
    window.removeEventListener('pointermove', point)
    document.documentElement.removeEventListener('pointerleave', neutral)
    window.removeEventListener('blur', neutral)
    document.removeEventListener('visibilitychange', visibility)
    motion.removeEventListener('change', neutral)
    canvas.removeEventListener('webglcontextlost', lost)
    canvas.removeEventListener('webglcontextrestored', initialize)
    reflection.onload = null
    if (lightMap) gl.deleteTexture(lightMap)
    if (program) gl.deleteProgram(program)
  }
}

export default function PanelFoil() {
  const surface = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = surface.current
    const gl = canvas?.getContext('webgl2', {
      alpha:false, antialias:false, depth:false, stencil:false, powerPreference:'low-power'
    })
    if (canvas && gl) return createFoil(canvas, gl)
  }, [])

  return (
    <div className="panel-foil" aria-hidden="true">
      <canvas ref={surface}/>
      <svg className="foil-trace" viewBox="0 0 116 32" fill="none">
        <path d="M13 2 C13.6 15 13.8 15.2 24 16 C13.8 16.7 13.6 17 13 30 C12.4 17 12.2 16.7 2 16 C12.2 15.2 12.4 15 13 2Z" fill="#525762" opacity=".43"/>
        <path d="M31 12.5H116" stroke="#5c6270" strokeWidth="1.15" strokeDasharray="2.3 4.3" opacity=".42"/>
      </svg>
    </div>
  )
}
