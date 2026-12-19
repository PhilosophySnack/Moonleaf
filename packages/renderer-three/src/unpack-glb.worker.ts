import {unpackGlbs} from './unpack-glb.js'

self.onmessage=async({data:url}:MessageEvent<string>)=>{
  try{
    const response=await fetch(url)
    if(!response.ok||!response.body)throw Error('Model archive: '+response.status)
    const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
    const files:ArrayBuffer[]=unpackGlbs(new Uint8Array(await new Response(stream).arrayBuffer()))
    self.postMessage({files},files)
  }catch(error){
    self.postMessage({error:error instanceof Error?error.message:String(error)})
  }
}
