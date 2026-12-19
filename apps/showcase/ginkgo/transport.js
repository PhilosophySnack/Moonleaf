import {unpackGlbs} from '@renderer/unpack-glb.js'

let seed=13,seconds=0,source='original'
export const drawRandom=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
export const now=()=>seconds*1000
export function sync(time,key){seconds=time;seed=key}
export function selectSource(id){source=id}

async function inflate(name){
  const nodes=[...document.querySelectorAll('script[data-model="'+name+'"]')]
  if(!nodes.length)throw Error('缺少内嵌模型 '+name)
  const chunks=[]
  for(const node of nodes){
    const data=node.textContent
    chunks.push(Uint8Array.fromBase64?Uint8Array.fromBase64(data):Uint8Array.from(atob(data),ch=>ch.charCodeAt(0)))
    node.remove()
    if(chunks.length%12===0)await new Promise(resolve=>setTimeout(resolve,0))
  }
  const gz=new Blob(chunks)
  chunks.length=0
  return new Response(gz.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

export async function loadPoses(loader){
  const buffers=source==='original'
    ?await Promise.all([inflate('sit'),inflate('run')])
    :unpackGlbs(new Uint8Array(await inflate('packed')))
  return Promise.all(buffers.map(bytes=>loader.parseAsync(bytes,'')))
}
