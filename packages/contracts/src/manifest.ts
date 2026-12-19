import type { CatManifest } from './core.ts'

function stringList(value:unknown): value is string[] {
  return Array.isArray(value) && value.every(v=>typeof v==='string'&&v.trim().length>0)
    && new Set(value).size===value.length
}

// The host and Vite each load the same files. Reject a broken identity or
// action table in both processes before routing commands to that character.
export function readManifest(raw:unknown, folder:string):CatManifest {
  const fail=(field:string):never=>{throw new Error(`Invalid character ${folder}/manifest.json (${field})`)}
  if(!raw || typeof raw!=='object')return fail('manifest')
  const cat=raw as Partial<CatManifest>
  if(!folder || cat.id!==folder)return fail('id')
  if(!Number.isFinite(cat.order))return fail('order')
  for(const key of ['zh','en'] as const) {
    const text=cat.name?.[key]
    if(typeof text!=='string'||!text.trim())return fail('name.'+key)
  }
  if(cat.baseScale!==undefined && (!Number.isFinite(cat.baseScale)||cat.baseScale<=0))return fail('baseScale')
  if(cat.verticalPadding!==undefined && (!Number.isFinite(cat.verticalPadding)||cat.verticalPadding<0||cat.verticalPadding>.5))return fail('verticalPadding')
  if(!stringList(cat.modes)||!cat.modes.includes('3D'))return fail('modes')
  if(cat.defaultMode&&!cat.modes.includes(cat.defaultMode))return fail('defaultMode')
  if(cat.eyeStyles&&!stringList(cat.eyeStyles))return fail('eyeStyles')
  if(cat.inputModes&&(!stringList(cat.inputModes)||cat.inputModes.some(mode=>!cat.modes?.includes(mode))))return fail('inputModes')
  for(const mode of cat.modes){
    const actions=cat.actions?.[mode]
    if(!stringList(actions))return fail('actions.'+mode)
    for(const table of ['typingStyles','deskFinishes'] as const){
      const options=cat[table]?.[mode]
      if(options!==undefined&&!stringList(options))return fail(table+'.'+mode)
    }
    const controls=cat.partControls?.[mode]??[]
    if(!Array.isArray(controls))return fail('partControls.'+mode)
    for(const group of controls){
      if(typeof group?.label!=='string'||!stringList(group.options)||group.options.some((id:string)=>!actions.includes(id)))return fail('partControls.'+mode)
    }
  }
  if(cat.deskModel && (typeof cat.deskModel.file!=='string'||!/^([^/\\]+)\.glb$/i.test(cat.deskModel.file)))return fail('deskModel.file')
  return cat as CatManifest
}
