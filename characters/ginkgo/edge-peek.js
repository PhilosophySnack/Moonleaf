import {MathUtils,Quaternion,Vector3} from 'three'
import {createEdgeEars} from './edge-ears.js'
import {bindPinnaFlicks} from './art/pinna-flick.js'

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
const q=()=>new Quaternion()
const world=b=>b.getWorldPosition(v())
const orientation=b=>b.getWorldQuaternion(q())
const turns={bottom:0,left:Math.PI/2,right:-Math.PI/2,top:Math.PI}

// Capture the approved seated bind. Bend the two original limb chains towards
// separate grips; the bent toes hang over the lip while the elbow stays behind it.
export function bindEdgePeek(root,random=Math.random){
  const earMotion=createEdgeEars(random),pinna=bindPinnaFlicks(root)
  let beats=[]
  const orient=(b,worldQ)=>b.quaternion.copy(orientation(b.parent).invert().multiply(worldQ))
  const limbs=['L','R'].map((side,i)=>{
    const glide=root.getObjectByName('ShoulderGlide'+side)
    const [upper,lower,paw]=['UpperArm','Forearm','ForePaw'].map(n=>root.getObjectByName(n+side))
    const ab=world(lower).sub(world(upper)),bc=world(paw).sub(world(lower))
    return {glide,glideRest:glide.position.clone(),parentInverse:orientation(glide.parent).invert(),
      upper,lower,paw,ab,bc,a:ab.length(),b:bc.length(),sign:i?-1:1,
      upperQ:orientation(upper),lowerQ:orientation(lower),pawQ:orientation(paw),
      rest:world(paw),saved:[upper,lower,paw].map(b=>b.quaternion.clone())}
  })
  const tail=root.getObjectByName('tail_01'),tailRest=tail.quaternion.clone()
  const from=v(),fromQ=q(),toQ=q(),lastCamera=v()
  const releaseBones=limbs.flatMap(l=>[l.glide,l.upper,l.lower,l.paw]).map(b=>({b,gripP:b.position.clone(),gripQ:b.quaternion.clone(),baseP:v(),baseQ:q()}))
  const returnP=v(),returnQ=q()
  const deskPosition=v(),deskScale=v(),deskRotation=q(),turn=q()
  let desk=null
  const chest=root.getObjectByName('Chest'),edgePivot=world(chest),pivot=v()
  const startOffset=v(),endOffset=v(),inverse=q()
  // Interpolating the eye in world space swings the haunches through an
  // unrelated edge when the view turns. Blend the offset in screen axes.
  function blendView(camera,position,rotation,amount){
    chest.getWorldPosition(pivot)
    startOffset.copy(from).sub(edgePivot).applyQuaternion(inverse.copy(fromQ).invert())
    endOffset.copy(position).sub(pivot).applyQuaternion(inverse.copy(rotation).invert())
    camera.quaternion.slerpQuaternions(fromQ,rotation,amount)
    camera.position.lerpVectors(startOffset,endOffset,amount).applyQuaternion(camera.quaternion).add(pivot)
  }
  let returnHalf=0
  let fromHalf=.68,side='bottom',clock=0
  function begin(camera,edge){
    earMotion.reset(edge);beats=[]
    side=edge;clock=0;from.copy(camera.position);fromQ.copy(camera.quaternion);fromHalf=camera.top
    toQ.setFromAxisAngle(v(0,0,1),turns[side])
  }
  return {begin,apply(camera,dt){
    clock+=dt
    beats=earMotion.advance(dt)
    for(const beat of beats)pinna.apply(beat)
    const blend=MathUtils.smootherstep(clock,0,.55)
    // The near edge is a plane through the wrists. All four views use the same
    // lengths and contact height, even when the screen's long axis changes.
    const half=.57,aspect=704/535,horizontal=side==='left'||side==='right'
    const h=half*(horizontal?aspect:1),lip=.615
    lastCamera.set(0,lip+h+.020*Math.sin(Math.PI*blend),2.5)
    blendView(camera,lastCamera,toQ,blend)
    camera.top=MathUtils.lerp(fromHalf,half,blend)+(horizontal?.04*Math.sin(Math.PI*blend):0);camera.bottom=-camera.top
    camera.right=camera.top*aspect;camera.left=-camera.right
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    for(const [i,leg] of limbs.entries()){
      const {upper,lower,paw,a,b,sign}=leg
      const grip=MathUtils.smootherstep(clock,i*.075,.42+i*.075)
      leg.glide.position.copy(leg.glideRest).add(v(.036*sign,.068,.022).applyQuaternion(leg.parentInverse).multiplyScalar(grip))
      const goal=v(.271*sign,.687+.004*i,-.135).lerp(leg.rest,1-grip)
      const line=goal.sub(world(upper)),d=MathUtils.clamp(line.length(),Math.abs(a-b)+.001,a+b-.001)
      line.normalize()
      const pole=v(sign*.51,-.36,-1)
      pole.addScaledVector(line,-line.dot(pole)).normalize()
      const along=(a*a-b*b+d*d)/(2*d)
      const arm=line.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
      const aim=(bone,rest,direction,base)=>orient(bone,q().setFromUnitVectors(rest.clone().normalize(),direction.normalize()).multiply(base))
      aim(upper,leg.ab,arm.clone(),leg.upperQ)
      aim(lower,leg.bc,line.multiplyScalar(d).sub(arm),leg.lowerQ)
      orient(paw,q().setFromAxisAngle(v(1,0,0),.16*grip).multiply(leg.pawQ))
    }
    // Tuck the tail below the ledge along with the haunches.
    tail.rotateOnAxis(v(1,0,0),1.55*blend)
    for(const r of releaseBones){r.gripP.copy(r.b.position);r.gripQ.copy(r.b.quaternion)}
    return {attention:.72,curious:.58,earInterest:.38,tilt:.045*Math.sin(clock*1.5),pitch:.025,eyeX:0,eyeY:0}
  },leave(camera){
    from.copy(camera.position);fromQ.copy(camera.quaternion);fromHalf=camera.top
  },release(camera,age,visibleDesk=null){
    const w=1-MathUtils.smootherstep(age,0,.34)
    const fading=1-MathUtils.smootherstep(age,0,.14)
    if(fading>0)for(const beat of beats)pinna.apply(beat,fading)
    returnP.copy(camera.position);returnQ.copy(camera.quaternion);returnHalf=camera.top
    blendView(camera,returnP,returnQ,1-w)
    const horizontal=side==='left'||side==='right'
    camera.top=MathUtils.lerp(returnHalf,fromHalf,w)+(horizontal?.04*Math.sin(Math.PI*w):0);camera.bottom=-camera.top
    camera.right=camera.top*704/535;camera.left=-camera.right
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    // Keep the desk in its usual screen coordinates while the cat turns.
    desk=visibleDesk
    if(desk){
      deskPosition.copy(desk.position);deskScale.copy(desk.scale);deskRotation.copy(desk.quaternion)
      turn.copy(camera.quaternion).multiply(inverse.copy(returnQ).invert())
      const scale=camera.top/returnHalf
      desk.position.sub(returnP).applyQuaternion(turn).multiplyScalar(scale).add(camera.position)
      desk.scale.multiplyScalar(scale);desk.quaternion.premultiply(turn)
    }
    for(const r of releaseBones){
      r.baseP.copy(r.b.position);r.baseQ.copy(r.b.quaternion)
      r.b.position.lerp(r.gripP,w);r.b.quaternion.slerp(r.gripQ,w)
    }
  },restoreRelease(camera){
    if(desk){
      desk.position.copy(deskPosition);desk.scale.copy(deskScale);desk.quaternion.copy(deskRotation)
      desk=null
    }
    pinna.restore()
    for(const r of releaseBones){r.b.position.copy(r.baseP);r.b.quaternion.copy(r.baseQ)}
    camera.position.copy(returnP);camera.quaternion.copy(returnQ)
    camera.top=returnHalf;camera.bottom=-returnHalf;camera.right=returnHalf*704/535;camera.left=-camera.right
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
  },restore(){
    pinna.restore()
    for(const leg of limbs){
      leg.glide.position.copy(leg.glideRest)
      leg.upper.quaternion.copy(leg.saved[0]);leg.lower.quaternion.copy(leg.saved[1]);leg.paw.quaternion.copy(leg.saved[2])
    }
    tail.quaternion.copy(tailRest);root.updateMatrixWorld(true)
  }}
}
