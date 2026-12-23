import { powerMonitor, screen, type BrowserWindow, type Point, type Rectangle } from 'electron'
import type {
  CatManifest, HostContext, InputEvent, PointerInput
} from '../../../packages/contracts/src/core.ts'
import { inactiveContext } from './native-context.ts'
import { monitor } from './platform.ts'
import type { PetWindow } from './pet-window.ts'
import { send } from './windows.ts'

interface InputServices {
  panel: BrowserWindow
  pets: Map<string, PetWindow>
  manifest(cat: string): CatManifest
  updatePlacement(cursor: Point): void
  placing(): boolean
  save(): void
}

export function createDesktopInput(services: InputServices) {
  const { panel, pets, manifest } = services
  let context: HostContext = inactiveContext()
  let hidden = false
  let sceneFocused = false
  let heldCaps: string[] = []
  let lastCursor: Point | undefined
  let systemActive = false
  let nextActivityCheck = 0
  let monitorKey = ''
  let stopMonitor: (() => void) | undefined

  function supportsInput(pet: PetWindow) {
    return !pet.pending && pet.settings.desktopInput &&
      !!manifest(pet.cat).inputModes?.includes(pet.settings.mode)
  }

  function inputAllowed(pet: PetWindow) {
    return supportsInput(pet) && !hidden && context.focus === 'clear'
  }

  function sendCaps(codes: string[]) {
    heldCaps = codes
    for (const pet of pets.values()) {
      const keys = inputAllowed(pet) ? codes : []
      const signature = keys.join(',')
      if (signature === pet.capsSignature) continue
      pet.capsSignature = signature
      send(pet.window, 'input', { type: 'caps', codes: keys })
    }
  }

  function resetInput() {
    heldCaps = []
    for (const pet of pets.values()) {
      pet.capsSignature = ''
      pet.lastPointer = ''
      send(pet.window, 'input', { type: 'reset' })
    }
  }

  function broadcastContext(avoidFullscreen: boolean) {
    const hide = sceneFocused || (avoidFullscreen && context.fullscreen)
    if (hide !== hidden) {
      hidden = hide
      for (const pet of pets.values()) pet.visibility()
    }
    if (hidden || context.focus !== 'clear') resetInput()
    send(panel, 'context', context)
    for (const pet of pets.values()) send(pet.window, 'context', context)
  }

  function observe(avoidFullscreen: boolean) {
    const desktopInput = [...pets.values()].some(supportsInput)
    const key = [desktopInput, avoidFullscreen].join(',')
    if (key === monitorKey) {
      sendCaps(heldCaps)
      return
    }
    monitorKey = key
    stopMonitor?.()
    context = inactiveContext()
    broadcastContext(avoidFullscreen)
    stopMonitor = monitor({ desktopInput, avoidFullscreen }, (current, codes) => {
      const previous = context
      context = current
      if (current.focus !== previous.focus || current.fullscreen !== previous.fullscreen ||
          current.access !== previous.access) broadcastContext(avoidFullscreen)
      sendCaps(codes)
      if (current.buttons !== previous.buttons && !hidden) publishPointer()
    })
  }

  function pointerAt(
    pet: PetWindow, cursor: Point, box: Rectangle, moved: boolean, overAny: boolean, dragging: boolean
  ): PointerInput {
    const frame = pet.bounds(box)
    const u = (cursor.x - frame.x) / frame.width
    const v = (cursor.y - frame.y) / frame.height
    const bounds = screen.getDisplayNearestPoint(cursor).bounds
    const { buttons } = context
    const desk = inputAllowed(pet) && !dragging && !overAny ? {
      x: 2 * (cursor.x - bounds.x) / bounds.width - 1,
      y: 2 * (cursor.y - bounds.y) / bounds.height - 1,
      buttons
    } : null
    return { type: 'pointer', u, v, moved, systemActive, x: (u - .45) * 3.4, y: (v - .32) * 3.8, buttons, desk }
  }

  function publishPointer() {
    const cursor = screen.getCursorScreenPoint()
    services.updatePlacement(cursor)
    if (hidden || !pets.size) return
    const now = performance.now()
    if (now >= nextActivityCheck) {
      systemActive = powerMonitor.getSystemIdleTime() === 0
      nextActivityCheck = now + 100
    }
    const moved = !!lastCursor && (cursor.x !== lastCursor.x || cursor.y !== lastCursor.y)
    lastCursor = cursor
    const frames = [...pets.values()].filter(pet => !pet.pending)
      .map(pet => ({ pet, box: pet.window.getContentBounds() }))
    const overAny = frames.some(({ pet, box }) => pet.over(cursor, box))
    const dragging = services.placing() || frames.some(({ pet }) => pet.dragging)
    for (const { pet, box } of frames) {
      pet.macHit(cursor, box)
      const signature = [
        cursor.x, cursor.y, box.x, box.y, box.width, box.height,
        context.buttons, inputAllowed(pet), dragging, overAny, systemActive
      ].join(',')
      if (signature === pet.lastPointer) continue
      pet.lastPointer = signature
      send(pet.window, 'input', pointerAt(pet, cursor, box, moved, overAny, dragging))
    }
  }

  function initialState(pet?: PetWindow) {
    if (pet) pet.lastPointer = ''
    return {
      context,
      caps: pet && inputAllowed(pet) ? heldCaps : [],
      pointer: pet ? pointerAt(pet, screen.getCursorScreenPoint(), pet.window.getContentBounds(), false, true, false) : null
    }
  }

  function fromPanel(pet: PetWindow, data: InputEvent) {
    if (!data || typeof data !== 'object') return
    if (data.type === 'action') {
      const cat = manifest(pet.cat)
      const { mode } = pet.settings
      const actions = cat.actions[mode] ?? []
      if (data.id !== 'toy' && !actions.includes(data.id)) return
      if (pet.edge && !cat.partControls?.[mode]?.some(part => part.options.includes(data.id))) {
        pet.setDock(null)
        services.save()
      }
      send(pet.window, 'input', { type: 'action', id: data.id })
      return
    }
    if (context.focus === 'secure') return
    if (data.type === 'pointer' && Number.isFinite(data.x) && Number.isFinite(data.y)) {
      send(pet.window, 'input', { type: 'pointer', x: data.x, y: data.y, buttons: data.buttons & 7 })
    }
    if (data.type === 'key' && typeof data.code === 'string' && data.code.length < 24 && typeof data.down === 'boolean') {
      send(pet.window, 'input', { type: 'key', code: data.code, down: data.down })
    }
    if (data.type === 'reset' || data.type === 'padReset') send(pet.window, 'input', { type: data.type })
  }

  return {
    observe, publishPointer, initialState, fromPanel,
    setSceneFocus(value:boolean, avoidFullscreen:boolean) {
      if (sceneFocused===value) return
      sceneFocused=value
      broadcastContext(avoidFullscreen)
    },
    get context() { return context },
    hidden: () => hidden,
    stop: () => stopMonitor?.()
  }
}
