import type { Character } from '../../contracts/src/index.ts'
import { readManifest } from '../../contracts/src/manifest.ts'
type CharacterModule=Awaited<ReturnType<Character['load']>>
const manifests = import.meta.glob<unknown>('/characters/*/manifest.json', {eager: true, import: 'default'})
const renderers = import.meta.glob<CharacterModule>('/characters/*/index.js')
const portraits = import.meta.glob<string>('/characters/*/card.png',{eager:true,import:'default',query:'?url'})
export const catalog:Character[] = Object.entries(manifests).map(([path, raw]) => {
  const manifest=readManifest(raw,path.split('/').at(-2)??'')
  const custom:Character["load"]|undefined=renderers[path.replace('manifest.json', 'index.js')]
  const load:Character["load"]|undefined=custom || (manifest.deskModel && (async()=>{
    const {mount}=await import('./asset-cat.js')
    return {mount:(canvas:HTMLCanvasElement)=>mount(canvas,manifest)}
  }))
  if (!load) throw Error('Missing character renderer: ' + path)
  return {...manifest, portrait:portraits[path.replace('manifest.json','card.png')], load}
}).sort((a,b) => a.order - b.order)
