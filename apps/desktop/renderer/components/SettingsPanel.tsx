import {useRef, useState, type KeyboardEvent, type PointerEvent} from 'react'
import type {
  Character, HostCommand, HostContext, HostInit, InputEvent, PetInfo, Roster, RosterAction, Settings, UpdateInfo
} from '@contracts'
import {catalog} from '@renderer/registry'
import {bookCloseStyles,catLoadingStyles} from '@contracts/core'
import {typingChoices} from '@engine/settings'
import {byCode} from '@renderer/keyboard.js'
import {sound} from '@ui/audio.js'
import graphiteMatrix from '@assets/graphite-matrix.png'
import moonleaf from '@desktop/moonleaf.png'
import Choice from './Choice'
import EclipseButton from './EclipseButton'
import PanelFoil from './PanelFoil'
import PanelTabs from './PanelTabsList'
import {Button, Toggle} from './PanelControls'
import {PanelSlots} from './controls'
import RangeRow from './RangeRow'
import UpdatePanel from './UpdatePanel'
import ScenePanel from './ScenePanel'

const host = window.petHost
const interactive = [
  'button', 'summary', 'input', 'select', 'textarea', 'a', '[role=slider]', '[role=switch]',
  '[role=combobox]', '[role=option]', '[role=tab]', '[data-slot=slider]', '[draggable=true]'
].join(',')

interface PanelProps {
  cat: Character
  prefs: Settings
  t: (key:string) => string
  info?: HostInit
  update?: UpdateInfo
  showUpdate: number
  context?: HostContext
  roster: Roster
  picker: boolean
  notice: string
  setting: <K extends keyof Settings>(key:K, value:Settings[K]) => Promise<void>
  command: (command:HostCommand) => Promise<void>
  runPicker: (op:RosterAction, id?:string) => Promise<boolean>
  openPicker: () => void
}

function residentName({cat,number}: PetInfo, {prefs,roster}: PanelProps) {
  const name = catalog.find(c => c.id === cat)?.name[prefs.language] ?? cat
  const showNumber = number > 1 || roster.pets.filter(p => p.cat === cat).length > 1
  return showNumber ? name+' · '+number : name
}

const statusLabels = {
  loading:'petLoading', hidden:'petHidden', fullscreen:'petFullscreen', error:'petError'
}

function CharacterRow({panel, label}: {panel:PanelProps, label?:string}) {
  const {cat, prefs, t, roster, picker, openPicker} = panel
  const active = roster.pets.find(p => p.id === roster.activeId)
  const name = active ? residentName(active,panel) : host ? t('cards') : cat.name[prefs.language]
  return (
    <div className="row">
      <span>{t('cat')}</span>
      <Button data-cat-picker="" aria-haspopup="dialog" aria-expanded={picker} aria-label={label}
        onClick={openPicker}>{name}</Button>
    </div>
  )
}

