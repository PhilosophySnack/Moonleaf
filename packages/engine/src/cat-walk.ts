
// Lateral sequence. A hind foot lands shortly before the forefoot on
// the same side. A full cycle is measured between two left hind contacts.
export const ginkgoWalk={period:1.60,stride:.397,stance:.68,lag:.228,foreLift:.062,hindLift:.052}
export const huangyueWalk={period:1.36,stride:.222,stance:.71,lag:.247,foreLift:.045,hindLift:.036}

const tau=2*Math.PI
const wrap=(t:number)=>t-Math.floor(t)
export function walkCycle(profile:typeof ginkgoWalk,seconds:number){
  const {period,stride,stance,lag}=profile
  const phase=wrap(seconds/period)
  function step(kind:'fore'|'hind',side:'L'|'R',start:number){
    const u=wrap(phase-start)
    const swing=Math.max(0,(u-stance)/(1-stance))
    // On the virtual ground the supporting pad travels backwards at exactly
    // stride / period. Match both its speed and acceleration at toe-off and
    // landing with a quintic return, with the toes unfurling before contact.
    const reach=swing**3*(10+swing*(-15+6*swing))
    const arc=16*swing*swing*(1-swing)*(1-swing)
    const fore=kind==='fore'
    return {kind,side,sign:side==='L'?1:-1,support:u<stance,arc,
      travel:stride*(stance/2-u+reach),
      height:arc*(fore?profile.foreLift:profile.hindLift)*(1.12-.24*swing),
      pitch:arc*((fore?.19:.13)+.32*Math.cos(Math.PI*swing))}
  }
  // Move towards the loaded side, letting the shoulder girdle and pelvis
  // take weight at their own phases instead of bouncing the root four times.
  const hip=tau*(phase-stance/2),shoulder=hip-tau*lag
  return {phase,hip,shoulder,feet:[
    step('hind','L',0),step('fore','L',lag),
    step('hind','R',.5),step('fore','R',.5+lag)
  ]}
}
