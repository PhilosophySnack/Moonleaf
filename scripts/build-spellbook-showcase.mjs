import {mkdir, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {build} from 'vite'
import react from '@vitejs/plugin-react'
import {alias} from './aliases.mjs'
import metadata from '../package.json' with {type:'json'}

// Bundle a single file that can be reopened directly, including both original cat portraits.
const root = fileURLToPath(new URL('../', import.meta.url))
const seals = process.argv.includes('--seals')
const loading = process.argv.includes('--loading')
const title = loading ? '唤猫动效展示台' : seals ? '魔法书收书试演' : '银魔法书展示台'
const entry = loading ? 'apps/showcase/loading/main.tsx' : seals ? 'apps/showcase/seals/main.tsx' : 'apps/showcase/spellbook/main.tsx'
const result = await build({
  root,
  configFile:false,
  define:{'process.env.NODE_ENV':JSON.stringify('production')},
  plugins:[react()],
  resolve:{alias},
  build:{
    write:false,
    lib:{entry:join(root, entry), name:'SpellbookShowcase', formats:['iife']}
  }
})
const files = [result].flat().flatMap(bundle=>bundle.output)
const script = files.find(file=>file.type==='chunk' && file.isEntry).code
const css = files.find(file=>file.type==='asset' && file.fileName.endsWith('.css')).source
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · ${metadata.productName}</title>
<style>${css}</style></head><body><div id="showcase"></div><script>${script.replace(/<\/script/gi,'<\\/script')}</script></body></html>
`
const directory = join(root, 'release')
const target = join(directory, title+'.html')
await mkdir(directory, {recursive:true})
await writeFile(target, html, 'utf8')
console.log(target)