function Appearance({panel}: {panel:PanelProps}) {
  const {cat, prefs, t, roster, setting, runPicker} = panel
  const finishes = cat.deskFinishes?.[prefs.mode]
  const empty = !!host && roster.pets.length === 0
  const visible = roster.pets.filter(pet => pet.status === 'visible').length
  return (
    <>
      <div className="group">
        <h3>{t('character')}</h3>
        <CharacterRow panel={panel} label={t('cards')} />
        {empty && <p className="hint">{t('noResidents')}</p>}
        {host && roster.pets.length > 0 && (
          <details className="resident-list">
            <summary>{visible === roster.pets.length ? t('residents')+' · '+visible :
              t('residentCount').replace('{visible}',String(visible)).replace('{total}',String(roster.pets.length))}</summary>
            {roster.pets.map(pet => (
              <div key={pet.id} className="resident" data-pet-id={pet.id}>
                <button className="resident-name" aria-pressed={pet.id === roster.activeId}
                  onClick={() => runPicker('activate',pet.id)}>
                  {residentName(pet,panel)} {pet.id === roster.activeId && <small>{t('editingCat')}</small>}
                  {pet.status !== 'visible' && <small className="pet-status"> · {t(statusLabels[pet.status])}</small>}
                </button>
                <button className="put-away" aria-label={t('putAway')+' '+residentName(pet,panel)}
                  onClick={() => runPicker('remove',pet.id)}>{t('putAway')}</button>
              </div>
            ))}
          </details>
        )}
        <div className="row">
          <span>{t('bookCloseStyle')}</span>
          <Choice label={t('bookCloseStyle')} value={prefs.bookCloseStyle}
            options={bookCloseStyles.map(id => ({id, name:t('seal-'+id)}))}
            onChange={id => setting('bookCloseStyle',id)} />
        </div>
        <div className="row">
          <span>{t('catLoadingStyle')}</span>
          <Choice label={t('catLoadingStyle')} value={prefs.catLoadingStyle}
            options={catLoadingStyles.map(id => ({id, name:t('loader-'+id)}))}
            onChange={id => setting('catLoadingStyle',id)} />
        </div>
        {!empty && <div className="row">
          <span>{t('keyboard')}</span>
          {finishes ? (
            <Choice label={t('keyboard')} value={prefs.deskFinish}
              options={finishes.map(id => ({id,name:id==='original' ? t(id) : t('color'+id)}))}
              onChange={id => setting('deskFinish',id)} />
          ) : (
            <div className="finishes">
              <span className="finish-name">{t(prefs.keyboard)}</span>
              {['pollen','sage','ink'].map(id => (
                <Button key={id} variant="ghost" size="icon-sm"
                  className={'swatch '+id+(prefs.keyboard===id ? ' selected' : '')}
                  title={t(id)} aria-label={t(id)} aria-pressed={prefs.keyboard===id}
                  onClick={() => setting('keyboard',id)}><i /></Button>
              ))}
            </div>
          )}
        </div>}
      </div>
      {!empty && <div className="group">
        <h3>{t('display')}</h3>
        {!!cat.eyeStyles?.length && (
          <div className="row">
            <span>{t('eyeStyle')}</span>
            <Choice value={prefs.eyeStyle} label={t('eyeStyle')}
              options={cat.eyeStyles.map(id => ({id,name:t(id)}))}
              onChange={id => setting('eyeStyle',id)} />
          </div>
        )}
        {(!!cat.eyeStyles?.length || cat.gaze) && (
          <Toggle label={t('followEyes')} checked={prefs.followEyes}
            onChange={checked => setting('followEyes',checked)} />
        )}
        <RangeRow label={t('scale').replace('{cat}',cat.name[prefs.language])}
          min={60} max={160} step={5} value={prefs.scale} onChange={value => setting('scale',value)} />
      </div>}
      <div className="group">
        <h3>{t('audio')}</h3>
        {(['uiVolume','petVolume'] as const).map(key => (
          <RangeRow key={key} label={t(key)} value={prefs[key]} onChange={value => setting(key,value)}
            onCommit={() => sound(key==='uiVolume' ? 'ui' : 'pet',prefs[key])} />
        ))}
      </div>
    </>
  )
}

