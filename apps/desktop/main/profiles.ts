import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { CatManifest, Settings } from '../../../packages/contracts/src/core.ts'
import { readManifest } from '../../../packages/contracts/src/manifest.ts'
import { profileVersion, restorePreferences, startupRoster } from '../../../packages/engine/src/settings.ts'
import type { PetRecord } from './pet-window.ts'

interface SavedProfile {
  version?: number
  settings?: Partial<Settings>
  catProfiles?: Record<string, Partial<Settings>>
  activeId?: string | null
  pets?: Partial<PetRecord>[]
  position?: PetRecord['position']
  dockEdge?: PetRecord['dockEdge']
}

const profilePath = (dir: string) => path.join(dir, 'preferences.json')

// Keep saved placements and the single-instance lock together on product renames.
// An explicit --user-data-dir always wins, including isolated development runs.
export function selectProfile() {
  if (app.commandLine.hasSwitch('user-data-dir')) return
  const previous = path.join(app.getPath('appData'), 'Ginkgo Desktop Pet')
  if (!fs.existsSync(profilePath(app.getPath('userData'))) && fs.existsSync(profilePath(previous))) {
    app.setPath('userData', previous)
    app.setPath('sessionData', previous)
  }
}

export function loadCatalog(): CatManifest[] {
  const dir = path.join(app.getAppPath(), 'characters')
  const catalog = fs.readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => readManifest(JSON.parse(fs.readFileSync(path.join(dir, entry.name, 'manifest.json'), 'utf8')), entry.name))
    .sort((a, b) => a.order - b.order)
  if (!catalog.length) throw Error('Missing character manifests')
  return catalog
}

function readProfile(file: string): SavedProfile {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'))
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  } catch {
    return {}
  }
}

export function openProfile(catalog: CatManifest[]) {
  const file = profilePath(app.getPath('userData'))
  const record = readProfile(file)
  const {prefs,profiles} = restorePreferences(catalog,record.version,record.settings,record.catProfiles)
  const previous = Array.isArray(record.pets) ? record.pets :
    [{ cat: prefs.cat, position: record.position, dockEdge: record.dockEdge }]
  const saved: Partial<PetRecord>[] = startupRoster(catalog, previous, record.activeId)

  function save(settings: Settings, activeId: string | null, pets: PetRecord[]) {
    const active = pets.find(pet => pet.id === activeId)
    const snapshot = {
      version: profileVersion, settings, catProfiles: profiles.snapshot(settings), activeId, pets,
      position: active?.position, dockEdge: active?.dockEdge ?? null
    }
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file + '.tmp', JSON.stringify(snapshot), 'utf8')
    fs.renameSync(file + '.tmp', file)
  }

  return { profiles, prefs, saved, activeId: record.activeId, save }
}
