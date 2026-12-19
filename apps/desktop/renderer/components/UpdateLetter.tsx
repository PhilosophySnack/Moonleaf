import type {Box} from '@contracts'
import crescentLetter from '@assets/crescent-letter.png'
import './updates.css'

export function Envelope() {
  return <img className="crescent-letter" src={crescentLetter} alt="" draggable={false} />
}

export function UpdateLetter({box,label,onRead}:{box:Box;label:string;onRead:()=>void}) {
  return <button aria-label={label} title={label} className="update-letter" onClick={onRead}
    style={{left:box.x,top:box.y,width:box.width,height:box.height,fontSize:box.width*.20}}>
    <Envelope/>
  </button>
}
