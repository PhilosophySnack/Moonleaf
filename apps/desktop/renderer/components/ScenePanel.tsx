import {useEffect,useRef,useState} from 'react'
import type {SceneCommand,SceneInfo} from '@contracts'
import winterCover from '@assets/winter-lounge.webp'
import {PanelSlots} from './controls'
import {Button} from './PanelControls'
import './scenes.css'

type Translate = (key:string)=>string
const covers:Record<string,string>={winter:winterCover}
const size=(bytes:number)=>Number((bytes/1e6).toFixed(2))+' MB'

function SceneCard({scene,t}:{scene:SceneInfo,t:Translate}) {
  const {id,source,phase,progress}=scene
  const title=t(scene.title)
  const previous=!!scene.previousBytes
  const sizeOnDisk=scene.previousBytes??scene.diskBytes
  const dialog=useRef<HTMLDialogElement>(null)
  const [failed,setFailed]=useState(false)
  const installing=phase==='installing', removing=phase==='removing', open=phase==='open'
  const installed=phase==='installed'||removing||open
  const issue=failed?'storage':scene.error
  useEffect(()=>{
    if (phase!=='installed') dialog.current?.close()
  },[phase])
  function act(command:SceneCommand) {
    setFailed(false)
    void window.petHost?.scene(command,id).catch(()=>setFailed(true))
  }
  const action=previous?'sceneUpgrade':source==='file'?'scenePick':source==='download'?'sceneDownload':'sceneInstall'
  return <article id={'scene-'+id} tabIndex={-1} className="scene-card" aria-label={title}>
    <div className="scene-print">
      <img src={covers[id]} loading="lazy" draggable={false} alt="" />
      <div className="scene-caption">
        <h4>{title}</h4>
        <p>{t(scene.description)}</p>
      </div>
    </div>
    <div className="scene-meta">
      <span className="scene-state" data-installed={installed}>{t(open?'sceneOpen':previous?'scenePrevious':installed?'sceneInstalled':'sceneAbsent')}</span>
      <span>{t(installed?'sceneReadyText':'sceneInstallText').replace('{size}',size(sizeOnDisk))}</span>
    </div>
    {installing&&<div className="scene-progress" role="status">
      <div>{t(progress>=65?'sceneUnpacking':'sceneLoading')} {progress}%</div>
      <progress max="100" value={progress} aria-label={title} />
    </div>}
    {previous&&!installing&&<p className="hint">{t('sceneUpgradeText').replace('{size}',size(scene.diskBytes))}</p>}
    {phase==='absent'&&source==='file'&&<p className="hint">{t('sceneChooseText').replace('{name}',scene.archive)}</p>}
    {issue&&<p role="alert" className="scene-error">{t('scene-'+issue)}</p>}
    <div className="scene-actions">
      {(phase==='absent'||(previous&&phase==='installed'))&&<>
        <Button onClick={()=>act('install')}>{t(action)} · {size(scene.archiveBytes)}</Button>
        {source!=='file'&&<button className="scene-plain" onClick={()=>act('import')}>
          {t(previous?'sceneImportUpdate':'sceneImport')}
        </button>}
      </>}
      {installing&&<Button onClick={()=>act('cancel')}>{t('sceneCancel')}</Button>}
      {installed&&<>
        {!previous&&<Button disabled={removing} onClick={()=>act('enter')}>{t(open?'sceneResume':id==='winter'?'sceneVisit':'sceneEnter')}</Button>}
        {open?<button className="scene-plain" onClick={()=>act('leave')}>{t('sceneLeave')}</button>:
          <button className="scene-plain" disabled={removing} onClick={()=>dialog.current?.showModal()}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 6h18M9 6V3h6v3m-10 0 1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7"/>
            </svg>{t(removing?'sceneRemoving':'sceneRemove')}
          </button>}
      </>}
    </div>
    <dialog ref={dialog} aria-labelledby={'confirm-'+id} className="scene-confirm"
      onPointerDown={event=>event.stopPropagation()}>
      <h4 id={'confirm-'+id}>{t('sceneRemoveTitle').replace('{title}',title)}</h4>
      <p>{t('sceneRemoveText').replace('{size}',size(sizeOnDisk))}</p>
      <div className="scene-actions">
        <button className="scene-plain" onClick={()=>dialog.current?.close()}>{t('sceneCancel')}</button>
        <button className="scene-danger" onClick={()=>{dialog.current?.close();act('remove')}}>{t('sceneRemove')}</button>
      </div>
    </dialog>
  </article>
}

export default function ScenePanel({initial,t}:{initial?:SceneInfo[],t:Translate}) {
  // Keep dynamically inserted actions independent from the other tabs' droplet seeds.
  const slots=useRef(500)
  const [items,setItems]=useState(initial??[])
  useEffect(()=>window.petHost?.subscribe((type,data)=>{
    if(type==='scenes')setItems(data)
  }),[])
  const installed=items.filter(scene=>scene.previousBytes||!['absent','installing'].includes(scene.phase))
  const total=installed.reduce((sum,scene)=>sum+(scene.previousBytes??scene.diskBytes),0)
  return <PanelSlots.Provider value={slots}>
    <section className="group scene-library">
      <div className="scene-heading">
        <h3>{t('sceneLibrary')}</h3>
        <span aria-live="polite">{t('sceneUsage').replace('{n}',String(installed.length)).replace('{size}',size(total))}</span>
      </div>
      {items.map(scene=><SceneCard key={scene.id} scene={scene} t={t} />)}
      {!window.petHost&&<p className="hint">{t('sceneOnly')}</p>}
    </section>
  </PanelSlots.Provider>
}
