import {Matrix3, Matrix4, Quaternion, Vector2, Vector3, Vector4, MathUtils} from 'three';
import {bindShoulderCoupling} from './shoulder-coupling.js';

const smooth=MathUtils.smootherstep;
const normalize=name=>name.replace(/[^a-z0-9]/gi,'').toLowerCase();
const midpoint=(a,b)=>a.clone().lerp(b,.5);

const surfaceProjection=`
uniform mat4 tissueRestToChest, tissueRibFrame, tissueChestFrame;
uniform vec3 tissueRibNormal;
uniform vec4 tissueGround;
uniform float tissueUpperLength,tissueSternumLift;
uniform vec2 tissueArmTravel;
uniform vec2 tissueProtraction;
uniform vec2 tissueGather;
uniform mat4 tissueBridge[2];
uniform mat3 tissueBridgeNormalFrame[2];
uniform vec3 tissueBridgeNormal[2];
uniform vec3 tissueBridgeBow[2];
varying vec4 jointSleeveNormal;
float tissueEase(float a,float b,float x){
  float u=clamp((x-a)/(b-a),0.,1.);return u*u*u*(u*(6.*u-15.)+10.);
}
float shoulderBand(vec3 s){
  if(tissueUpperLength<=0.)return 0.;
  float r=abs(s.x);int side=s.x>0.?0:1;
  return tissueArmTravel[side]*tissueEase(.54,1.16,r)*(1.-tissueEase(2.05,2.50,r))*
    tissueEase(-1.1,-.54,s.y)*(1.-tissueEase(.53,.98,s.y))*
    tissueEase(-1.12,-.25,s.z)*(1.-tissueEase(1.02,1.56,s.z))*
    mix(1.,tissueEase(-.52,.09,s.y),tissueProtraction[side]);
}
vec3 constrainChest(vec3 rest,vec3 posed){
  if(tissueUpperLength<=0.)return posed;
  vec3 s=(tissueRestToChest*vec4(rest,1.)).xyz;float r=abs(s.x);
  float edge=-1.31+.89*tissueEase(.16,1.48,r);
  float band=tissueEase(edge-.19,edge+.13,s.y)*(1.-tissueEase(.60,1.05,s.y))*
    tissueEase(-1.69,-.75,s.z)*(1.-tissueEase(1.25,1.70,s.z));
  float core=band*(1.-tissueEase(.48,1.25,r));
  float sling=band*tissueEase(.62,1.20,r)*(1.-tissueEase(1.88,2.15,r))*tissueEase(-.48,.03,s.y);
  vec4 p=vec4(rest,1.);float front=tissueEase(-1.65,-.55,s.z);
  float sleeve=shoulderBand(s);
  int arm=s.x>0.?0:1;
  float cuff=tissueProtraction[arm]*tissueArmTravel[arm]*tissueEase(1.66,2.16,r)*
    tissueEase(-1.05,-.52,s.y)*(1.-tissueEase(-.13,.37,s.y))*
    tissueEase(-.97,-.29,s.z)*(1.-tissueEase(.56,1.05,s.z));
  if(core+sling+sleeve+cuff<.0001)return posed;
  vec3 target=mix((tissueChestFrame*p).xyz,(tissueRibFrame*p).xyz,front);
  float nearFloor=1.-tissueEase(.025*tissueUpperLength,.70*tissueUpperLength,dot(tissueGround,vec4(target,1.)));
  target+=tissueGround.xyz*(tissueSternumLift*nearFloor);
  vec3 delta=posed-target;float span=length(delta),allowance=.046*tissueUpperLength;
  posed-=.985*core*max(0.,1.-allowance/max(span,1.e-9))*delta;
  vec3 n=tissueRibNormal*sign(s.x);float gap=dot(posed-target,n),clearance=.095*tissueUpperLength;
  if(sling>.001)posed-=.79*sling*(gap-clamp(gap,-clearance,clearance))*n;
  if(sleeve>.001){
    int side=s.x>0.?0:1;vec3 normal=tissueBridgeNormal[side];
    vec3 d=(tissueBridge[side]*p).xyz+tissueBridgeBow[side]-posed;
    float dn=dot(d,normal);
    float gathered=tissueGather[side]*tissueEase(-.86,.05,s.y)*(1.-tissueEase(.20,.82,s.y));
    vec3 outward=mix(normal,tissueRibNormal*sign(s.x),.64);
    d=.26*d+normal*(.74*max(0.,dn)+.10*min(0.,dn))+outward*(.64*gathered*min(0.,dn));
    posed+=sleeve*d*inversesqrt(1.+dot(d,d)/pow(.28*tissueUpperLength,2.));
  }
  if(cuff>.001){
    float excess=max(0.,dot(posed-target,n)+.060*tissueUpperLength);
    posed-=n*cuff*min(.035*tissueUpperLength,.50*excess);
  }
  posed-=tissueGround.xyz*min(0.,dot(tissueGround,vec4(posed,1.)));
  return posed;
}
`;

