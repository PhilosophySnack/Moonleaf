// The material keeps the original pigment/shading. All corrections are in
// mesh space, after shape keys and the action's own skeleton have been evaluated.
const coatUniforms=`
attribute vec4 tissueZones;
attribute vec4 tissuePaw;
attribute vec4 tissueFinger;
attribute vec4 tissueRadius;
attribute vec4 tissueSupportA,tissueSupportB;
attribute vec4 tissueShoulder;
attribute float tissueSleeve;
uniform vec4 tissueUpperArms;
uniform highp sampler2D tissueShoulderMap;
varying float tissueFairNormal;
vec4 tissueRow(int index){
  return texelFetch(tissueShoulderMap,ivec2(index%192,index/192),0);
}
uniform mat4 tissueRegion[4];
uniform mat4 tissueToHead,tissueFromHead;
uniform vec4 tissueHull[54];
uniform vec4 tissuePawPush[2];
uniform vec4 tissueCheek[2];
uniform vec3 tissueCheekNormal[2];
uniform vec4 tissueSole;
uniform vec3 tissueUp;
uniform vec3 tissuePalm[4];
uniform vec4 tissueLoad;
uniform float tissueHasHead;
vec3 tissueCoatPosition(vec3 p,vec3 rigidP,vec3 radial,float stiffness){
  vec3 d=vec3(0.);
  for(int i=0;i<4;i++)d+=(tissueRegion[i]*vec4(p,1.)).xyz*tissueZones[i];
  p+=d;
  if(stiffness>0.){
    // Deformations small enough to be a soft pad are retained; beyond
    // that band the digit follows its own bony support instead of the wrist.
    vec3 error=p-rigidP;
    float lengthError=length(error);
    p-=stiffness*error*max(0.,1.-.0018/max(.000001,lengthError));
  }
  if(tissueRadius.w>0.){
    float radius=length(tissueRadius.xyz),current=length(radial);
    if(current>.0003 && radius>.0005)
      p+=tissueRadius.w*radial*(clamp(current,.90*radius,1.08*radius)/current-1.);
  }
  if(tissuePaw.w>0.){
    int paw=int(tissuePaw.z+.5);
    if(paw<2 && tissueHasHead>.5 && tissuePawPush[paw].w>0.){
      vec3 h=(tissueToHead*vec4(p,1.)).xyz+tissuePawPush[paw].xyz*tissuePaw.w;
      float sd=-100.;vec3 n=vec3(0.);
      for(int k=0;k<54;k++){
        float dist=dot(tissueHull[k].xyz,h)-tissueHull[k].w;
        if(dist>sd){sd=dist;n=tissueHull[k].xyz;}
      }
      // A shallow indentation is shared with the cheek. The pad flattens
      // by sliding its contacting skin to this surface.
      for(int k=0;k<2;k++){
        vec3 surface=h-sd*n,offset=surface-tissueCheek[k].xyz;
        sd+=max(0.,dot(n,tissueCheekNormal[k]))*tissueCheek[k].w*exp(-dot(offset,offset)/.00110);
      }
      h+=n*max(0.,-sd-.00035)*tissuePaw.w;
      p=(tissueFromHead*vec4(h,1.)).xyz;
    }
    float level=dot(tissueSole.xyz,p)+tissueSole.w;
    vec3 lateral=p-tissuePalm[paw];lateral-=tissueUp*dot(lateral,tissueUp);
    float load=tissueLoad[paw]*tissuePaw.w;
    p+=lateral*(.055*load*(1.-smoothstep(.003,.038,level)));
    p+=tissueUp*(max(0.,-level)*tissuePaw.w);
  }
  return p;
}
`;

const cheekUniforms=`
uniform vec4 tissueCheek[2];
uniform vec3 tissueCheekNormal[2];
vec3 tissueCheekShift(vec3 p){
  vec3 d=vec3(0.);
  for(int k=0;k<2;k++){
    vec3 v=p-tissueCheek[k].xyz;
    float r2=dot(v,v);
    d-=tissueCheekNormal[k]*tissueCheek[k].w*exp(-r2/.00110);
  }
  return d;
}
`;

