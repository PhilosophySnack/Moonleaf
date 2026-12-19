import * as THREE from 'three';

export function decode64(s, Type = Uint8Array) {
  const str = atob(s);
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i);
  return new Type(bytes.buffer);
}

// Per-bone deformation matrices map the interpolated rest surface into the
// current pose. Rest pivots are sampled at the same time as the two mesh keys.
export class Skeleton {
  constructor(rig) {
    this.rig = rig;
    this.names = Object.fromEntries(rig.bones.map((b,i) => [b.name,i]));
    this.helpers=Object.fromEntries((rig.helperBones||[]).map(h=>[h.name,h]));
    this.identity=new THREE.Quaternion();
    this.mats = rig.bones.map(()=>new THREE.Matrix4());
    this.palette = new Float32Array(rig.bones.length*16);
    this.translation = new THREE.Vector3();
    this.scaling = new THREE.Vector3();
    this.q = new THREE.Quaternion();
    this.euler = new THREE.Euler();
  }
  solve(pose,bones) {
    const {rig,mats,translation,scaling,q,euler} = this;
    rig.bones.forEach((b,i)=>{
      const helper=this.helpers[b.name];
      const ctrl=bones[helper?.source??b.name]||{}, a=b.stand, z=b.sit;
      const x=a[0]+pose*(z[0]-a[0]), y=a[1]+pose*(z[1]-a[1]), k=a[2]+pose*(z[2]-a[2]);
      const rot=ctrl.r||[0,0,0], t=ctrl.t||[0,0,0], s=ctrl.s||[1,1,1];
      q.setFromEuler(euler.set(rot[0],rot[1],rot[2],'XYZ'));
      const blend=helper?.mix??1;
      if(helper) q.slerp(this.identity,1-blend);
      const m=mats[i]; m.compose(translation.set(x+t[0]*blend,y+t[1]*blend,k+t[2]*blend),q,scaling.set(1+(s[0]-1)*blend,1+(s[1]-1)*blend,1+(s[2]-1)*blend));
      const e=m.elements;
      e[12]-=e[0]*x+e[4]*y+e[8]*k;
      e[13]-=e[1]*x+e[5]*y+e[9]*k;
      e[14]-=e[2]*x+e[6]*y+e[10]*k;
      if(b.parent>=0) m.premultiply(mats[b.parent]);
      m.toArray(this.palette,i*16);
    });
    return this;
  }
  matrix(name) {return this.mats[this.names[name]];}
  point(name,pose) {
    const i=this.names[name],b=this.rig.bones[i];
    return new THREE.Vector3().fromArray(b.stand).lerp(new THREE.Vector3().fromArray(b.sit),pose).applyMatrix4(this.mats[i]).toArray();
  }
}

export function bindSkin(geo,poses,attachment,eyeMorphs) {
  const ids=decode64(attachment.indices),weights=decode64(attachment.weights);
  const rest=poses.map(p=>p.position.array),norm=poses.map(p=>p.normal.array);
  const count=rest[0].length/3;
  if(ids.length!==count*4||weights.length!==ids.length) throw Error('网格与绑定顶点数量不一致');
  const output=new Float32Array(count*3), normals=new Float32Array(count*3);
  const pa=new THREE.BufferAttribute(output,3).setUsage(THREE.DynamicDrawUsage);
  const na=new THREE.BufferAttribute(normals,3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position',pa);geo.setAttribute('normal',na);
  geo.setAttribute('restX',new THREE.BufferAttribute(Float32Array.from({length:count},(_,i)=>rest[0][3*i]),1));
  geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.5,0),5);
  const deltas=Object.entries(eyeMorphs||{}).map(([k,v])=>[k,decode64(v,Float32Array)]);
  const pick=(id,pose)=>[0,1,2].map(axis=>rest[0][id*3+axis]*(1-pose)+rest[1][id*3+axis]*pose);
  return {ids,weights,output,pick,update(pose,P,eyeWeights,strideOffset) {
    const active=deltas.filter(([k])=>Math.abs(eyeWeights?.[k]||0)>.00001);
    const a=rest[0],b=rest[1],c=norm[0],d=norm[1],h=1-pose;
    for(let i=0,j=0;i<count;i++,j+=3) {
      let x=a[j]*h+b[j]*pose,y=a[j+1]*h+b[j+1]*pose,z=a[j+2]*h+b[j+2]*pose;
      if(strideOffset){x+=strideOffset[j];y+=strideOffset[j+1];z+=strideOffset[j+2];}
      for(const [name,delta] of active) {const f=eyeWeights[name];x+=delta[j]*f;y+=delta[j+1]*f;z+=delta[j+2]*f;}
      const nx=(c[j]*h+d[j]*pose)/32767,ny=(c[j+1]*h+d[j+1]*pose)/32767,nz=(c[j+2]*h+d[j+2]*pose)/32767;
      let X=0,Y=0,Z=0,A=0,B=0,C=0;
      for(let n=4*i,end=n+4;n<end;n++) {
        if(!weights[n]) continue;
        const k=ids[n]*16,w=weights[n]/255;
        X+=(P[k]*x+P[k+4]*y+P[k+8]*z+P[k+12])*w;
        Y+=(P[k+1]*x+P[k+5]*y+P[k+9]*z+P[k+13])*w;
        Z+=(P[k+2]*x+P[k+6]*y+P[k+10]*z+P[k+14])*w;
        A+=(P[k]*nx+P[k+4]*ny+P[k+8]*nz)*w;
        B+=(P[k+1]*nx+P[k+5]*ny+P[k+9]*nz)*w;
        C+=(P[k+2]*nx+P[k+6]*ny+P[k+10]*nz)*w;
      }
      output[j]=X;output[j+1]=Y;output[j+2]=Z;
      normals[j]=A;normals[j+1]=B;normals[j+2]=C;
    }
    pa.needsUpdate=true;na.needsUpdate=true;
  }};
}
