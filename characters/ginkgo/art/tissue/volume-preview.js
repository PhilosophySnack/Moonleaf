import * as T from 'three';
import {createSolid} from './tissue-solid.js';
import {createAnatomicalDrive} from './anatomical-drive.js';
import {createMaterialSurface,materialCode} from './material-surface.js';
import {inspectSurface} from './surface-metrics.js';
import {createCaudalSupport} from './caudal-support.js';

const clean=n=>T.PropertyBinding.sanitizeNodeName(n);
const mapCode=`
attribute vec3 volumeMaterialPosition;
attribute vec4 volumeMaterialNormal;
uniform highp sampler3D solidField;
uniform vec3 solidOrigin,solidSize;
uniform float solidStep,solidAmount;
void solidFrame(vec3 p,out vec4 x,out vec4 y,out vec4 z){
  vec3 g=clamp((p-solidOrigin)/solidStep,vec3(0.),solidSize-1.);
  vec3 uv=(g+.5)/solidSize;uv.z/=3.;
  x=texture(solidField,uv);
  y=texture(solidField,uv+vec3(0.,0.,1./3.));
  z=texture(solidField,uv+vec3(0.,0.,2./3.));
}
vec3 solidAt(vec3 p){
  vec4 x,y,z;solidFrame(p,x,y,z);
  vec4 point=vec4(p,1.);
  return vec3(dot(x,point),dot(y,point),dot(z,point));
}`;
// Each material neighborhood already stores its blended local bone frame.
// Transporting the normal with the cofactor reuses its three
// texture reads and avoids differencing across two unrelated neighborhoods.
const transported=`
      vec4 rx,ry,rz;solidFrame(mp,rx,ry,rz);
      vec4 p=vec4(mp,1.);
      vec3 materialPosition=vec3(dot(rx,p),dot(ry,p),dot(rz,p));
      vec3 surfaceN=vec3(dot(cross(ry.xyz,rz.xyz),mn),dot(cross(rz.xyz,rx.xyz),mn),dot(cross(rx.xyz,ry.xyz),mn));
`;
const differenceNormal=`
      vec3 materialPosition=solidAt(mp);
      vec3 tangent=normalize(cross(mn,abs(mn.y)<.85?vec3(0.,1.,0.):vec3(1.,0.,0.)));
      vec3 bi=cross(mn,tangent);
      float span=solidStep*.49;
      vec3 du=solidAt(mp+span*tangent)-solidAt(mp-span*tangent);
      vec3 dv=solidAt(mp+span*bi)-solidAt(mp-span*bi);
      vec3 surfaceN=cross(du,dv);
`;
function mapPaint(source,solid,part){
  const m=source.clone(),t=solid.template;
  const adaptive=Boolean(t.atlasNeighbors),body=adaptive&&part==='coat';
  m.customProgramCacheKey=()=>source.customProgramCacheKey()+'-solid-field-'+part+(body?'-regional':'');
  m.onBeforeCompile=(sh,renderer)=>{
    source.onBeforeCompile.call(source,sh,renderer);
    if(body){
      solid.chestAttachment.installChestAttachment(sh);
      solid.tailSupport.install(sh);
      const u=solid.contactUniforms;
      Object.assign(sh.uniforms,{tissuePalmStrain:{value:solid.materialSurface.pads},tissuePalmDrift:{value:solid.materialSurface.drift},materialHeadTo:u.headTo,
        materialHeadFrom:u.headFrom,materialHull:u.hull,materialFloor:u.floor,materialHasHead:u.hasHead});
    }
    Object.assign(sh.uniforms,{solidField:{value:solid.tex},solidStep:{value:t.step},
      solidOrigin:{value:new T.Vector3(...t.origin)},solidSize:{value:new T.Vector3(...t.dims)},
      solidAmount:{value:part==='coat'?1:part==='ear'?.60:.19}});
    sh.vertexShader=mapCode+'\n'+(body?materialCode:'')+sh.vertexShader.replace('#include <project_vertex>',`
      vec3 mp=volumeMaterialPosition,mn=normalize(volumeMaterialNormal.xyz);
      float gain=${body?'coatInfluence(tissueMaterialRegion)':'solidAmount'};
      ${adaptive?transported:differenceNormal}
      if(dot(surfaceN,surfaceN)>1.e-15)vNormal=normalize(mix(vNormal,normalize(normalMatrix*surfaceN),gain));
      vec3 authoredPosition=transformed;
      ${body?'materialPosition-=palmDrift(tissueMaterialRegion);':''}
      transformed=mix(transformed,materialPosition,gain);
      ${body?'transformed=constrainTail(transformed,volumeMaterialNormal.w,tissueMaterialRegion.w);':''}
      ${body?'transformed=surfaceContact(constrainChest(mp,transformed),authoredPosition,tissueMaterialRegion.z);':''}
      ${body?`vec3 shoulderLocal=(tissueRestToChest*vec4(mp,1.)).xyz;
        int shoulderSide=shoulderLocal.x>0.?0:1;
        float shoulderMix=shoulderBand(shoulderLocal);
        float elbowBlend=(1.-tissueProtraction[shoulderSide])*(1.-tissueEase(-.65,-.25,shoulderLocal.y));
        shoulderMix=max(shoulderMix,elbowBlend*shoulderBand(shoulderLocal+vec3(0.,.33,0.)));
        jointSleeveNormal=vec4(0.);
        if(shoulderMix>.001)jointSleeveNormal=vec4(normalize(normalMatrix*tissueBridgeNormalFrame[shoulderSide]*mn),.86*shoulderMix);`:''}
      #include <project_vertex>`);
  };
  return m;
}

