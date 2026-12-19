import * as T from 'three';

export async function loadSolidTemplates(url){
  const response=await fetch(url);
  if(!response.ok)throw Error('无法读取体积模型 '+response.status);
  return unpackSolids(await response.arrayBuffer());
}

export function unpackSolids(bytes){
  const view=new DataView(bytes);
  if(view.getUint32(0)!==0x47545631)throw Error('体积模型格式错误');
  const h=view.getUint32(4,true),base=8+h;
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,8,h)));
  for(const v of Object.values(meta)){
    for(const [k,Type] of Object.entries({nodes:Float32Array,tet:Uint16Array,edge:Uint16Array,samples:Uint32Array,ids:Uint16Array,w:Float32Array,grid:Uint16Array})){
      const [off,n]=v[k];v[k]=new Type(bytes,base+off,n);
    }
    if(v.atlasWeights){
      const [off,n]=v.atlasWeights;v.atlasWeights=new Uint16Array(bytes,base+off,n);
    }
  }
  return meta;
}

const vec=()=>new T.Vector3();
const v=vec(),a=vec(),b=vec(),c=vec(),p=vec();
const orientation=new T.Quaternion(),basis=new T.Matrix4(),localToBone=new T.Matrix4();
// Internal faces cancel in the signed volume of a material region. Keeping
// only its boundary makes collective compression inexpensive to correct.
function materialRegions(nodes,tet,step,restVolumes,footRegion){
  const N=nodes.length/3;
  const groups=Array.from({length:5},()=>({faces:new Map(),rest:0}));
  for(let k=0;k<tet.length;k+=4){
    const a=tet[k],b=tet[k+1],c=tet[k+2],d=tet[k+3];
    const foot=nodes[3*a+1]<.078;
    const group=groups[footRegion?footRegion[k>>2]:foot?1+Number(nodes[3*a]<0)+2*Number(nodes[3*a+2]<=-.44):0];
    group.rest+=restVolumes?restVolumes[k>>2]:step**3;
    for(const face of [[b,c,d],[a,d,c],[a,b,d],[a,c,b]]){
      const [i,j,l]=[...face].sort((u,v)=>u-v),key=(i*N+j)*N+l;
      if(!group.faces.delete(key))group.faces.set(key,face);
    }
  }
  return groups.map((g,number)=>{
    const faces=Uint16Array.from(Array.from(g.faces.values()).flat());
    return {faces,rest:g.rest,vertices:Uint16Array.from(new Set(faces)),foot:number>0};
  }).filter(g=>g.faces.length);
}

