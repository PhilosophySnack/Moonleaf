import {Vector3,Quaternion,Euler,MathUtils} from 'three'
import {ginkgoWalk,walkCycle} from '../../packages/engine/src/cat-walk.ts'

const v=()=>new Vector3()
const quat=()=>new Quaternion()
const rotation=(pitch,yaw=0,roll=0)=>quat().setFromEuler(new Euler(pitch,yaw,roll,'YXZ'))
const difference=(a,b)=>v().subVectors(a,b)
const point=b=>b.getWorldPosition(v())

// Work in the neutral standing rig's world axes (+Z forward, +Y up).
// The skin, bind matrices and authored gallop clip stay untouched.
export function bindWalk(root){
  root.updateMatrixWorld(true)
  const saved=[]
  function joint(name){
    const b=root.getObjectByName(name)
    const record={b,p:point(b),q:b.getWorldQuaternion(quat()),local:b.quaternion.clone(),pos:b.position.clone()}
    saved.push(record)
    return record
  }
  const pelvis=joint('Pelvis'),lumbar=joint('Lumbar'),chest=joint('Chest'),neck=joint('Neck'),head=joint('Head')
  const tail=Array.from({length:52},(_,i)=>joint('Caudal'+String(i+1).padStart(2,'0')))
  const legs={}
  for(const side of ['L','R']){
    for(const fore of [true,false]){
      const get=name=>joint(name+side)
      const blade=fore?get('Scapula'):null
      const top=get(fore?'UpperArm':'Thigh'),mid=get(fore?'Forearm':'Shin')
      const hock=fore?null:get('Metatarsus'),foot=get(fore?'ForePaw':'HindPaw')
      const ab=difference(mid.p,top.p),bc=difference((hock??foot).p,mid.p)
      const end=hock?difference(foot.p,hock.p):null
      legs[(fore?'fore':'hind')+side]={blade,top,mid,hock,foot,ab,bc,end,a:ab.length(),b:bc.length()}
    }
  }
  function orient(j,delta){
    const parent=j.b.parent.getWorldQuaternion(quat())
    j.b.quaternion.copy(parent.invert()).multiply(delta).multiply(j.q)
  }
  function translate(j,pos){
    j.b.position.copy(j.b.parent.worldToLocal(pos.clone()))
  }
  function aim(j,rest,direction){
    orient(j,quat().setFromUnitVectors(rest.clone().normalize(),direction.normalize()))
  }
  function place(step,amount){
    const {blade,top,mid,hock,foot,ab,bc,end,a,b}=legs[step.kind+step.side]
    const {sign}=step
    const travel=step.travel*amount,arc=step.arc*amount,height=step.height*amount,pitch=step.pitch*amount
    // Keep a narrow pair of distinct tracks. Unloaded wrists arc outwards.
    const offset=new Vector3(sign*((blade?-.011:-.014)*amount+arc*.010),height,travel)
    const padOffset=new Vector3(0,-foot.p.y,blade?.023:.008)
    const roll=rotation(pitch,0,sign*arc*.045)
    const wrist=foot.p.clone().add(offset).add(padOffset).sub(padOffset.applyQuaternion(roll))
    if(blade){
      const glide=new Vector3(0,.009*arc,.31*travel)
      translate(blade,blade.p.clone().add(glide).add(difference(point(chest.b),chest.p)))
    }
    // A hind limb has a third segment. Fold the hock on the return stroke
    // before solving the hip and knee. Never extend or scale a bone.
    const ankle=hock?rotation(-1.65*travel+.19*arc):null
    const target=hock?wrist.clone().sub(end.clone().applyQuaternion(ankle)):wrist
    const ray=difference(target,point(top.b))
    if(blade&&ray.length()>a+b-.003){
      translate(blade,point(blade.b).addScaledVector(ray,1-(a+b-.003)/ray.length()))
      ray.subVectors(target,point(top.b))
    }
    const d=MathUtils.clamp(ray.length(),Math.abs(a-b)+.0001,a+b-.0001)
    const line=ray.normalize()
    const pole=new Vector3(.055*sign*amount,0,blade?-1:1)
    pole.addScaledVector(line,-pole.dot(line)).normalize()
    const along=(a*a-b*b+d*d)/(2*d)
    const first=line.clone().multiplyScalar(along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)))
    const second=line.multiplyScalar(d).sub(first)
    aim(top,ab,first)
    aim(mid,bc,second)
    if(hock)orient(hock,ankle)
    orient(foot,roll)
  }
  function apply(seconds,amount=1){
    const {feet,hip,shoulder}=walkCycle(ginkgoWalk,seconds)
    const hips=amount*Math.cos(hip),shoulders=amount*Math.cos(shoulder)
    const rise=.0075*amount*Math.cos(2*hip),front=.007*amount*Math.cos(2*shoulder)
    const pitch=.016*amount*Math.sin(2*hip),yaw=.094*amount*Math.sin(hip)
    translate(pelvis,pelvis.p.clone().add(new Vector3(.017*hips,-.009*amount+rise,.004*amount*Math.sin(2*hip))))
    orient(pelvis,rotation(pitch,yaw,-.049*hips))
    orient(lumbar,rotation((rise-front)/.20,.066*(shoulders-hips),-.018*hips))
    orient(chest,rotation(.016*amount*Math.sin(2*shoulder),.069*amount*Math.sin(shoulder),-.052*shoulders))
    orient(neck,rotation(amount*(.052+.022*Math.cos(2*shoulder-.52)),-.04*shoulders))
    orient(head,rotation(amount*(.046+.024*Math.cos(2*shoulder-.9)),-.037*amount*Math.sin(shoulder),-.022*shoulders))
    for(const foot of feet)place(foot,amount)
    // Transport the curled silhouette down the existing chain. The base
    // follows the hips, while the tip trails the change of direction.
    for(let i=0;i<tail.length;i++){
      const u=(i+1)/tail.length,weight=amount*MathUtils.smoothstep(u,0,.48)
      const wave=hip-2.35*u
      orient(tail[i],rotation(pitch+weight*(.071+.06*Math.sin(2*wave)),
        yaw+weight*.21*Math.sin(wave),-.049*hips+weight*.245*Math.cos(wave)))
    }
    return {attention:.42,earLook:.17*amount*Math.sin(shoulder-.45)}
  }
  function restore(){
    for(const {b,local,pos} of saved){b.position.copy(pos);b.quaternion.copy(local)}
  }
  return {apply,restore}
}
