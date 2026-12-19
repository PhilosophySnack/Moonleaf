import * as THREE from 'three';

export function makePaint(original,lightDirection=new THREE.Vector3(-.22,.87,.78),mark=null){
  const m=new THREE.MeshPhongMaterial({color:original.color,side:original.side});
  if(original.userData.ginkgoFlat)m.color.fromArray(original.userData.ginkgoFlat);
  const shadow=new THREE.Color().fromArray(original.userData.ginkgoShadow);
  m.customProgramCacheKey=()=>mark?'ginkgo-pigmented-coat':'ginkgo-single-shadow';
  m.onBeforeCompile=shader=>{
    shader.uniforms.inkShadow={value:shadow};
    shader.uniforms.inkLight={value:lightDirection};
    shader.fragmentShader='uniform vec3 inkShadow,inkLight;\n'+shader.fragmentShader;
    if(mark){
      Object.assign(shader.uniforms,{
        leafMask:{value:mark.texture},leafRect:{value:mark.rect},leafBack:{value:mark.back},
        leafLight:{value:mark.light},leafShadow:{value:mark.shadow}
      });
      shader.vertexShader='varying vec3 coatBindPosition;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\ncoatBindPosition = position;');
      shader.fragmentShader=`varying vec3 coatBindPosition;
        uniform sampler2D leafMask;
        uniform vec4 leafRect;
        uniform float leafBack;
        uniform vec3 leafLight, leafShadow;\n`+shader.fragmentShader;
    }
    const source='vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;';
    if(!shader.fragmentShader.includes(source))throw Error('单层阴影着色器版本不匹配');
    shader.fragmentShader=shader.fragmentShader.replace(source,`
      vec3 lightAxis=normalize(mat3(viewMatrix)*inkLight);
      vec3 litInk=diffuseColor.rgb, darkInk=inkShadow;
      ${mark?`vec2 leafUV=(coatBindPosition.xy-leafRect.xy)*leafRect.zw;
        float leaf=texture2D(leafMask,leafUV).r*step(leafBack,coatBindPosition.z);
        litInk=mix(litInk,leafLight,leaf);
        darkInk=mix(darkInk,leafShadow,leaf);`:''}
      vec3 outgoingLight=mix(darkInk,litInk,smoothstep(.065,.095,dot(normal,lightAxis)));`);
  };
  return m;
}
