import { defineConfig, type PluginOption } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import {readdirSync,existsSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {alias} from './scripts/aliases.mjs'

const chars=fileURLToPath(new URL('characters',import.meta.url))
const inputs=readdirSync(chars).sort().map(id=>resolve(chars,id,'build.mjs')).filter(file=>existsSync(file))
const plugins:PluginOption[]=await Promise.all(inputs.map(async file=>(await import(pathToFileURL(file).href)).default))

export default defineConfig({
  base:'./',
  plugins:[react(),tailwindcss(),...plugins,{
    name:'desktop-csp', apply:'build',
    transformIndexHtml(html){return html.replace(" blob: ws://127.0.0.1:* ws://localhost:*;", " blob:;")}
  }],
  resolve:{alias,dedupe:['react','react-dom','three']},
  build:{outDir:'dist/renderer',target:'es2023',emptyOutDir:true}
})
