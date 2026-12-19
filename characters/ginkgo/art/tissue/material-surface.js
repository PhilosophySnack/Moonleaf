import * as T from 'three';
import {sampleAtlas} from './surface-metrics.js';

const sides=['L','R'];
const unit=v=>Math.max(0,Math.min(1,v));
const name=s=>s.replace(/[._]/g,'');
const point=new T.Vector3(),centroid=new T.Vector3();
function covariance(mesh,ids,positions,posed){
  centroid.set(0,0,0);
  for(let k=0;k<ids.length;k++){
    if(posed)mesh.getVertexPosition(ids[k],point);
    else point.fromBufferAttribute(mesh.geometry.attributes.position,ids[k]);
    point.toArray(positions,3*k);centroid.add(point);
  }
  centroid.divideScalar(Math.max(1,ids.length));
  let xx=0,xy=0,xz=0,yy=0,yz=0,zz=0;
  for(let k=0;k<positions.length;k+=3){
    const x=positions[k]-centroid.x,y=positions[k+1]-centroid.y,z=positions[k+2]-centroid.z;
    xx+=x*x;xy+=x*y;xz+=x*z;yy+=y*y;yz+=y*z;zz+=z*z;
  }
  return Math.max(0,xx*(yy*zz-yz*yz)-xy*(xy*zz-yz*xz)+xz*(xy*yz-yy*xz));
}

// The authored surface carries the character's silhouette, toe separations
// and ear fold. Where skinning collapses a pad, the solid gets more authority.
export function createMaterialSurface(coat,roles={}){
  const {skinIndex,skinWeight,position}=coat.geometry.attributes;
  const aliases=new Map();
  for(const side of sides)for(const region of ['Forearm','ForePaw']){
    const role=region+side;
    aliases.set(name(roles[role]??role),role);
  }
  // Capture the bind skeleton once. Separate pads and digits of a mapped
  // wrist inherit its material, independently of the author's naming.
  const palmJoints=new Map();
  for(const side of sides){
    const role='ForePaw'+side;
    if(!roles[role])continue;
    const root=coat.skeleton.bones.find(b=>name(b.name)===name(roles[role]));
    root?.traverse(b=>{if(b.isBone)palmJoints.set(b,role);});
  }
  const bones=coat.skeleton.bones.map(b=>palmJoints.get(b)??aliases.get(name(b.name))??name(b.name));
  const tailRoot=roles.TailRoot&&coat.skeleton.bones.find(b=>name(b.name)===name(roles.TailRoot));
  const tailBones=new Set();
  tailRoot?.traverse(b=>{if(b.isBone)tailBones.add(b);});
  const tailJoint=coat.skeleton.bones.map((b,i)=>tailRoot?tailBones.has(b):/^(?:GroundCaudal|IdleCaudal|Caudal|tail)\d+/i.test(bones[i]));
  const attr=new Float32Array(4*position.count),groups=sides.map(()=>[]);
  for(let i=0;i<position.count;i++){
    let distal=0,tail=0;
    for(let k=0;k<4;k++){
      const joint=skinIndex.getComponent(i,k),bone=bones[joint],w=skinWeight.getComponent(i,k);
      for(const [j,side] of sides.entries()){
        if(bone==='ForePaw'+side){attr[4*i+j]+=w;distal+=w;}
        if(bone==='Forearm'+side){attr[4*i+j]+=.70*w;distal+=.85*w;}
      }
      if(tailJoint[joint])tail+=w;
    }
    attr[4*i+2]=unit(distal);attr[4*i+3]=unit(tail);
    for(let j=0;j<2;j++)if(attr[4*i+j]>.80)groups[j].push(i);
  }
  const patches=groups.map(all=>{
    const count=Math.min(80,all.length),ids=Array.from({length:count},(_,i)=>all[Math.floor((i+.5)*all.length/count)]);
    const buffer=new Float64Array(3*count),rest=covariance(coat,ids,buffer,false);
    return {ids,buffer,rest};
  });
  const pads=new T.Vector2(),drift=[new T.Vector3(),new T.Vector3()];
  const sampled=new T.Vector3(),materialPoint=new T.Vector3(),authoredPoint=new T.Vector3();
  const attributes=new T.BufferAttribute(attr,4);
  return {attributes,pads,drift,bones,tailJoint,ratios:[1,1],
    updateField(solid){
      for(const [j,patch] of patches.entries()){
        const offset=drift[j];offset.set(0,0,0);
        if(pads.getComponent(j)<.01||!patch.ids.length)continue;
        // Anchor the hand's translation to its bones. The centered cage
        // displacement still supplies the full differential pad thickness.
        const count=Math.min(12,patch.ids.length);
        for(let n=0;n<count;n++){
          const k=Math.floor((n+.5)*patch.ids.length/count);
          materialPoint.fromBufferAttribute(position,patch.ids[k]);
          sampleAtlas(solid,materialPoint,sampled);
          offset.add(sampled.sub(authoredPoint.fromArray(patch.buffer,3*k)));
        }
        offset.divideScalar(count);
      }
    },
    update(mesh){
      for(const [j,p] of patches.entries()){
        const ratio=p.rest>1.e-15?Math.sqrt(covariance(mesh,p.ids,p.buffer,true)/p.rest):1;
        this.ratios[j]=ratio;
        // A markedly bent palm also needs support when folding rearranges
        // the patch in 3D and makes its overall extent appear too generous.
        let compression=0,pairs=0;
        for(let k=1;k<p.ids.length;k++){
          const i=p.ids[k-1],l=p.ids[k],d=point.fromBufferAttribute(position,i).distanceTo(centroid.fromBufferAttribute(position,l));
          if(d<.0001)continue;
          const distance=point.fromArray(p.buffer,3*(k-1)).distanceTo(centroid.fromArray(p.buffer,3*k));
          compression+=Math.max(0,1-distance/d);pairs++;
        }
        const fold=Math.max(T.MathUtils.smoothstep(1-ratio,.055,.40),T.MathUtils.smoothstep(compression/Math.max(1,pairs),.055,.20));
        pads.setComponent(j,fold);
      }
    }
  };
}