export function trialMaterial(base,kind,uniforms){
  const m=base.clone();
  const originalKey=base.customProgramCacheKey();
  m.customProgramCacheKey=()=>originalKey+'-shared-tissue-v2-'+kind;
  m.onBeforeCompile=(shader,renderer)=>{
    base.onBeforeCompile.call(base,shader,renderer);
    Object.assign(shader.uniforms,uniforms);
    if(kind==='cheek'){
      shader.vertexShader=cheekUniforms+shader.vertexShader.replace('#include <skinning_vertex>',
        '#include <skinning_vertex>\ntransformed+=tissueCheekShift(transformed);');
      return;
    }
    shader.vertexShader=coatUniforms+shader.vertexShader.replace('#include <skinnormal_vertex>',
      'vec3 tissueBindNormal=objectNormal;\n#include <skinnormal_vertex>').replace('#include <skinning_vertex>',`
      vec3 tissueRest=transformed;
      #include <skinning_vertex>
      vec3 tissuePlain=transformed;
    `).replace('#include <project_vertex>',`
      mat4 tissueSkin=bindMatrixInverse*(boneMatX*skinWeight.x+boneMatY*skinWeight.y
        +boneMatZ*skinWeight.z+boneMatW*skinWeight.w)*bindMatrix;
      mat4 tissueRigid=mat4(1.);
      if(tissuePaw.y>0.)tissueRigid=bindMatrixInverse*getBoneMatrix(tissuePaw.x)*bindMatrix;
      if(dot(tissueFinger,vec4(1.))>.5)tissueRigid=bindMatrixInverse*(boneMatX*tissueFinger.x+boneMatY*tissueFinger.y
        +boneMatZ*tissueFinger.z+boneMatW*tissueFinger.w)*bindMatrix;
      vec3 fitted=transformed-tissuePlain;
      mat4 support=mat4(0.);
      float tissueWeightSum=0.;
      for(int j=0;j<8;j++){
        float packedBone=j<4?tissueSupportA[j]:tissueSupportB[j-4];
        float w=2.*fract(packedBone);
        if(w>0.){support+=w*getBoneMatrix(floor(packedBone));tissueWeightSum+=w;}
      }
      support=bindMatrixInverse*support*bindMatrix;
      vec3 repair=(support*vec4(tissueRest,1.)).xyz-tissueWeightSum*tissuePlain;
      // Preserve the established shoulder and wrist volume even at full flexion.
      // The dorsal transition has more space to distribute a correction.
      float supportLimit=mix(.018,.062,smoothstep(.48,.69,-position.z));
      float supportFade=inversesqrt(1.+dot(repair,repair)/(supportLimit*supportLimit));
      transformed+=repair*supportFade;
      vec3 carried=vec3(0.);
      float shoulderShare=0.;
      for(int j=0;j<4;j++){
        float token=tissueShoulder[j],w=2.*fract(token);
        if(w>0.){
          int id=3*int(floor(token));
          vec4 restPoint=vec4(position,1.);
          carried+=w*vec3(dot(tissueRow(id),restPoint),dot(tissueRow(id+1),restPoint),dot(tissueRow(id+2),restPoint));
          shoulderShare+=w;
        }
      }
      vec3 easeFold=carried-shoulderShare*transformed;
      vec3 shoulderAxis=mat3(tissueSkin)*normal;
      shoulderAxis/=max(.00001,length(shoulderAxis));
      easeFold-=.85*min(0.,dot(easeFold,shoulderAxis))*shoulderAxis;
      transformed+=easeFold*inversesqrt(1.+dot(easeFold,easeFold)/(.038*.038));
      // Under forward reach the shoulder sleeve keeps support from the
      // humerus while the skin on the breast follows the descending ribs.
      int sleeveSide=tissueSleeve>0.?0:1;
      float reachSupport=abs(tissueSleeve)*tissueUpperArms[sleeveSide+2];
      if(reachSupport>0.){
        mat4 humerus=bindMatrixInverse*getBoneMatrix(tissueUpperArms[sleeveSide])*bindMatrix;
        vec3 carry=(humerus*vec4(tissueRest,1.)).xyz-transformed;
        transformed+=reachSupport*carry*inversesqrt(1.+dot(carry,carry)/(.081*.081));
      }
      tissueFairNormal=max(tissueWeightSum*smoothstep(.0005,.004,length(repair)),shoulderShare*smoothstep(.0005,.004,length(easeFold)));
      vec3 rigidP=(tissueRigid*vec4(tissueRest,1.)).xyz+fitted;
      float stiffness=tissuePaw.y*(1.-smoothstep(.001,.013,length(fitted)));
      vec3 radial=mat3(tissueSkin)*tissueRadius.xyz;
      vec3 beforeTissue=transformed;
      transformed=tissueCoatPosition(beforeTissue,rigidP,radial,stiffness);
      #if defined(FLAT_SHADED)
      #else
        // Keep single-band lighting attached to the corrected pad and
        // rounded trunk. Skin normals near the wrist can rotate strongly.
        vec3 supportedNormal=objectNormal+supportFade*mat3(support-tissueWeightSum*tissueSkin)*tissueBindNormal;
        vec3 trialN=mix(supportedNormal,mat3(tissueRigid)*normal,stiffness);
        mat3 trialJac=mat3(1.);
        for(int i=0;i<4;i++)trialJac+=tissueZones[i]*mat3(tissueRegion[i]);
        vNormal=normalize(normalMatrix*transpose(inverse(trialJac))*trialN);
      #endif
      #include <project_vertex>
    `);
    // The flat shadow is sensitive to normal errors at a supported fold.
    // Use the actual posed surface direction there, retaining the smooth
    // vertex normal on uncorrected skin.
    shader.fragmentShader='varying float tissueFairNormal;\n'+shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 geometric=cross(dFdx(vViewPosition),dFdy(vViewPosition));
      float area=length(geometric);
      if(area>1.e-12){
        geometric/=area;if(dot(geometric,normal)<0.)geometric=-geometric;
        normal=normalize(mix(normal,geometric,.80*tissueFairNormal));
      }`);
  };
  return m;
}
