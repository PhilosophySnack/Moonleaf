import { bookCloseStyles, catLoadingStyles, type Settings, type CatManifest, type Box } from '../../contracts/src/core.ts'
type Profile=Pick<Settings,'mode'|'eyeStyle'|'followEyes'|'keyboard'|'typingStyle'|'deskFinish'|'scale'>
type Catalog=readonly CatManifest[]

export const defaults:Readonly<Settings> = Object.freeze({
  cat: 'huangyue', desktopInput:true, typingStyle:'', deskFinish:'', eyeStyle:'', followEyes:true, keyboard: 'pollen', scale: 100, mode: '3D',
  uiVolume: 30, petVolume: 45, language: 'zh', bookCloseStyle: 'star', catLoadingStyle: 'circle', onTop: true,
  avoidFullscreen: true, autoStart: false
})
const keyboards = ['pollen','sage','ink']
// "random" is a preference. Character renderers only accept concrete poses.
export function typingChoices(cat:Pick<CatManifest,'typingStyles'>,mode:string){
  const poses=cat.typingStyles?.[mode]??[]
  return poses.length>1 ? ['random',...poses] : poses
}
// The first style in each cat's manifest is also the default for standalone previews.
export function eyeStyleFor(cat:Pick<CatManifest,'eyeStyles'>, requested='') {
  return cat.eyeStyles?.includes(requested) ? requested : (cat.eyeStyles?.[0] ?? '')
}
function defaultCat(catalog:Catalog) {
  return catalog.find(cat => cat.id === defaults.cat) ?? catalog[0]
}

// Select before creating windows so extra pets never start loading their models.
// An explicitly empty desktop stays empty after the last pet is put away.
export function startupRoster<T extends {cat?:string; id?:string}>(catalog:Catalog, saved:readonly T[], activeId?:string|null) {
  if (!saved.length) return []
  const cat = defaultCat(catalog).id
  const matches = saved.filter(pet => pet?.cat === cat)
  return [matches.find(pet => pet.id === activeId) ?? matches[0] ?? {cat}]
}

export function normalize(raw:Partial<Settings>|null|undefined, catalog:Catalog): Settings {
  const base:Settings = {...defaults}
  const cat = catalog.find(c => c.id === raw?.cat) ?? defaultCat(catalog)
  if (!cat) throw Error('Missing character manifests')
  base.cat = cat.id
  if (raw?.language === 'en' || raw?.language === 'zh') base.language = raw.language
  if (raw?.bookCloseStyle && bookCloseStyles.includes(raw.bookCloseStyle)) base.bookCloseStyle = raw.bookCloseStyle
  if (raw?.catLoadingStyle && catLoadingStyles.includes(raw.catLoadingStyle)) base.catLoadingStyle = raw.catLoadingStyle
  if (raw?.keyboard && keyboards.includes(raw.keyboard)) base.keyboard = raw.keyboard
  for (const key of ['desktopInput','onTop','avoidFullscreen','autoStart','followEyes'] as const) {
    const value=raw?.[key]
    if (typeof value==='boolean') base[key]=value
  }
  for (const key of ['scale','uiVolume','petVolume'] as const) {
    const value=raw?.[key]
    if(typeof value!=='number'||!Number.isFinite(value))continue
    const [min,max] = key === 'scale' ? [60,160] : [0,100]
    base[key] = Math.min(max,Math.max(min,Math.round(value)))
  }
  base.eyeStyle = eyeStyleFor(cat,raw?.eyeStyle)
  for(const [field,supported] of [['typingStyle',typingChoices(cat,base.mode)],['deskFinish',cat.deskFinishes?.[base.mode]??[]]] as const){
    const value=field==='deskFinish' && raw?.mode==='2.5D' ? raw.deskFinish || raw.keyboard : raw?.[field]
    base[field]=value && supported.includes(value)?value:(supported[0]??'')
  }
  return base
}

export const profileVersion=4

export function restorePreferences(catalog:Catalog,version=1,settings:Partial<Settings>={},saved:Record<string,Partial<Profile>>={}){
  // v3 persisted upright even when the user had never picked a posture.
  // Retain non-default choices and all explicit choices from v4 onwards.
  function restore(profile:Partial<Settings>){
    return version<4 && profile.typingStyle==='upright' ? {...profile,typingStyle:undefined} : profile
  }
  const entries=Object.fromEntries(Object.entries(saved??{}).map(([id,profile])=>[id,restore(profile??{})]))
  return {
    prefs:normalize(restore(settings??{}),catalog),
    profiles:createCatProfiles(catalog,entries,version<3 ? settings?.scale : undefined)
  }
}
// A legacy save has one desktop-wide scale. Seed the profiles once to preserve rendered sizes.
export function createCatProfiles(catalog:Catalog,saved:Record<string,Partial<Profile>>={},legacyScale?:number){
  function pick({mode,eyeStyle,followEyes,keyboard,typingStyle,deskFinish,scale}:Profile=defaults):Profile {
    return {mode,eyeStyle,followEyes,keyboard,typingStyle,deskFinish,scale}
  }
  const entries:Record<string,Profile>=Object.create(null)
  for(const {id} of catalog){
    const profile=saved?.[id]
    if(profile||Number.isFinite(legacyScale))entries[id]=pick(normalize({...profile,cat:id,scale:profile?.scale??legacyScale},catalog))
  }
  function forCat(current:Settings,id:string){
    if(id===current.cat||!catalog.some(cat=>cat.id===id))return current
    return normalize({...current,...pick(entries[id]),cat:id},catalog)
  }
  return {entries,forCat,snapshot(current:Settings){return {...entries,[current.cat]:pick(current)}},select(current:Settings,id:string){
    if(id===current.cat||!catalog.some(cat=>cat.id===id))return current
    entries[current.cat]=pick(current)
    return forCat(current,id)
  }}
}
export function petSize(scale:number, baseScale = 1) {
  const width = Math.round(304 * baseScale * scale / 100)
  return {width, height: Math.round(width * 535 / 704)}
}
export function boundPosition(box:Box, area:Box, snap = false) {
  const clamp = (n:number, lo:number, hi:number) => Math.max(lo, Math.min(hi,n))
  const maxX = area.x + area.width - box.width, maxY = area.y + area.height - box.height
  let x = clamp(box.x,area.x,maxX), y = clamp(box.y,area.y,maxY)
  if (snap) {
    if (x - area.x < 32) x = area.x
    else if (maxX - x < 32) x = maxX
    if (y - area.y < 32) y = area.y
    else if (maxY - y < 32) y = maxY
  }
  return {x: Math.round(x), y: Math.round(y)}
}