function InputPad({panel}: {panel:PanelProps}) {
  const {cat, prefs, t, context, info, command, setting, roster} = panel
  const typing = typingChoices(cat,prefs.mode)
  const showPad = !host || !prefs.desktopInput || context?.access !== 'ready'
  function gesture(input: InputEvent) { host?.input(input,roster.activeId) }

  function padKey(event: KeyboardEvent, down: boolean) {
    if (!showPad || event.code === 'Tab' || !byCode.has(event.code)) return
    event.preventDefault()
    gesture({type:'key', code:event.code, down})
  }

  function pointer(event: PointerEvent) {
    if (host && prefs.desktopInput && context?.focus === 'clear') return
    const box = event.currentTarget.getBoundingClientRect()
    gesture({
      type:'pointer', buttons:event.buttons,
      x: 2*(event.clientX-box.left)/box.width - 1,
      y: 2*(event.clientY-box.top)/box.height - 1
    })
  }

  if (!cat.inputModes?.includes(prefs.mode)) return <p className="hint">{t('inputMode')}</p>
  return (
    <>
      {host && <Toggle label={t('desktopInput')} checked={prefs.desktopInput}
        onChange={checked => setting('desktopInput',checked)} />}
      {typing.length > 0 && (
        <div className="row">
          <span>{t('typingStyle')}</span>
          <Choice label={t('typingStyle')} value={prefs.typingStyle}
            options={typing.map(id => ({id,name:t(id)}))}
            onChange={id => setting('typingStyle',id)} />
        </div>
      )}
      {host && prefs.desktopInput && <p className="hint">{t('mirrorHint')}</p>}
      {info?.platform==='darwin' && context?.access==='permission' && (
        <Button onClick={() => command('inputPermissions')}>{t('inputPermissions')}</Button>
      )}
      {info?.platform==='darwin' && context?.focus==='permission' && (
        <Button onClick={() => command('permissions')}>{t('permission')}</Button>
      )}
      {showPad && (
        <>
          <Button className="input-pad" variant="outline"
            onKeyDown={event => padKey(event,true)} onKeyUp={event => padKey(event,false)}
            onBlur={() => gesture({type:'padReset'})} onPointerMove={pointer}
            onPointerDown={pointer} onPointerUp={pointer}>{t('pad')}</Button>
          <p className="hint">{t('padHint')}</p>
        </>
      )}
    </>
  )
}

function Actions({panel}: {panel:PanelProps}) {
  const {cat, prefs, t, roster} = panel
  const [partValues,setPartValues] = useState<Record<string,string>>({})
  const controls = cat.partControls?.[prefs.mode] ?? []
  const parts = new Set(controls.flatMap(control => control.options))
  const actions = (cat.actions[prefs.mode] ?? []).filter(id => !parts.has(id))
  const hint = cat.actionHints?.[prefs.mode]?.[prefs.language]

  function action(id: string) {
    host?.input({type:'action', id},roster.activeId)
    sound('pet',prefs.petVolume)
  }

  return (
    <div className="group">
      <h3>{t('actions')}</h3>
      <div className="button-row">
        {actions.map(id => <Button key={id} onClick={() => action(id)}>{t(id)}</Button>)}
      </div>
      {controls.map(({label,options}) => (
        <div key={label} className="row">
          <span>{t(label)}</span>
          <Choice label={t(label)} value={partValues[label] ?? options[0]}
            options={options.map(id => ({id,name:t(id)}))}
            onChange={id => {
              setPartValues(previous => ({...previous,[label]:id}))
              action(id)
            }} />
        </div>
      ))}
      {hint && <p className="hint">{hint}</p>}
    </div>
  )
}

function Interact({panel}: {panel:PanelProps}) {
  const {prefs, t, roster} = panel
  const active = roster.pets.find(pet => pet.id === roster.activeId)
  return (
    <>
      {host && roster.pets.length!==1 && <CharacterRow panel={panel} />}
      {active && active.status !== 'visible' && <p className="hint">{residentName(active,panel)} · {t(statusLabels[active.status])}</p>}
      {host && !roster.pets.length ? <p className="hint">{t('noResidents')}</p> : (
        <>
          <Actions key={JSON.stringify([prefs.cat,prefs.mode,roster.activeId])} panel={panel} />
          <div className="group">
            <h3>{t('input')}</h3>
            <InputPad panel={panel} />
          </div>
        </>
      )}
    </>
  )
}

