// Static ink and brass scenery. Paint only on resize or a change of palette.
export function landscape(canvas: HTMLCanvasElement, design:number, day:boolean) {
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w || !h)return
  const ratio=Math.min(2,window.devicePixelRatio || 1)
  canvas.width=w*ratio
  canvas.height=h*ratio
  const c=canvas.getContext('2d')!
  c.scale(ratio,ratio)
  let seed=1083+719*design
  function random(){seed=seed*16807%2147483647;return seed/2147483647}
  const grad=c.createLinearGradient(0,0,0,h)
  const shades=day?[
    ['#e8decb','#fff8ed','#f1e1c4','#dcc2a0'],
    ['#d8deec','#f9f6f0','#e1d9dd','#a8a8bd'],
    ['#d4e2db','#fbf8ee','#d6ded0','#9eaead']
  ]:[
    ['#171827','#202037','#574051','#191825'],
    ['#111a2e','#1e2944','#494c76','#10172c'],
    ['#0e1c27','#192936','#3c5764','#101827']
  ]
  const colors=shades[design]
  ;[0,.48,.88,1].forEach((p,i)=>grad.addColorStop(p,colors[i]))
  c.fillStyle=grad
  c.fillRect(0,0,w,h)
  const halo=(x:number,y:number,rx:number,ry:number,color:string)=>{
    c.save()
    c.translate(x,y)
    c.scale(rx,ry)
    const g=c.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,color)
    g.addColorStop(1,color.slice(0,7)+'00')
    c.fillStyle=g
    c.fillRect(-1,-1,2,2)
    c.restore()
  }
  halo(w*.54,h*.93,w*.9,h*.29,day?'#fff8e9bb':['#ffcf9299','#eed5ff89','#f6e3b07e'][design])
  // Stars are deliberately quiet behind the moving silverwork.
  for(let i=0;i<196;i++){
    const x=w*random(),y=h*random()*.9
    const a=random(),size=.27+random()**5*.97
    if(Math.abs(x/w-.5)<.30 && y/h<.75 && a>.51) continue
    c.globalAlpha=(.18+.68*a)*(day?.56:1)
    c.fillStyle=day?'#916229':i%3===0?'#fbe0ad':'#c9d2f6'
    if(a>.95 && (x/w<.24||x/w>.76)){
      const r=size*4
      c.beginPath()
      c.moveTo(x-r,y);c.quadraticCurveTo(x,y,x,y-r*1.35)
      c.quadraticCurveTo(x,y,x+r,y);c.quadraticCurveTo(x,y,x,y+r*1.35)
      c.quadraticCurveTo(x,y,x-r,y);c.fill()
      halo(x,y,r*2,r*2,day?'#d4a24c55':'#ffdb9260')
    }else{
      c.beginPath();c.arc(x,y,size,0,Math.PI*2);c.fill()
    }
  }
  c.globalAlpha=1
  const horizon=h*.858
  const edge=Math.min(h*.24,w*.33)
  const peaks=(layer:number)=>{
    const off=random()*20
    const height=(x:number)=>{
      const u=x/w
      const steep=(2*Math.abs(u-.49))**1.6
      const b=Math.sin(10*u+off)+.42*Math.sin(27*u+off)+.19*Math.cos(58*u-off)+.07*Math.cos(120*u)
      return horizon + edge*(.21*layer-.04-.14*b-steep*(.58-.04*layer))
    }
    const g=c.createLinearGradient(0,horizon-edge*.47,0,h)
    g.addColorStop(0,day?['#8f819144','#74728d69','#49596796','#344957bf'][layer]:['#191d3c6e','#191c3aaa','#161a2ced','#0d1121'][layer])
    g.addColorStop(1,day?'#f4f2edaa':['#9386a2','#615978','#3d4158','#111427'][layer])
    c.fillStyle=g
    c.beginPath();c.moveTo(-5,h+10)
    for(let x=-5;x<=w+5;x+=1.3)c.lineTo(x,height(x)+random()*1.8)
    c.lineTo(w+5,h+10);c.closePath();c.fill()
    if(!layer)return
    for(let x=0;x<w;){
      const y=height(x)
      const sz=edge*(.02+random()**3*.07)*layer*(.4+Math.abs(x/w-.5)*1.5)
      c.beginPath()
      c.moveTo(x,y-sz)
      for(let k=1;k<=6;k++){
        const v=k/6
        c.lineTo(x+sz*v*.18,y-sz+v*sz)
        c.lineTo(x+sz*v*.074,y-sz+(v-.04)*sz)
      }
      c.lineTo(x,y+2)
      for(let k=6;k>0;k--){
        const v=k/6
        c.lineTo(x-sz*v*.2,y-sz+v*sz)
        c.lineTo(x-sz*v*.08,y-sz+(v-.04)*sz)
      }
      c.fill()
      x+=.8+random()*(.6+sz*.16)
    }
    if(layer<3)halo(w*.43,horizon+layer*edge*.135,.69*w,.074*h,day?'#fff6eacf':'#fce5ff35')
  }
  for(let layer=0;layer<4;layer++)peaks(layer)
  // A scattering of warm pinpoints in the valley.
  for(let i=0;i<47;i++){
    const x=w*(.07+.86*random()), y=h*(.89+.09*random()-.105*Math.abs(x/w-.5))
    c.globalAlpha=.25+random()*.69
    const r=.33+random()*.86
    halo(x,y,r*5,r*4,day?'#ffea80a4':'#ffbc466e')
    c.fillStyle=day?'#fff4be':'#ffe4ad'
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
  }
  c.globalAlpha=1
  // Fine paper grain avoids banding in the sky at low brightness.
  const pixels=c.getImageData(0,0,canvas.width,canvas.height)
  for(let i=0;i<pixels.data.length;i+=4){
    const n=(random()-.5)*6
    pixels.data[i]+=n;pixels.data[i+1]+=n;pixels.data[i+2]+=n
  }
  c.putImageData(pixels,0,0)
}