// All distances below are fractions of the shoulder spacing or humerus length
// in the neutral skeleton. A renamed rig can map its bones by anatomical role.
export function createAnatomicalDrive(initialMesh,roles={}){
  let canonicalMesh=null,currentGeometry=null,domain=null,boneMaps=null;
  const ribMatrix=new Matrix4(),chestMatrix=new Matrix4(),inverseBind=new Matrix4();
  const rest=new Vector3(),relative=new Vector3(),target=new Vector3(),temp=new Vector3(),delta=new Vector3();
  const normal=new Vector3(),weights=new Float64Array(6);
  const humeri=[new Matrix4(),new Matrix4()],travel=new Vector2(),bridges=[new Matrix4(),new Matrix4()],bridgeNormals=[new Vector3(),new Vector3()];
  const normalFrames=[new Matrix3(),new Matrix3()];
  const reach=new Vector2(),gather=new Vector2(),bow=[new Vector3(),new Vector3()];
  const ribQ=new Quaternion(),armQ=new Quaternion(),ribScale=new Vector3(),armScale=new Vector3();
  const spanRotation=new Quaternion(),axis=new Vector3(),newAxis=new Vector3(),start=new Vector3(),end=new Vector3();
  const basis=new Matrix4(),unitScale=new Vector3(1,1,1);
  const uniforms={
    tissueRestToChest:{value:new Matrix4()},tissueRibFrame:{value:ribMatrix},tissueChestFrame:{value:chestMatrix},
    tissueRibNormal:{value:new Vector3()},tissueUpperLength:{value:0},
    tissueGround:{value:new Vector4(0,1,0,0)},tissueSternumLift:{value:0},
    tissueArmTravel:{value:travel},tissueBridge:{value:bridges},tissueBridgeNormal:{value:bridgeNormals},
    tissueProtraction:{value:reach},tissueGather:{value:gather},tissueBridgeBow:{value:bow},tissueBridgeNormalFrame:{value:normalFrames}
  };
  const groundUp=new Vector3();

  function initialize(mesh,geometry){
    const position=geometry.attributes.position;
    const owner=mesh.geometry.attributes.position===position?mesh:
      mesh.parent?.children.find(o=>o.isSkinnedMesh&&o.geometry.attributes.position===position);
    if(!owner)return null;
    const bind=owner.skeleton,byName=new Map(bind.bones.map((b,i)=>[normalize(b.name),i]));
    const get=(key,fallback)=>byName.get(normalize(roles[key]??key))??(fallback?byName.get(normalize(roles[fallback]??fallback)):undefined);
    const ids={rib:get('RibCage','Chest'),chest:get('Chest'),shoulderL:get('UpperArmL'),shoulderR:get('UpperArmR'),
      elbow:get('ForearmL'),frontL:get('ForePawL'),frontR:get('ForePawR'),hindL:get('HindPawL'),hindR:get('HindPawR')};
    if(Object.values(ids).some(i=>i===undefined))return null;
    const joint=i=>new Vector3().setFromMatrixPosition(bind.boneInverses[i].clone().invert())
      .applyMatrix4(inverseBind.copy(owner.bindMatrix).invert());
    const left=joint(ids.shoulderL),right=joint(ids.shoulderR),elbow=joint(ids.elbow);
    const origin=midpoint(left,right),lateral=left.clone().sub(right).normalize();
    const fore=midpoint(joint(ids.frontL),joint(ids.frontR)),hind=midpoint(joint(ids.hindL),joint(ids.hindR));
    const forward=fore.sub(hind);forward.addScaledVector(lateral,-forward.dot(lateral)).normalize();
    const up=forward.clone().cross(lateral).normalize();
    if(up.dot(left.clone().sub(elbow))<0)up.negate();
    const radius=.5*left.distanceTo(right),upper=left.distanceTo(elbow);
    if(radius<1e-6||upper<1e-6||up.lengthSq()<.99)return null;
    const spans=[left,right].map((joint,i)=>{
      const sign=i?-1:1;
      const a=joint.clone().addScaledVector(up,.60*upper).addScaledVector(lateral,sign*.22*radius).addScaledVector(forward,.42*upper);
      const b=joint.clone().addScaledVector(up,-.74*upper).addScaledVector(lateral,sign*.33*radius).addScaledVector(forward,.23*upper);
      return {a,b,axis:b.clone().sub(a).normalize(),length:b.distanceTo(a)};
    });
    return {owner,ids,origin,lateral,forward,up,radius,upper,spans,invRadius:1/radius,invUpper:1/upper};
  }

  function material(x,y,z){
    const d=domain;
    relative.set(x,y,z).sub(d.origin);
    const side=relative.dot(d.lateral)*d.invRadius;
    const h=relative.dot(d.up)*d.invUpper,front=relative.dot(d.forward)*d.invUpper,r=Math.abs(side);
    // The lower limit rises laterally. This gives the pectoral attachment an
    // arched edge and leaves the free humerus, elbow and wrist free to move.
    const edge=-1.31+.89*smooth(r,.16,1.48);
    const band=smooth(h,edge-.19,edge+.13)*(1-smooth(h,.60,1.05))*
      smooth(front,-1.69,-.75)*(1-smooth(front,1.25,1.7));
    const core=band*(1-smooth(r,.48,1.25));
    const sideWall=band*smooth(r,.62,1.20)*(1-smooth(r,1.88,2.15))*
      smooth(h,-.48,.03);
    weights[0]=core;weights[1]=sideWall;weights[2]=side;
    weights[3]=smooth(front,-1.65,-.55);
    weights[4]=travel.getComponent(side>0?0:1)*smooth(r,.54,1.16)*(1-smooth(r,2.05,2.50))*
      smooth(h,-1.1,-.54)*(1-smooth(h,.53,.98))*smooth(front,-1.12,-.25)*(1-smooth(front,1.02,1.56))*
      MathUtils.lerp(1,smooth(h,-.52,.09),reach.getComponent(side>0?0:1));
    const arm=side>0?0:1;
    weights[5]=reach.getComponent(arm)*travel.getComponent(arm)*smooth(r,1.66,2.16)*
      smooth(h,-1.05,-.52)*(1-smooth(h,-.13,.37))*smooth(front,-.97,-.29)*(1-smooth(front,.56,1.05));
  }
  function constrain(x,y,z,point){
    if(!domain)return 0;
    material(x,y,z);
    const [core,sling,side,front,sleeve,cuff]=weights;
    if(core+sling+sleeve+cuff<.0001)return 0;
    rest.set(x,y,z);
    target.copy(rest).applyMatrix4(chestMatrix).lerp(temp.copy(rest).applyMatrix4(ribMatrix),front);
    const nearFloor=1-smooth(target.dot(groundUp)+uniforms.tissueGround.value.w,.025*domain.upper,.70*domain.upper);
    target.addScaledVector(groundUp,uniforms.tissueSternumLift.value*nearFloor);
    delta.subVectors(point,target);
    // Preserve small authored strain (including breathing). Excess motion at
    // the chest centre can only be taken up over a short material distance.
    const allowance=.046*domain.upper;
    const length=delta.length(),share=.985*core;
    if(length>allowance)point.addScaledVector(delta,-share*(1-allowance/length));
    // Only the normal component is resisted on the lateral wall. The blade
    // and upper arm can carry the sleeve tangentially along the rib cage.
    if(sling>.001){
      normal.copy(domain.lateral).multiplyScalar(Math.sign(side)).transformDirection(ribMatrix);
      const gap=temp.subVectors(point,target).dot(normal),clearance=.095*domain.upper;
      const excess=gap-Math.max(-clearance,Math.min(clearance,gap));
      point.addScaledVector(normal,-.79*sling*excess);
    }
    if(sleeve>.001){
      const index=side>0?0:1,n=bridgeNormals[index];
      delta.copy(rest).applyMatrix4(bridges[index]).add(bow[index]).sub(point);
      const dn=delta.dot(n);
      const h=relative.dot(domain.up)*domain.invUpper;
      const gathered=gather.getComponent(index)*smooth(h,-.86,.05)*(1-smooth(h,.20,.82));
      normal.copy(uniforms.tissueRibNormal.value).multiplyScalar(Math.sign(side)).lerp(n,.36);
      delta.multiplyScalar(.26).addScaledVector(n,.74*Math.max(0,dn)+.10*Math.min(0,dn))
        .addScaledVector(normal,.64*gathered*Math.min(0,dn));
      point.addScaledVector(delta,sleeve/Math.sqrt(1+delta.lengthSq()/(.28*domain.upper)**2));
    }
    // The outer humeral cuff under load resists lateral expansion while the
    // foreleg extends. Leave the wrist and the forward direction unrestricted.
    if(cuff>.001){
      normal.copy(uniforms.tissueRibNormal.value).multiplyScalar(Math.sign(side));
      const excess=Math.max(0,temp.subVectors(point,target).dot(normal)+.060*domain.upper);
      point.addScaledVector(normal,-cuff*Math.min(.035*domain.upper,.50*excess));
    }
    point.addScaledVector(groundUp,-Math.min(0,point.dot(groundUp)+uniforms.tissueGround.value.w));
    return Math.max(share,.16*sling);
  }
  return {
    update(mesh=initialMesh,geometry=mesh.geometry){
      if(mesh!==canonicalMesh||geometry!==currentGeometry){
        canonicalMesh=mesh;currentGeometry=geometry;domain=initialize(mesh,geometry);boneMaps=null;
        if(domain){
          boneMaps=new Map(mesh.skeleton.bones.map(b=>[normalize(b.name),b]));
          domain.support=[];
          const a=geometry.attributes;
          for(let i=0;i<a.position.count;i+=12){
            rest.fromBufferAttribute(a.position,i);normal.fromBufferAttribute(a.normal,i);
            if(normal.dot(domain.up)>-.32)continue;
            material(rest.x,rest.y,rest.z);
            if(weights[0]>.68)domain.support.push([rest.clone(),weights[3]]);
          }
        }
      }
      uniforms.tissueUpperLength.value=domain?.upper??0;
      if(!domain)return;
      const owner=domain.owner;
      for(const [id,m] of [[domain.ids.rib,ribMatrix],[domain.ids.chest,chestMatrix],[domain.ids.shoulderL,humeri[0]],[domain.ids.shoulderR,humeri[1]]]){
        const bindBone=owner.skeleton.bones[id],current=boneMaps.get(normalize(bindBone.name))??bindBone;
        m.multiplyMatrices(mesh.bindMatrixInverse,current.matrixWorld).multiply(owner.skeleton.boneInverses[id]).multiply(owner.bindMatrix);
      }
      const {lateral,up,forward,origin,invRadius,invUpper}=domain;
      ribMatrix.decompose(temp,ribQ,ribScale);
      for(let i=0;i<2;i++){
        humeri[i].decompose(temp,armQ,armScale);
        const span=domain.spans[i];
        start.copy(span.a).applyMatrix4(ribMatrix);end.copy(span.b).applyMatrix4(humeri[i]);
        newAxis.subVectors(end,start);const ratio=Math.max(.20,newAxis.length()/span.length);
        travel.setComponent(i,Math.max(smooth(ribQ.angleTo(armQ),.15,.74),smooth(Math.abs(Math.log(ratio)),.07,.38)));
        reach.setComponent(i,smooth(newAxis.dot(target.copy(forward).applyQuaternion(ribQ))/span.length,.08,.49));
        // A shortened rib-to-arm span tightens the outer shoulder. Fade
        // through forward reach so the skin can still glide with the blade.
        const gathered=smooth(1-ratio,.07,.32)*(1-reach.getComponent(i));
        gather.setComponent(i,gathered);
        bow[i].copy(forward).addScaledVector(up,.62).normalize().applyQuaternion(ribQ)
          .multiplyScalar(domain.upper*Math.max(0,1-ratio)*.83*reach.getComponent(i));
        newAxis.normalize();axis.copy(span.axis).applyQuaternion(ribQ);
        spanRotation.setFromUnitVectors(axis,newAxis).multiply(ribQ);
        const width=MathUtils.clamp(1/Math.sqrt(ratio),.88,1.12);
        const {x,y,z}=span.axis,along=ratio-width;
        basis.set(width+along*x*x,along*x*y,along*x*z,0,along*y*x,width+along*y*y,along*y*z,0,
          along*z*x,along*z*y,width+along*z*z,0,0,0,0,1);
        bridges[i].compose(temp.set(0,0,0),spanRotation,unitScale).multiply(basis);
        bridges[i].setPosition(temp.copy(start).sub(target.copy(span.a).applyMatrix4(bridges[i])));
        normalFrames[i].getNormalMatrix(bridges[i]);
        bridgeNormals[i].copy(lateral).multiplyScalar(i?-.46:.46).addScaledVector(forward,.76).addScaledVector(up,.45).normalize().applyQuaternion(spanRotation);
      }
      uniforms.tissueRestToChest.value.set(
        lateral.x*invRadius,lateral.y*invRadius,lateral.z*invRadius,-lateral.dot(origin)*invRadius,
        up.x*invUpper,up.y*invUpper,up.z*invUpper,-up.dot(origin)*invUpper,
        forward.x*invUpper,forward.y*invUpper,forward.z*invUpper,-forward.dot(origin)*invUpper,0,0,0,1);
      uniforms.tissueRibNormal.value.copy(lateral).transformDirection(ribMatrix);
      const e=mesh.matrixWorld.elements;
      groundUp.set(e[1],e[5],e[9]);const scale=groundUp.length()||1;groundUp.divideScalar(scale);
      const ground=uniforms.tissueGround.value.set(groundUp.x,groundUp.y,groundUp.z,e[13]/scale);
      // The authored bow can move the rigid sternum through the floor. Lift
      // its supported patch together before projecting any residual contact.
      let low=Infinity;
      for(const [p,front] of domain.support){
        target.copy(p).applyMatrix4(chestMatrix).lerp(temp.copy(p).applyMatrix4(ribMatrix),front);
        low=Math.min(low,target.dot(groundUp)+ground.w);
      }
      uniforms.tissueSternumLift.value=MathUtils.clamp(.005*domain.upper-low,0,.32*domain.upper);
    },
    installChestAttachment(shader){
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader=surfaceProjection+shader.vertexShader;
      shader.fragmentShader='varying vec4 jointSleeveNormal;\n'+shader.fragmentShader.replace('#include <lights_phong_fragment>',`
        if(jointSleeveNormal.w>.001)
          normal=normalize(mix(normal,normalize(jointSleeveNormal.xyz),jointSleeveNormal.w));
        #include <lights_phong_fragment>`);
    },
    guide(i,point){
      const a=currentGeometry?.attributes.position;
      if(a)constrain(a.getX(i),a.getY(i),a.getZ(i),point);
      return point;
    },
    node:constrain,
    coupleShoulders(x,nodes,incident,volumes){
      if(!domain)return;
      domain.coupling??=bindShoulderCoupling(domain,nodes,incident,volumes);
      domain.coupling(x,bridges,travel,gather,bridgeNormals);
    },
    // Used to instrument exactly the same attachment zones as the solver.
    attachment(x,y,z){
      if(!domain)return {core:0,sling:0};
      material(x,y,z);return {core:weights[0],sling:weights[1]};
    },
    ribTarget(x,y,z,out){
      material(x,y,z);rest.set(x,y,z);
      return out.copy(rest).applyMatrix4(chestMatrix).lerp(temp.copy(rest).applyMatrix4(ribMatrix),weights[3]);
    }
  };
}
