import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {packGlbs} from '../../scripts/pack-glb.mjs'
let packed=false
const scripts=['ear-motion','world-point-rig','tail-motion','kitten-art','ginkgo-tail','ginkgo-expression','foreleg-motion','ginkgo-groom','ginkgo-art']
export default {
  name:'ginkgo-layered-rig',
  configResolved(config){packed=config.command==='build'&&config.mode!=='ginkgo-original'},
  resolveId(id){if(id==='virtual:ginkgo-layers'||id==='virtual:ginkgo-poses')return '\0'+id},
  load(id){
    if(id==='\0virtual:ginkgo-poses'){
      if(!packed)return `
        import sit from '/characters/ginkgo/art/ginkgo-face-sit.glb?url'
        import run from '/characters/ginkgo/art/ginkgo-face-run.glb?url'
        export default loader=>Promise.all([loader.loadAsync(sit),loader.loadAsync(run)])`
      const files=['sit','run'].map(phase=>{
        const file=fileURLToPath(new URL('./art/ginkgo-face-'+phase+'.glb',import.meta.url))
        this.addWatchFile(file)
        return readFileSync(file)
      })
      const source=packGlbs(files)
      const ref=this.emitFile({type:'asset',name:'ginkgo-poses.bin',source})
      return `import {loadPackedGlbs} from '/packages/renderer-three/src/packed-glb.ts'
        export default loader=>loadPackedGlbs(loader,import.meta.ROLLUP_FILE_URL_${ref})`
    }
    if(id!=='\0virtual:ginkgo-layers')return
    const sources=scripts.map(name=>{
      const file=fileURLToPath(new URL('./art/'+name+'.js',import.meta.url))
      this.addWatchFile(file)
      return readFileSync(file,'utf8')
    })
    return ["import * as planck from 'planck'",'const module = undefined',...sources,
      'export { CatEarMotion, GinkgoExpression, GinkgoGrooming, createGinkgoTail, prepareGinkgoLayers, drawGinkgo, drawGinkgoLayers, paintGinkgoLimb, makeGinkgoLegBackplate, ginkgoTailLayer, ginkgoHeadProjection, GINKGO_HEAD, GINKGO_VIEW }'
    ].join('\n')
  }
}
