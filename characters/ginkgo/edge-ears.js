// Indices follow the artwork: pointed ear first, folded ear second.
export function createEdgeEars(random=Math.random){
  let time=0,next=Infinity,lead=0,first=true,beats=[]
  return {
    reset(side){
      time=0;next=.70+.18*random();first=true;beats=[]
      lead=side==='left'?0:side==='right'?1:Number(random()>=.5)
    },
    advance(dt){
      const before=time
      time+=dt
      if(time>=next){
        if(!first && random()<.72)lead=1-lead
        const strength=.91+.19*random()
        beats=[{index:lead,start:next,duration:.51+.11*random(),strength}]
        if(first || random()<.56){
          beats.push({index:1-lead,start:next+.22+.12*random(),duration:.49+.09*random(),strength:strength*(.59+.14*random())})
        }
        first=false
        const last=beats.at(-1)
        next=last.start+last.duration+1.5+1.65*random()
      }
      return beats.filter(b=>time>=b.start && time<b.start+b.duration).map(b=>({
        index:b.index,strength:b.strength,phase:(time-b.start)/b.duration,
        onset:b.start>before,offset:b.start-before
      }))
    }
  }
}
