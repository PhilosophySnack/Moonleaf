import type {UpdateInfo,UpdateAction} from '@contracts'
import {Button,Toggle} from './PanelControls'
import {Envelope} from './UpdateLetter'

const act=(action:UpdateAction)=>void window.petHost?.update(action)

export default function UpdatePanel({info,t}:{info:UpdateInfo;t:(key:string)=>string}) {
  const {phase,current,automatic,release,progress,error}=info
  const busy=phase==='downloading'||phase==='preparing'||phase==='restarting'
  const status=['installed','latest','rollback'].includes(phase)
  return (
    <section className="group" id="updates" tabIndex={-1} aria-labelledby="update-heading">
      <h3 id="update-heading">{t('versionUpdates')}</h3>
      <div className="row">
        <span>{t('currentVersion')} <span className="release-version">v{current}</span></span>
        <Button size="sm" disabled={busy||phase==='checking'} onClick={()=>act('check')}>
          {t(phase==='checking'?'checking':'checkUpdate')}
        </Button>
      </div>
      <Toggle label={t('autoUpdateCheck')} checked={automatic} disabled={busy}
        onChange={value=>act(value?'autoOn':'autoOff')} />
      {error && <p className="hint update-error" role="alert">{t('update-'+error)}</p>}
      {status && !error && <p role="status" className="hint">{t('update-'+phase)}</p>}
      {release && <div className="letter-page">
        <div className="letter-title">
          <Envelope/><strong>{t('newVersion')} v{release.version}</strong>
          <small>{(release.size/1048576).toFixed(1)} MB</small>
        </div>
        {release.notes && <div className="release-notes" tabIndex={0}>{release.notes}</div>}
        {busy ? (
          <div className="row" role="status">
            <span>{t('update-'+phase)} {phase==='downloading' && progress+'%'}</span>
            {phase==='downloading' && <button onClick={()=>act('cancel')}>{t('cancelDownload')}</button>}
          </div>
        ) : (
          <div className="button-row">
            <Button disabled={phase==='checking'} onClick={()=>act('install')}>{t('installUpdate')}</Button>
            <button disabled={phase==='checking'||info.deferred} onClick={()=>act('later')}>{t(info.deferred?'updateDeferred':'updateLater')}</button>
            <button disabled={phase==='checking'} onClick={()=>act('skip')}>{t('skipVersion')}</button>
          </div>
        )}
        {phase==='downloading' && <progress value={progress} max="100" aria-label={t('update-downloading')} />}
      </div>}
    </section>
  )
}
