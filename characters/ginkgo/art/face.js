import * as THREE from 'three';
import {ginkgoEyeStyle} from '../eyes.js';

// Pigment is evaluated in post-morph, head-local coordinates. The eyelids
// can travel across the pupil without stretching the pupil or its glints.
function irisMaterial(side, gaze, amber, vertigo, convergence) {
  const material = new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{faceGaze:{value:gaze},faceSide:{value:side},faceAmber:amber,faceVertigo:{value:vertigo},faceConvergence:convergence});
    shader.vertexShader = 'varying vec2 facePoint;\n'+shader.vertexShader.replace(
      '#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nfacePoint=transformed.xy;');
    shader.fragmentShader = `varying vec2 facePoint;
      uniform vec2 faceGaze;
      uniform vec2 faceVertigo;
      uniform float faceSide,faceAmber,faceConvergence;
      float coverage(float distanceFromEdge) {
        float aa=max(.002,fwidth(distanceFromEdge)*.6);
        return 1.-smoothstep(1.-aa,1.+aa,distanceFromEdge);
      }\n`+shader.fragmentShader.replace('#include <color_fragment>',`
      vec2 point=vec2(faceSide*(facePoint.x-faceGaze.x),facePoint.y-faceGaze.y);
      point.x+=.034*faceConvergence;
      vec2 pupil=(point-vec2(.097945,.6890))/vec2(.03282,.0394);
      pupil.y-=.020*pupil.x;
      vec2 catchlight=(point-vec2(.08931,.69491))/vec2(.00735,.00718);
      float honeyLight=1.-smoothstep(.635,.725,facePoint.y);
      vec3 honey=mix(vec3(.82,.395,.055),vec3(.97,.56,.105),honeyLight);
      vec3 gold=mix(vec3(.637597,.584078,.122139),honey,faceAmber);
      vec3 color=mix(gold,vec3(.007499,.006995,.009721),coverage(length(pupil)));
      color=mix(color,vec3(1.,.9473,.81485),coverage(length(catchlight)));
      if(faceVertigo.x>.001){
        float radius=length(pupil);
        float wave=cos(11.5*radius-atan(pupil.y,pupil.x+.00001)-faceVertigo.y);
        float ink=(1.-smoothstep(.91,1.14,radius))*smoothstep(.05,.42,wave);
        color=mix(color,mix(gold,vec3(.028,.018,.023),ink),faceVertigo.x);
      }
      float reflected=coverage(length((point-vec2(.1143,.662))/vec2(.0041,.0025)));
      diffuseColor.rgb=mix(color,vec3(.99,.721,.336),faceAmber*.54*reflected);
    `);
  };
  return material;
}

// The four samples are from the approved ear solver's upright, two listening
// and airplane poses. Blend into the ears already posed by the body clip.
function emotionalEars(root,calibration) {
  const meshes=[],bones=[];
  for(const [name,{keys,poses}] of Object.entries(calibration)){
    const obj=root.getObjectByName(name);
    if(keys){
      meshes.push({obj,ids:keys.map(k=>obj.morphTargetDictionary[k]),poses,saved:new Float64Array(keys.length)});
    }else{
      const base=new THREE.Quaternion().fromArray(poses[0]).normalize();
      const turns=poses.slice(1).map(p=>{
        const q=base.clone().invert().multiply(new THREE.Quaternion().fromArray(p).normalize());
        const v=new THREE.Vector3(q.x,q.y,q.z),len=v.length();
        return len<1e-8?v:v.multiplyScalar(2*Math.atan2(len,q.w)/len);
      });
      bones.push({obj,base,turns,saved:new THREE.Quaternion()});
    }
  }
  let applied=false;
  const vec=new THREE.Vector3(),q=new THREE.Quaternion();
  return {apply(c,a,look,listen){
    const side=Math.min(1,Math.abs(look));
    const w=[c*(.62-.11*side),c*.28*Math.max(0,-look),c*.28*Math.max(0,look),a*.72];
    if(listen)w[listen<0?1:2]+=Math.abs(listen);
    const amount=w.reduce((sum,x)=>sum+x,0);
    applied=amount>1e-5;
    if(!applied)return;
    for(const {obj,ids,poses,saved} of meshes)for(let k=0;k<ids.length;k++){
      const id=ids[k],old=obj.morphTargetInfluences[id];saved[k]=old;
      obj.morphTargetInfluences[id]=(1-amount)*old+w.reduce((sum,v,i)=>sum+v*poses[i+1][k],0);
    }
    for(const {obj,base,turns,saved} of bones){
      saved.copy(obj.quaternion);vec.set(0,0,0);
      turns.forEach((turn,i)=>vec.addScaledVector(turn,w[i]/amount));
      const angle=vec.length();q.identity();
      if(angle>1e-8)q.setFromAxisAngle(vec.multiplyScalar(1/angle),angle);
      obj.quaternion.slerp(q.premultiply(base),amount);
    }
  },restore(){
    if(!applied)return;
    for(const {obj,ids,saved} of meshes)ids.forEach((id,i)=>{obj.morphTargetInfluences[id]=saved[i];});
    for(const {obj,saved} of bones)obj.quaternion.copy(saved);
    applied=false;
  }};
}

