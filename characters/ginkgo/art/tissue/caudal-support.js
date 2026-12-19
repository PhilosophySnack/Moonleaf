import {BufferAttribute,MathUtils,Vector3,Vector4} from 'three';
import {selectSections,sectionArea} from './section-metrics.js';
import {sampleAtlas} from './surface-metrics.js';

const fractions=[.04,.15,.27,.39,.51,.63,.75,.87,.97];
const count=fractions.length,point=()=>new Vector3();
const mix=MathUtils.lerp;
const shaderCode=`
uniform vec4 tissueTailCenterGain[${count}];
uniform vec3 tissueTailAxis[${count}],tissueTailOffset[${count}];
uniform float tissueTailEnd;
vec3 constrainTail(vec3 p,float station,float weight){
  if(weight<.001||station<0.||tissueTailEnd<1.)return p;
  float u=clamp(station,0.,tissueTailEnd);
  int a=int(min(floor(u),tissueTailEnd-1.)),b=a+1;
  float t=u-float(a);
  vec4 band=mix(tissueTailCenterGain[a],tissueTailCenterGain[b],t);
  vec3 axis=normalize(mix(tissueTailAxis[a],tissueTailAxis[b],t));
  vec3 radial=p-band.xyz;radial-=dot(radial,axis)*axis;
  return p+weight*(band.w*radial+mix(tissueTailOffset[a],tissueTailOffset[b],t));
}
`;
const clean=name=>name.replace(/[^a-z0-9]/gi,'').toLowerCase();

// Follow the same material points across bone poses and across seated rebinds.
// Only 4 stationary surface samples per section are evaluated at draw time.
export function createCaudalSupport(coat,roles={},canonical=coat.geometry){
  const {position,skinIndex,skinWeight}=canonical.attributes;
  const bones=coat.skeleton.bones,names=bones.map(b=>b.name);
  if(roles?.TailRoot){
    const first=bones.find(b=>clean(b.name)===clean(roles.TailRoot));
    for(let b=first,i=0;b;b=b.children.find(c=>c.isBone)){
      const id=bones.indexOf(b);if(id>=0)names[id]='Caudal'+i++;
    }
  }
  const rings=selectSections(canonical,names,fractions).sections;
  const centers=Array.from({length:count},()=>new Vector4()),axes=Array.from({length:count},point);
  const offsets=Array.from({length:count},point),end=rings.length-1;
  const coordinates=new Float32Array(position.count).fill(-1),attribute=new BufferAttribute(coordinates,1);
  const temp=point(),tangent=point(),delta=point(),axis=point(),center=point(),offset=point();
  const framePoints=Array.from({length:4},point),original=Array.from({length:4},point);
  const material=Array.from({length:4},point);
  const indexOfTail=names.map(n=>/^(?:Caudal|tail_?)\d+$/i.test(n));
  if(end>0)for(let i=0;i<position.count;i++){
    let tail=0;for(let k=0;k<4;k++)if(indexOfTail[skinIndex.getComponent(i,k)])tail+=skinWeight.getComponent(i,k);
    if(tail<.001)continue;
    temp.fromBufferAttribute(position,i);
    // Infer axial position from neighbouring material planes. An off-axis
    // vertex in a thick hook should stay on its own section of the curve.
    let best=Infinity;
    for(let j=0;j<end;j++){
      const a=rings[j],b=rings[j+1];
      const lo=delta.subVectors(temp,a.center).dot(a.axis),hi=delta.subVectors(temp,b.center).dot(b.axis);
      const dist=a.center.distanceTo(b.center);
      const t=MathUtils.clamp(lo/Math.max(.08*dist,lo-hi),0,1);
      const signed=mix(lo,hi,t),d=delta.subVectors(temp,center.copy(a.center).lerp(b.center,t)).lengthSq();
      const cost=d+6*signed*signed;
      if(cost<best){best=cost;coordinates[i]=j+t;}
    }
  }
  return {attribute,sections:rings,install(shader){
    Object.assign(shader.uniforms,{tissueTailCenterGain:{value:centers},tissueTailAxis:{value:axes},
      tissueTailOffset:{value:offsets},tissueTailEnd:{value:end}});
    shader.vertexShader=shaderCode+shader.vertexShader;
  },update(mesh,solid){
    if(end<1)return;
    for(const [j,ring] of rings.entries()){
      center.set(0,0,0);offset.set(0,0,0);
      for(const [k,id] of ring.indices.entries()){
        original[k].copy(mesh.getVertexPosition(id,temp));
        material[k].fromBufferAttribute(position,id);
        const tailWeight=solid.materialSurface?.attributes.getW(id)??1;
        sampleAtlas(solid,material[k],framePoints[k]).lerp(original[k],1-mix(.23,.17,tailWeight));
        center.add(framePoints[k]);offset.add(original[k]);
      }
      center.multiplyScalar(.25);offset.multiplyScalar(.25).sub(center);
      const before=sectionArea(framePoints),authored=sectionArea(original);
      const localRadius=.5*Math.sqrt(ring.area);
      // Target the authored section area and recover part of a substantial
      // skeletal flattening. Bound the radial correction near tight turns.
      const target=Math.max(authored,Math.min(.91*ring.area,1.16*authored));
      const ratio=Math.sqrt(target/Math.max(before,ring.area*.01));
      const gain=Math.min(.15,Math.max(0,ratio-1)*1.12);
      centers[j].set(center.x,center.y,center.z,gain);
      axes[j].subVectors(framePoints[1],framePoints[0]).cross(delta.subVectors(framePoints[3],framePoints[2])).normalize();
      // Restore the tracked centerline with a bounded translation, separate
      // from correcting width. Differences at the root blend by tail weight.
      offsets[j].copy(offset).clampLength(0,.27*localRadius);
    }
    for(let j=0;j<=end;j++){
      const lo=centers[Math.max(j-1,0)],hi=centers[Math.min(j+1,end)];
      tangent.set(hi.x-lo.x,hi.y-lo.y,hi.z-lo.z).normalize();
      if(axes[j].dot(tangent)<0)axes[j].negate();
      if(axes[j].lengthSq()<.1)axes[j].copy(tangent);
    }
  },project(p,id,weight){
    const u=coordinates[id]??-1;
    if(weight<.001||u<0||end<1)return p;
    const a=Math.min(end-1,Math.floor(u)),t=u-a,b=a+1;
    const ca=centers[a],cb=centers[b];
    center.set(mix(ca.x,cb.x,t),mix(ca.y,cb.y,t),mix(ca.z,cb.z,t));
    axis.copy(axes[a]).lerp(axes[b],t).normalize();
    delta.subVectors(p,center);delta.addScaledVector(axis,-delta.dot(axis));
    p.addScaledVector(delta,weight*mix(ca.w,cb.w,t));
    return p.addScaledVector(offset.copy(offsets[a]).lerp(offsets[b],t),weight);
  }};
}
