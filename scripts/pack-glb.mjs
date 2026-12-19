import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {unpackGlbs} from '../packages/renderer-three/src/unpack-glb.js'

// Keep even the GLB headers, padding and unused ranges. Buffer views only
// determine where to split, never which bytes the deployed file should keep.
function sections(file){
  if(file.toString('ascii',0,4)!=='glTF'||file.readUInt32LE(4)!==2||
    file.readUInt32LE(8)!==file.length||file.toString('ascii',16,20)!=='JSON')throw Error('Expected a GLB 2.0 file')
  const end=20+file.readUInt32LE(12),start=end+8
  const gltf=JSON.parse(file.toString('utf8',20,end))
  if(file.toString('ascii',end+4,start)!=='BIN\0'||gltf.buffers.length!==1)throw Error('Expected one embedded GLB buffer')
  const ranges=new Map()
  for(const a of gltf.accessors){
    const step=a.type==='VEC3'?3:1
    if(a.componentType===5126||a.componentType===5125){
      ranges.set(a.bufferView,step)
      if(a.sparse)ranges.set(a.sparse.values.bufferView,step)
    }
    if(a.sparse?.indices.componentType===5125)ranges.set(a.sparse.indices.bufferView,1)
  }
  const cuts=new Map([[0,0],[file.length,0]])
  for(const [i,view] of gltf.bufferViews.entries()){
    const from=start+(view.byteOffset??0),to=from+view.byteLength
    if(from<start||to>file.length||to<=from)throw Error('Invalid GLB buffer view')
    cuts.set(from,ranges.get(i)??0)
    if(!cuts.has(to))cuts.set(to,0)
  }
  const offsets=[...cuts.keys()].sort((a,b)=>a-b)
  return offsets.slice(0,-1).map((from,i)=>{
    const bytes=file.subarray(from,offsets[i+1])
    const step=bytes.length>=64&&bytes.length%4===0&&from%4===0?cuts.get(from):0
    return {bytes,step}
  })
}

// Reversible predictor on 32-bit bit patterns, including floats. Separate
// byte planes compress better than interleaved coordinates. No quantization.
function encode(bytes,step){
  if(!step)return bytes
  const out=Buffer.allocUnsafe(bytes.length),n=bytes.length/4
  for(let i=0;i<n;i++){
    const delta=bytes.readUInt32LE(i*4)-(i<step?0:bytes.readUInt32LE((i-step)*4))
    const bits=(delta<<1)^(delta>>31)
    out[i]=bits;out[i+n]=bits>>>8;out[i+n*2]=bits>>>16;out[i+n*3]=bits>>>24
  }
  return out
}

export function packGlbs(files){
  const seen=new Map(),blocks=[],data=[]
  const layouts=files.map(file=>sections(file).map(({bytes,step})=>{
    const key=createHash('sha256').update(bytes).digest('hex')
    if(!seen.has(key)){
      seen.set(key,blocks.length)
      blocks.push([bytes.length,step])
      data.push(encode(bytes,step))
    }
    return seen.get(key)
  }))
  const header=Buffer.from(JSON.stringify({version:1,blocks,layouts}))
  const length=Buffer.alloc(4)
  length.writeUInt32LE(header.length)
  const packed=gzipSync(Buffer.concat([length,header,...data]))
  // A publishable archive must reconstruct every source byte, on every build.
  const restored=unpackGlbs(gunzipSync(packed))
  if(files.some((file,i)=>!file.equals(new Uint8Array(restored[i]))))throw Error('GLB round-trip mismatch')
  return packed
}
