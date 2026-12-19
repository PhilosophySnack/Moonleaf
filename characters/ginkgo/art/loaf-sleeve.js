import * as THREE from 'three';

const smooth=THREE.MathUtils.smoothstep;
const clamp=THREE.MathUtils.clamp;

// Fit the existing skin at rest under load. Around a folded elbow or wrist,
// perpendicular rings can overlap. Instead carry the seated skin's angular
// coordinates around the joint and intersect each ray with the loaded surface.
export function loafSleeve(arm){
  const {upper,lower,paw}=arm;
  const heelAt=paw.at.clone().lerp(lower.at,.12);
  const restAxis=new THREE.Vector3(),ray=new THREE.Vector3(),point=new THREE.Vector3();
  const sub=new THREE.Vector3(),origin=new THREE.Vector3(),spin=new THREE.Quaternion();
  const shoulder=new THREE.Vector3(),elbow=new THREE.Vector3(),heel=new THREE.Vector3();
  const upperRotation=new THREE.Quaternion(),elbowRotation=new THREE.Quaternion(),foreRotation=new THREE.Quaternion();
  let segments;

  function skinDistance(p){
    let distance=Infinity;
    for(const s of segments){
      sub.subVectors(p,s.origin);
      const h=clamp(sub.dot(s.axis),0,s.length);
      const next=sub.addScaledVector(s.axis,-h).length()-s.radius-h*s.taper;
      const overlap=Math.max(.032-Math.abs(distance-next),0);
      distance=Math.min(distance,next)-overlap*overlap/.128;
    }
    return distance;
  }

  return {
    material(p,buffer,index){
      p.toArray(buffer,index);
      const along=clamp((lower.at.y-p.y)/(lower.at.y-paw.at.y),0,1);
      buffer[index+3]=p.y>lower.at.y?-clamp((p.y-lower.at.y)/(upper.at.y-lower.at.y),0,1):smooth(along,.15,.93);
      // Track the skin correction with the lower arm, wrist, palm and digits.
      const distal=smooth(p.z-paw.at.z,-.020,.094)*(1-smooth(p.y,.055,.153));
      return .47*along+.53*distal;
    },
    pose(){
      upper.b.getWorldPosition(shoulder);
      lower.b.getWorldPosition(elbow);
      const wrist=paw.b.getWorldPosition(new THREE.Vector3());
      const palm=arm.digits.getWorldPosition(new THREE.Vector3());
      const tip=arm.digits.localToWorld(new THREE.Vector3().fromArray(arm.digits.userData.tip));
      heel.copy(wrist).lerp(elbow,.12);
      foreRotation.copy(lower.b.getWorldQuaternion(spin)).multiply(lower.world.clone().invert());
      upperRotation.copy(upper.b.getWorldQuaternion(spin)).multiply(upper.world.clone().invert());
      elbowRotation.copy(upperRotation).slerp(foreRotation,.5);
      const knots=[shoulder,elbow,wrist,palm,tip],radii=[.087,.069,.058,.048,.023];
      function section(start,end,radius,endRadius){
        const axis=end.clone().sub(start),length=axis.length();
        return {origin:start,axis:axis.divideScalar(length),length,radius,taper:(endRadius-radius)/length};
      }
      segments=knots.slice(1).map((end,i)=>section(knots[i],end,radii[i],radii[i+1]));
      // The skin spans the inside of the flexed elbow. Both ends of this
      // tissue patch move with the adjacent bones, away from the outer arc.
      segments.push(section(elbow.clone().lerp(shoulder,.53),elbow.clone().lerp(wrist,.60),.063,.052));
    },
    point(buffer,index,out){
      const u=buffer[index+3];
      restAxis.lerpVectors(lower.at,u<0?upper.at:heelAt,Math.abs(u));
      spin.copy(elbowRotation).slerp(u<0?upperRotation:foreRotation,Math.abs(u));
      ray.fromArray(buffer,index).sub(restAxis).applyQuaternion(spin).normalize();
      origin.lerpVectors(elbow,u<0?shoulder:heel,Math.abs(u));
      let lo=0,hi=.42;
      for(let i=0;i<13;i++){
        const mid=(lo+hi)*.5;
        point.copy(origin).addScaledVector(ray,mid);
        if(skinDistance(point)<0)lo=mid;else hi=mid;
      }
      return out.copy(origin).addScaledVector(ray,(lo+hi)*.5);
    }
  };
}
