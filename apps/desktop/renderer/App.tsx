import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import type {Box, HostCommand, HostContext, HostInit, Roster, RosterAction, Settings, UpdateInfo} from '@contracts'
import {catalog} from '@renderer/registry'
import {normalize, profileVersion, restorePreferences} from '@engine/settings'
import {translate} from '@ui/strings.js'
import {prepareSounds, sound} from '@ui/audio.js'
import CatPicker from '@ui/picker/CatPicker'
import EdgeReview from './components/EdgeReview'
import FloatingPet from './components/FloatingPet'
import SettingsPanel from './components/SettingsPanel'
import type {PetStageHandle} from './components/PetStage'

const host = window.petHost
const view = new URLSearchParams(location.search).get('view')
const isPet = !!host && view === 'pet'
const isPicker = !!host && view === 'picker'
const storageKey = 'desktop-pet.preferences'

function loadPreview() {
  let saved: Partial<Settings> & {version?:number, catProfiles?: Record<string,Partial<Settings>>} = {}
  if (!host) {
    try { saved = JSON.parse(localStorage.getItem(storageKey) || '{}') ?? {} }
    catch { /* Private browsing can disable storage. */ }
  }
  return restorePreferences(catalog,saved.version,saved,saved.catProfiles)
}

export default function App() {
  const [preview] = useState(loadPreview)
  const previewPrefs = useRef(preview.prefs)
  const [prefs, setPrefs] = useState(preview.prefs)
  const [info, setInfo] = useState<HostInit>()
  const [update,setUpdate] = useState<UpdateInfo>()
  const [letter,setLetter] = useState<Box|null>(null)
  const [showUpdate,setShowUpdate] = useState(0)
  const [context, setContext] = useState<HostContext>()
  const [roster, setRoster] = useState<Roster>({activeId:null, pets:[]})
  const [notice, setNotice] = useState('')
  const [picker, setPicker] = useState(false)
  const restoreFocus = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const stage = useRef<PetStageHandle>(null)
  const cat = catalog.find(c => c.id === prefs.cat) ?? catalog[0]
  const t = useCallback((key: string): string =>
    cat.labels?.[key]?.[prefs.language] ?? translate(key, prefs.language), [cat,prefs.language])

  function flash(key: string) {
    setNotice(t(key))
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNotice(''), 3500)
  }

  useLayoutEffect(() => {
    document.documentElement.lang = prefs.language === 'zh' ? 'zh-CN' : 'en'
    document.title = t('title')
  }, [prefs.language, t])

  function returnToPanel() {
    restoreFocus.current = true
    setPicker(false)
  }
  useLayoutEffect(() => {
    if (picker || !restoreFocus.current) return
    restoreFocus.current = false
    document.querySelector<HTMLElement>('[data-cat-picker]:not([hidden] *)')?.focus({preventScroll:true})
  }, [picker])

  useEffect(() => {
    let disposed = false
    let receivedRoster = false
    document.body.classList.toggle('pet-only', isPet)
    const unsubscribe = host?.subscribe((type, event) => {
      if (type === 'prefs') setPrefs(event)
      if (type === 'update') setUpdate(event)
      if (type === 'letter') setLetter(event)
      if (type === 'viewUpdate') setShowUpdate(n=>n+1)
      if (type === 'context') setContext(event)
      if (type === 'roster') {
        receivedRoster = true
        setRoster(event)
      }
      if (type === 'pickerClosed') returnToPanel()
      if (type === 'input') {
        if (event.type === 'action' && event.id === 'toy') stage.current?.toy()
        else stage.current?.receive(event)
      }
    })
    if (host) {
      void host.init().then(state => {
        if (disposed) return
        setPrefs(state.prefs)
        setContext(state.context)
        setInfo(state)
        setUpdate(previous=>previous ?? state.update)
        if (state.roster && !receivedRoster) setRoster(state.roster)
        if (!isPet && !isPicker) prepareSounds(state.prefs)
      })
    } else prepareSounds(preview.prefs)
    return () => {
      disposed = true
      unsubscribe?.()
      window.clearTimeout(timer.current)
      document.body.classList.remove('pet-only')
    }
  }, [preview])

  useEffect(()=>{
    if (info && !isPet && !isPicker) void host?.update('ready')
  },[info])

  useLayoutEffect(() => {
    if (!isPet || !info?.pointer) return
    stage.current?.receive({type:'edge', side:info.dockEdge ?? null})
    stage.current?.receive(info.pointer)
    stage.current?.receive({type:'caps', codes:info.caps ?? []})
  }, [info])

  async function setting<K extends keyof Settings>(key: K, value: Settings[K]) {
    if (value == null || value === '') return
    try {
      if (host) await host.setting(key,value)
      else {
        const next = key === 'cat' && typeof value === 'string'
          ? preview.profiles.select(previewPrefs.current,value)
          : normalize({...previewPrefs.current,[key]:value},catalog)
        previewPrefs.current = next
        setPrefs(next)
        localStorage.setItem(storageKey,JSON.stringify({...next, version:profileVersion, catProfiles:preview.profiles.snapshot(next)}))
      }
    } catch (error) { flash(error instanceof Error && error.message.includes('login') ? 'login' : 'failed') }
  }

  async function command(id: HostCommand) {
    try {
      await host?.command(id)
      if (id === 'shortcut') flash('shortcutResult')
    } catch (error) { flash(error instanceof Error && error.message.includes('exists') ? 'exists' : 'failed') }
  }

  async function runPicker(op: RosterAction, id?: string) {
    try {
      // Only the ordered roster events can replace the panel's list.
      // An earlier command may finish after another pet has been put away.
      if (host) await host.roster(op,id)
      else if (op === 'add' && id) await setting('cat',id)
      return true
    } catch { flash('failed'); return false }
  }

  async function openPicker() {
    setPicker(true)
    try { await host?.picker('open') }
    catch { setPicker(false); flash('failed') }
  }

  function toss(x = .68, y = .82) {
    stage.current?.toy(x,y)
    if (!isPet) host?.input({type:'action', id:'toy'},roster.activeId)
    sound('pet',prefs.petVolume)
  }

  if (host && !info) return null
  if (!host && view === 'edge') return <EdgeReview cat={cat} settings={prefs} t={t} />
  if (isPet && info) return (
    <FloatingPet stage={stage} cat={cat} prefs={prefs} t={t} platform={info.platform} letter={letter}
      secure={context?.focus === 'secure'} onDropToy={toss} />
  )
  const pickerView = (
    <CatPicker catalog={catalog} language={prefs.language} closeStyle={prefs.bookCloseStyle} t={t} desktop={!!host}
      run={runPicker} onClose={isPicker ? () => void host?.picker('close') : returnToPanel} />
  )
  if (isPicker) return pickerView
  return (
    <>
      <SettingsPanel cat={cat} prefs={prefs} t={t} info={info} context={context} roster={roster}
        picker={picker} notice={notice} setting={setting} command={command} runPicker={runPicker}
        openPicker={openPicker} update={update} showUpdate={showUpdate} />
      {picker && !host && pickerView}
    </>
  )
}
