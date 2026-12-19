import { app, Menu } from 'electron'
import { hookIPC } from './ipc.ts'
import { selectProfile } from './profiles.ts'
import { createSession, type DesktopSession } from './session.ts'
import { registerScheme, serveRenderer } from './windows.ts'

selectProfile()
registerScheme()

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  let session: DesktopSession | undefined
  const showPanel = () => session?.picker.showPanel()
  app.on('second-instance', showPanel)
  app.on('activate', showPanel)
  app.on('before-quit', () => session?.stop())
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    serveRenderer()
    session = createSession()
    hookIPC(session)
    session.start()
  }).catch(error => {
    console.error(error)
    app.exit(1)
  })
}
