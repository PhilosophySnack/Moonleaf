import type { BrowserWindow, Point, Rectangle, Screen, Size } from 'electron'
import type { DragPhase } from '../../../packages/contracts/src/host.ts'
import type { Edge, InputEvent, PetInfo, PetRenderState, PetStatus, Position, Settings } from '../../../packages/contracts/src/core.ts'
import { edgeDrag, horizontalInsets, pinToEdge } from '../../../packages/engine/src/edge-drag.ts'
import { logicalFrame, windowFrame } from '../../../packages/engine/src/pet-frame.ts'

export interface PetRecord extends PetInfo {
  dockEdge: Edge | null
  position: Position | null
  pending?: boolean
}

interface WindowServices {
  screen: Pick<Screen, 'getDisplayMatching' | 'getDisplayNearestPoint' | 'getCursorScreenPoint'>
  win: boolean
  verticalPadding?: number
  settings: Settings
  size(): Size
  save(): void
  input(event: InputEvent): void
  hidden(): boolean
  statusChanged(): void
}

interface Drag {
  width: number
  step: ReturnType<typeof edgeDrag>
  moved: boolean
}

function validRegion(rects: unknown): rects is Rectangle[] {
  return Array.isArray(rects) && rects.length <= 8000 && rects.every(r =>
    r && [r.x, r.y, r.width, r.height].every(Number.isSafeInteger) && r.width > 0 && r.height > 0)
}

