import type { Box, Edge, HostContext, InputEvent, PetRenderState, Point, PointerInput, Roster, Settings } from './core.ts'
import type { UpdateInfo, UpdateAction } from './updates.ts'
import type { SceneInfo, SceneCommand } from './scenes.ts'

export type RosterAction = 'activate' | 'remove' | 'add' | 'begin' | 'drop' | 'cancel'
export type DragPhase = 'start' | 'move' | 'end' | 'cancel'
export type PickerAction = 'open' | 'close' | 'ready' | 'hit'
export type HostCommand = 'panel' | 'shortcut' | 'elevate' | 'inputPermissions' | 'permissions' | 'quit'

export interface HostInit {
  prefs: Settings
  context: HostContext
  platform: string
  packaged?: boolean
  update?: UpdateInfo
  scenes?: SceneInfo[]
  caps?: string[]
  roster?: Roster
  pointer?: PointerInput | null
  dockEdge?: Edge | null
}

export interface HostEventMap {
  update: UpdateInfo
  letter: Box | null
  viewUpdate: true
  scenes: SceneInfo[]
  viewScenes: string
  prefs: Settings
  context: HostContext
  roster: Roster
  pickerClosed: true
  pickerPointer: Point
  input: InputEvent
}

export type HostEvent = {
  [K in keyof HostEventMap]: [type: K, data: HostEventMap[K]]
}[keyof HostEventMap]

/** The sandboxed renderer only sees this application-specific bridge. */
export interface PetHost {
  init(): Promise<HostInit>
  picker(operation: PickerAction, value?: boolean): Promise<void>
  setting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<Settings>
  roster(operation: RosterAction, id?: string): Promise<void>
  command(id: HostCommand): Promise<void>
  update(action: UpdateAction): Promise<void>
  scene(action: SceneCommand, id: string): Promise<void>
  input(event: InputEvent, petId?: string | null): void
  panelDrag(phase: DragPhase): void
  drag(phase: DragPhase): void
  region(rects: Box[], edge: Edge | null, state: PetRenderState): void
  subscribe(callback: (...event: HostEvent) => void): () => void
}
