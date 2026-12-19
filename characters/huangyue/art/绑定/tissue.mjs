// Closed material cells use the same anatomical coordinates as the visible skin.
// A co-rotating volumetric correction adds only the residual of compressed cells.
function decode(s, Type) {
  const bytes=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  return new Type(bytes.buffer);
}
function volume(p,a,b,c,d) {
  const i=a*3,j=b*3,k=c*3,l=d*3;
  const ax=p[j]-p[i], ay=p[j+1]-p[i+1], az=p[j+2]-p[i+2];
  const bx=p[k]-p[i], by=p[k+1]-p[i+1], bz=p[k+2]-p[i+2];
  const cx=p[l]-p[i], cy=p[l+1]-p[i+1], cz=p[l+2]-p[i+2];
  return ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx);
}
export function createTissue(rig) {
  const anatomy=rig.tissue, skin=rig.parts[anatomy.object];
  const ids=decode(skin.indices,Uint8Array), weights=decode(skin.weights,Uint8Array);
  const regions=anatomy.regions.map(r=>({...r,
    vertices:decode(r.indices,Uint16Array),
    basis:r.offsets.map(s=>decode(s,Float32Array)),
    reference:new Float64Array(24), deformed:new Float64Array(24)
  }));
  const triangles=decode(anatomy.faces,Uint16Array);
  const normalIds=decode(anatomy.normalVertices,Uint16Array);
  const sums=new Float32Array(ids.length/4*3);
  const gains=Object.fromEntries(regions.map(r=>[r.name,0]));
  const report={minJ:1,maxGain:0,gains};
  return function solve(bodyPositions,palette,pose,bodyNormals) {
    const P=palette,h=1-pose;
    const globalDet=P[0]*(P[5]*P[10]-P[6]*P[9])-P[4]*(P[1]*P[10]-P[2]*P[9])+P[8]*(P[1]*P[6]-P[2]*P[5]);
    report.minJ=Infinity;report.maxGain=0;
    for (const reg of regions) {
      const a=reg.reference,b=reg.deformed;
      for(let k=0;k<8;k++){
        const n=reg.nodes[k],j=k*3;
        const x=h*n.stand[0]+pose*n.sit[0],y=h*n.stand[1]+pose*n.sit[1],z=h*n.stand[2]+pose*n.sit[2];
        a[j]=x;a[j+1]=y;a[j+2]=z;
        let X=0,Y=0,Z=0;
        for(let nBone=0;nBone<4;nBone++){
          const m=n.ids[nBone]*16,w=n.w[nBone];
          X+=w*(P[m]*x+P[m+4]*y+P[m+8]*z+P[m+12]);
          Y+=w*(P[m+1]*x+P[m+5]*y+P[m+9]*z+P[m+13]);
          Z+=w*(P[m+2]*x+P[m+6]*y+P[m+10]*z+P[m+14]);
        }
        b[j]=X;b[j+1]=Y;b[j+2]=Z;
      }
      let restV=0,moveV=0;
      for (const t of anatomy.tets){
        const neutral=volume(a,...t), def=volume(b,...t)*Math.sign(neutral);
        restV+=Math.abs(neutral);moveV+=def;
        report.minJ=Math.min(report.minJ,def/(Math.abs(neutral)*globalDet));
      }
      const J=moveV/(restV*globalDet);
      const gain=Math.min(.16,Math.max(0,Math.sqrt(.985/Math.max(.4,J))-1));
      gains[reg.name]=gain;report.maxGain=Math.max(report.maxGain,gain);
      if(gain<=1e-7)continue;
      const [d0,d1]=reg.basis;
      for(let i=0;i<reg.vertices.length;i++){
        const v=reg.vertices[i],j=i*3;
        const x=gain*(h*d0[j]+pose*d1[j]),z=gain*(h*d0[j+2]+pose*d1[j+2]);
        let X=0,Y=0,Z=0;
        for(let k=v*4;k<v*4+4;k++){
          if(!weights[k])continue;
          const n=ids[k]*16,w=weights[k]/255;
          X+=w*(P[n]*x+P[n+8]*z);Y+=w*(P[n+1]*x+P[n+9]*z);Z+=w*(P[n+2]*x+P[n+10]*z);
        }
        bodyPositions[3*v]+=X;bodyPositions[3*v+1]+=Y;bodyPositions[3*v+2]+=Z;
      }
    }
    if(bodyNormals && report.maxGain>1e-5){
      // Rebuild the affected triangle fans; no global normal reprojection.
      sums.fill(0);
      for(let i=0;i<triangles.length;i+=3){
        const a=triangles[i]*3,b=triangles[i+1]*3,c=triangles[i+2]*3;
        const px=bodyPositions[b]-bodyPositions[a],py=bodyPositions[b+1]-bodyPositions[a+1],pz=bodyPositions[b+2]-bodyPositions[a+2];
        const qx=bodyPositions[c]-bodyPositions[a],qy=bodyPositions[c+1]-bodyPositions[a+1],qz=bodyPositions[c+2]-bodyPositions[a+2];
        const x=py*qz-pz*qy,y=pz*qx-px*qz,z=px*qy-py*qx;
        sums[a]+=x;sums[a+1]+=y;sums[a+2]+=z;
        sums[b]+=x;sums[b+1]+=y;sums[b+2]+=z;
        sums[c]+=x;sums[c+1]+=y;sums[c+2]+=z;
      }
      const blend=Math.min(1,report.maxGain/.026);
      for(const id of normalIds){
        const o=id*3,x=sums[o],y=sums[o+1],z=sums[o+2],len=Math.hypot(x,y,z);
        if(len<1e-10)continue;
        bodyNormals[o]+=blend*(x/len-bodyNormals[o]);bodyNormals[o+1]+=blend*(y/len-bodyNormals[o+1]);
        bodyNormals[o+2]+=blend*(z/len-bodyNormals[o+2]);
      }
    }
    return report;
  };
}
