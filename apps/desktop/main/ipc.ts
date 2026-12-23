import { app, ipcMain, screen, shell, type Point, type Rectangle } from 'electron'
import type { DragPhase, HostCommand, HostInit, PickerAction, RosterAction } from '../../../packages/contracts/src/host.ts'
import type { Edge, InputEvent, PetRenderState, Settings } from '../../../packages/contracts/src/core.ts'
import * as platform from './platform.ts'
import type { DesktopSession } from './session.ts'
import type { UpdateAction } from '../../../packages/contracts/src/updates.ts'
import type { SceneCommand } from '../../../packages/contracts/src/scenes.ts'
import { matches, type SenderEvent } from './windows.ts'

async function runCommand(id: Exclude<HostCommand, 'panel'>) {
  if (id === 'shortcut') await platform.shortcut()
  else if (id === 'elevate' && platform.win) {
    app.releaseSingleInstanceLock()
    try {
      await platform.elevate()
      app.quit()
    } catch (error) {
      if (!app.requestSingleInstanceLock()) app.quit()
      throw error
    }
  } else if (id === 'inputPermissions' && !platform.win) {
    await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent')
  } else if (id === 'permissions' && !platform.win) {
    await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility')
  } else if (id === 'quit') app.quit()
  else throw Error('command')
}

export function hookIPC(session: DesktopSession) {
  const { panel, picker, input } = session
  const fromPanel = (event: SenderEvent) => !session.shuttingDown && matches(event, 'panel', panel)
  function fromPet(event: SenderEvent) {
    if (session.shuttingDown) return
    const pet = session.bySender.get(event.sender)
    if (pet && matches(event, 'pet', pet.window)) return pet
  }

  ipcMain.handle('pet:picker', (event, operation: PickerAction, value?: boolean) => {
    if (operation === 'open') {
      if (fromPanel(event)) picker.open()
      return
    }
    if (!picker.fromPicker(event)) return
    if (operation === 'ready') {
      picker.ready()
      input.publishPointer()
    }
    if (operation === 'hit' && typeof value === 'boolean') picker.setInteractive(value)
    if (operation === 'close') picker.showPanel()
  })

  ipcMain.handle('pet:init', async (event): Promise<HostInit | undefined> => {
    if (picker.fromPicker(event)) {
      return { prefs: session.prefs, context: input.context, platform: process.platform }
    }
    const pet = fromPet(event)
    if (!pet && !fromPanel(event)) return
    if (!pet) await session.scenes.ready
    return {
      prefs: pet?.settings ?? session.prefs,
      dockEdge: pet?.edge ?? null,
      platform: process.platform,
      packaged: app.isPackaged,
      update: pet ? undefined : session.updates.state,
      scenes: pet ? undefined : session.scenes.state(),
      roster: pet ? undefined : session.roster(),
      ...input.initialState(pet)
    }
  })

  ipcMain.handle('pet:scene', (event, command: SceneCommand, id: string) => {
    if (fromPanel(event)) return session.scenes.action(command,id)
    if (command==='visit' && picker.fromPicker(event)) {
      picker.showPanel()
      void session.scenes.action(command,id)
    }
  })

  ipcMain.handle('pet:update', (event, action:UpdateAction) => {
    if (fromPanel(event)) {
      if (action==='ready') return session.updates.ready()
      return session.updates.action(action)
    }
    const pet = fromPet(event)
    if (pet && action==='read') session.updates.read(pet)
  })

  ipcMain.handle('pet:roster', (event, operation: RosterAction, id?: string) => {
    const placement = ['add', 'begin', 'drop', 'cancel'].includes(operation)
    if (!fromPanel(event) && !(placement && picker.fromPicker(event))) return
    return session.rosterAction(operation, id)
  })

  ipcMain.handle('pet:setting', (event, key: keyof Settings, value: Settings[keyof Settings]) => {
    if (fromPanel(event)) return session.setting(key, value)
  })

  ipcMain.handle('pet:command', async (event, id: HostCommand) => {
    if (id === 'panel') {
      const pet = fromPet(event)
      if (!pet && !fromPanel(event)) return
      if (pet && !pet.pending) session.finishRoster(pet)
      picker.showPanel()
    } else if (fromPanel(event)) await runCommand(id)
  })

  let panelDrag: { cursor: Point, bounds: Rectangle } | null = null
  panel.on('blur', () => { panelDrag = null })
  ipcMain.on('panel:drag', (event, phase: DragPhase) => {
    if (!fromPanel(event)) return
    const cursor = screen.getCursorScreenPoint()
    if (phase === 'start') {
      panelDrag = panel.isMaximized() || panel.isFullScreen() ? null : { cursor, bounds: panel.getBounds() }
    } else if (phase === 'end' || phase === 'cancel') {
      panelDrag = null
    } else if (phase === 'move' && panelDrag) {
      const { cursor: from, bounds } = panelDrag
      panel.setBounds({ ...bounds, x: bounds.x + cursor.x - from.x, y: bounds.y + cursor.y - from.y })
    }
  })

  ipcMain.on('pet:input', (event, data: InputEvent, petId?: string | null) => {
    if (!fromPanel(event)) return
    const pet = session.activePet()
    // A delayed event from a previous selection must not affect the new pet.
    if (pet && (petId === undefined || petId === pet.id)) input.fromPanel(pet, data)
  })

  ipcMain.on('pet:drag', (event, phase: DragPhase) => {
    const pet = fromPet(event)
    if (!pet || pet.pending) return
    pet.gesture(phase, screen.getCursorScreenPoint(), !!session.manifest(pet.cat).edgePeek)
  })

  ipcMain.on('pet:region', (event, rects: unknown, width: number, edge: Edge | null, state: PetRenderState) => {
    if (state === 'ready' || state === 'arriving' || state === 'loading' || state === 'error') {
      fromPet(event)?.region(rects, width, edge, state)
    }
  })
}