export const materialCode=`
attribute vec4 tissueMaterialRegion;
uniform vec2 tissuePalmStrain;
uniform vec3 tissuePalmDrift[2];
vec3 palmDrift(vec4 region){
  vec2 anchor=smoothstep(vec2(.03),vec2(.86),region.xy)*tissuePalmStrain;
  return tissuePalmDrift[0]*anchor.x+tissuePalmDrift[1]*anchor.y;
}
uniform mat4 materialHeadTo,materialHeadFrom;
uniform vec4 materialHull[54],materialFloor;
uniform float materialHasHead;
float coatInfluence(vec4 region){
  // The forearm retains skeletal support while the compressed palm gets
  // the stronger volume correction. Fade through the wrist attachment.
  vec2 palm=smoothstep(vec2(.67),vec2(.84),region.xy);
  float fold=clamp(dot(palm,tissuePalmStrain),0.,1.);
  return mix(mix(.23,.17,region.w),.98,fold);
}
float boundedHeadGap(vec3 h,float upper,out vec3 normal){
  float gap=-1.e6;normal=vec3(0.);
  for(int j=0;j<54;j++){
    float g=dot(h,materialHull[j].xyz)-materialHull[j].w;
    if(g>=upper)return upper;
    if(g>gap){gap=g;normal=materialHull[j].xyz;}
  }
  return gap;
}
vec3 surfaceContact(vec3 p,vec3 authored,float distal){
  if(distal>=.1&&materialHasHead>.5){
    vec3 h=(materialHeadTo*vec4(p,1.)).xyz;
    vec3 normal,unused;
    float gap=boundedHeadGap(h,.03,normal);
    if(gap<.03){
      vec3 raw=(materialHeadTo*vec4(authored,1.)).xyz;
      float clearance=clamp(boundedHeadGap(raw,.033,unused)-.003,.0005,.03);
      p+=(mat3(materialHeadFrom)*normal)*smoothstep(.08,.54,distal)*max(0.,clearance-gap);
    }
  }
  return p+materialFloor.xyz*max(0.,-dot(vec4(p,1.),materialFloor));
}
`;
