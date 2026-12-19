import {Vector3} from 'three';

// Three overlapping material sections share a bending constraint. The
// signed coefficients sum to zero, so translating the cat adds no strain.
// Lumped rest volumes keep a tightly sampled region from winning by count.
export function bindShoulderCoupling(domain,nodes,incident,restVolumes){
  const {origin,lateral,forward,up,upper,radius}=domain;
  const rel=new Vector3(),offset=new Vector3(),error=new Vector3();
  const mass=incident.map(cells=>cells.reduce((m,t)=>m+restVolumes[t],0));
  const groups=[];
  for(let side=0;side<2;side++)for(const [rCentre,zCentre] of [[1.02,.57],[1.45,-.04]]){
    const layers=[[],[],[]],totals=[0,0,0],heights=[-.73,0,.70];
    const sign=side?-1:1;
    for(let n=0;n<mass.length;n++){
      rel.fromArray(nodes,n*3).sub(origin);
      const r=sign*rel.dot(lateral)/radius,h=rel.dot(up)/upper,z=rel.dot(forward)/upper;
      if(r<.42||r>2.28)continue;
      for(let j=0;j<3;j++){
        const dist=((r-rCentre)/.58)**2+((h-heights[j])/.37)**2+((z-zCentre)/.72)**2;
        if(dist>3.5)continue;
        const w=mass[n]*Math.exp(-dist)*(1-dist/3.5)**2;
        layers[j].push([n,w]);totals[j]+=w;
      }
    }
    if(totals.some(w=>w<=0))continue;
    const alpha=-heights[0]/(heights[2]-heights[0]),shares=[alpha-1,1,-alpha];
    const coefficients=new Map();
    layers.forEach((layer,j)=>{for(const [n,w] of layer)coefficients.set(n,(coefficients.get(n)??0)+shares[j]*w/totals[j]);});
    const restOffset=new Vector3(),members=[];let divisor=0;
    for(const [n,c] of coefficients){
      const inverseMass=1/mass[n];
      restOffset.addScaledVector(rel.fromArray(nodes,3*n),c);
      members.push({at:3*n,c,share:c*inverseMass});divisor+=c*c*inverseMass;
    }
    if(divisor>0){for(const m of members)m.share/=divisor;groups.push({side,restOffset,members});}
  }
  return (x,frames,travel,gather,normals)=>{
    for(const {side,restOffset,members} of groups){
      const gain=.25*travel.getComponent(side);
      if(gain<.0001)continue;
      const e=frames[side].elements,{x:a,y:b,z:c}=restOffset;
      offset.set(e[0]*a+e[4]*b+e[8]*c,e[1]*a+e[5]*b+e[9]*c,e[2]*a+e[6]*b+e[10]*c);
      error.copy(offset).negate();
      for(const m of members){error.x+=m.c*x[m.at];error.y+=m.c*x[m.at+1];error.z+=m.c*x[m.at+2];}
      error.clampLength(0,.11*upper).multiplyScalar(gain);
      // A folded shoulder can slide along the span. Resist excess outward
      // bow of its middle section and distribute the reaction on both ends.
      const bulge=Math.max(0,error.dot(normals[side])-gain*.018*upper);
      error.addScaledVector(normals[side],.75*gather.getComponent(side)*bulge);
      for(const {at,share} of members){x[at]-=share*error.x;x[at+1]-=share*error.y;x[at+2]-=share*error.z;}
    }
  };
}
