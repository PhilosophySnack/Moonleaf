import {BrowserWindow, session} from 'electron'
import type {sceneStore} from './store.ts'

export const sceneScheme='moonleaf-scene'

// Scene content has a separate origin and storage partition, with no petHost preload.
export function openScene(id:string, store:ReturnType<typeof sceneStore>, en:boolean,
  onFocus:(active:boolean)=>void, onClosed:(failed:boolean)=>void) {
  const origin=sceneScheme+'://'+id
  const partition=session.fromPartition('persist:scene-'+id)
  const home=origin+'/index.html'
  const leave=origin+'/return'
  const credits='blob:'+origin+'/'
  const scene=new BrowserWindow({
    title:en?'Moonleaf · Winter Lounge':'银月猫典 · 冬日客厅',show:false,autoHideMenuBar:true,
    width:1200,height:785,minWidth:760,minHeight:510,backgroundColor:'#181c25',
    webPreferences:{session:partition,contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}
  })
  const wc=scene.webContents
  let failed=false
  function fail(){
    if(scene.isDestroyed())return
    failed=true
    scene.destroy()
  }
  partition.setPermissionRequestHandler((_wc,permission,allow)=>allow(permission==='pointerLock'||permission==='fullscreen'))
  partition.setPermissionCheckHandler((_wc,permission)=>permission==='pointerLock'||permission==='fullscreen')
  partition.protocol.handle(sceneScheme,async request=>{
    const url=new URL(request.url)
    if(url.host!==id||request.method!=='GET')return new Response(null,{status:403})
    try{
      const file=decodeURIComponent(url.pathname.slice(1))
      if(file!=='index.html')return new Response(null,{status:404})
      const bytes=await store.read(file)
      const headers={
        'Content-Type':'text/html; charset=windows-1252',
        'Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-inline'; worker-src blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' blob: data:; font-src data:; object-src 'none'; base-uri 'none'; form-action 'none'"
      }
      // The single-file release uses a Windows-1252 printable alphabet. Inject
      // ASCII only, without decoding the embedded audio or the compressed program.
      const end=Buffer.from('</header>')
      const at=bytes.indexOf(end)
      if(at===-1)throw Error('Invalid scene shell')
      const button='<button type="button" id="return-desktop" style="position:fixed;right:3%;bottom:14%;z-index:20;pointer-events:auto;cursor:pointer;border:1px solid #ebcd895c;border-radius:32px;padding:9px 17px;color:#fff4d9;background:#19130dde;font-size:14px" onclick="location.href=\''+leave+'\'">&#8617; &nbsp;'+(en?'Back to desktop':'&#22238;&#21040;&#26700;&#38754;')+'</button>'
      const insert=at+end.length
      const data=Buffer.concat([bytes.subarray(0,insert),Buffer.from(button,'ascii'),bytes.subarray(insert)])
      return new Response(data,{headers})
    }catch{
      fail()
      return new Response(null,{status:404})
    }
  })
  wc.setWindowOpenHandler(({url})=>{
    // Music credits are an in-memory document made by the verified page.
    if(wc.getURL()===home && url.startsWith(credits) &&
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(url.slice(credits.length))) return {action:'allow',overrideBrowserWindowOptions:{
      parent:scene,autoHideMenuBar:true,webPreferences:{session:partition,nodeIntegration:false,contextIsolation:true,sandbox:true}
    }}
    return {action:'deny'}
  })
  wc.on('did-create-window',(child,details)=>{
    child.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    child.webContents.on('will-navigate',(event,url)=>{if(url!==details.url)event.preventDefault()})
  })
  wc.on('will-navigate',(event,url)=>{
    event.preventDefault()
    if(url===leave)scene.close()
  })
  wc.on('render-process-gone',fail)
  scene.once('ready-to-show',()=>{if(!scene.isDestroyed())scene.show()})
  scene.on('focus',()=>onFocus(true))
  scene.on('blur',()=>onFocus(false))
  scene.once('closed',()=>{
    partition.protocol.unhandle(sceneScheme)
    onFocus(false)
    onClosed(failed)
  })
  void scene.loadURL(home).catch(fail)
  return scene
}
