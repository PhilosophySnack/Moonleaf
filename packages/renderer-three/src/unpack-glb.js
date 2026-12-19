// Inverse of scripts/pack-glb.mjs. Decode straight into the first destination
// of each unique block. Separate output buffers keep the two rigs independent.
function decode(src,dst,step){
  if(!step){dst.set(src);return}
  const words=new Uint32Array(dst.buffer,dst.byteOffset,dst.byteLength/4)
  const n=words.length
  for(let i=0;i<n;i++){
    const bits=src[i]|src[i+n]<<8|src[i+n*2]<<16|src[i+n*3]<<24
    const delta=(bits>>>1)^-(bits&1)
    words[i]=delta+(i<step?0:words[i-step])
  }
}

export function unpackGlbs(bytes){
  const end=4+new DataView(bytes.buffer,bytes.byteOffset,bytes.length).getUint32(0,true)
  const {version,blocks,layouts}=JSON.parse(new TextDecoder().decode(bytes.subarray(4,end)))
  if(version!==1||end>bytes.length)throw Error('Invalid model archive')
  let cursor=end
  const decoded=[]
  const result=layouts.map(layout=>{
    const length=layout.reduce((n,id)=>n+blocks[id][0],0)
    const out=new Uint8Array(length)
    let offset=0
    for(const id of layout){
      const [size,step]=blocks[id]
      if(decoded[id])out.set(decoded[id],offset)
      else{
        if(id!==decoded.length||cursor+size>bytes.length)throw Error('Invalid model block')
        const dst=out.subarray(offset,offset+size)
        decode(bytes.subarray(cursor,cursor+size),dst,step)
        decoded.push(dst)
        cursor+=size
      }
      offset+=size
    }
    return out.buffer
  })
  if(cursor!==bytes.length||decoded.length!==blocks.length)throw Error('Model archive size mismatch')
  return result
}
