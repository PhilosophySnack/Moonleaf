import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { HostEvent, PetHost } from '../../../packages/contracts/src/host.ts'

const host: PetHost = {
  init: () => ipcRenderer.invoke('pet:init'),
  picker: (operation, value) => ipcRenderer.invoke('pet:picker', operation, value),
  setting: (key, value) => ipcRenderer.invoke('pet:setting', key, value),
  roster: (operation, id) => ipcRenderer.invoke('pet:roster', operation, id),
  command: id => ipcRenderer.invoke('pet:command', id),
  update: action => ipcRenderer.invoke('pet:update', action),
  scene: (action, id) => ipcRenderer.invoke('pet:scene', action, id),
  input: (event, petId) => ipcRenderer.send('pet:input', event, petId),
  panelDrag: phase => ipcRenderer.send('panel:drag', phase),
  drag: phase => ipcRenderer.send('pet:drag', phase),
  region: (rects, edge, state) => ipcRenderer.send('pet:region', rects, window.innerWidth, edge, state),
  subscribe(callback) {
    // Never forward Electron's event object to the page.
    const listener = (_event: IpcRendererEvent, ...message: HostEvent) => callback(...message)
    ipcRenderer.on('pet:event', listener)
    return () => ipcRenderer.removeListener('pet:event', listener)
  }
}

contextBridge.exposeInMainWorld('petHost', host)
