import {Vector3} from 'three';

const normalize=name=>name.replace(/[^a-z0-9]/gi,'').toLowerCase();
const slots=['ForePawL','ForePawR','HindPawL','HindPawR'];

// Bind the centre of each material palm to its animated support point. Only
// translation is constrained: curl, flattening, bulging and rolling are free.
export function createPalmAnchors(template,mesh,geometry){
  const {samples,nodes,step,origin,dims,grid,atlasWeights,roles={}}=template;
  const N=nodes.length/3,position=geometry.attributes.position,skin=mesh.geometry.attributes;
  if(!mesh.skeleton||!skin.skinWeight)return null;
  const parents=new Map(mesh.skeleton.bones.map((b,i)=>[b,i]));
  const rootIDs=slots.map(n=>mesh.skeleton.bones.findIndex(b=>normalize(b.name)===normalize(roles[n]??n)));
  const owners=new Int8Array(parents.size).fill(-1);
  for(let i=0;i<owners.length;i++)for(let b=mesh.skeleton.bones[i];b;b=b.parent){
    const k=rootIDs.indexOf(parents.get(b));
    if(k>=0){owners[i]=k;break;}
  }
  const patch=slots.map(()=>[]),temp=new Vector3();
  for(const id of samples){
    const shares=[0,0,0,0];
    for(let d=0;d<4;d++){
      const k=owners[skin.skinIndex.getComponent(id,d)];
      if(k>=0)shares[k]+=skin.skinWeight.getComponent(id,d);
    }
    for(let k=0;k<4;k++)if(shares[k]>.70)patch[k].push(id);
  }
  function gather(ids){
    if(ids.length<3)return null;
    const total=new Float64Array(4*N),center=new Vector3(),width=new Vector3();
    const points=ids.map(i=>new Vector3().fromBufferAttribute(position,i));
    for(const p of points)center.add(p);
    center.multiplyScalar(1/ids.length);
    for(const p of points){
      temp.copy(p).sub(center);width.x+=temp.x**2;width.y+=temp.y**2;width.z+=temp.z**2;
      const coord=p.toArray().map((v,d)=>Math.max(0,Math.min(dims[d]-1.00001,(v-origin[d])/step)));
      const base=coord.map(Math.floor),f=coord.map((v,d)=>v-base[d]);
      for(let z=0;z<=1;z++)for(let y=0;y<=1;y++)for(let x=0;x<=1;x++){
        const texel=((base[2]+z)*dims[1]+base[1]+y)*dims[0]+base[0]+x;
        const face=(x?f[0]:1-f[0])*(y?f[1]:1-f[1])*(z?f[2]:1-f[2])/ids.length;
        for(let j=4*texel;j<4*texel+4;j++){
          const node=grid[j],w=face*atlasWeights[j]/65535,o=4*node;
          total[o]+=w;total[o+1]+=w*(p.x-nodes[3*node]);total[o+2]+=w*(p.y-nodes[3*node+1]);
          total[o+3]+=w*(p.z-nodes[3*node+2]);
        }
      }
    }
    for(const d of ['x','y','z'])width[d]=Math.max(.70*step,Math.sqrt(width[d]/ids.length));
    const kernels=[],soft=[];
    let gain=0;
    for(let n=0;n<N;n++){
      const o=4*n,j=3*n;
      if(total[o]>1.e-7)kernels.push([n,total[o],total[o+1],total[o+2],total[o+3]]);
      const dx=(nodes[j]-center.x)/width.x,dy=(nodes[j+1]-center.y)/width.y,dz=(nodes[j+2]-center.z)/width.z;
      const r=Math.sqrt(dx*dx+dy*dy+dz*dz);
      let u=Math.min(1,Math.max(0,(4.20-r)/2.25));u=u*u*(3-2*u);
      if(u>.0001){soft.push([j,u]);gain+=u*total[o];}
    }
    return {ids,kernels,soft,gain,goal:new Vector3(),delta:new Vector3()};
  }
  const palms=patch.map(gather);
  if(palms.every(p=>!p))return null;
  function gap(p,x,rot){
    const actual=p.delta.set(0,0,0);
    for(const [n,w,dx,dy,dz] of p.kernels){
      const j=3*n,r=9*n;
      actual.x+=w*x[j]+rot[r]*dx+rot[r+3]*dy+rot[r+6]*dz;
      actual.y+=w*x[j+1]+rot[r+1]*dx+rot[r+4]*dy+rot[r+7]*dz;
      actual.z+=w*x[j+2]+rot[r+2]*dx+rot[r+5]*dy+rot[r+8]*dz;
    }
    return actual.sub(p.goal).negate();
  }
  return {
    update(mesh){
      for(const p of palms)if(p){
        p.goal.set(0,0,0);
        for(const id of p.ids)p.goal.add(mesh.getVertexPosition(id,temp));
        p.goal.multiplyScalar(1/p.ids.length);
      }
    },
    project(x,rot,up,offset){
      for(const p of palms)if(p){
        const v=gap(p,x,rot);
        // A flattened authored contact can put the target centre too close
        // to the floor for a filled pad. Preserve its tangential footfall
        // while giving the pad narrowly bounded upward clearance.
        const height=p.goal.dot(up)+offset;
        const down=-v.dot(up);
        if(down>0&&height<1.1*step)v.addScaledVector(up,Math.min(down,.15*step));
        const length=v.length(),free=.035*step;
        if(length<free)continue;
        v.multiplyScalar(Math.min(.85/Math.max(.25,p.gain),.38*step/length)*(1-free/length));
        for(const [j,u] of p.soft){
          x[j]+=u*v.x;x[j+1]+=u*v.y;x[j+2]+=u*v.z;
        }
      }
    },
    measure(x,rot){return palms.map(p=>p?gap(p,x,rot).length():null);}
  };
}
