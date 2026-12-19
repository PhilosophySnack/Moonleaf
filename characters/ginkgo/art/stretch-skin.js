import * as THREE from 'three';

// Interpolate nearby standing-pose weights across the shoulder and groin.
// In deep extension a hard change of dominant joint forms a tooth along
// the belly. Using a continuous field retains the original mesh and bind.
export function stretchCoat(coat){
  const source=coat.geometry,{position,skinIndex,skinWeight}=source.attributes;
  const bones=coat.skeleton.bones.length,spacing=.030,cells=new Map();
  const key=(x,y,z)=>x+128*y+16384*z;
  const index=(i,d)=>position.getComponent(i,d)/spacing;
  for(let i=0;i<position.count;i++){
    const id=key(Math.round(index(i,0)),Math.round(index(i,1)),Math.round(index(i,2)));
    let cell=cells.get(id);
    if(!cell){cell={w:new Float32Array(bones),n:0};cells.set(id,cell);}
    cell.n++;
    for(let k=0;k<4;k++)cell.w[skinIndex.getComponent(i,k)]+=skinWeight.getComponent(i,k);
  }
  for(const cell of cells.values())for(let j=0;j<bones;j++)cell.w[j]/=cell.n;
  const smooth=new Map();
  function sample(id){
    if(smooth.has(id))return smooth.get(id);
    const result=new Float32Array(bones);let sum=0;
    for(let dz=-2;dz<=2;dz++)for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
      const cell=cells.get(id+key(dx,dy,dz));
      if(!cell)continue;
      const w=Math.exp(-.56*(dx*dx+dy*dy+dz*dz));sum+=w;
      for(let j=0;j<bones;j++)result[j]+=w*cell.w[j];
    }
    if(sum)for(let j=0;j<bones;j++)result[j]/=sum;
    smooth.set(id,result);return result;
  }
  const ids=skinIndex.clone(),weights=skinWeight.clone(),row=new Float32Array(bones);
  const ranks=[0,0,0,0,0],ease=THREE.MathUtils.smootherstep;
  for(let i=0;i<position.count;i++){
    const y=position.getY(i),mix=ease(y,.028,.089)*(1-ease(y,.47,.53));
    if(!mix)continue;
    const x=index(i,0),h=index(i,1),z=index(i,2),a=Math.floor(x),b=Math.floor(h),c=Math.floor(z);
    row.fill(0);
    for(let k=0;k<4;k++)row[skinIndex.getComponent(i,k)]+=skinWeight.getComponent(i,k)*(1-mix);
    for(let v=0;v<8;v++){
      const dx=v&1,dy=(v>>1)&1,dz=v>>2;
      const w=mix*(dx?x-a:1-x+a)*(dy?h-b:1-h+b)*(dz?z-c:1-z+c);
      const field=sample(key(a+dx,b+dy,c+dz));
      for(let j=0;j<bones;j++)row[j]+=w*field[j];
    }
    ranks.fill(-1);
    for(let j=0;j<bones;j++)if(row[j]>0){
      let k=0;while(k<5&&ranks[k]>=0&&row[ranks[k]]>=row[j])k++;
      if(k<5){for(let n=4;n>k;n--)ranks[n]=ranks[n-1];ranks[k]=j;}
    }
    // Fade the fourth influence through its tie with the fifth so adjacent
    // vertices do not suddenly trade a finite weight between distant bones.
    const cutoff=ranks[4]<0?0:row[ranks[4]];
    let sum=0;
    for(let k=0;k<4;k++){
      const j=ranks[k],w=j<0?0:Math.max(0,row[j]-cutoff);
      ids.setComponent(i,k,Math.max(0,j));weights.setComponent(i,k,w);sum+=w;
    }
    if(sum>1e-8)for(let k=0;k<4;k++)weights.setComponent(i,k,weights.getComponent(i,k)/sum);
    else {for(let k=0;k<4;k++){ids.setComponent(i,k,skinIndex.getComponent(i,k));weights.setComponent(i,k,skinWeight.getComponent(i,k));}}
  }
  const posed=new THREE.BufferGeometry();
  posed.setIndex(source.index);
  for(const [name,attribute] of Object.entries(source.attributes))posed.setAttribute(name,attribute);
  posed.setAttribute('skinIndex',ids);posed.setAttribute('skinWeight',weights);
  posed.morphAttributes={...source.morphAttributes};posed.morphTargetsRelative=source.morphTargetsRelative;
  // The short-haired mesh includes loose skin between each pair of legs.
  // As the limbs take the load, draw that skin toward the rib cage/pelvis.
  // Differentiate the displacement to rotate the surface normals with it.
  const sternum=(x,y,z)=>.068*Math.exp(-(x*x)/.0040)*ease(-z,.085,.157)*(1-ease(-z,.38,.46))*ease(y,.105,.18)*(1-ease(y,.26,.40));
  const groin=(x,y,z)=>.120*Math.exp(-(x*x)/.0069)*ease(-z,.54,.67)*(1-ease(-z,.90,1.02))*ease(y,.115,.185)*(1-ease(y,.25,.41));
  const normals=source.attributes.normal,n=new THREE.Vector3(),h=.0005;
  for(const field of [sternum,groin]){
    const delta=new Float32Array(3*position.count),dn=delta.slice();
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      const lift=field(x,y,z);
      if(lift<.00001)continue;
      delta[3*i+1]=lift;
      const dx=(field(x+h,y,z)-field(x-h,y,z))/(2*h);
      const dy=(field(x,y+h,z)-field(x,y-h,z))/(2*h);
      const dz=(field(x,y,z+h)-field(x,y,z-h))/(2*h);
      const ny=normals.getY(i)/Math.max(.15,1+dy);
      n.set(normals.getX(i)-dx*ny,ny,normals.getZ(i)-dz*ny).normalize();
      dn.set([n.x-normals.getX(i),n.y-normals.getY(i),n.z-normals.getZ(i)],3*i);
    }
    posed.morphAttributes.position=[...posed.morphAttributes.position,new THREE.BufferAttribute(delta,3)];
    posed.morphAttributes.normal=[...posed.morphAttributes.normal,new THREE.BufferAttribute(dn,3)];
  }
  for(const g of source.groups)posed.addGroup(g.start,g.count,g.materialIndex);
  return posed;
}