export function bindFace(gltf) {
  const root=gltf.scene,ears=emotionalEars(root,gltf.parser.json.asset.extras.expressionEars);
  const head=root.getObjectByName('Head'), attachment=root.getObjectByName('Head_attachments');
  const gaze=new THREE.Vector2(), amber={value:0},vertigo=new THREE.Vector2(),convergence={value:0};
  const lids=[], cheeks=[];
  for (const [side,sign] of [['L',1],['R',-1]]) {
    const iris=root.getObjectByName('Ginkgo_iris_'+side);
    iris.material=irisMaterial(sign,gaze,amber,vertigo,convergence);
    for (const pigment of ['pupil','light']) root.getObjectByName('Ginkgo_'+pigment+'_'+side).visible=false;
    for (const name of ['iris','face_upper','face_lower','face_crease']) lids.push(root.getObjectByName('Ginkgo_'+name+'_'+side));
  }
  root.traverse(o=>{if(o.morphTargetDictionary?.['Happy cheeks']!==undefined)cheeks.push(o);});
  const rest=new THREE.Quaternion(), turn=new THREE.Quaternion(), frame=attachment.quaternion.clone();
  const origin=new THREE.Vector3(),shift=new THREE.Vector3();
  const inverse=frame.clone().invert(), delta=new THREE.Quaternion(), rotation=new THREE.Euler(0,0,0,'YXZ');
  const heldLids=lids.map(sheet=>new Float64Array(sheet.morphTargetInfluences.length));
  const idleCheeks=cheeks.flatMap(mesh=>['Happy cheeks','Guarded whiskers'].filter(key=>key in mesh.morphTargetDictionary)
    .map(key=>({weights:mesh.morphTargetInfluences,index:mesh.morphTargetDictionary[key],saved:0})));
  let idleLids=false;
  return {attachment,apply(state,attention=null,idle=null) {
    idleLids=Boolean(idle);
    rest.copy(head.quaternion);origin.copy(head.position);
    const scripted=attention!==null,gain=attention??1;
    const c=scripted?(idle?.curious??0)**2:state.interest,a=scripted?(idle?.angry??0):state.tension,x=state.head.x*gain;
    const tilt=.022+.074*x;
    rotation.set(-state.head.y*.084*gain-.067*c+.106*a+(idle?.pitch??0),
      x*.136*(1+.45*c-.30*a)+(idle?.yaw??0),-tilt*c+(idle?.tilt??0),'YXZ');
    shift.set(0,-.006*a,.017*c-.008*a).applyQuaternion(frame).applyQuaternion(rest);
    head.position.add(shift);
    turn.copy(frame).multiply(delta.setFromEuler(rotation)).multiply(inverse);
    head.quaternion.multiply(turn);
    gaze.set(.021*((state.eye.x-.25*state.head.x)*gain+(idle?.eyeX??0)),
      .014*((state.eye.y-.25*state.head.y)*gain+(idle?.eyeY??0)));
    amber.value=state.amber ? 1 : 0;
    vertigo.set(idle?.dizzy??0,idle?.spin??0);
    convergence.value=idle?.convergence??0;
    if(scripted&&!idle)return;
    if(idle){
      for(const cheek of idleCheeks)cheek.saved=cheek.weights[cheek.index];
      lids.forEach((sheet,i)=>{
        const w=sheet.morphTargetInfluences;heldLids[i].set(w);w.fill(0);
      });
    }
    const b=idle?.blink??state.blink,h=idle?(idle.happy??0):state.happy,curious=idle?(idle.curious??0):state.curious;
    const angry=idle?(idle.angry??0):state.angry,n=Math.max(0,1-h-curious-angry);
    const w=[n*(1-Math.abs(2*b-1)),n*Math.max(2*b-1,0),h*(1-b),h*b,curious*(1-b),curious*b,angry*(1-b),angry*b];
    const purr=idle?.purrShut??0;
    for(const sheet of lids){
      for(let i=0;i<w.length;i++)sheet.morphTargetInfluences[i]=w[i]*(1-purr);
      sheet.morphTargetInfluences[sheet.morphTargetDictionary['Purr shut']]=purr;
    }
    for(const mesh of cheeks){
      mesh.morphTargetInfluences[mesh.morphTargetDictionary['Happy cheeks']]=h;
      const swept=mesh.morphTargetDictionary['Guarded whiskers'];
      if(swept!==undefined)mesh.morphTargetInfluences[swept]=angry;
    }
    ears.apply(idle?.earInterest??c,idle?.earFold??a,idle?.earLook??state.eye.x,idle?.earListen);
  },restore() {
    if(idleLids){
      lids.forEach((sheet,i)=>heldLids[i].forEach((v,k)=>{sheet.morphTargetInfluences[k]=v;}));
      for(const c of idleCheeks)c.weights[c.index]=c.saved;
    }
    ears.restore();head.quaternion.copy(rest);head.position.copy(origin);
  }};
}

