import type {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
// Decode off the animation thread and transfer ownership instead of copying.
export async function loadPackedGlbs(loader:GLTFLoader,url:string){
  const worker=new Worker(new URL('./unpack-glb.worker.ts',import.meta.url),{type:'module'})
  const files=await new Promise<ArrayBuffer[]>((resolve,reject)=>{
    worker.onerror=event=>reject(new Error(event.message||'Model worker failed'))
    worker.onmessageerror=()=>reject(new Error('Invalid model worker response'))
    worker.onmessage=({data})=>data.files?resolve(data.files):reject(new Error(data.error))
    worker.postMessage(url)
  }).finally(()=>worker.terminate())
  return Promise.all(files.map(buffer=>loader.parseAsync(buffer,'')))
}
