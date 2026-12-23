import {
  app, BrowserWindow, net, protocol, screen,
  type BrowserWindowConstructorOptions, type IpcMainEvent, type IpcMainInvokeEvent, type Point
} from 'electron'
import fs from 'node:fs'
import { sceneScheme } from './scenes/window.ts'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { HostEvent } from '../../../packages/contracts/src/host.ts'

export type SenderEvent = IpcMainEvent | IpcMainInvokeEvent
type View = 'panel' | 'picker' | 'pet'
const viewURL = (view: View) => 'pet://local/index.html?view=' + view

export function registerScheme() {
  protocol.registerSchemesAsPrivileged([{
    scheme: sceneScheme,
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
  }, {
    scheme: 'pet',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true }
  }])
}

export function serveRenderer() {
  const dist = path.join(app.getAppPath(), 'dist', 'renderer')
  protocol.handle('pet', request => {
    const url = new URL(request.url)
    if (url.host !== 'local') return new Response(null, { status: 403 })
    let file: string
    try {
      file = path.resolve(dist, '.' + decodeURIComponent(url.pathname))
    } catch {
      return new Response(null, { status: 400 })
    }
    if (file.includes('\0') || !file.startsWith(dist + path.sep) ||
        !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      return new Response(null, { status: 404 })
    }
    return net.fetch(pathToFileURL(file).href)
  })
}

export function windowFor(view: View, options: BrowserWindowConstructorOptions) {
  const window = new BrowserWindow({
    ...options, show: false, autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: true
    }
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', event => event.preventDefault())
  void window.loadURL(viewURL(view))
  return window
}

export function matches(event: SenderEvent, view: View, window: BrowserWindow | null) {
  return !!window && !window.isDestroyed() && !event.sender.isDestroyed() &&
    event.sender === window.webContents && !!event.senderFrame &&
    event.senderFrame === event.sender.mainFrame && event.senderFrame.url === viewURL(view)
}

export function send(window: BrowserWindow, ...message: HostEvent) {
  if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
    window.webContents.send('pet:event', ...message)
  }
}

export function createPicker(panel: BrowserWindow, cancelPlacement: () => void, quitting: () => boolean) {
  let picker: BrowserWindow | null = null
  let interactive = false
  let lastPoint = ''
  const workArea = () => screen.getDisplayMatching(panel.getBounds()).workArea

  function showPanel() {
    if (picker) {
      picker.destroy()
      return
    }
    if (panel.isMinimized()) panel.restore()
    panel.show()
    panel.focus()
  }

  function setInteractive(value: boolean) {
    if (!picker || interactive === value) return
    interactive = value
    if (value) picker.setIgnoreMouseEvents(false)
    else picker.setIgnoreMouseEvents(true, { forward: true })
  }

  function open() {
    if (picker) {
      if (picker.isVisible()) picker.focus()
      return
    }
    const area = workArea()
    const window = windowFor('picker', {
      ...area, frame: false, transparent: true, backgroundColor: '#00000000',
      hasShadow: false, resizable: false, maximizable: false, fullscreenable: false,
      skipTaskbar: true, roundedCorners: false
    })
    picker = window
    lastPoint = ''
    interactive = false
    window.setBounds(area)
    window.setAlwaysOnTop(true, 'floating')
    window.setIgnoreMouseEvents(true, { forward: true })
    window.on('closed', () => {
      if (picker !== window) return
      picker = null
      cancelPlacement()
      if (quitting()) return
      showPanel()
      send(panel, 'pickerClosed', true)
    })
    window.webContents.on('render-process-gone', () => {
      if (!window.isDestroyed()) window.destroy()
    })
    window.webContents.on('did-fail-load', (_event, code, _description, _url, main) => {
      if (main && code !== -3 && !window.isDestroyed()) window.destroy()
    })
  }

  function ready() {
    if (!picker) return
    panel.hide()
    picker.show()
    picker.focus()
    lastPoint = ''
  }

  function constrain() {
    if (!picker) return
    picker.setBounds(workArea())
    lastPoint = ''
  }

  function publish(cursor: Point) {
    if (!picker?.isVisible()) return
    const box = picker.getContentBounds()
    const x = cursor.x - box.x
    const y = cursor.y - box.y
    const key = x + ',' + y
    if (key === lastPoint) return
    lastPoint = key
    send(picker, 'pickerPointer', { x, y })
  }

  const fromPicker = (event: SenderEvent) => !quitting() && matches(event, 'picker', picker)
  return { open, ready, showPanel, fromPicker, setInteractive, publish, constrain }
}
