import { app, type BrowserWindow } from 'electron'
import path from 'node:path'
import { send } from '../windows.ts'
import type { PetWindow } from '../pet-window.ts'
import { createUpdates } from './controller.ts'
import { install, confirmLaunch } from './installer.ts'

export function desktopUpdates(panel:BrowserWindow, residents:()=>PetWindow[], showPanel:()=>void) {
  let courier:PetWindow|undefined
  let interval:NodeJS.Timeout|undefined
  let expires=0
  let ready=false
  function hide() {
    if (courier && !courier.window.isDestroyed()) {
      courier.setLetter(null)
      send(courier.window,'letter',null)
    }
    courier=undefined
  }
  const updates=createUpdates({
    current:app.getVersion(),packaged:app.isPackaged,
    target:process.platform==='darwin'
      ? 'macOS-'+(app.runningUnderARM64Translation?'arm64':process.arch)
      : 'Windows-'+process.arch,
    file:path.join(app.getPath('userData'),'updates.json'),result:process.env.MOONLEAF_RESULT,
    publish(info){
      if (!info.unread) hide()
      send(panel,'update',info)
    },
    install, quit:()=>app.quit()
  })

  function deliver() {
    if (courier) {
      if (Date.now()>expires || courier.status!=='visible' || courier.window.isDestroyed() ||
          courier.dragging || courier.edge) hide()
      return
    }
    if (!updates.letterDue) return
    const pet=residents().find(p=>p.status==='visible' && !p.edge && !p.dragging && !p.window.isDestroyed())
    if (!pet) return
    const {width,height}=pet.window.getContentBounds()
    const size=Math.max(48,Math.min(84,Math.round(width*.245)))
    const letter={x:width-size-5,y:Math.round((height-size)/2),width:size,height:size}
    courier=pet
    expires=Date.now()+12000
    pet.setLetter(letter)
    send(pet.window,'letter',letter)
    updates.sent()
  }
  return {
    get state(){return updates.state},
    start(){updates.start();interval=setInterval(deliver,750)},
    stop(){clearInterval(interval);hide();updates.stop()},
    action:updates.action,
    ready(){
      if (ready) return
      ready=true
      confirmLaunch(()=>!panel.isDestroyed() && !panel.webContents.isCrashed() &&
        !residents().some(p=>p.status==='error'))
    },
    read(pet:PetWindow) {
      if (pet!==courier) return
      updates.action('read')
      showPanel()
      send(panel,'viewUpdate',true)
    }
  }
}
