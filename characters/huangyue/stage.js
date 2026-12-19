import * as THREE from 'three'
import {bindSkin} from './art/预览/skin.mjs'
import {createTissue} from './art/绑定/tissue.mjs'
import {bindStrideSkin} from './art/绑定/stride-shapes.mjs'
import {frameInset} from '../../packages/engine/src/pet-frame.ts'
import {createActionFrame} from './action-frame.js'

// Materials, masks and skinning from Huangyue's r08 character scene.
export function makeStage(canvas,perf,rawParts,bin,eyeShapes,props,viewer){
  const rig=perf.rig
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.015,20);

  const target=new THREE.Vector3(0,.43,-.065)
  let walkView=0
  camera.position.set(0,.79,2.75);camera.lookAt(target);camera.updateMatrixWorld()
  scene.add(new THREE.HemisphereLight(0xf9faff,0x747783,.91));
  const key = new THREE.DirectionalLight(0xfffaf1,2.4);
  key.position.set(-2,4,3); scene.add(key);
  const fill = new THREE.DirectionalLight(0xdbedff,.54);
  fill.position.set(1.5,1.5,-2); scene.add(fill);
  const fur = new THREE.MeshBasicMaterial({color:0xffdf83, toneMapped:false});
  const eyes = new THREE.MeshBasicMaterial({color:0xe88d64, side:THREE.DoubleSide, polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const outline = new THREE.ShaderMaterial({
    uniforms:{ink:{value:new THREE.Color(0x996922)},mask:{value:null},viewport:{value:new THREE.Vector2(1,1)},otherId:{value:new THREE.Vector2()}},side:THREE.BackSide,
    vertexShader:`void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*.0036,1.);
      }`,
    fragmentShader:`uniform vec3 ink; uniform sampler2D mask; uniform vec2 viewport,otherId;
      void main(){
        if(dot(texture2D(mask,gl_FragCoord.xy/viewport).rg,otherId)>.45) discard;
        gl_FragColor=vec4(ink,1.);
      #include <colorspace_fragment>
      }`
  });
  // Mark visible head and body pixels in separate channels. The contact stroke
  // follows their visible boundary even where the two solids intersect.
  const idScene = new THREE.Scene();
  const fadeLimits = {value:new THREE.Vector2(.066,.177)};
  const headId = new THREE.ShaderMaterial({
    uniforms:{fadeLimits}, toneMapped:false,
    vertexShader:`attribute float restX; varying float headX;
      void main(){headX=restX;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform vec2 fadeLimits; varying float headX;
      void main(){gl_FragColor=vec4(1.,0.,smoothstep(fadeLimits.x,fadeLimits.y,abs(headX)),1.);}`
  });
  const bodyId = new THREE.MeshBasicMaterial({color:0x00ff00});
  const idTarget = new THREE.WebGLRenderTarget(1, 1, {samples:4});
  function outlineFor(head){
    const material=outline.clone();
    material.uniforms.mask.value=idTarget.texture;
    material.uniforms.otherId.value.set(head?0:1,head?1:0);
    return material;
  }
  const headOutline=outlineFor(true), bodyOutline=outlineFor(false);
  const inkScene = new THREE.Scene();
  const inkCamera = new THREE.Camera();
  const seam = new THREE.ShaderMaterial({
    transparent:true, depthTest:false, depthWrite:false,
    uniforms:{
      mask:{value:idTarget.texture}, stepUV:{value:new THREE.Vector2()},
      ink:{value:new THREE.Color(0x996922)}
    },
    vertexShader:`varying vec2 localUV;
      void main(){ localUV=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`varying vec2 localUV;
      uniform sampler2D mask; uniform vec2 stepUV; uniform vec3 ink;
      vec3 neighboringIDs(vec2 stepSize){
        vec3 seen=texture2D(mask,localUV).rgb;
        for (int i=0;i<8;i++){
          float a=float(i)*.785398163;
          seen=max(seen,texture2D(mask,localUV+vec2(cos(a),sin(a))*stepSize).rgb);
        }
        return seen;
      }
      void main(){
        vec3 around=neighboringIDs(stepUV*1.18);
        float weight=clamp(around.b/max(around.r,.001),0.,1.);
        vec3 edge=neighboringIDs(stepUV*mix(.28,1.,weight));
        gl_FragColor=vec4(ink,weight*min(edge.r,edge.g));
        #include <colorspace_fragment>
      }`
  });
  inkScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),seam));
  const lipHeight={value:-20};
  const edgeTest="if(ledgePos.y < dockHeight && (abs(abs(ledgePos.x)-.205)>.042 || ledgePos.y<dockHeight-.018 || ledgePos.z<.105))discard;";
  function dockMaterial(m){
    const v=m.clone();
    v.onBeforeCompile=shader=>{
      shader.uniforms.dockHeight=lipHeight;
      shader.vertexShader='varying vec3 ledgePos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nledgePos=position;');
      shader.fragmentShader='varying vec3 ledgePos; uniform float dockHeight;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+edgeTest);
    };
    return v;
  }
  const bodyFur=dockMaterial(fur),bodyMask=dockMaterial(bodyId);
  bodyOutline.uniforms.dockHeight=lipHeight;
  bodyOutline.vertexShader='varying vec3 ledgePos;\n'+bodyOutline.vertexShader.replace('void main(){','void main(){ledgePos=position;');
  bodyOutline.fragmentShader='varying vec3 ledgePos; uniform float dockHeight;\n'+bodyOutline.fragmentShader.replace('void main(){','void main(){'+edgeTest);
  const actor=new THREE.Group(),idActor=new THREE.Group(),propSpace=new THREE.Group();
  scene.add(actor);scene.add(propSpace);idScene.add(idActor);
  const geometry=rawParts.map(part=>{
    const attr=(range,type,size,norm=false)=>new THREE.BufferAttribute(new type(bin,range[0],range[1]/type.BYTES_PER_ELEMENT),size,norm);
    const geo=new THREE.BufferGeometry();geo.setIndex(attr(part.index,Uint16Array,1));
    const poses=part.poses.map(p=>({position:attr(p.positions,Float32Array,3),normal:attr(p.normals,Int16Array,3,true)}));
    const skin=bindSkin(geo,poses,rig.parts[part.name],eyeShapes[part.name]);
    const mesh=new THREE.Mesh(geo,part.eye?eyes:fur);mesh.name=part.name;actor.add(mesh);
    let hull;const head=part.name==='头部';
    if(!part.eye){hull=new THREE.Mesh(geo,head?headOutline:bodyOutline);actor.add(hull);idActor.add(new THREE.Mesh(geo,head?headId:bodyMask));}
    return {part,mesh,skin,hull,geo};
  });
  const body=geometry.find(g=>g.part.name==='身体与四足');
  const tissue=createTissue(rig);
  const strideSkin=bindStrideSkin(body.geo);
  propSpace.add(props.board,props.mouse,props.ledge);
  // The three symbols are the transparent touch effects from the r08 stage.
  const effects={}
  for(const [kind,symbol] of Object.entries({heart:'♥',dust:'·  ˚  ·',sneeze:'✧'})){
    const stamp=document.createElement('canvas');stamp.width=128;stamp.height=64
    const ctx=stamp.getContext('2d')
    ctx.font='46px system-ui';ctx.fillStyle='#fbc39e';ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillText(symbol,64,32)
    const map=new THREE.CanvasTexture(stamp);map.colorSpace=THREE.SRGBColorSpace
    const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthTest:false,depthWrite:false}))
    sprite.renderOrder=3;sprite.visible=false;effects[kind]=sprite;propSpace.add(sprite)
  }

  body.mesh.material=bodyFur
  const pixelSize=new THREE.Vector2(),ray=new THREE.Raycaster(),uv=new THREE.Vector2()
  const actorQ=new THREE.Quaternion(),dockShift=new THREE.Vector3(),origin=new THREE.Vector3()
  const dockRotation=new THREE.Quaternion(),axisZ=new THREE.Vector3(0,0,1)
  const padding=Number(canvas.dataset.verticalPadding)||0
  let anchorHeight=.327,gripZ=.143,dockAmount=0,width=0,height=0,inset=0,wasDocked=false
  function paint(){
    props.prepareMouseOutline(renderer,camera)
    const size=renderer.getDrawingBufferSize(pixelSize);
    headOutline.uniforms.viewport.value.copy(size);bodyOutline.uniforms.viewport.value.copy(size);
    const radius=Math.max(renderer.getPixelRatio()*.78,.0019*size.y*camera.zoom/(camera.top-camera.bottom));
    seam.uniforms.stepUV.value.set(radius/size.x,radius/size.y);
    renderer.setRenderTarget(idTarget);renderer.render(idScene,camera);renderer.setRenderTarget(null);renderer.render(scene,camera);
    renderer.autoClear=false;renderer.render(inkScene,inkCamera);renderer.autoClear=true;
  }
  function hit(ev,trackSurface=false) {
    const box=canvas.getBoundingClientRect();uv.set(2*(ev.clientX-box.left)/box.width-1,1-2*(ev.clientY-box.top)/box.height);
    ray.setFromCamera(uv,camera);const intersection=ray.intersectObjects(geometry.filter(g=>!g.part.eye).map(g=>g.mesh),false)[0];
    if(!intersection)return null;
    const g=geometry.find(p=>p.mesh===intersection.object),f=intersection.face;
    const pos=g.skin.pick(f.a,perf.current.pose),side=pos[0]>=0?1:-1;
    let region='body';
    if(g.part.name==='头部'){
      const [x,y,z]=pos,bias=perf.current.pose*.019;
      region=(Math.abs(x)<.079&&y>.438+bias&&y<.550+bias&&z>.205)?'nose':y<.48+bias?'chin':'head';
    }else if(g.skin.ids.slice(f.a*4,f.a*4+4).some((i,n)=>g.skin.weights[f.a*4+n]>35&&rig.bones[i].name.startsWith('tail.')))region='tail';
    const picked={region,side};
    if(trackSurface)picked.surface={position:g.geo.getAttribute('position'),face:f,barycoord:intersection.barycoord,start:intersection.point}
    return picked
  }
  const gripShift=new THREE.Vector3()
  const fitFrame=createActionFrame(camera,actor,geometry.filter(g=>!g.part.eye).map(g=>g.skin.output))
  function draw(dt,side,privacy,grip){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    if(w!==width||h!==height){
      width=w;height=h
      // Preserve the original world units per pixel. The extra rows let the
      // paws hang below the grab point and the ears rebound above it.
      inset=frameInset(h,padding)
      const frameHeight=h-2*inset
      const span=Math.max(1.18/frameHeight,1.42/w)*h
      camera.top=span/2;camera.bottom=-span/2;camera.right=span*w/h/2;camera.left=-camera.right
      camera.updateProjectionMatrix();renderer.setSize(w,h,false)
      renderer.getDrawingBufferSize(pixelSize);idTarget.setSize(pixelSize.x,pixelSize.y)
    }
    const edge=perf.current.props?.edge
    if(viewer)viewer.update(camera,perf.id)
    else if(perf.id==='walk'||walkView){
      // Reveal the far paws as the shoulders unfold, then restore the
      // original front projection for the keyboard and edge contacts.
      walkView=side?0:THREE.MathUtils.damp(walkView,perf.id==='walk'?1:0,9,dt)
      if(walkView<.001)walkView=0
      const yaw=-.83*walkView
      target.z=-.065-.12*walkView
      camera.position.set(2.815*Math.sin(yaw),.79,2.815*Math.cos(yaw)+target.z)
      camera.lookAt(target);camera.updateMatrixWorld()
    }
    if(edge){anchorHeight=edge.localHeight;gripZ=edge.grips[0][2]}
    const blend=1-Math.exp(-dt*15)
    // Releasing a real screen edge removes the clipping plane immediately.
    // Only the standalone ledge preview has a physical panel to fade away.
    if(wasDocked&&!side)dockAmount=0
    wasDocked=!!side
    dockAmount+=((edge?.grip??0)-dockAmount)*blend
    const angle=({left:-Math.PI/2,right:Math.PI/2,top:Math.PI})[edge?.side]??0
    actorQ.slerp(dockRotation.setFromAxisAngle(axisZ,angle),blend)
    origin.set(0,0,0)
    if(side){
      const p=new THREE.Vector3(0,0,gripZ).applyQuaternion(actorQ)
      p.y+=anchorHeight;p.project(camera)
      const x=side==='left'?2:side==='right'?w-2:w/2
      const y=side==='top'?inset+2:side==='bottom'?h-inset-2:h/2
      const px=(camera.top-camera.bottom)/h
      origin.setFromMatrixColumn(camera.matrixWorld,0).multiplyScalar((x-(p.x+1)*w/2)*px)
      origin.addScaledVector(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,1),((1-p.y)*h/2-y)*px)
    }
    dockShift.lerp(origin,blend)
    const c=perf.current,s=perf.skeleton;
    const strideOffset=strideSkin.offsets(c.strideWeights);
    for(const g of geometry)g.skin.update(c.pose,s.palette,privacy&&g.part.eye?{Close:1}:c.eyeWeights[g.part.name],g===body?strideOffset:null);
    tissue(body.skin.output,s.palette,c.pose,body.geo.getAttribute('normal').array);
    if(strideOffset)strideSkin.normals();
    const f=c.pose;fadeLimits.value.set(.066*(1-f)+.080*f,.177*(1-f)+.143*f);
    const ledgeHeight=-.28+(anchorHeight+.28)*dockAmount;
    props.show(c.props,perf.id,{amount:dockAmount,height:ledgeHeight,z:gripZ});
    lipHeight.value=dockAmount>.002?ledgeHeight:-20;

    actor.quaternion.copy(actorQ)
    const pivot=new THREE.Vector3(0,anchorHeight,0)
    actor.position.copy(pivot).sub(pivot.applyQuaternion(actorQ)).add(dockShift)
    if(grip){
      const {position,face,barycoord,start}=grip
      THREE.Triangle.getInterpolatedAttribute(position,face.a,face.b,face.c,barycoord,gripShift)
      gripShift.applyQuaternion(actorQ).add(actor.position).negate().add(start)
    }else gripShift.multiplyScalar(Math.exp(-dt*13))
    actor.position.add(gripShift)
    // Only the docked pose deliberately extends through the screen edge.
    if(!viewer)fitFrame(!side,h)
    idActor.position.copy(actor.position);idActor.quaternion.copy(actor.quaternion);
    propSpace.position.copy(actor.position);propSpace.quaternion.copy(actor.quaternion);
    for(const [kind,sprite] of Object.entries(effects)){
      const amount=c.props?.effects?.[kind]??0
      sprite.visible=amount>.08
      if(!sprite.visible)continue
      if(kind==='dust')sprite.position.set(0,.032,0)
      else{
        sprite.position.fromArray(perf.skeleton.point('head',c.pose))
        if(kind==='heart'){sprite.position.x+=.23;sprite.position.y+=.22+.08*amount}
        else{sprite.position.y+=.13;sprite.position.z+=.27}
      }
      sprite.scale.set(.28,.14,1);sprite.material.opacity=Math.min(1,amount)
    }

    if(side)props.ledge.visible=false
    actor.updateMatrixWorld(true)
    // The ledge still ends at the original work-area boundary.
    if(side&&inset){
      renderer.clear()
      renderer.setScissor(0,inset,w,h-2*inset)
      renderer.setScissorTest(true)
    }
    paint()
    if(side&&inset)renderer.setScissorTest(false)
  }
  function dispose(){
    const meshes=new Set(),materials=new Set([outline,bodyId,fur,eyes])
    for(const graph of [scene,idScene,inkScene])graph.traverse(o=>{
      if(o.geometry)meshes.add(o.geometry)
      if(Array.isArray(o.material))for(const m of o.material)materials.add(m)
      else if(o.material)materials.add(o.material)
    })
    props.dispose()
    for(const m of materials){m.map?.dispose();m.dispose()}
    for(const mesh of meshes)mesh.dispose()
    idTarget.dispose();renderer.dispose();renderer.forceContextLoss()
  }
  return {draw,hit,dispose}
}
