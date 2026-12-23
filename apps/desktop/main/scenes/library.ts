import {app,dialog,type BrowserWindow} from 'electron'
import {existsSync} from 'node:fs'
import path from 'node:path'
import type {SceneCommand, SceneInfo, SceneIssue} from '../../../../packages/contracts/src/scenes.ts'
import {send} from '../windows.ts'
import {sceneStore,SceneError,type ScenePack} from './store.ts'
import {openScene} from './window.ts'
import winter from './winter.json'
import previous from './winter-legacy.json'

interface CatalogEntry extends ScenePack {
  title:string
  description:string
  localDirectory?:string
  prior?:Pick<ScenePack,'hashes'|'expanded'>
}

const catalog: CatalogEntry[]=[
  {...winter,id:'winter',title:'winterTitle',description:'winterIntro',localDirectory:'TARDIS-10/Winter-BrowserLab/release',prior:previous}
]

export function sceneLibrary(panel:BrowserWindow,showPanel:()=>void,
  english:()=>boolean,focus:(active:boolean)=>void,quitting:()=>boolean) {
  const dir=path.join(app.getPath('userData'),'scene-packs')
  let active:{id:string,window:BrowserWindow}|undefined
  const records=catalog.map(pack=>{
    const store=sceneStore(dir,pack,pack.prior)
    const local=!app.isPackaged && pack.localDirectory
      ? path.resolve(app.getAppPath(),'..',pack.localDirectory,pack.archive) : undefined
    const archive=local&&existsSync(local)?local:undefined
    const info:SceneInfo={id:pack.id,title:pack.title,description:pack.description,
      archive:pack.archive,archiveBytes:pack.bytes,diskBytes:pack.expanded,source:archive?'local':pack.tag?'download':'file',
      phase:'absent',progress:0}
    return {pack,info,store,archive,controller:undefined as AbortController|undefined}
  })
  const state=()=>records.map(({info})=>({...info}))
  function publish(){if(!quitting())send(panel,'scenes',state())}
  async function refresh({info,pack,store}:typeof records[number]){
    try{
      const state=await store.status()
      info.phase=state==='absent'?'absent':'installed'
      info.previousBytes=state==='previous'?pack.prior?.expanded:undefined
      if(state==='damaged')info.error='integrity'
    }catch{info.phase='absent';info.error='unsafe'}
  }
  const ready=Promise.all(records.map(refresh)).then(publish)

  function show(id:string) {
    if(quitting())return
    showPanel()
    send(panel,'viewScenes',id)
  }
  function enter(row:typeof records[number]){
    const {info,store}=row
    if(active) {
      if(active.id!==info.id)return
      if(active.window.isMinimized())active.window.restore()
      active.window.show()
      active.window.focus()
      return
    }
    const restorePanel=panel.isVisible()
    const window=openScene(info.id,store,english(),focus,failed=>{
      active=undefined
      info.phase='installed'
      if(failed)info.error='launch'
      publish()
      if(!quitting() && (restorePanel||failed))show(info.id)
    })
    active={id:info.id,window}
    info.phase='open'
    if(restorePanel)panel.hide()
  }

  async function action(command:SceneCommand,id:string) {
    await ready
    const row=records.find(item=>item.pack.id===id)
    if(!row || quitting())return
    const {info,pack,store}=row
    if(command==='cancel'){row.controller?.abort();return}
    if(command==='visit'){
      if(info.previousBytes||info.error==='integrity'||info.phase==='absent'||info.phase==='installing'||info.phase==='removing'||active&&active.id!==id){
        show(id)
        return
      }
      command='enter'
    }
    if(command==='leave'){
      if(active?.id===id)active.window.close()
      return
    }
    if(info.phase==='installing'||info.phase==='removing')return
    info.error=undefined
    try {
      if(command==='enter' && !info.previousBytes && (info.phase==='installed'||info.phase==='open')) {
        if(active&&active.id!==id)throw new SceneError('busy')
        enter(row)
      }
      if((command==='install'||command==='import') &&
          (info.phase==='absent'||(info.phase==='installed'&&info.previousBytes&&active?.id!==id))){
        const originalPhase=info.phase
        const controller=new AbortController()
        row.controller=controller
        info.phase='installing'
        info.progress=0
        publish()
        let source=row.archive
        if(info.source==='file'||command==='import'){
          const pick=await dialog.showOpenDialog(panel,{
            title:english()?'Select '+pack.archive:'选择 '+pack.archive,properties:['openFile'],
            filters:[{name:'ZIP',extensions:['zip']}]
          })
          if(pick.canceled||!pick.filePaths.length){info.phase=originalPhase;return}
          source=pick.filePaths[0]
        }
        await store.install(source,controller.signal,n=>{
          if(n!==info.progress){info.progress=n;publish()}
        },!!info.previousBytes)
        info.previousBytes=undefined
        info.phase='installed'
      }
      if(command==='remove' && info.phase==='installed' && active?.id!==id){
        info.phase='removing'
        publish()
        await store.remove()
        info.previousBytes=undefined
        info.phase='absent'
      }
    }catch(e) {
      const cancelled=row.controller?.signal.aborted
      if(!cancelled) info.error=e instanceof SceneError?e.message as SceneIssue:
        command==='enter'?'launch':(e as NodeJS.ErrnoException).code==='ENOSPC'?'space':'storage'
      if(info.phase!=='open')await refresh(row)
    }finally{
      row.controller=undefined
      info.progress=0
      publish()
    }
  }

  return {ready,state,action,show,stop(){
    for(const row of records)row.controller?.abort()
    active?.window.destroy()
  }}
}
