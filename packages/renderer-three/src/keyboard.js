const row = (codes, names) => codes.map((code,index) => [code, names[index]])
const letters = s => [...s].map(c=>['Key'+c,c])
const digits = [...'1234567890'].map(c=>['Digit'+c,c])
const fn = Array.from({length:12},(_,i)=>['F'+(i+1),'F'+(i+1)])
const rows = [
  [['Escape','Esc'],...fn,['PrintScreen','Prt'],['ScrollLock','Scr'],['Pause','Pau']],
  [['Backquote','~'],...digits,...row(['Minus','Equal','Backspace','Insert','Home','PageUp'],['−','=','⌫','Ins','Hm','Pg↑'])],
  [['Tab','Tab'],...letters('QWERTYUIOP'),...row(['BracketLeft','BracketRight','Backslash','Delete','End','PageDown'],['[',']','\\','Del','End','Pg↓'])],
  [['CapsLock','Caps'],...letters('ASDFGHJKL'),...row(['Semicolon','Quote','Enter'],[';',"'","↵"])],
  [['ShiftLeft','⇧'],...letters('ZXCVBNM'),...row(['Comma','Period','Slash','ShiftRight','ArrowUp'],[',','.','/','⇧','↑'])],
  row(['ControlLeft','MetaLeft','AltLeft','Space','AltRight','MetaRight','ContextMenu','ControlRight','ArrowLeft','ArrowDown','ArrowRight'],['Ctrl','◆','Alt','Space','Alt','◆','☰','Ctrl','←','↓','→'])
]
const numpad = [['NumLock','N/'],['NumpadDivide','/'],['NumpadMultiply','×'],['NumpadSubtract','−'],...['7','8','9'].map(n=>['Numpad'+n,n]),['NumpadAdd','+'],...['4','5','6'].map(n=>['Numpad'+n,n]),['NumpadEnter','↵'],...['1','2','3'].map(n=>['Numpad'+n,n]),['NumpadDecimal','.'],['Numpad0','0']]
export const layouts = {pollen:['#f1d26a','#fff5cc','#504632'], sage:['#a4b9a1','#e7efd9','#35473e'], ink:['#48444a','#726d78','#ffeff4']}
export const keycaps = rows.flatMap((keys,r) => {
  const units=keys.map(([id])=>id==='Space'?5.2:['Enter','Backspace','ShiftLeft','ShiftRight'].includes(id)?1.8:1)
  const width=550/units.reduce((a,b)=>a+b,0)
  let x=277
  return keys.map(([code,label],i)=>{const w=units[i]*width;const key={code,label,x:x+w/2,y:908+r*29,w:w-2};x+=w;return key})
}).concat(numpad.map(([code,label],i)=>({code,label,x:849+i%4*27,y:937+Math.floor(i/4)*29,w:24})))
export const byCode = new Map(keycaps.map(k=>[k.code,k]))
// The left-handed board puts the number block to the left of the typing area.
// The low-profile board has square caps with wider gaps and a stepped number row.
const boards = {
  pollen:keycaps,
  sage:keycaps.map(k=>({...k,x:k.x+(k.x>838?-559:115)})),
  ink:keycaps.map(k=>({...k,w:k.w-2,y:k.y+(k.y===908?-4:0)}))
}
export function keyPosition(code,skin){return boards[skin].find(k=>k.code===code)}
export function paintDesk(ctx, skin, pressed, pointer) {
  const [base,face,ink]=layouts[skin]
  function tile(x,y,w,h,r,fill) {ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()}
  const radius=skin==='ink'?5:skin==='sage'?21:16
  tile(263,886,687,202,radius,ink);tile(265,884,683,196,radius,base)
  ctx.font='bold 14px system-ui';ctx.textAlign='center';ctx.textBaseline='middle'
  for (const key of boards[skin]) {
    const down=pressed.has(key.code), top=key.y-12+(down?3:0)
    tile(key.x-key.w/2,top,key.w,24,4,down?ink:face)
    ctx.fillStyle=down?face:ink;ctx.fillText(key.label,key.x,top+12,key.w-1)
  }
  const mx=982+pointer.x*20,my=988+pointer.y*24
  tile(mx-23,my-37,46,76,20,ink);tile(mx-21,my-35,42,70,19,pointer.buttons?base:face)
  tile(mx-3,my-24,6,18,3,ink)
  if(pointer.buttons){tile(mx+(pointer.buttons&1?-13:3),my-22,10,20,5,ink)}
  return {x:mx,y:my}
}
