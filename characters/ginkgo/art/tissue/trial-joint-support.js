import * as T from 'three';

const ease=T.MathUtils.smootherstep;
const spacing=.036;
const key=(x,y,z)=>x+128*y+16384*z;

// Build an additional, smooth skin-weight field in standing material coordinates.
// The field spans a few rings on both sides of each joint. Evaluating it on
// the same shaped vertex preserves a rigid pose exactly, including the bind shape.
export function bindJointSupport(mesh,reference){
  const a=mesh.geometry.attributes,rest=reference?.position,count=a.position.count;
  const packed=[new Float32Array(4*count),new Float32Array(4*count)];
  if(!rest)return packed;
  const cells=new Map(),nodes=new Map(),n=mesh.skeleton.bones.length;
  const tailFreedom=mesh.skeleton.bones.map(bone=>{
    const name=bone.name.replace(/[._]/g,'');
    const match=/^(?:Caudal|GroundCaudal|IdleCaudal|tail)(\d+)$/.exec(name);
    if(!match)return 0;
    const number=Number(match[1]);
    return name.startsWith('tail')?ease(number,1,3):ease(number,2,7);
  });
  const gate=new Float32Array(count);
  for(let i=0;i<count;i++){
    const x=rest.getX(i),y=rest.getY(i),z=rest.getZ(i);
    const rump=ease(y,.23,.35)*(1-ease(y,.54,.62))*(1-ease(z,-.65,-.50))*ease(z,-1.07,-.94);
    let distal=0;
    for(let k=0;k<4;k++)distal+=a.skinWeight.getComponent(i,k)*tailFreedom[a.skinIndex.getComponent(i,k)];
    const attached=1-ease(distal,.04,.78);
    gate[i]=rump*attached;
    if(!attached)continue;
    const id=key(Math.round(x/spacing),Math.round(y/spacing),Math.round(z/spacing));
    let cell=cells.get(id);
    if(!cell){cell={w:new Map(),total:0};cells.set(id,cell);}
    cell.total+=attached;
    for(let k=0;k<4;k++){
      const b=a.skinIndex.getComponent(i,k),w=a.skinWeight.getComponent(i,k)*attached;
      if(w>0)cell.w.set(b,(cell.w.get(b)??0)+w);
    }
  }
  // Average material patches independently of the local triangle density.
  function node(x,y,z){
    const id=key(x,y,z);
    if(nodes.has(id))return nodes.get(id);
    const row=new Float32Array(n);let total=0;
    for(let dz=-4;dz<=4;dz++)for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
      const cell=cells.get(key(x+dx,y+dy,z+dz));if(!cell)continue;
      const w=Math.exp(-.19*(dx*dx+dy*dy+dz*dz));
      total+=w;
      for(const [b,v] of cell.w)row[b]+=w*v/cell.total;
    }
    const nonzero=[];
    if(total)for(let b=0;b<n;b++)if(row[b]>.0001*total)nonzero.push([b,row[b]/total]);
    nodes.set(id,nonzero);return nonzero;
  }
  const row=new Float32Array(n),ids=[];
  for(let i=0;i<count;i++){
    if(gate[i]<.001)continue;
    const x=rest.getX(i)/spacing,y=rest.getY(i)/spacing,z=rest.getZ(i)/spacing;
    const bx=Math.floor(x),by=Math.floor(y),bz=Math.floor(z);
    row.fill(0);ids.length=0;
    for(let j=0;j<8;j++){
      const dx=j&1,dy=(j>>1)&1,dz=(j>>2)&1;
      const k=(dx?x-bx:1-x+bx)*(dy?y-by:1-y+by)*(dz?z-bz:1-z+bz);
      for(const [b,v] of node(bx+dx,by+dy,bz+dz))row[b]+=k*v;
    }
    for(let b=0;b<n;b++)if(row[b]>0)ids.push(b);
    ids.sort((l,r)=>row[r]-row[l]);const used=Math.min(8,ids.length);
    let total=0;for(let j=0;j<used;j++)total+=row[ids[j]];
    for(let j=0;j<used;j++){
      const b=ids[j];
      packed[j>>2][4*i+(j&3)]=b+.5*gate[i]*row[b]/total;
    }
  }
  return packed;
}
