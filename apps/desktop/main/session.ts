import { app, Menu, nativeImage, screen, Tray, type Point, type Rectangle } from 'electron'
import { randomUUID } from 'node:crypto'
import { productName, productNameEn } from '../../../package.json'
import type { RosterAction } from '../../../packages/contracts/src/host.ts'
import type { Position, Roster, Settings } from '../../../packages/contracts/src/core.ts'
import { edgeSides } from '../../../packages/engine/src/edge-drag.ts'
import { normalize, petSize } from '../../../packages/engine/src/settings.ts'
import { windowFrame } from '../../../packages/engine/src/pet-frame.ts'
import { createDesktopInput } from './input.ts'
import { atCursor, defaultSpot } from './pet-placement.ts'
import { createPetWindow, type PetRecord, type PetWindow } from './pet-window.ts'
import { createPetRegistry } from './pet-registry.ts'
import * as platform from './platform.ts'
import { loadCatalog, openProfile } from './profiles.ts'
import { createPicker, send, windowFor } from './windows.ts'
import { desktopUpdates } from './updates/desktop.ts'
import { sceneLibrary } from './scenes/library.ts'

export function createSession() {
  const catalog = loadCatalog()
  const profile = openProfile(catalog)
  const { profiles } = profile
  const { pets, bySender, register, putAway, residents } = createPetRegistry(pet => {
    if (placement?.pet === pet) placement = null
    if (!shuttingDown && !pet.pending) finishRoster(activePet() ?? residents()[0])
  })
  let prefs = profile.prefs
  prefs.autoStart = platform.login()
  let activeId: string | null = null
  let placement: (Point & { pet: PetWindow }) | null = null
  let shuttingDown = false
  let pointerTimer: NodeJS.Timeout | undefined
  let tray: Tray

  const icon = nativeImage.createFromPath(platform.desktopResource('moonleaf.png'))
  app.dock?.setIcon(icon)
  const panel = windowFor('panel', {
    title: prefs.language === 'en' ? productNameEn : productName, icon,
    width: 550, height: 730, minWidth: 395, minHeight: 460, backgroundColor: '#cacbce'
  })
  const picker = createPicker(panel, cancelPlacement, () => shuttingDown)
  const updates = desktopUpdates(panel, residents, picker.showPanel)
  const input = createDesktopInput({
    panel, pets, manifest, save, placing: () => !!placement,
    updatePlacement(cursor) {
      picker.publish(cursor)
      movePlacement(cursor)
    }
  })

  const scenes = sceneLibrary(panel, picker.showPanel, () => prefs.language==='en',
    value => { if(!shuttingDown) input.setSceneFocus(value,prefs.avoidFullscreen) }, () => shuttingDown)

  function manifest(cat: string) {
    const installed = catalog.find(item => item.id === cat)
    if (!installed) throw Error('Unknown cat')
    return installed
  }

  function activePet() {
    return activeId === null ? undefined : pets.get(activeId)
  }

  function roster(): Roster {
    return { activeId, pets: residents().map(({ id, cat, number, status }) => ({ id, cat, number, status })) }
  }

  function publishRoster() {
    if (!shuttingDown) send(panel, 'roster', roster())
  }

  function save() {
    profile.save(prefs, activeId, residents().map(pet => pet.snapshot()))
  }

  function refreshPrefs() {
    for (const pet of pets.values()) {
      pet.settings = profiles.forCat(prefs, pet.cat)
      send(pet.window, 'prefs', pet.settings)
    }
    send(panel, 'prefs', prefs)
  }

  function changeTarget(pet?: PetWindow) {
    if (activeId === pet?.id) return
    const previous = activePet()
    if (previous) send(previous.window, 'input', { type: 'padReset' })
    activeId = pet?.id ?? null
    if (pet) prefs = profiles.select(prefs, pet.cat)
    refreshPrefs()
  }

  function finishRoster(pet?: PetWindow) {
    changeTarget(pet)
    publishRoster()
    input.observe(prefs.avoidFullscreen)
    save()
  }

  function updateTray() {
    const zh = prefs.language === 'zh'
    tray.setToolTip(zh ? productName : productNameEn)
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: zh ? '打开设置' : 'Open settings', click: picker.showPanel },
      { label: zh ? '去冬日客厅' : 'Visit Winter Lounge', click: () => void scenes.action('visit','winter') },
      { label: zh ? '管理场景' : 'Manage scenes', click: () => scenes.show('') },
      { type: 'separator' },
      { label: zh ? '退出桌宠' : 'Quit pet', click: () => app.quit() }
    ]))
  }

  function sizeFor(cat: string) {
    return petSize(profiles.forCat(prefs, cat).scale, manifest(cat).baseScale)
  }

  function boundsOfPets() {
    return residents().map(pet => pet.bounds())
  }

  function nextNumber(cat: string) {
    return 1 + Math.max(0, ...residents().filter(pet => pet.cat === cat).map(pet => pet.number))
  }

  function createPet(record: PetRecord, box: Rectangle) {
    const verticalPadding = manifest(record.cat).verticalPadding
    const window = windowFor('pet', {
      ...windowFrame(box, verticalPadding), frame: false, transparent: true, hasShadow: false, resizable: false,
      maximizable: false, fullscreenable: false, focusable: false, skipTaskbar: true, roundedCorners: false
    })
    const pet = createPetWindow(window, record, {
      screen, win: platform.win, settings: profiles.forCat(prefs, record.cat), save, verticalPadding,
      size: () => sizeFor(record.cat), input: data => send(window, 'input', data), hidden: input.hidden,
      statusChanged: publishRoster
    })
    const contents = window.webContents
    register(pet)
    function failed() {
      if (!shuttingDown && !window.isDestroyed() && bySender.has(contents)) pet.region([],0,null,'error')
    }
    contents.on('render-process-gone', failed)
    contents.on('did-fail-load', (_event, code, _description, _url, main) => {
      if (main && code !== -3) failed()
    })
    contents.on('context-menu', (_event, params) => {
      if (shuttingDown || pet.pending || pet.dragging) return
      const zh = prefs.language === 'zh'
      Menu.buildFromTemplate([
        {
          label: zh ? '打开设置' : 'Open settings',
          click() {
            if (window.isDestroyed() || shuttingDown) return
            finishRoster(pet)
            picker.showPanel()
          }
        },
        {
          label: zh ? '去冬日客厅' : 'Visit Winter Lounge',
          click: () => void scenes.action('visit','winter')
        },
        {
          label: zh ? '收起这只猫' : 'Put this cat away',
          click() {
            if (!window.isDestroyed() && !shuttingDown) putAway(pet)
          }
        }
      ]).popup({ window, sourceType: params.menuSourceType })
    })
    window.setAlwaysOnTop(pet.pending || prefs.onTop, 'floating')
    if (!platform.win) window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    return pet
  }

  function add(cat: string, dragged = false) {
    const cursor = screen.getCursorScreenPoint()
    const size = sizeFor(cat)
    const display = dragged ? screen.getDisplayNearestPoint(cursor) : screen.getDisplayMatching(panel.getBounds())
    const box = dragged ? atCursor(display.workArea, size, cursor) : defaultSpot(display.workArea, size, boundsOfPets())
    const pet = createPet({
      id: randomUUID(), cat, number: nextNumber(cat), dockEdge: null, position: null, pending: dragged
    }, box)
    pet.place(box)
    if (dragged) placement = { pet, x: box.x, y: box.y }
    else finishRoster(pet)
  }

  function movePlacement(cursor: Point) {
    if (!placement) return
    const { pet } = placement
    const box = atCursor(screen.getDisplayNearestPoint(cursor).workArea, sizeFor(pet.cat), cursor)
    if (placement.x === box.x && placement.y === box.y) return
    pet.place(box)
    placement.x = box.x
    placement.y = box.y
  }

  function cancelPlacement() {
    if (!placement) return
    const { pet } = placement
    placement = null
    putAway(pet)
  }

  function dropPlacement() {
    if (!placement) return
    movePlacement(screen.getCursorScreenPoint())
    const { pet } = placement
    placement = null
    pet.finishPlacement(prefs.onTop)
    finishRoster(pet)
  }

  function rosterAction(operation: RosterAction, id?: string) {
    if (operation === 'add' || operation === 'begin') {
      cancelPlacement()
      if (!id) throw Error('Unknown cat')
      add(id, operation === 'begin')
    } else if (operation === 'drop') dropPlacement()
    else if (operation === 'cancel') cancelPlacement()
    else {
      const pet = id ? pets.get(id) : undefined
      if (!pet || pet.pending) return publishRoster()
      if (operation === 'activate') finishRoster(pet)
      else if (operation === 'remove') putAway(pet)
      else throw Error('Unknown roster command')
    }
  }

  function setting(key: keyof Settings, value: Settings[keyof Settings]): Settings {
    if (typeof key !== 'string' || !Object.hasOwn(prefs, key)) throw Error('setting')
    if (key === 'cat') {
      if (typeof value !== 'string') throw Error('Unknown cat')
      const existing = residents().find(pet => pet.cat === value)
      if (existing) finishRoster(existing)
      else add(value)
      return prefs
    }
    const next = normalize({ ...prefs, [key]: value }, catalog)
    if (next[key] === prefs[key]) return prefs
    if (key === 'autoStart') platform.setLogin(next.autoStart)
    prefs = next
    refreshPrefs()
    for (const pet of pets.values()) {
      if (key === 'scale' && pet.cat === prefs.cat) pet.resize()
      if (key === 'onTop' && !pet.pending) pet.window.setAlwaysOnTop(prefs.onTop, 'floating')
    }
    if (['avoidFullscreen', 'desktopInput', 'mode'].includes(key)) input.observe(prefs.avoidFullscreen)
    if (key === 'language') updateTray()
    save()
    return prefs
  }

  function restorePets() {
    for (const row of profile.saved) {
      if (!row || typeof row.cat !== 'string' || !catalog.some(item => item.id === row.cat)) continue
      const cat = row.cat
      const position: Position | null = Array.isArray(row.position) && row.position.length === 2 &&
        row.position.every(Number.isFinite) ? [Math.round(row.position[0]), Math.round(row.position[1])] : null
      const size = sizeFor(cat)
      const area = screen.getPrimaryDisplay().workArea
      const box = position ? { ...size, x: position[0], y: position[1] } : defaultSpot(area, size, boundsOfPets())
      const dockEdge = manifest(cat).edgePeek && row.dockEdge && edgeSides.includes(row.dockEdge) ? row.dockEdge : null
      const id = typeof row.id === 'string' && row.id && !pets.has(row.id) ? row.id : randomUUID()
      const number = typeof row.number === 'number' && Number.isSafeInteger(row.number) && row.number > 0 &&
        !residents().some(pet => pet.cat === cat && pet.number === row.number) ? row.number : nextNumber(cat)
      createPet({ id, cat, number, dockEdge, position }, box).constrain()
    }
    const active = profile.activeId ? pets.get(profile.activeId) : undefined
    changeTarget(active ?? residents()[0])
  }

  function start() {
    restorePets()
    updates.start()
    tray = new Tray(icon.resize({ width: 20, height: 20, quality: 'best' }))
    updateTray()
    tray.on('click', picker.showPanel)
    panel.once('ready-to-show', picker.showPanel)
    panel.on('show', publishRoster)
    panel.on('blur', () => {
      for (const pet of pets.values()) send(pet.window, 'input', { type: 'padReset' })
    })
    panel.on('close', event => {
      if (shuttingDown) return
      event.preventDefault()
      cancelPlacement()
      panel.hide()
    })
    panel.on('minimize', cancelPlacement)
    panel.webContents.on('render-process-gone', cancelPlacement)
    const constrainAll = () => {
      for (const pet of pets.values()) pet.constrain()
      picker.constrain()
    }
    screen.on('display-removed', constrainAll)
    screen.on('display-metrics-changed', constrainAll)
    input.observe(prefs.avoidFullscreen)
    pointerTimer = setInterval(input.publishPointer, 32)
  }

  function stop() {
    shuttingDown = true
    scenes.stop()
    updates.stop()
    save()
    input.stop()
    clearInterval(pointerTimer)
  }

  return {
    panel, picker, bySender, input, start, stop, activePet, roster, manifest, updates, scenes,
    setting, rosterAction, finishRoster,
    get prefs() { return prefs },
    get shuttingDown() { return shuttingDown }
  }
}

export type DesktopSession = ReturnType<typeof createSession>