export function createSolid(template,part,options={}){
  const {nodes,tet,edge,step,dims,grid,samples,ids,w}=template,N=nodes.length/3;
  const adaptive=Boolean(template.atlasNeighbors);
  const x=new Float32Array(nodes.length),goal=x.slice(),previousGoal=x.slice(),velocity=x.slice();
  const texels=dims[0]*dims[1]*dims[2];
  const rotations=new Float32Array(9*N),driver=new Float32Array(12*samples.length),atlas=new Float32Array(12*texels);
  const filterBuffer=adaptive?null:new Float32Array(atlas.length);
  const nodeAffine=adaptive?new Float32Array(12*N):null;
  const anchor=adaptive?new Float32Array(N):null;
  const restVolumes=adaptive?new Float32Array(tet.length/4):null;
  const footRegion=adaptive&&part==='coat'?new Uint8Array(tet.length/4):null;
  const incident=adaptive?Array.from({length:N},()=>[]):null;
  let totalRest=0,anatomy=null,palms=null;
  const palmBindings=new WeakMap();
  if(adaptive)for(let k=0;k<tet.length;k+=4){
    for(let j=k;j<k+4;j++)incident[tet[j]].push(k>>2);
    const A=v.fromArray(nodes,3*tet[k]),B=a.fromArray(nodes,3*tet[k+1]),C=b.fromArray(nodes,3*tet[k+2]),D=c.fromArray(nodes,3*tet[k+3]);
    if(footRegion){
      const [top,split,center]=template.feet;
      if(.25*(A.y+B.y+C.y+D.y)<top)
        footRegion[k>>2]=1+Number(A.x+B.x+C.x+D.x<4*center)+2*Number(A.z+B.z+C.z+D.z<=4*split);
    }
    const det=B.sub(A).dot(C.sub(A).cross(D.sub(A)));
    if(!(det>0))throw Error('Nonpositive rest tetrahedron '+part+' '+(k>>2));
    restVolumes[k>>2]=det;totalRest+=det;
  }
  const targetRest=new Float32Array(edge.length/2);
  for(let i=0;i<edge.length;i+=2)targetRest[i/2]=v.fromArray(nodes,edge[i]*3).distanceTo(a.fromArray(nodes,edge[i+1]*3));
  const tex=new T.Data3DTexture(atlas,dims[0],dims[1],3*dims[2]);
  tex.format=T.RGBAFormat;tex.type=T.FloatType;tex.minFilter=tex.magFilter=T.LinearFilter;tex.unpackAlignment=1;tex.needsUpdate=true;
  const bones=[],bindFrames=new WeakMap();
  const base6=step**3,up=vec(),floor={d:0};
  const regions=part==='coat'?materialRegions(nodes,tet,step,restVolumes,footRegion):[];
  const gradient=new Float32Array(x.length);
  function supportBulk(feetOnly=false){
    for(const {faces,rest,vertices,foot} of regions){
      if(feetOnly&&!foot)continue;
      gradient.fill(0);let volume6=0;
      for(let k=0;k<faces.length;k+=3){
        const a=3*faces[k],b=3*faces[k+1],c=3*faces[k+2];
        const bx=x[b]-x[a],by=x[b+1]-x[a+1],bz=x[b+2]-x[a+2];
        const cx=x[c]-x[a],cy=x[c+1]-x[a+1],cz=x[c+2]-x[a+2];
        const nx=by*cz-bz*cy,ny=bz*cx-bx*cz,nz=bx*cy-by*cx;
        volume6+=x[a]*nx+x[a+1]*ny+x[a+2]*nz;
        for(let corner=k;corner<k+3;corner++){
          const i=3*faces[corner];gradient[i]+=nx;gradient[i+1]+=ny;gradient[i+2]+=nz;
        }
      }
      if(Math.abs(volume6-rest)<.008*rest)continue;
      let norm=0;
      for(const v of vertices){
        const i=3*v;
        if(adaptive&&foot){
          const level=x[i]*up.x+x[i+1]*up.y+x[i+2]*up.z+floor.d;
          const g=gradient[i]*up.x+gradient[i+1]*up.y+gradient[i+2]*up.z;
          if(level<.085*step&&(rest-volume6)*g<0){
            gradient[i]-=g*up.x;gradient[i+1]-=g*up.y;gradient[i+2]-=g*up.z;
          }
        }
        norm+=gradient[i]**2+gradient[i+1]**2+gradient[i+2]**2;
      }
      const factor=.74*(rest-volume6)/Math.max(norm,1.e-12);
      for(const n of vertices){
        const i=3*n,gx=gradient[i],gy=gradient[i+1],gz=gradient[i+2];
        const rate=factor/Math.max(1,Math.abs(factor)*Math.sqrt(gx*gx+gy*gy+gz*gz)/(.19*step));
        x[i]+=rate*gx;x[i+1]+=rate*gy;x[i+2]+=rate*gz;
      }
    }
  }
  const restSampleRotation=new T.Matrix3(),guideRotation=new T.Matrix3(),q=new T.Quaternion();
  let last=null,tag=null,lastMesh=null;
  // An idle coat can be rebound while sitting. Transfer the standing material
  // axes to those rebound coordinates using corresponding mesh triangles.
  function sampleFrames(restGeometry,actual){
    if(restGeometry.attributes.position===actual.attributes.position)return null;
    const attr=actual.attributes.position;
    if(bindFrames.has(attr))return bindFrames.get(attr);
    const rest=restGeometry.attributes.position,tri=restGeometry.index.array;
    const corner=new Int32Array(rest.count).fill(-1);
    for(let k=0;k<tri.length;k++)corner[tri[k]]=k;
    const out=new Float32Array(9*samples.length),A=new T.Matrix3(),B=new T.Matrix3();
    function tangentSpace(coords,i,j,k,M){
      a.fromBufferAttribute(coords,j).sub(v.fromBufferAttribute(coords,i));
      b.fromBufferAttribute(coords,k).sub(v);
      c.crossVectors(a,b).normalize();a.normalize();b.crossVectors(c,a);
      M.set(a.x,b.x,c.x,a.y,b.y,c.y,a.z,b.z,c.z);
    }
    for(let s=0;s<samples.length;s++){
      const i=samples[s],k=corner[i];
      if(k<0){A.identity().toArray(out,9*s);continue;}
      const t=k-k%3,j=tri[t+(k+1)%3],l=tri[t+(k+2)%3];
      tangentSpace(rest,i,j,l,A);tangentSpace(attr,i,j,l,B);
      B.multiply(A.transpose()).toArray(out,9*s);
    }
    bindFrames.set(attr,out);return out;
  }
  function drive(mesh,canonicalGeometry,point){
    const geom=mesh.geometry,sk=mesh.skeleton,si=geom.attributes.skinIndex,sw=geom.attributes.skinWeight;
    if(template.vertices!==geom.attributes.position.count)throw Error('体积表皮拓扑不匹配 '+part);
    if(sk)for(let k=0;k<sk.bones.length;k++){
      localToBone.multiplyMatrices(mesh.bindMatrixInverse,sk.bones[k].matrixWorld).multiply(sk.boneInverses[k]).multiply(mesh.bindMatrix);
      localToBone.decompose(a,q,b);
      (bones[k]??=new T.Quaternion()).copy(q).normalize();
    }
    const transfer=sampleFrames(canonicalGeometry,geom);
    if(options.createDrive&&part==='coat'){
      anatomy??=options.createDrive(mesh);anatomy.update(mesh,canonicalGeometry);
    }
    if(options.createPalms&&part==='coat'){
      const key=geom.attributes.skinIndex;
      if(!palmBindings.has(key))palmBindings.set(key,options.createPalms(template,mesh,canonicalGeometry));
      palms=palmBindings.get(key);palms?.update(mesh);
    }
    for(let s=0;s<samples.length;s++){
      const i=samples[s],o=12*s;
      if(sk){
        const first=bones[si.getX(i)];let x=0,y=0,z=0,h=0;
        for(let k=0;k<4;k++){
          const bone=bones[si.getComponent(i,k)],weight=sw.getComponent(i,k)*(first.dot(bone)<0?-1:1);
          x+=weight*bone.x;y+=weight*bone.y;z+=weight*bone.z;h+=weight*bone.w;
        }
        orientation.set(x,y,z,h).normalize();
        guideRotation.setFromMatrix4(basis.makeRotationFromQuaternion(orientation));
      }else guideRotation.identity();
      if(transfer)guideRotation.multiply(restSampleRotation.fromArray(transfer,s*9));
      guideRotation.toArray(driver,o);
      v.fromBufferAttribute(canonicalGeometry.attributes.position,i).applyMatrix3(guideRotation);
      point(i,p);
      if(anatomy)anatomy.guide(i,p);
      p.sub(v).toArray(driver,o+9);
    }
    for(let n=0;n<N;n++){
      const r=9*n,j=3*n;let tx=0,ty=0,tz=0;
      rotations.fill(0,r,r+9);
      for(let k=6*n;k<6*n+6;k++){
        const g=ids[k]*12,weight=w[k];
        for(let d=0;d<9;d++)rotations[r+d]+=weight*driver[g+d];
        tx+=weight*driver[g+9];ty+=weight*driver[g+10];tz+=weight*driver[g+11];
      }
      const X=nodes[j],Y=nodes[j+1],Z=nodes[j+2];
      goal[j]=rotations[r]*X+rotations[r+3]*Y+rotations[r+6]*Z+tx;
      goal[j+1]=rotations[r+1]*X+rotations[r+4]*Y+rotations[r+7]*Z+ty;
      goal[j+2]=rotations[r+2]*X+rotations[r+5]*Y+rotations[r+8]*Z+tz;
      if(anatomy){
        p.fromArray(goal,j);anchor[n]=anatomy.node(X,Y,Z,p)||0;p.toArray(goal,j);
      }
    }
  }
  function floorStep(){
    for(let i=0;i<x.length;i+=3){
      const h=x[i]*up.x+x[i+1]*up.y+x[i+2]*up.z+floor.d;
      if(h<0){x[i]-=up.x*h;x[i+1]-=up.y*h;x[i+2]-=up.z*h;}
    }
  }
  function edges(){
    for(let k=0;k<edge.length;k+=2){
      const i=3*edge[k],j=3*edge[k+1],dx=x[j]-x[i],dy=x[j+1]-x[i+1],dz=x[j+2]-x[i+2];
      const l=Math.sqrt(dx*dx+dy*dy+dz*dz);if(l<1e-7)continue;
      const r=targetRest[k/2],ratio=l/r;
      const gain=ratio<.86||ratio>1.14?.64:.18;
      const g=.5*gain*(1-r/l);
      x[i]+=g*dx;x[i+1]+=g*dy;x[i+2]+=g*dz;x[j]-=g*dx;x[j+1]-=g*dy;x[j+2]-=g*dz;
    }
  }
  const stats={nodes:N,tets:tet.length/4,volumeRatio:1,inverted:0,paws:[1,1],pawHeight:[0,0]};
  function volume(project,measure=false,minimum=false){
    const totals=[0,0],counts=[0,0],low=[Infinity,Infinity],high=[-Infinity,-Infinity];let sum=0,inv=0;
    let violations=0,minRatio=Infinity,minElement=-1;
    for(let k=0;k<tet.length;k+=4){
      const A=3*tet[k],B=3*tet[k+1],C=3*tet[k+2],D=3*tet[k+3];
      const bx=x[B]-x[A],by=x[B+1]-x[A+1],bz=x[B+2]-x[A+2];
      const cx=x[C]-x[A],cy=x[C+1]-x[A+1],cz=x[C+2]-x[A+2];
      const dx=x[D]-x[A],dy=x[D+1]-x[A+1],dz=x[D+2]-x[A+2];
      let ux=cy*dz-cz*dy,uy=cz*dx-cx*dz,uz=cx*dy-cy*dx;
      const six=bx*ux+by*uy+bz*uz;
      const bind=restVolumes?restVolumes[k>>2]:base6;
      if(minimum&&six>=bind*.16)continue;
      if(measure){
        sum+=six;if(six<=0)inv++;
        if(six/bind<minRatio){minRatio=six/bind;minElement=k>>2;}
        const paw=footRegion?footRegion[k>>2]:0;
        if(part==='coat'&&(footRegion?paw===1||paw===2:nodes[A+1]<.078&&nodes[A+2]>-.44)){
          const side=footRegion?paw-1:+(nodes[A]<0);totals[side]+=six;counts[side]+=bind;
          const level=x[A]*up.x+x[A+1]*up.y+x[A+2]*up.z+floor.d;
          low[side]=Math.min(low[side],level);high[side]=Math.max(high[side],level);
        }
      }
      if(!project)continue;
      violations++;
      let vx=dy*bz-dz*by,vy=dz*bx-dx*bz,vz=dx*by-dy*bx;
      let wx=by*cz-bz*cy,wy=bz*cx-bx*cz,wz=bx*cy-by*cx;
      let ax=-ux-vx-wx,ay=-uy-vy-wy,az=-uz-vz-wz;
      if(adaptive&&minimum&&part==='coat'){
        const gx=up.x,gy=up.y,gz=up.z;
        const floorLimited=(i,n)=>n<0&&gx*x[i]+gy*x[i+1]+gz*x[i+2]+floor.d<step*.004?n:0;
        const da=floorLimited(A,ax*gx+ay*gy+az*gz),db=floorLimited(B,ux*gx+uy*gy+uz*gz);
        const dc=floorLimited(C,vx*gx+vy*gy+vz*gz),dd=floorLimited(D,wx*gx+wy*gy+wz*gz);
        ax-=gx*da;ay-=gy*da;az-=gz*da;ux-=gx*db;uy-=gy*db;uz-=gz*db;
        vx-=gx*dc;vy-=gy*dc;vz-=gz*dc;wx-=gx*dd;wy-=gy*dd;wz-=gz*dd;
      }
      const norm=ax*ax+ay*ay+az*az+ux*ux+uy*uy+uz*uz+vx*vx+vy*vy+vz*vz+wx*wx+wy*wy+wz*wz;
      const rest=minimum?.25*bind:bind;
      const mult=Math.max(-.5/step,Math.min(.5/step,(rest-six)/Math.max(norm,1e-12)))*.85;
      x[A]+=ax*mult;x[A+1]+=ay*mult;x[A+2]+=az*mult;
      x[B]+=ux*mult;x[B+1]+=uy*mult;x[B+2]+=uz*mult;
      x[C]+=vx*mult;x[C+1]+=vy*mult;x[C+2]+=vz*mult;
      x[D]+=wx*mult;x[D+1]+=wy*mult;x[D+2]+=wz*mult;
    }
    if(measure){
      stats.volumeRatio=sum/(restVolumes?totalRest:stats.tets*base6);stats.inverted=inv;
      if(adaptive){stats.minVolumeRatio=minRatio;stats.weakestElement=minElement;}
      if(part==='coat')for(let j=0;j<2;j++){stats.paws[j]=totals[j]/Math.max(1e-15,counts[j]);stats.pawHeight[j]=high[j]-low[j];}
    }
    return violations;
  }
  function solve(mesh,clock,measure){
    const e=mesh.matrixWorld.elements;
    up.set(e[1],e[5],e[9]);floor.d=e[13]/up.length();up.normalize();
    const dt=clock.time-last,reset=clock.seek||last===null||clock.mode!==tag||lastMesh!==mesh||dt<0||dt>.12;
    if(!reset&&dt===0&&goal.every((value,i)=>value===previousGoal[i])){
      if(measure){volume(false,true);if(palms)stats.pawDrift=palms.measure(x,rotations);}
      return false;
    }
    // Integrate relative to the driven skeleton, then project local distance,
    // signed-volume and floor constraints together. Seeking is deterministic.
    if(reset){x.set(goal);velocity.fill(0);}
    else if(dt>0){
      const lag=part==='head'?.025:.10,damping=Math.exp(-15*dt);
      for(let i=0;i<x.length;i++){
        const carry=goal[i]-previousGoal[i],old=x[i],relative=old-previousGoal[i];
        const next=goal[i]+damping*relative-lag*carry+velocity[i]*dt*damping;
        x[i]=next;velocity[i]=Math.max(-.16,Math.min(.16,(next-old-carry)/dt))*.45;
      }
    }
    const passes=adaptive?(reset?8:3):(reset?13:5);
    for(let pass=0;pass<passes;pass++){
      for(let i=0;i<x.length;i++)x[i]+=(goal[i]-x[i])*(part==='head'?.24:.035+(anchor?anchor[Math.floor(i/3)]*.32:0));
      anatomy?.coupleShoulders(x,nodes,incident,restVolumes);
      edges();volume(true);if(part==='coat')floorStep();
      palms?.project(x,rotations,up,floor.d);
    }
    // Repair the small set of badly compressed elements last. Rigid pose
    // anchoring here would undo this correction in the very same iteration.
    for(let k=0;k<4;k++){
      edges();volume(true);
      if(part==='coat'){supportBulk();palms?.project(x,rotations,up,floor.d);floorStep();}
    }
    if(palms)for(let k=0;k<3;k++){
      supportBulk(true);palms.project(x,rotations,up,floor.d);floorStep();
    }
    let unresolved=0;
    for(let k=0;k<(adaptive?24:48);k++){
      unresolved=volume(true,false,true);
      if(!unresolved)break;
      if(part==='coat')floorStep();
    }
    if(adaptive&&unresolved)untangle();
    if(measure){volume(false,true);if(palms)stats.pawDrift=palms.measure(x,rotations);}
    previousGoal.set(goal);tag=clock.mode;last=clock.time;lastMesh=mesh;
    return true;
  }
  function signed(t){
    const k=t*4,A=tet[k]*3,B=tet[k+1]*3,C=tet[k+2]*3,D=tet[k+3]*3;
    a.fromArray(x,B).sub(v.fromArray(x,A));b.fromArray(x,C).sub(v);c.fromArray(x,D).sub(v);
    return a.dot(b.cross(c));
  }
  function untangle(){
    // A hard fold can leave a small knot of low-volume tets: simultaneous
    // volume projections can undo each other. Move one vertex at a time and
    // clip its step to the positive-volume interval of every adjacent tet.
    // The signed determinant is affine in one moving vertex.
    const bad=[];
    for(let t=0;t<restVolumes.length;t++)if(signed(t)<.045*restVolumes[t])bad.push(t);
    if(!bad.length)return;
    const normal=vec(),best=vec(),displacement=vec();
    for(let pass=0;pass<12;pass++){
      let progress=0;
      for(const t of bad){
        const target=.055*restVolumes[t],start=signed(t);
        if(start>=.045*restVolumes[t])continue;
        let bestGain=0,bestOffset=-1;
        for(let j=t*4;j<t*4+4;j++){
          const node=tet[j],offset=node*3,old=[x[offset],x[offset+1],x[offset+2]];
          for(let d=0;d<3;d++){
            x[offset+d]=old[d]+step*.05;
            normal.setComponent(d,(signed(t)-start)/(x[offset+d]-old[d]));
            x[offset+d]=old[d];
          }
          if(normal.lengthSq()<1.e-18)continue;
          displacement.copy(normal).multiplyScalar((target-start)/normal.lengthSq()).clampLength(0,.23*step);
          if(part==='coat'){
            const h=up.x*old[0]+up.y*old[1]+up.z*old[2]+floor.d;
            const end=h+displacement.dot(up);
            if(end<0)displacement.addScaledVector(up,-end);
          }
          let fraction=1;
          for(const other of incident[node]){
            if(other===t)continue;
            const before=signed(other);
            for(let d=0;d<3;d++)x[offset+d]=old[d]+displacement.getComponent(d);
            const after=signed(other);x.set(old,offset);
            if(after>=before)continue;
            const limit=Math.min(.018*restVolumes[other],Math.max(0,.88*before));
            fraction=Math.min(fraction,Math.max(0,(before-limit)/(before-after)));
          }
          const gain=fraction*normal.dot(displacement);
          if(gain>bestGain){bestGain=gain;bestOffset=offset;best.copy(displacement).multiplyScalar(fraction);}
        }
        if(bestOffset>=0&&bestGain>1.e-13){
          x[bestOffset]+=best.x;x[bestOffset+1]+=best.y;x[bestOffset+2]+=best.z;progress++;
        }
      }
      if(!progress)break;
    }
    let knots=bad.filter(t=>signed(t)<.025*restVolumes[t]);
    for(let ringDepth=1;knots.length&&ringDepth<=3;ringDepth++){
      relaxCoupled(knots,ringDepth);
      // The most compressed cell can migrate to the edge of a fixed patch.
      // Re-centre on the measured residual and free one extra material ring.
      knots=[];
      for(let t=0;t<restVolumes.length;t++)if(signed(t)<.018*restVolumes[t])knots.push(t);
    }
  }
  function relaxCoupled(knots,depth){
    // A thin floor contact can trap a simplex behind several neighbours.
    // Minimise their joint volume deficit. Only the one-ring nodes can
    // move, and every tet incident on those nodes participates in the cost.
    const centres=new Set();
    for(const t of knots)for(let k=4*t;k<4*t+4;k++)centres.add(tet[k]);
    const ring=new Set(centres);
    for(let i=0;i<depth;i++)for(const n of Array.from(ring))for(const t of incident[n])
      for(let k=4*t;k<4*t+4;k++)ring.add(tet[k]);
    const free=Array.from(ring),affected=new Set();
    for(const n of free)for(const t of incident[n])affected.add(t);
    const cluster=Array.from(affected),trial=new Float64Array(3*free.length);
    const force=trial.slice(),prior=trial.slice(),stepTaken=trial.slice(),direction=trial.slice(),history=[];
    const corners=[vec(),vec(),vec(),vec()],grads=[vec(),vec(),vec(),vec()];
    const b=vec(),c=vec(),d=vec();
    const dot=(u,v)=>{let s=0;for(let i=0;i<u.length;i++)s+=u[i]*v[i];return s;};
    const axpy=(u,v,k)=>{for(let i=0;i<u.length;i++)u[i]+=k*v[i];};
    function energy(accumulate){
      let cost=0,min=Infinity;
      if(accumulate)for(const n of free){
        const j=3*n;gradient[j]=gradient[j+1]=gradient[j+2]=0;
      }
      for(const t of cluster){
        for(let j=0;j<4;j++)corners[j].fromArray(x,3*tet[4*t+j]);
        b.subVectors(corners[1],corners[0]);c.subVectors(corners[2],corners[0]);d.subVectors(corners[3],corners[0]);
        const inverse=1/restVolumes[t],ratio=b.dot(grads[1].crossVectors(c,d))*inverse;
        min=Math.min(min,ratio);
        if(ratio>=.135)continue;
        const deficit=.135-ratio;cost+=deficit*deficit;
        if(!accumulate)continue;
        grads[2].crossVectors(d,b);grads[3].crossVectors(b,c);
        grads[0].copy(grads[1]).add(grads[2]).add(grads[3]).negate();
        for(let j=0;j<4;j++){
          const node=tet[4*t+j],o=3*node,g=grads[j].multiplyScalar(inverse);
          gradient[o]+=deficit*g.x;gradient[o+1]+=deficit*g.y;gradient[o+2]+=deficit*g.z;
        }
      }
      return [cost,min];
    }
    // Limited-memory BFGS shares the search direction across incident tets.
    // This matters when the opening direction for one simplex simultaneously
    // closes another one. Backtracking rejects steps that raise their cost.
    let previous=false;
    for(let pass=0;pass<96;pass++){
      const [cost,min]=energy(true);
      if(min>.025)break;
      for(let j=0;j<free.length;j++){
        const n=free[j],o=3*n;b.fromArray(gradient,o).multiplyScalar(-2);
        if(part==='coat'&&c.fromArray(x,o).dot(up)+floor.d<1.e-7)b.addScaledVector(up,-Math.max(0,b.dot(up)));
        b.toArray(force,3*j);trial.set(x.subarray(o,o+3),3*j);
      }
      if(previous){
        const y=force.slice();axpy(y,prior,-1);
        const sy=dot(stepTaken,y);
        if(sy>1.e-13){
          if(history.length===10)history.shift();
          history.push({s:stepTaken.slice(),y,rho:1/sy,gamma:sy/Math.max(1.e-20,dot(y,y)),alpha:0});
        }
      }
      direction.set(force);
      for(let k=history.length-1;k>=0;k--){
        const h=history[k];h.alpha=h.rho*dot(h.s,direction);axpy(direction,h.y,-h.alpha);
      }
      const gamma=history.length?history[history.length-1].gamma:1;
      for(let k=0;k<direction.length;k++)direction[k]*=gamma;
      for(const h of history)axpy(direction,h.s,h.alpha-h.rho*dot(h.y,direction));
      if(dot(force,direction)<=0){direction.set(force);history.length=0;}
      let maximum=0;
      for(let j=0;j<free.length;j++)maximum=Math.max(maximum,b.fromArray(direction,j*3).length());
      const start=Math.min(1,.3*step/Math.max(1.e-15,maximum));
      let accepted=false;
      for(let k=0,scale=start;k<14;k++,scale*=.5){
        for(let j=0;j<free.length;j++){
          const o=3*free[j];
          b.fromArray(trial,3*j).addScaledVector(c.fromArray(direction,3*j),-scale);
          if(part==='coat')b.addScaledVector(up,Math.max(0,-b.dot(up)-floor.d));
          b.toArray(x,o);
        }
        if(energy(false)[0]<cost*(1-1.e-9)){accepted=true;break;}
      }
      if(!accepted){
        for(let j=0;j<free.length;j++)x.set(trial.subarray(3*j,3*j+3),3*free[j]);
        if(history.length){history.length=0;previous=false;continue;}
        break;
      }
      for(let j=0;j<free.length;j++){
        b.fromArray(x,3*free[j]).sub(c.fromArray(trial,3*j)).toArray(stepTaken,3*j);
      }
      prior.set(force);previous=true;
    }
  }
  function uploadAdaptive(){
    // The interpolation stencil is built offline in material space. One
    // sparse affine blend replaces three full-grid smoothing passes per draw.
    const weights=template.atlasWeights,plane=texels*4;
    for(let n=0;n<N;n++){
      const r=n*9,j=n*3,base=12*n;
      for(let k=0;k<3;k++){
        const i=base+k*4,X=rotations[r+k],Y=rotations[r+k+3],Z=rotations[r+k+6];
        nodeAffine[i]=X;nodeAffine[i+1]=Y;nodeAffine[i+2]=Z;
        nodeAffine[i+3]=x[j+k]-X*nodes[j]-Y*nodes[j+1]-Z*nodes[j+2];
      }
    }
    for(let i=0;i<texels;i++){
      const t=i*4,a=grid[t]*12,b=grid[t+1]*12,c=grid[t+2]*12,d=grid[t+3]*12;
      const wa=weights[t]/65535,wb=weights[t+1]/65535,wc=weights[t+2]/65535,wd=weights[t+3]/65535;
      for(let row=0;row<3;row++)for(let col=0;col<4;col++){
        const k=4*row+col;
        atlas[row*plane+t+col]=wa*nodeAffine[a+k]+wb*nodeAffine[b+k]+wc*nodeAffine[c+k]+wd*nodeAffine[d+k];
      }
    }
    tex.needsUpdate=true;
  }
  function filterField(input,output,axis){
    const length=dims[axis],stride=axis===0?1:axis===1?dims[0]:dims[0]*dims[1];
    const plane=grid.length*4;
    for(let i=0;i<grid.length;i++){
      const u=Math.floor(i/stride)%length;
      const before=4*(u>0?i-stride:i),after=4*(u<length-1?i+stride:i);
      for(let k=0;k<3;k++)for(let j=0;j<4;j++){
        const o=k*plane+j;
        output[o+4*i]=.24*(input[o+before]+input[o+after])+.52*input[o+4*i];
      }
    }
  }
  function upload(){
    const plane=grid.length*4;
    for(let i=0;i<grid.length;i++){
      const n=grid[i],s=n*3,r=n*9;
      for(let k=0;k<3;k++){
        const o=k*plane+4*i,X=rotations[r+k],Y=rotations[r+3+k],Z=rotations[r+6+k];
        atlas[o]=X;atlas[o+1]=Y;atlas[o+2]=Z;
        atlas[o+3]=x[s+k]-X*nodes[s]-Y*nodes[s+1]-Z*nodes[s+2];
      }
    }
    // Average local affine maps, not world positions. A rigidly moving patch
    // stays rigid while the high-resolution coat bridges coarse cell edges.
    filterField(atlas,filterBuffer,0);filterField(filterBuffer,atlas,1);filterField(atlas,filterBuffer,2);
    tex.image.data=filterBuffer;tex.needsUpdate=true;
  }
  return {x,stats,template,tex,update(mesh,geometry,point,clock,measure){
    drive(mesh,geometry,point);const changed=solve(mesh,clock,measure);
    if(adaptive){if(changed)uploadAdaptive();}else upload();
  }};
}
