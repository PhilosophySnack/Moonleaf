import {Vector3} from 'three';

// Pick opposite material points in two directions of four tail sections.
// Comparing section area distinguishes a round bend from a flattened ribbon.
export function selectSections(geometry,names,fractions=[.12,.4,.7,.9],sampling={}){
  const {skinIndex,skinWeight,position}=geometry.attributes;
  const bands=new Map(),rear=[],trunk=[];
  const p=new Vector3();
  for(let i=0;i<position.count;i++){
    let strongest=-1,label='';
    for(let k=0;k<4;k++){
      const w=skinWeight.getComponent(i,k);
      if(w>strongest){strongest=w;label=names[skinIndex.getComponent(i,k)]??'';}
    }
    const tail=/^(?:Caudal|tail_?)(\d+)$/i.exec(label);
    if(tail){
      const key=Number(tail[1]);let band=bands.get(key);
      if(!band){band={center:new Vector3(),ids:[]};bands.set(key,band);}
      band.center.add(p.fromBufferAttribute(position,i));band.ids.push(i);
    }else if(/HindPaw|Metatarsus/i.test(label))rear.push(i);
    else if(/Pelvis|Chest|Lumbar|RibCage/i.test(label))trunk.push(i);
  }
  const sorted=[...bands.keys()].sort((a,b)=>a-b).map(k=>bands.get(k));
  for(const b of sorted)b.center.divideScalar(b.ids.length);
  const sections=[];
  let previous=-1;
  for(const f of fractions){
    if(sorted.length<3)break;
    const i=Math.min(sorted.length-2,Math.max(1,Math.round(f*(sorted.length-1))));
    if(i===previous)continue;
    previous=i;
    const {center,ids}=sorted[i],axis=sorted[i+1].center.clone().sub(sorted[i-1].center).normalize();
    const u=new Vector3(Math.abs(axis.x)<.8?1:0,Math.abs(axis.x)<.8?0:1,0);
    u.addScaledVector(axis,-axis.dot(u)).normalize();
    if(sampling.angle)u.applyAxisAngle(axis,sampling.angle);
    const v=axis.clone().cross(u),length=sorted[i+1].center.distanceTo(sorted[i-1].center);
    const middle=length*(sampling.offset??0),width=length*(sampling.halfWidth??.12);
    const slice=ids.filter(id=>!sampling.exclude?.has(id)&&Math.abs(p.fromBufferAttribute(position,id).sub(center).dot(axis)-middle)<width);
    if(slice.length<6)continue;
    const indices=[];
    for(const d of [u,v]){
      const rank=slice.map(id=>[p.fromBufferAttribute(position,id).sub(center).dot(d),id]).sort((a,b)=>a[0]-b[0]);
      indices.push(rank[0][1],rank[rank.length-1][1]);
    }
    const pts=indices.map(id=>new Vector3().fromBufferAttribute(position,id)),area=sectionArea(pts);
    if(area>1.e-8)sections.push({indices,area,center:center.clone(),axis,station:i/(sorted.length-1)});
  }
  const subset=ids=>Array.from({length:Math.min(96,ids.length)},(_,j)=>ids[Math.floor((j+.5)*ids.length/Math.min(96,ids.length))]);
  return {sections,floorIds:[...subset(rear),...subset(trunk)]};
}
const a=new Vector3(),b=new Vector3();
export function sectionArea(p){return a.subVectors(p[1],p[0]).cross(b.subVectors(p[3],p[2])).length();}