// Positions from Electron, cursor deltas and work areas are all in desktop DIP.
export function createPetWindow(window: BrowserWindow, record: PetRecord, services: WindowServices) {
  const { screen, win, size, save, input, hidden, verticalPadding } = services
  const bounds = (box = window.getBounds()) => logicalFrame(box, verticalPadding)
  let dockEdge = record.dockEdge
  let restorePosition = dockEdge ? null : record.position
  let drag: Drag | null = null
  let freeShape: { width: number, left: number, right: number } | null = null
  let measureFreeAfter = 0
  let hitRegion: Rectangle[] = []
  let letter: Rectangle | null = null
  let ignoringMouse = true
  let ready = false
  let renderState: PetRenderState = 'loading'
  let status: PetStatus = 'loading'

  const pet = {
    window, id: record.id, cat: record.cat, number: record.number,
    pending: !!record.pending, settings: services.settings, lastPointer: '', capsSignature: '',
    get edge() { return dockEdge },
    get dragging() { return !!drag },
    get status() { return status },
    snapshot(): PetRecord {
      const { x, y } = bounds()
      const position: Position = restorePosition ?? [x, y]
      return { id: pet.id, cat: pet.cat, number: pet.number, position, dockEdge }
    },
    bounds, constrain, resize, place, region, gesture, setDock, over, macHit, visibility, finishPlacement, setLetter
  }
  window.setIgnoreMouseEvents(true)
  window.on('show', updateStatus)
  window.on('hide', updateStatus)
  window.on('minimize', updateStatus)
  window.on('restore', updateStatus)
  window.once('ready-to-show', () => {
    ready = true
    visibility()
  })

  function updateStatus() {
    if (window.isDestroyed()) return
    const next: PetStatus = renderState === 'error' ? 'error'
      : hidden() ? 'fullscreen'
      : !ready || renderState === 'loading' ? 'loading'
      : !hitRegion.length || !window.isVisible() || window.isMinimized() ? 'hidden' : 'visible'
    if (next === status) return
    status = next
    if (!pet.pending) services.statusChanged()
  }

  function visibility() {
    if (!ready) return updateStatus()
    if (hidden()) window.hide()
    else window.showInactive()
    updateStatus()
  }

  function insets(width: number) {
    if (!freeShape) return
    const scale = width / freeShape.width
    return { left: freeShape.left * scale, right: freeShape.right * scale }
  }

  function place(box: Rectangle) {
    // Recycling OS-rounded dimensions causes growth on fractional-DPI monitors.
    window.setBounds(windowFrame({ x: Math.round(box.x), y: Math.round(box.y), ...size() }, verticalPadding))
  }

  function constrain(position?: Position) {
    const box = bounds()
    if (position) [box.x, box.y] = position
    place(pinToEdge(box, screen.getDisplayMatching(box).workArea, dockEdge, insets(box.width)))
  }

  function resize() {
    restorePosition = null
    const box = bounds()
    const next = size()
    const area = screen.getDisplayMatching(box).workArea
    const x = box.x + box.width - next.width
    const y = box.y + box.height - next.height
    place(pinToEdge({ x, y, ...next }, area, dockEdge, insets(next.width)))
  }

  function setDock(edge: Edge | null, offsetX = 0) {
    if (edge === dockEdge) return
    if (!edge) measureFreeAfter = performance.now() + 350
    dockEdge = edge
    input({ type: 'edge', side: edge, offsetX })
  }

  function ignoreMouse(ignore: boolean) {
    if (ignore === ignoringMouse) return
    window.setIgnoreMouseEvents(ignore)
    ignoringMouse = ignore
  }

  function over(cursor: Point, box = window.getContentBounds()) {
    const x = cursor.x - box.x
    const y = cursor.y - box.y
    return !pet.pending && shape().some(r =>
      x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height)
  }

  // The envelope extends the clickable shape only. Snap distances use the cat's mask.
  function shape() {
    return letter && renderState==='ready' && hitRegion.length ? [...hitRegion,letter] : hitRegion
  }

  function setLetter(box: Rectangle | null) {
    letter = box
    if (win && renderState==='ready') window.setShape(shape())
    else macHit(screen.getCursorScreenPoint())
  }

  function macHit(cursor: Point, box?: Rectangle) {
    if ((!win || renderState === 'arriving') && !drag) ignoreMouse(!over(cursor, box))
  }

  function finishPlacement(onTop: boolean) {
    pet.pending = false
    restorePosition = null
    window.setAlwaysOnTop(onTop, 'floating')
    if (win && renderState !== 'arriving') ignoreMouse(!hitRegion.length)
    else macHit(screen.getCursorScreenPoint())
  }

  function region(rects: unknown, width: number, renderedEdge?: Edge | null, state: PetRenderState = 'ready') {
    if (!validRegion(rects)) return
    const changed = renderState !== state || !!hitRegion.length !== !!rects.length
    renderState = state
    hitRegion = rects
    if (changed) updateStatus()
    if (!rects.length && !renderedEdge && !dockEdge) freeShape = null
    if ((state === 'ready' || state === 'arriving') && rects.length && !dockEdge && !renderedEdge &&
        Number.isSafeInteger(width) && width > 0 && performance.now() >= measureFreeAfter) {
      freeShape = { width, ...horizontalInsets(rects, width) }
      if (restorePosition) {
        constrain(restorePosition)
        restorePosition = null
      }
    }
    // Keep the transparent window intact until the ornament fades.
    // Only the cat's own alpha mask participates in pointer decisions.
    if (win && state !== 'arriving') {
      if (!rects.length || pet.pending) ignoreMouse(true)
      window.setShape(shape())
      if (rects.length && !pet.pending) ignoreMouse(false)
    } else {
      macHit(screen.getCursorScreenPoint())
    }
  }

  function gesture(phase: DragPhase, cursor: Point, canPeek: boolean) {
    if (pet.pending) return
    if (phase === 'start') {
      if (drag) return
      restorePosition = null
      const box = bounds()
      drag = { width: box.width, step: edgeDrag(cursor, box, dockEdge, canPeek), moved: false }
      return
    }
    if (!drag) return
    if (phase === 'cancel') {
      if (drag.moved) {
        if (!dockEdge) input({ type: 'carry', phase: 'end' })
        save()
      }
      drag = null
      macHit(cursor)
      return
    }
    if (phase !== 'move' && phase !== 'end') return
    drag.moved = true
    const area = screen.getDisplayNearestPoint(cursor).workArea
    const next = drag.step(cursor, area, phase === 'end', insets(drag.width))
    place(next.box)
    setDock(next.edge, next.offsetX)
    if (next.carry) input({ type: 'carry', ...next.carry })
    if (phase === 'end') {
      drag = null
      macHit(cursor)
      save()
    }
  }
  return pet
}

export type PetWindow = ReturnType<typeof createPetWindow>