// Intersect material-space tetrahedra with a longitudinal plane. The cut
// and its internal edges use precisely the same solved nodes as the coat.
function section(solid,part,cut){
  const {nodes,tet}=solid.template,links=[],faces=[],lines=[];
  for(let k=0;k<tet.length;k+=4){
    const poly=[];
    for(let i=0;i<4;i++)for(let j=i+1;j<4;j++){
      const a=tet[k+i],b=tet[k+j],xa=nodes[3*a],xb=nodes[3*b];
      if((xa<cut)===(xb<cut))continue;
      const f=(cut-xa)/(xb-xa);
      poly.push({a,b,f,y:T.MathUtils.lerp(nodes[3*a+1],nodes[3*b+1],f),z:T.MathUtils.lerp(nodes[3*a+2],nodes[3*b+2],f)});
    }
    if(poly.length<3)continue;
    const y=poly.reduce((s,p)=>s+p.y,0)/poly.length,z=poly.reduce((s,p)=>s+p.z,0)/poly.length;
    poly.sort((a,b)=>Math.atan2(a.z-z,a.y-y)-Math.atan2(b.z-z,b.y-y));
    const start=links.length;links.push(...poly);
    for(let i=1;i<poly.length-1;i++)faces.push(start,start+i,start+i+1);
    for(let i=0;i<poly.length;i++)lines.push(start+i,start+(i+1)%poly.length);
  }
  const positions=new T.BufferAttribute(new Float32Array(3*links.length),3);
  const surface=new T.BufferGeometry(),wire=new T.BufferGeometry();
  surface.setAttribute('position',positions);wire.setAttribute('position',positions);surface.setIndex(faces);wire.setIndex(lines);
  const tint={coat:0xde917c,head:0xe7b99d,ear:0xc27f9f};
  const fill=new T.Mesh(surface,new T.MeshBasicMaterial({color:tint[part],side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));
  const edge=new T.LineSegments(wire,new T.LineBasicMaterial({color:0x684455,transparent:true,opacity:.48}));
  const group=new T.Group();group.add(fill,edge);group.matrixAutoUpdate=false;fill.frustumCulled=edge.frustumCulled=false;
  return {group,update(mesh){
    for(let i=0;i<links.length;i++){
      const {a,b,f}=links[i];
      for(let k=0;k<3;k++)positions.array[3*i+k]=T.MathUtils.lerp(solid.x[3*a+k],solid.x[3*b+k],f);
    }
    positions.needsUpdate=true;group.matrix.copy(mesh.matrixWorld);group.matrixWorldNeedsUpdate=true;
  }};
}

export function solidController(templates,coats,create=createSolid){
  const reference=new WeakMap(coats.map(m=>[m,m.geometry])),states=new WeakMap(),maps=new WeakMap(),paints=new WeakMap();
  const materials=new WeakMap(coats.filter(()=>templates.coat.atlasNeighbors)
    .map(coat=>[coat,createMaterialSurface(coat,templates.coat.roles)])),emptyAttributes=new WeakMap();
  const tails=new WeakMap(coats.filter(()=>templates.coat.atlasNeighbors).map(coat=>{
    const support=createCaudalSupport(coat,templates.coat.roles,reference.get(coat));
    const n=reference.get(coat).attributes.normal,packed=new T.BufferAttribute(new Float32Array(4*n.count),4);
    for(let i=0;i<n.count;i++)packed.setXYZW(i,n.getX(i),n.getY(i),n.getZ(i),support.attribute.getX(i));
    support.packedNormals=packed;
    return [coat,support];
  }));
  let restoreList=[],hidden=[],debug=[],activeStats={};
  function getSolid(root,part){
    let parts=states.get(root);if(!parts){parts={};states.set(root,parts);}
    return parts[part]??=create(templates[part],part);
  }
  function setSurface(mesh,source,canonical,solid,part){
    let geom=maps.get(source.geometry);
    if(!geom){
      geom=new T.BufferGeometry();maps.set(source.geometry,geom);
      geom.setIndex(source.geometry.index);geom.groups=source.geometry.groups;
      geom.morphAttributes=source.geometry.morphAttributes;geom.morphTargetsRelative=source.geometry.morphTargetsRelative;
      geom.setAttribute('volumeMaterialPosition',canonical.attributes.position);
      const packed=solid.tailSupport?.packedNormals;
      geom.setAttribute('volumeMaterialNormal',packed?.count===canonical.attributes.normal.count?packed:canonical.attributes.normal);
    }
    for(const [name,a] of Object.entries(source.geometry.attributes))geom.setAttribute(name,a);
    if(solid.materialSurface){
      let painted=solid.materialSurface.attributes;
      if(painted.count!==canonical.attributes.position.count){
        painted=emptyAttributes.get(canonical);
        if(!painted){painted=new T.BufferAttribute(new Float32Array(4*canonical.attributes.position.count),4);emptyAttributes.set(canonical,painted);}
      }
      geom.setAttribute('tissueMaterialRegion',painted);
    }
    let variants=paints.get(source.material);
    if(!variants){variants=new WeakMap();paints.set(source.material,variants);}
    if(!variants.has(solid))variants.set(solid,mapPaint(source.material,solid,part));
    restoreList.push([mesh,mesh.geometry,mesh.material]);mesh.geometry=geom;mesh.material=variants.get(solid);
  }
  const src=m=>({material:m.material,geometry:m.geometry});
  return {
    capture(root,coat){
      const body=coat.visible?coat:root.getObjectByName('Ginkgo seated idle coat');
      const head=root.getObjectByName('Ginkgo_Head'),ear=root.getObjectByName('Ginkgo_Ear_Fold_L');
      const leaf=root.getObjectByName(clean('Ginkgo | chest leaf'));
      return {body,head,ear,leaf,sources:[body,head,ear,leaf].map(m=>m&&src(m))};
    },
    apply(root,coat,items,shared,clock,cut,measure){
      const scene=root.parent;
      activeStats={};
      for(const [i,part] of ['coat','head','ear'].entries()){
        const mesh=[items.body,items.head,items.ear][i];if(!mesh?.visible)continue;
        const source=items.sources[i],canonical=part==='coat'?reference.get(coat):source.geometry;
        const solid=getSolid(root,part);
        if(part==='coat'&&solid.template.atlasNeighbors){
          solid.materialSurface=materials.get(coat);solid.materialSurface.update(mesh);
          solid.tailSupport=tails.get(coat);
          solid.chestAttachment??=createAnatomicalDrive(mesh,solid.template.roles);
          solid.chestAttachment.update(mesh,canonical);solid.contactUniforms=shared.contactUniforms;
        }
        const sample=part==='coat'?(i,p)=>shared.point(i,p):part==='head'?(i,p)=>shared.cheekPoint(i,p):(i,p)=>mesh.getVertexPosition(i,p);
        solid.update(mesh,canonical,sample,clock,measure);
        if(part==='coat'){
          solid.materialSurface?.updateField(solid);
          solid.tailSupport?.update(mesh,solid);
        }
        activeStats[part]=solid.stats;
        if(measure&&part==='coat'){
          solid.referenceBones??=coat.skeleton.bones.map(b=>b.name);
          solid.stats.surface=inspectSurface(solid,mesh,canonical,reference.get(coat),shared);
        }
        setSurface(mesh,source,canonical,solid,part);
        if(part==='coat'&&items.leaf?.visible)setSurface(items.leaf,items.sources[3],items.sources[3].geometry,solid,part);
        if(cut){
          const slices=solid.sections??={};
          const slice=slices[cut]??=section(solid,part,cut==='center'?.00037:.12437);
          slice.update(mesh);scene.add(slice.group);debug.push(slice.group);
        }
      }
      if(cut)root.traverse(obj=>{if(obj.isMesh&&obj.visible){hidden.push(obj);obj.visible=false;}});
    },
    get stats(){return activeStats;},
    restore(){
      for(const m of hidden)m.visible=true;hidden.length=0;
      for(const obj of debug)obj.removeFromParent();debug.length=0;
      for(const [m,g,p] of restoreList){m.geometry=g;m.material=p;}restoreList.length=0;
    }
  };
}