// Shared by the desktop renderer and the original expression controls.
export function createFaceFollow(){
  const eye=new THREE.Vector2(),head=new THREE.Vector2(),headTarget=new THREE.Vector2();
  return {eye,head,advance(focus,dt,mood='neutral'){
    eye.lerp(focus,1-Math.exp(-dt/(mood==='angry'?.043:.062)));
    headTarget.copy(focus).multiplyScalar(mood==='angry'?.64:1);
    head.lerp(headTarget,1-Math.exp(-dt/(mood==='curious'?.29:.23)));
    if(eye.distanceToSquared(focus)<.000002)eye.copy(focus);
    if(head.distanceToSquared(headTarget)<.000002)head.copy(headTarget);
    return eye.equals(focus)&&head.equals(headTarget);
  }};
}

export function blinkPulse(t){
  const ease=u=>u*u*(3-2*u);
  return t<0||t>=.36?0:t<.105?ease(t/.105):t<.145?1:1-ease((t-.145)/.215);
}

export function faceController(roots,canvas,camera,draw,active) {
  const rigs=roots.map(bindFace), target=new THREE.Vector2(), clipPoint=new THREE.Vector2();
  const ray=new THREE.Raycaster(), plane=new THREE.Plane(), point=new THREE.Vector3(), center=new THREE.Vector3();
  const tracking=createFaceFollow();
  const state={eye:tracking.eye,head:tracking.head,happy:0,curious:0,angry:0,interest:0,tension:0,blink:0,amber:false};
  const focus=new THREE.Vector2(),nextPoint=new THREE.Vector2();
  let follow=true,dragging=false,mood='neutral',manual=0,blinkStart=-Infinity,last=performance.now();
  let releaseAt=0,movedAt=-Infinity,selectedAt=-Infinity,lockedAt=-Infinity;
  let frame=0, timer=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const range=document.querySelector('#face-lids'), reading=document.querySelector('#face-reading');
  function tick(now) {
    frame=0;
    const dt=Math.min(.09,Math.max(0,(now-last)/1000));last=now;
    const t=(now-blinkStart)/1000;
    state.blink=manual+(1-manual)*blinkPulse(t);
    if(releaseAt&&now>=releaseAt){releaseAt=0;target.set(0,0);focus.set(0,0);}
    let moving=false;
    function approach(key,value,tau){
      state[key]+=(value-state[key])*(1-Math.exp(-dt/tau));
      if(Math.abs(state[key]-value)<.001)state[key]=value;
      else moving=true;
    }
    for(const key of ['happy','curious','angry'])approach(key,Number(mood===key),.083);
    const attentive=mood==='curious'&&now-selectedAt>95;
    const brace=mood==='angry'&&now-selectedAt>55;
    approach('interest',attentive?(now-movedAt<110?.76:1):0,.15);
    approach('tension',brace?1:0,.115);
    if(mood!=='angry')focus.copy(target);
    else if(focus.distanceToSquared(target)>.085&&now-lockedAt>260){
      focus.copy(target);lockedAt=now;
    }
    const settled=tracking.advance(focus,dt,mood);
    draw();
    if(t<.36||moving||releaseAt||now-selectedAt<180||now-movedAt<320||!settled)frame=requestAnimationFrame(tick);
  }
  function wake() {if(!frame){last=performance.now()-8;frame=requestAnimationFrame(tick);}}
  function pulse() {blinkStart=performance.now();wake();}
  function schedule() {
    clearTimeout(timer);
    if(document.querySelector('#face-auto').checked&&!document.hidden)
      timer=setTimeout(()=>{if(!manual&&!auto.disabled)pulse();schedule();},3400+Math.random()*2200);
  }
  const auto=document.querySelector('#face-auto');
  auto.checked=!reduced&&new URLSearchParams(location.search).get('view')==='face';
  auto.onchange=schedule;document.addEventListener('visibilitychange',schedule);schedule();
  const expressions=[...document.querySelectorAll('[data-expression]')];
  expressions.forEach(b=>b.onclick=()=>{
    mood=b.dataset.expression;selectedAt=performance.now();lockedAt=-Infinity;
    if(releaseAt){releaseAt=0;target.set(0,0);focus.set(0,0);}
    document.querySelectorAll('[data-expression]').forEach(e=>e.setAttribute('aria-pressed',String(e===b)));
    wake();
  });
  const initial=new URLSearchParams(location.search).get('expression');
  expressions.find(b=>b.dataset.expression===initial)?.click();
  document.querySelector('#face-blink').onclick=()=>{manual=0;range.value=0;reading.textContent='0%';pulse();};
  range.oninput=()=>{
    manual=Number(range.value)/100;reading.textContent=range.value+'%';
    blinkStart=-Infinity;state.blink=manual;draw();schedule();
  };
  const eyeButtons=document.querySelectorAll('[data-eye-style]');
  function selectEyes(style){
    state.amber=style==='amber';
    eyeButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.eyeStyle===style)));
  }
  selectEyes(ginkgoEyeStyle(new URLSearchParams(location.search).get('eyes')));
  eyeButtons.forEach(b=>b.onclick=()=>{selectEyes(b.dataset.eyeStyle);draw();});
  document.querySelector('#face-follow').onchange=e=>{follow=e.target.checked;releaseAt=0;target.set(0,0);focus.set(0,0);wake();};
  canvas.addEventListener('pointerdown',()=>{dragging=true;});
  window.addEventListener('pointerup',()=>{dragging=false;});
  window.addEventListener('pointercancel',()=>{dragging=false;releaseAt=0;target.set(0,0);focus.set(0,0);wake();});
  canvas.addEventListener('pointerleave',()=>{
    const hold=mood==='curious'?480:mood==='angry'?260:0;
    if(hold)releaseAt=performance.now()+hold;
    else {target.set(0,0);focus.set(0,0);}
    wake();
  });
  canvas.addEventListener('pointermove',e=>{
    if(!follow||dragging||e.buttons||e.pointerType==='touch')return;
    const bound=canvas.getBoundingClientRect(),rig=rigs[active()];
    const a=rig.attachment;
    center.set(0,.68,-.05);a.localToWorld(center);
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(point),center);
    clipPoint.set((e.clientX-bound.left)/bound.width*2-1,1-(e.clientY-bound.top)/bound.height*2);
    ray.setFromCamera(clipPoint,camera);
    if(!ray.ray.intersectPlane(plane,point))return;
    a.worldToLocal(point);
    releaseAt=0;nextPoint.set(Math.tanh(point.x/.18),Math.tanh((point.y-.68)/.14));
    if(nextPoint.distanceToSquared(target)>.0002)movedAt=performance.now();
    target.copy(nextPoint);wake();
  });
  return {apply(attention=null,idle=null) {const rig=rigs[active()];rig.apply(state,attention,idle);return rig;}};
}
