import {build} from 'vite'
import {alias} from './aliases.mjs'
import {builtinModules} from 'node:module'
const external=new Set([...builtinModules,'electron','original-fs'])
for(const name of ['main','preload','install']){
 await build({
   configFile:false,resolve:{alias},publicDir:false,
   build:{outDir:'dist/electron',emptyOutDir:name==='main',target:'node22',minify:false,
     lib:{entry:name==='install'?'apps/desktop/main/updates/helper.ts':'apps/desktop/'+name+'/index.ts',formats:['cjs'],fileName:()=>name+'.cjs'},
     rolldownOptions:{platform:'node',external:id=>id.startsWith('node:')||external.has(id)}
   }
 })
}
