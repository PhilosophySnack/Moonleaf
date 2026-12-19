import type { FrameInput } from '../../contracts/src/core.ts'
type Activity=Pick<FrameInput,'private'|'userActive'|'mouseIntent'|'mouseActive'|'pointer'|'keys'|'transitions'>
// Each character supplies sequences of its own actions and advances them at
// their authored endpoints. Desktop activity always takes this decision first.
export function createIdlePlayback(sequences:readonly string[][],random=Math.random){
  let quiet=0,nextCheck=60,sequence:string[]|null=null,index=0,last:string[]|null=null
  let bag:string[][]=[]
  function reset(){
    const wasPlaying=sequence!==null
    sequence=null;index=0;quiet=0;nextCheck=60
    return wasPlaying?'rest':null
  }
  function next(){
    if(sequence&&++index<sequence.length)return sequence[index]
    return reset()
  }
  function advance(seconds:number,input:Activity,busy=false){
    if(busy||input.private||input.userActive||input.mouseIntent||input.mouseActive||
      input.pointer.buttons||input.keys.size||input.transitions.length)return reset()
    if(sequence)return null
    quiet+=seconds
    if(quiet<nextCheck)return null
    nextCheck=quiet+20
    if(random()>=.5)return null
    if(!bag.length)bag=sequences.slice()
    const choices=bag.length>1?bag.filter(item=>item!==last):bag
    sequence=choices[Math.floor(random()*choices.length)]
    bag.splice(bag.indexOf(sequence),1);last=sequence;index=0
    return sequence[0]
  }
  return {advance,next,reset,get playing(){return sequence!==null},get quiet(){return quiet}}
}
