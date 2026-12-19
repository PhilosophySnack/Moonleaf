// A self-contained, offline A/B viewer. No desktop entry point, IPC or input hooks.
import {createWriteStream,readFileSync,mkdirSync} from 'node:fs'
import {once} from 'node:events'
import {gzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {build} from 'vite'
import react from '@vitejs/plugin-react'
import {alias} from './aliases.mjs'
import {packGlbs} from './pack-glb.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const walking=process.argv.includes('--walk')
const originals=['sit','run'].map(id=>readFileSync(join(root,'characters/ginkgo/art/ginkgo-face-'+id+'.glb')))
const packed=packGlbs(originals)
const sizes=[originals[0].length+originals[1].length,packed.length]
const showcase={
  name:'ginkgo-comparison-only',enforce:'pre',
  resolveId(id){if(id==='virtual:ginkgo-poses')return '\0'+id},
  load(id){if(id==='\0virtual:ginkgo-poses')return "export {loadPoses as default} from '/apps/showcase/ginkgo/transport.js'"},
  // Only the comparison build gets a controllable clock and matching random draws.
  transform(code,id){
    if(!id.replaceAll('\\','/').includes('/characters/ginkgo/')||!id.endsWith('.js'))return
    if(!/Math\.random|performance\.now/.test(code))return
    return "import {drawRandom as demoRandom,now as demoNow} from '/apps/showcase/ginkgo/transport.js'\n"+
      code.replaceAll('Math.random','demoRandom').replaceAll('performance.now','demoNow')
  }
}
const result=await build({root,configFile:false,plugins:[showcase,react()],resolve:{alias},
  define:{'process.env.NODE_ENV':JSON.stringify('production'),__MODEL_BYTES__:JSON.stringify(sizes)},
  build:{write:false,minify:'oxc',lib:{entry:join(root,walking?'apps/showcase/walk/main.tsx':'apps/showcase/ginkgo/main.tsx'),name:'MoonleafStage',formats:['iife']}}
})
const output=[result].flat().flatMap(b=>b.output)
const css=output.find(f=>f.type==='asset'&&f.fileName.endsWith('.css')).source
const js=output.find(f=>f.type==='chunk'&&f.isEntry).code
const dir=join(root,'release')
mkdirSync(dir,{recursive:true})
const file=join(dir,walking?'双猫慢走展示台.html':'银杏动作展示台.html')
const target=createWriteStream(file)
async function write(data){if(!target.write(data))await once(target,'drain')}
await write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src data: blob:">
<title>${walking?'银杏与黄月 · 四肢慢走':'银杏 · 动作展示台'} | 银月猫典</title><style>${css}</style></head>
<body><div id="app"></div><script>${js.replace(/<\/script/gi,'<\\/script')}</script>\n`)
// Small inert blocks avoid feeding a 180 MB literal to the JavaScript parser.
// Original GLBs travel independently. The optimized side reads the actual release format.
const models=walking?[]:[['sit',gzipSync(originals[0])],['run',gzipSync(originals[1])]]
for(const [key,bytes] of [...models,['packed',packed]]){
  const chunk=768*1024
  for(let p=0;p<bytes.length;p+=chunk)await write('<script type="application/octet-stream" data-model="'+key+'">'+bytes.subarray(p,p+chunk).toString('base64')+'</script>\n')
}
target.end('</body></html>')
await once(target,'finish')
console.log(file,Math.round(target.bytesWritten/1e6)+' MB')
