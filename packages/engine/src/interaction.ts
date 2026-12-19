import type { InputEvent, FrameEdge, PointerState } from '../../contracts/src/core.ts'
const bounded=(value:number)=>Math.max(-1,Math.min(1,value))
export function createInteraction(){
  const desktopKeys=new Set<string>(),padKeys=new Set<string>(),keys=new Set<string>()
  let edges:FrameEdge[]=[],generation=0,secure=false,lastMove=-Infinity,mouseIntent=false
  let pointer:PointerState={x:0,y:0,buttons:0},deskPointer:PointerState|null=null
  let systemActive=false,pointerActivity=false
  function edge(event:FrameEdge){
    if(edges.length>=96){edges=[];generation++}
    edges.push(event)
  }
  function key(source:Set<string>,code:string,down:boolean){
    if(typeof code!=='string'||!/^\w{1,24}$/.test(code))return
    const before=keys.has(code)
    if(down)source.add(code);else source.delete(code)
    const held=desktopKeys.has(code)||padKeys.has(code)
    if(held===before)return
    if(held)keys.add(code);else keys.delete(code)
    edge({type:'key',code,down:held})
  }
  function reset(){
    desktopKeys.clear();padKeys.clear();keys.clear()
    edges=[];generation++;deskPointer=null;pointer={x:0,y:0,buttons:0};lastMove=-Infinity;mouseIntent=false
    systemActive=false;pointerActivity=false
  }
  return {
    accept(e:InputEvent,now=performance.now()){
      if(e.type==='privacy'){secure=e.value;if(secure)reset();return}
      if(e.type==='reset'){reset();return}
      if(secure)return
      if(e.type==='padReset'){for(const code of padKeys)key(padKeys,code,false);return}
      if(e.type==='key')key(padKeys,e.code,e.down)
      if(e.type==='caps'){
        const next=new Set(e.codes)
        for(const code of desktopKeys)if(!next.has(code))key(desktopKeys,code,false)
        for(const code of next)key(desktopKeys,code,true)
      }
      if(e.type==='pointer'&&Number.isFinite(e.x)&&Number.isFinite(e.y)){
        if(typeof e.systemActive==='boolean')systemActive=e.systemActive
        const previousButtons=pointer.buttons
        pointer={x:bounded(e.x),y:bounded(e.y),buttons:e.buttons&7}
        if(Number.isFinite(e.u)&&Number.isFinite(e.v)){pointer.u=e.u;pointer.v=e.v}
        const contact=e.desk===undefined?pointer:e.desk
        const prev=deskPointer
        deskPointer=contact?{x:bounded(contact.x),y:bounded(contact.y),buttons:contact.buttons&7}:null
        const moved=e.moved??(prev?.x!==deskPointer?.x||prev?.y!==deskPointer?.y)
        if(moved||pointer.buttons!==previousButtons)pointerActivity=true
        if(deskPointer&&(moved||(deskPointer.buttons&~previousButtons)))mouseIntent=true
        if(deskPointer&&(moved||deskPointer.buttons!==(prev?.buttons??0)))lastMove=now
        if((prev?.buttons??0)!==(deskPointer?.buttons??0))edge({type:'buttons',pointer:deskPointer??{...(prev??pointer),buttons:0}})
        if(!deskPointer)lastMove=-Infinity
      }
    },
    frame(skin:string,now=performance.now()){
      const transitions=edges,freshMouse=mouseIntent;edges=[];mouseIntent=false
      const userActive=systemActive||pointerActivity;pointerActivity=false
      return {skin,keys,pointer,deskPointer,transitions,generation,private:secure,mouseIntent:freshMouse,userActive,
        mouseActive:!!deskPointer&&!secure&&(deskPointer.buttons!==0||now-lastMove<650)}
    }
  }
}
