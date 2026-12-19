import * as T from 'three';

const step=T.MathUtils.smootherstep;
const cellSize=.049;
const key=(x,y,z)=>x+128*y+16384*z;
const offsets=[[1,0,0],[0,1,0],[0,0,1]];

// A piece of skin follows a weighted neighborhood of moving surface samples.
// Each sample carries the bone frame plus the actual shaped and posed surface
// position. Rigid motion is reproduced exactly. Local bends can distribute
// compression even when the action uses a pre-fitted wrist or a shape key.
export function bindShoulderSupport(mesh,reference){
  const a=mesh.geometry.attributes,count=a.position.count;
  const weights=new Float32Array(4*count),nodes=[],samples=[],lookup=new Map(),bins=new Map();
  const sleeve=new Float32Array(count),armState=new T.Vector4();
  const limbs=['L','R'].map(side=>['UpperArm','Forearm','ForePaw'].map(n=>
    mesh.skeleton.bones.findIndex(b=>b.name.replace(/[._]/g,'')===n+side)));
  const arm=new T.Vector3(),elbow=new T.Vector3(),wrist=new T.Vector3();
  const pos=new T.Vector3(),p=new T.Vector3(),edge=cellSize*.5;
  const rest=reference?.position;
  const gate=(x,y,z)=>step(Math.abs(x),.02,.075)*step(y,.066,.145)*(1-step(y,.50,.57))*step(z,-.52,-.37)*
    (1-(1-step(Math.abs(x),.099,.14))*(1-step(-z,.115,.158))*step(y,.28,.316)*(1-step(y,.459,.49)));
  if(rest)for(let i=0;i<count;i++){
    const x=rest.getX(i),y=rest.getY(i),z=rest.getZ(i);
    if(z<-.64||y>.65)continue;
    const bx=Math.round(x/edge),by=Math.round(y/edge),bz=Math.round(z/edge);
    const id=key(bx,by,bz),dist=(x-bx*edge)**2+(y-by*edge)**2+(z-bz*edge)**2;
    if(!bins.has(id)||dist<bins.get(id).dist)bins.set(id,{i,x,y,z,dist});
  }
  samples.push(...bins.values());
  function grid(x,y,z){
    const id=key(x,y,z);
    if(lookup.has(id))return lookup.get(id);
    const j=nodes.length,links=[];lookup.set(id,j);nodes.push(links);
    let sum=0;
    for(let k=0;k<samples.length;k++){
      const s=samples[k],d=((s.x-x*cellSize)/.052)**2+((s.y-y*cellSize)/.096)**2+((s.z-z*cellSize)/.053)**2;
      if(d>6.25)continue;
      const w=Math.exp(-.5*d);sum+=w;links.push(k,w);
    }
    for(let k=1;k<links.length;k+=2)links[k]/=sum;
    return j;
  }
  if(rest)for(let i=0;i<count;i++){
    const x=rest.getX(i),y=rest.getY(i),z=rest.getZ(i),g=gate(x,y,z);
    if(g<.001)continue;
    sleeve[i]=Math.sign(x)*g*step(y,.237,.337)*(1-step(y,.417,.49))*step(z,-.31,-.22);
    const base=[x,y,z].map(c=>Math.floor(c/cellSize)),frac=[x,y,z].map((c,k)=>c/cellSize-base[k]);
    const order=[0,1,2].sort((a,b)=>frac[b]-frac[a]);
    const w=[1-frac[order[0]],frac[order[0]]-frac[order[1]],frac[order[1]]-frac[order[2]],frac[order[2]]];
    for(let k=0;k<4;k++){
      const j=grid(...base);weights[4*i+k]=j+.5*g*w[k];
      if(k<3)for(let axis=0;axis<3;axis++)base[axis]+=offsets[order[k]][axis];
    }
  }
  const width=192,buffer=new Float32Array(width*Math.max(1,Math.ceil(nodes.length*3/width))*4);
  const texture=new T.DataTexture(buffer,width,buffer.length/(4*width),T.RGBAFormat,T.FloatType);
  texture.needsUpdate=true;
  const samplesData=new Float32Array(12*samples.length);
  const normal=new T.Vector3(),posed=new Float32Array(6*samples.length);
  const cell=.124,near=new Map(),active=[],directions=[];
  for(let j=0;j<samples.length;j++){
    const s=samples[j];if(gate(s.x,s.y,s.z)>.01)active.push(j);
  }
  for(let j=0;j<42;j++){
    const y=1-2*(j+.5)/42,r=Math.sqrt(1-y*y),angle=j*Math.PI*(3-Math.sqrt(5));
    directions.push([r*Math.cos(angle),y,r*Math.sin(angle)]);
  }
  const nearby=[];
  // Approximate a rolling ball over the posed surface. In a reentrant fold
  // the ball must move outward to clear both sides. A convex surface can
  // support it directly. Subtract the initial curvature for each sample.
  function creases(result){
    near.clear();
    for(let j=0;j<samples.length;j++){
      const o=j*6,id=key(Math.floor(posed[o]/cell),Math.floor(posed[o+1]/cell),Math.floor(posed[o+2]/cell));
      if(!near.has(id))near.set(id,[]);near.get(id).push(o);
    }
    for(const j of active){
      const o=6*j,x=posed[o],y=posed[o+1],z=posed[o+2],nx=posed[o+3],ny=posed[o+4],nz=posed[o+5];
      const bx=Math.floor(x/cell),by=Math.floor(y/cell),bz=Math.floor(z/cell);
      nearby.length=0;
      for(let c=-1;c<=1;c++)for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
        const batch=near.get(key(bx+a,by+b,bz+c));if(!batch)continue;
        for(const k of batch){
          const dx=posed[k]-x,dy=posed[k+1]-y,dz=posed[k+2]-z,r2=dx*dx+dy*dy+dz*dz;
          if(r2<cell*cell&&r2>.00004)nearby.push(dx,dy,dz,r2);
        }
      }
      let least=Infinity;
      for(const [u,v,w] of directions){
        if(u*nx+v*ny+w*nz<.42)continue;
        let depth=0;
        for(let m=0;m<nearby.length;m+=4){
          const h=u*nearby[m]+v*nearby[m+1]+w*nearby[m+2];
          depth=Math.max(depth,h-(nearby[m+3]-h*h)/.30);
        }
        least=Math.min(least,depth);
      }
      result[j]=Number.isFinite(least)?least:0;
    }
  }
  const neutralDepth=new Float32Array(samples.length),depth=neutralDepth.slice();
  for(let j=0;j<samples.length;j++){
    const i=samples[j].i;
    pos.fromBufferAttribute(a.position,i).toArray(posed,6*j);
    normal.fromBufferAttribute(a.normal,i).toArray(posed,6*j+3);
  }
  creases(neutralDepth);
  function update(current,bones){
    if(!nodes.length)return;
    for(let j=0;j<limbs.length;j++){
      const [upper,lower,paw]=limbs[j];if(Math.min(upper,lower,paw)<0)continue;
      arm.setFromMatrixPosition(current.skeleton.bones[upper].matrixWorld);
      elbow.setFromMatrixPosition(current.skeleton.bones[lower].matrixWorld);
      wrist.setFromMatrixPosition(current.skeleton.bones[paw].matrixWorld);
      const reach=arm.distanceTo(wrist)/Math.max(.0001,arm.distanceTo(elbow)+elbow.distanceTo(wrist));
      armState.setComponent(j,upper);armState.setComponent(j+2,step(reach,.76,.94));
    }
    for(let j=0;j<samples.length;j++){
      const i=samples[j].i,o=j*12;
      pos.fromBufferAttribute(a.position,i);current.getVertexPosition(i,p);
      p.toArray(posed,j*6);
      normal.fromBufferAttribute(a.normal,i);
      for(let r=0;r<3;r++){
        let x=0,y=0,z=0;
        for(let k=0;k<4;k++){
          const w=a.skinWeight.getComponent(i,k);if(!w)continue;
          const e=bones[a.skinIndex.getComponent(i,k)].elements;
          x+=w*e[r];y+=w*e[4+r];z+=w*e[8+r];
        }
        const n=o+4*r;
        samplesData[n]=x;samplesData[n+1]=y;samplesData[n+2]=z;
        samplesData[n+3]=p.getComponent(r)-(x*pos.x+y*pos.y+z*pos.z);
        posed[j*6+3+r]=x*normal.x+y*normal.y+z*normal.z;
      }
      normal.fromArray(posed,j*6+3).normalize().toArray(posed,j*6+3);
    }
    creases(depth);
    for(const j of active){
      const gain=Math.min(.028,Math.max(0,depth[j]-neutralDepth[j]));
      for(let r=0;r<3;r++)samplesData[12*j+4*r+3]+=gain*posed[j*6+3+r];
    }
    buffer.fill(0);
    for(let j=0;j<nodes.length;j++){
      const links=nodes[j],o=j*12;
      for(let k=0;k<links.length;k+=2){
        const s=12*links[k],w=links[k+1];
        for(let c=0;c<12;c++)buffer[o+c]+=w*samplesData[s+c];
      }
    }
    texture.needsUpdate=true;
  }
  const target=new T.Vector3();
  function applyPoint(i,out,bones,shaped){
    if(!rest||weights[4*i]+weights[4*i+1]+weights[4*i+2]+weights[4*i+3]===0)return;
    pos.fromBufferAttribute(a.position,i);target.set(0,0,0);let sum=0;
    for(let k=0;k<4;k++){
      const v=weights[4*i+k],j=Math.floor(v),w=2*(v-j);
      if(!w)continue;
      for(let r=0;r<3;r++){
        const n=12*j+4*r;
        target.setComponent(r,target.getComponent(r)+w*(buffer[n]*pos.x+buffer[n+1]*pos.y+buffer[n+2]*pos.z+buffer[n+3]));
      }
      sum+=w;
    }
    target.addScaledVector(out,-sum);
    normal.fromBufferAttribute(a.normal,i);p.set(0,0,0);
    for(let k=0;k<4;k++){
      const w=a.skinWeight.getComponent(i,k);if(!w)continue;
      const e=bones[a.skinIndex.getComponent(i,k)].elements;
      p.x+=w*(e[0]*normal.x+e[4]*normal.y+e[8]*normal.z);
      p.y+=w*(e[1]*normal.x+e[5]*normal.y+e[9]*normal.z);
      p.z+=w*(e[2]*normal.x+e[6]*normal.y+e[10]*normal.z);
    }
    p.normalize();target.addScaledVector(p,-.85*Math.min(0,target.dot(p)));
    out.addScaledVector(target,1/Math.sqrt(1+target.lengthSq()/(.038*.038)));
    const side=sleeve[i]>0?0:1,w=Math.abs(sleeve[i])*armState.getComponent(2+side);
    if(w){
      target.copy(shaped).applyMatrix4(bones[armState.getComponent(side)]).sub(out);
      out.addScaledVector(target,w/Math.sqrt(1+target.lengthSq()/(.081*.081)));
    }
  }
  return {weights,texture,sleeve,armState,update,applyPoint};
}
