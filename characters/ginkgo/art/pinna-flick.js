import motion from './idle-motion.json' with {type:'json'}

// Apply the authored cartilage/skin deltas over the pose currently owning the ears.
export function bindPinnaFlicks(root){
  const ears=['Ginkgo_Head','Ginkgo_Ear_Fold_L'].map((name,i)=>{
    const mesh=root.getObjectByName(name),rows=motion.ears[i]
    const prefix=i?'Pinna folded ':'Pinna pointed '
    const ids=rows[0].map((_,j)=>mesh.morphTargetDictionary[prefix+(j+1)])
    return {mesh,ids,rows,saved:new Float64Array(ids.length),active:false}
  })
  function sample(rows,p,k){
    const frame=Math.max(0,Math.min(1,p))*(rows.length-1),i=Math.floor(frame)
    return rows[i][k]+(frame-i)*(rows[Math.min(i+1,rows.length-1)][k]-rows[i][k])
  }
  return {
    apply({index,phase,strength,echoPhase=0},gain=1){
      const ear=ears[index],w=ear.mesh.morphTargetInfluences
      ear.ids.forEach((id,k)=>{
        if(!ear.active)ear.saved[k]=w[id]
        w[id]+=.0001*gain*strength*(sample(ear.rows,phase,k)+.64*sample(ear.rows,echoPhase,k))
      })
      ear.active=true
    },
    restore(){
      for(const ear of ears)if(ear.active){
        ear.ids.forEach((id,k)=>{ear.mesh.morphTargetInfluences[id]=ear.saved[k]})
        ear.active=false
      }
    }
  }
}