function System({panel}: {panel:PanelProps}) {
  const {prefs, info, t, setting, command} = panel
  const macPreview = info?.platform==='darwin' && !info.packaged
  return (
    <>
      <div className="group">
        <h3>{t('systemTitle')}</h3>
        {(['onTop','avoidFullscreen','autoStart'] as const).map(key => (
          <Toggle key={key} label={t(key)} checked={prefs[key]}
            disabled={!host || (key==='autoStart' && macPreview)}
            onChange={checked => setting(key,checked)} />
        ))}
        {!host && <p className="hint">{t('desktopOnly')}</p>}
        {macPreview && <p className="hint">{t('autoStart')} · {t('packagedOnly')}</p>}
      </div>
      <div className="group">
        <div className="row">
          <span>{t('language')}</span>
          <Choice value={prefs.language} label={t('language')}
            options={[{id:'zh',name:'简体中文'},{id:'en',name:'English'}] as const}
            onChange={language => setting('language',language)} />
        </div>
      </div>
      <div className="group">
        <h3>{t('launch')}</h3>
        <div className="button-row">
          <Button disabled={!host || macPreview} onClick={() => command('shortcut')}>{t('shortcut')}</Button>
          {info?.platform==='win32' && <Button onClick={() => command('elevate')}>{t('elevate')}</Button>}
        </div>
      </div>
      {panel.update && <UpdatePanel info={panel.update} t={t} />}
    </>
  )
}

export default function SettingsPanel(panel: PanelProps) {
  const {prefs, info, picker, notice, t} = panel
  const drag = useRef<number | null>(null)
  const nextSlot = useRef(4)

  function start(event: PointerEvent<HTMLElement>) {
    if (!host || event.button !== 0 || !event.isPrimary) return
    if (!event.currentTarget.contains(event.target as Node) || (event.target as Element).closest(interactive)) return
    drag.current = event.pointerId
    event.currentTarget.setPointerCapture(event.pointerId)
    host.panelDrag('start')
    event.preventDefault()
  }
  function end(event: PointerEvent<HTMLElement>) {
    if (event.pointerId !== drag.current) return
    drag.current = null
    host?.panelDrag('end')
  }

  return (
    <main className="studio" style={{display:!host && picker ? 'none' : undefined}}
      onPointerDown={start} onPointerMove={event => {
        if (drag.current === event.pointerId) host?.panelDrag('move')
      }}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onClickCapture={event => {
        // A choice menu lives outside the panel but still bubbles through the React tree.
        if (event.currentTarget.contains(event.target as Node)) sound('ui',prefs.uiVolume)
      }}>
      <PanelFoil />
      <svg className="ink-filter" width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <filter id="graphite-finish" x="0" y="0" width="100%" height="100%"
            primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feImage href={graphiteMatrix} x="0" y="0" width="64" height="64" preserveAspectRatio="none" result="tile" />
            <feTile in="tile" result="dots" />
            <feComposite in="dots" in2="SourceGraphic" operator="atop" />
          </filter>
        </defs>
      </svg>
      <header>
        <div className="brand">
          <img className="brand-mark" src={moonleaf} alt="" draggable={false} />
          <h1>{t('title')}</h1>
        </div>
        <span className="platform"><i />{host ? info?.platform==='darwin' ? 'macOS' : 'Windows' : t('web')}</span>
      </header>
      <div className="workspace">
        <section className="control-panel">
          <h2>{t('settings')}</h2>
          <PanelSlots.Provider value={nextSlot}>
            <PanelTabs t={t} showUpdate={panel.showUpdate} unread={panel.update?.unread} panes={{
              appearance:<Appearance panel={panel} />,
              interact:<Interact panel={panel} />,
              scenes:<ScenePanel t={t} initial={info?.scenes} />,
              system:<System panel={panel} />
            }} />
          </PanelSlots.Provider>
        </section>
      </div>
      {host && <footer className="system-footer">
        <EclipseButton label={t('quit')} onQuit={() => panel.command('quit')} />
      </footer>}
      {notice && <div role="status" className="notice">{notice}</div>}
    </main>
  )
}
