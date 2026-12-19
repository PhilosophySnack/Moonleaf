import {sets,encoded} from './floor-data.mjs';

const unpack=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
// A probe is an actual skin vertex with its approved standing and seated
// positions and its four live rig weights. It remains valid through a blend.
const cache=new WeakMap();
export function createFloorSampler(rig){
  if(cache.has(rig))return cache.get(rig);
  const stream=unpack(encoded),data=new DataView(stream.buffer);
  const n=data.byteLength/14,xyz=new Float32Array(n*6),ids=new Uint16Array(n*4),weights=new Float32Array(n*4);
  let j=0;
  for(const [part,count] of sets){
    const bind=rig.parts[part],i8=unpack(bind.indices),w8=unpack(bind.weights);
    for(let i=0;i<count;i++,j++){
      const record=j*14,vi=data.getUint16(record,true);
      for(let k=0;k<3;k++){
        xyz[j*6+k]=data.getInt16(record+2+2*k,true)/24000;
        xyz[j*6+3+k]=data.getInt16(record+8+2*k,true)/24000-xyz[j*6+k];
      }
      for(let k=0;k<4;k++){ids[j*4+k]=i8[vi*4+k]*16;weights[j*4+k]=w8[vi*4+k]/255;}
    }
  }
  function floorHeight(pose,P){
    let low=Infinity;
    for(let j=0,k=0,o=0;j<n;j++,k+=6,o+=4){
      const x=xyz[k]+xyz[k+3]*pose,y=xyz[k+1]+xyz[k+4]*pose,z=xyz[k+2]+xyz[k+5]*pose;
      let h=0;
      for(let c=o;c<o+4;c++){
        const w=weights[c];if(!w)continue;
        const b=ids[c];
        h+=(P[b+1]*x+P[b+5]*y+P[b+9]*z+P[b+13])*w;
      }
      if(h<low)low=h;
    }
    return low;
  }
  cache.set(rig,floorHeight);
  return floorHeight;
}
// Returns the smallest world-up displacement that clears the current floor.
// The neutral geometry is quantised, so keep its sub-pixel zero tolerance.
export function requiredFloorLift(minimum){
  return minimum<-.00010?-minimum+.00012:0;
}
