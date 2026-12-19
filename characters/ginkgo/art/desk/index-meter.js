// Source: model library, outputs/anatomy/index-meter/model.js
import * as T from "three";

const PI=Math.PI, lerp=T.MathUtils.lerp, clamp=T.MathUtils.clamp;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const tau=2*PI, sgnpow=(x,n)=>Math.sign(x)*Math.pow(Math.abs(x),n);
// Keyboard Study uses four sRGB swatches per material and interpolates them in display space.
function finish(swatches) {
  return new T.ShaderMaterial({
    uniforms: { tones: { value: swatches.map(hex => new T.Color().setHex(hex, T.LinearSRGBColorSpace)) } },
    vertexShader: `
      varying vec3 surfaceNormal;
      void main() {
        surfaceNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 tones[4];
      varying vec3 surfaceNormal;
      void main() {
        vec3 n = normalize(surfaceNormal);
        if (!gl_FrontFacing) n = -n;
        vec3 light = normalize(mat3(viewMatrix) * vec3(-0.20, 0.94, -0.24));
        float f = clamp((0.58 + 0.47 * dot(n, light)) * 3.0, 0.0, 2.9999);
        int i = int(f);
        gl_FragColor = vec4(mix(tones[i], tones[i+1], fract(f)), 1.0);
      }`
  });
}
const m = {
  cream: finish([0xc9c6c3, 0xdddada, 0xf2f0ef, 0xffffff]),
  key: finish([0xc6c3c1, 0xd9d7d6, 0xecebea, 0xf7f7f7]),
  shell: finish([0xb9b5b2, 0xd0ccc9, 0xe5e1df, 0xfffefc]),
  base: finish([0xb5b2b1, 0xcac7c6, 0xdedbd9, 0xefedeb]),
  seam: finish([0x8c8988, 0xa9a6a5, 0xc3c0bf, 0xd2cfcd]),
  trim: finish([0xa8a5a5, 0xbfbcbb, 0xd6d3d2, 0xe8e6e4]),
  steel: finish([0x888584, 0xaaa7a5, 0xcecbca, 0xe4e1df]),
  wine: finish([0x431828, 0x63253a, 0x80374e, 0x9c5062]),
  wineCut: finish([0x492231, 0x5e2a3c, 0x843d53, 0xa7576b]),
  rubber: finish([0xa7a4a5, 0xbebcbc, 0xd3d0d0, 0xe7e5e3]),
  optic: finish([0x514c52, 0x68626a, 0x817a7e, 0x9d969c]),
};
const printed = (map, options = {}) => new T.MeshBasicMaterial({ map, ...options });

function geometry(n,k,sample,{reverse=false,normal:normalAt}={}){
  const positions=[],uv=[],indices=[],normals=[];
  for(let i=0;i<=n;i++)for(let j=0;j<=k;j++){
    const u=i/n,v=j/k,p=sample(u,v);
    positions.push(p.x,p.y,p.z);uv.push(u,v);
    if(normalAt){const a=normalAt(u,v);normals.push(a.x,a.y,a.z);}
  }
  for(let i=0;i<n;i++)for(let j=0;j<k;j++){
    const a=i*(k+1)+j,b=a+k+1,c=b+1,d=a+1;
    indices.push(...(reverse?[a,c,b,a,d,c]:[a,b,c,a,c,d]));
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  if(normalAt)geo.setAttribute("normal",new T.Float32BufferAttribute(normals,3));else geo.computeVertexNormals();
  return geo;
}
function put(group,geo,material,name){
  const obj=new T.Mesh(geo,material);obj.name=name;group.add(obj);return obj;
}
const sheet=(g,n,k,fn,material,name,options)=>put(g,geometry(n,k,fn,options),material,name);
function cylinder(g,r1,r2,h,position,material,name,orientation="y",segments=64){
  const obj=put(g,new T.CylinderGeometry(r1,r2,h,segments,1),material,name);
  obj.position.copy(position);if(orientation==="x")obj.rotation.z=-PI/2;return obj;
}
function tex(w,h,draw){
  const c=document.createElement("canvas");c.width=w;c.height=h;
  const ctx=c.getContext("2d");draw(ctx,w,h);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
function smoothCorners(t,q){
  let u=(q+1)/2;
  const rt=.145,ru=.22,a=clamp(1-Math.min(t,1-t)/rt,0,1),b=clamp(1-Math.min(u,1-u)/ru,0,1);
  if(a&&b){t+=(t<.5?1:-1)*rt*a*(1-Math.sqrt(1-.5*b*b));u+=(u<.5?1:-1)*ru*b*(1-Math.sqrt(1-.5*a*a));}
  return [t,2*u-1];
}
export function shellPoint(t,q){
  const [s,u]=smoothCorners(t,q),r=Math.abs(u),wave=Math.sin(PI*s);
  const width=27+7.2*wave-3.2*Math.exp(-(((s-.37)/.16)**2))+1.9*s;
  const x=u*width+(u<0?2.4*r*r*Math.exp(-(((s-.40)/.18)**2)):0);
  const z=lerp(-59.7+10.7*r**3.4,60.4-13.3*r**3.1,s);
  const crest=12.6+5.8*s+24.5*Math.sin(PI*s**1.20)**1.08;
  const y=crest-(3.6+7.1*wave)*r**2.75-.85*u*wave;
  return V(x,y,z);
}
function surfaceNormal(t,q){
  const e=.0003;
  return shellPoint(clamp(t+e,0,1),q).sub(shellPoint(clamp(t-e,0,1),q))
    .cross(shellPoint(t,clamp(q+e,-1,1)).sub(shellPoint(t,clamp(q-e,-1,1)))).normalize();
}
function capPatch(g,n,k,map,material,name,drop=0){
  const fn=(u,v)=>{const [t,q]=map(u,v),p=shellPoint(t,q);p.y-=typeof drop==="function"?drop(t,q):drop;return p;};
  return sheet(g,n,k,fn,material,name,{normal:(u,v)=>surfaceNormal(...map(u,v))});
}
const split=q=>.480+.037*q+.048*q*q;
const rear=(a,q)=>lerp(split(q)+.0035,1,a);
const perimeter=(u)=>{
  const v=Math.min(u*4,4-1e-12),i=Math.floor(v),w=v-i;
  return i===0?[0,2*w-1]:i===1?[w,1]:i===2?[1,1-2*w]:[1-w,-1];
};
const floorBand=(t,q)=>5.4+1.1*Math.sin(PI*t)+.65*t;
const underKey=(t,q)=>3.17+2.3*Math.max(0,1-t/split(q));
function skirtPoint(t,q,fraction){
  const p=shellPoint(t,q),base=floorBand(t,q),curve=Math.sin(PI*fraction);
  // Deep thumb relief is cut into the wall, with the underside flaring back out.
  const relief=(1.55+4.4*Math.exp(-(((t-.41)/.20)**2))*(q<0?1:.62))*Math.abs(q)**2;
  p.x*=.977+.023*fraction;p.x-=Math.sign(q)*relief*curve;
  p.z*=.967+.032*fraction;
  p.y=lerp(base,p.y-underKey(t,q),fraction);return p;
}
function ringSurface(g,samples,fn,material,name,reverse=true,rows=5){
  return sheet(g,samples,rows,(u,v)=>fn(...perimeter(u),v),material,name,{reverse});
}
// Draw only mould edges. The many patches that make up the palm share a single outline.
function hairline(group,sample,name,opacity=.33){
  const points=Array.from({length:384},(_,i)=>sample(i/384));
  const line=new T.LineLoop(new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({color:0xb4afad,transparent:true,opacity,depthWrite:false}));
  line.name=name;line.raycast=()=>{};group.add(line);
}
const reversePerimeterUV=(map,u)=>map(...perimeter(u).map((x,i)=>i===1?(x+1)/2:x));

function keyInner(t){
  const x=(t-.261)/.10;
  const slot=Math.abs(x)<1?5.6*Math.pow(1-Math.abs(x)**3.4,.32):0;
  return (.36+slot)/(27+6*Math.sin(Math.PI*t));
}
function keyMap(side,a,b){
  const u=side<0?1-b:b;
  let q=side*u,t=0;
  for(let i=0;i<3;i++){t=a*(split(q)-.0035);q=side*lerp(keyInner(t),.993,u);}
  return [t,q];
}
function key(g,side){
  const name=side<0?"left":"right",w=new T.Group();w.name=name+" button";g.add(w);
  const pivot=V(0,34,2.7);
  // Roll the key shoulder between an inset top and the full key footprint.
  const inset=(v,margin)=>lerp(margin,1-margin,v);
  const top=(u,v)=>keyMap(side,inset(u,.016),inset(v,.032));
  capPatch(w,98,34,top,m.key,name+" key crown");
  const full=(u,v)=>keyMap(side,u,v);
  function shoulder(p,h){
    const angle=(1-h)*PI/2, k=Math.sin(angle);
    const [tu,qu]=reversePerimeterUV(top,p), [tv,qv]=reversePerimeterUV(full,p);
    const point=shellPoint(lerp(tu,tv,k),lerp(qu,qv,k));
    point.y-=.78*(1-Math.cos(angle));return point;
  }
  sheet(w,384,12,shoulder,m.key,name+" rounded shoulder",{reverse:true});
  sheet(w,384,3,(p,h)=>{
    const point=shoulder(p,0);point.y-=1.47*(1-h);return point;
  },m.key,name+" sidewall",{reverse:true});
  const under=m.seam.clone();under.side=T.DoubleSide;
  capPatch(w,48,18,full,under,name+" key underside",2.25);
  hairline(w,p=>shoulder(p,.29),name+" shoulder outline",.25);
  for(const mesh of w.children){mesh.geometry.translate(-pivot.x,-pivot.y,-pivot.z);mesh.userData.key=name;}
  w.position.copy(pivot);return w;
}
// The aperture is cut out of the palm surface. The dial floor, lens and bezel share its boundary.
const gauge={a:.49,halfA:.121,q:-.07,halfQ:.445};
const exp=3.25;
function gaugeAt(dx,dy,offset){
  const a=gauge.a+gauge.halfA*dy,q=gauge.q+gauge.halfQ*dx,t=rear(a,q);
  return shellPoint(t,q).addScaledVector(surfaceNormal(t,q),offset);
}
function rimPoint(angle,scale,offset){
  return gaugeAt(scale*sgnpow(Math.cos(angle),2/exp),scale*sgnpow(Math.sin(angle),2/exp),offset);
}
function bezel(g,inner,outer,h1,h2,material,name){
  return sheet(g,132,3,(u,v)=>rimPoint(tau*u,lerp(inner,outer,v),lerp(h1,h2,v)),material,name);
}
function palm(g){
  const low=gauge.a-gauge.halfA, high=gauge.a+gauge.halfA;
  const patch=(n,k,fn)=>capPatch(g,n,k,(u,v)=>{const [a,q]=fn(u,v);return [rear(a,q),q];},m.cream,"porcelain palm body");
  for(const side of [-1,1]){
    const width=v=>side<0?lerp(-1,gauge.q,v):lerp(gauge.q,1,v);
    patch(30,40,(u,v)=>[u*low,width(v)]);patch(36,40,(u,v)=>[lerp(high,1,u),width(v)]);
    patch(68,40,(u,v)=>{
    const y=-Math.cos(PI*u),radius=gauge.halfQ*Math.max(0,1-Math.abs(y)**exp)**(1/exp);
    return [gauge.a+gauge.halfA*y,side===-1?lerp(-1,gauge.q-radius,v):lerp(gauge.q+radius,1,v)];
    });
  }
  ringSurface(g,288,(t,q,v)=>{
    const p=shellPoint(rear(t,q),q);p.y-=3.18*(1-v);p.x*=.998+.002*v;return p;
  },m.shell,"palm skirt");
  hairline(g,u=>{const [a,q]=perimeter(u),t=rear(a,q);
    return shellPoint(t,q).addScaledVector(surfaceNormal(t,q),.045);
  },"palm mould edge");
  bezel(g,1,1,-1.42,0,m.seam,"instrument well inside wall");
  bezel(g,.935,.966,-.49,.11,m.trim,"inner bezel chamfer");
  bezel(g,.966,1.031,.11,.045,m.steel,"polished bezel rim");
}
function instrument(g){
  let value=-1;
  const w=896,h=352;
  const still=document.createElement("canvas");still.width=w;still.height=h;
  const c=still.getContext("2d");
  c.fillStyle="#faf9f6";c.fillRect(0,0,w,h);
  const x0=w*.50,y0=h*1.45,rad=h*1.17;
  const ang=v=>(-128+76*v)*PI/180;
  c.lineWidth=2;c.strokeStyle="#969391";c.beginPath();c.arc(x0,y0,rad,ang(0),ang(1));c.stroke();
  for(let i=0;i<=20;i++){
    const a=ang(i/20),major=i%5===0,l=major?24:10;
    c.lineWidth=major?4:2;c.strokeStyle=major?"#555153":"#8e8b89";
    c.beginPath();c.moveTo(x0+rad*Math.cos(a),y0+rad*Math.sin(a));c.lineTo(x0+(rad+l)*Math.cos(a),y0+(rad+l)*Math.sin(a));c.stroke();
    if(i%10===0){c.save();c.translate(x0+(rad+50)*Math.cos(a),y0+(rad+50)*Math.sin(a));c.rotate(a+PI/2);
      c.font="bold 40px Arial";c.textAlign="center";c.fillStyle="#666166";c.fillText(String(i/10),0,0);c.restore();}
  }
  c.textAlign="center";c.fillStyle="#696569";c.font="bold 24px monospace";c.fillText("TRAVEL   /   mm",w*.5,h*.81);
  const map=tex(w,h,()=>{});const ctx=map.image.getContext("2d");
  function update(n){
    n=Math.round(n*120)/120;if(n===value)return;value=n;ctx.drawImage(still,0,0);
    const a=ang(n);ctx.save();ctx.translate(x0,y0);ctx.rotate(a+PI/2);
    ctx.beginPath();ctx.moveTo(-4,0);ctx.lineTo(-2,-rad-7);ctx.lineTo(1,-rad-21);ctx.lineTo(4,0);ctx.closePath();
    ctx.fillStyle="#86374e";ctx.fill();ctx.restore();map.needsUpdate=true;
  }
  const face=sheet(g,110,14,(u,v)=>rimPoint(tau*u,v*.938,-.69),printed(map,{side:T.DoubleSide}),"graduated dial");
  const uv=face.geometry.getAttribute("uv");for(let i=0;i<uv.count;i++){
    const a=uv.getX(i)*tau,r=uv.getY(i);uv.setXY(i,.5+.5*r*sgnpow(Math.cos(a),2/exp),.5-.5*r*sgnpow(Math.sin(a),2/exp));
  }
  const glass=new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.045,depthWrite:false,side:T.DoubleSide});
  const lens=sheet(g,100,16,(u,v)=>rimPoint(tau*u,v*.938,-.27+.58*(1-v*v)),glass,"instrument crystal");
  lens.renderOrder=3;update(0);return update;
}
function wheel(g){
  const w=new T.Group();w.name="scroll wheel";w.position.set(0,23.0,-27.5);g.add(w);
  const R=8.25,half=4.06;
  const point=(a,x,r)=>V(x,r*Math.cos(a),r*Math.sin(a));
  const profile=[[-half,7.05],[-half+.22,7.62],[-half+.67,8.00],[-half+1.05,R],[half-1.05,R],[half-.67,8.0],[half-.22,7.62],[half,7.05]];
  for(let i=0;i<profile.length-1;i++){
    const [x0,r0]=profile[i],[x1,r1]=profile[i+1];
    sheet(w,288,2,(a,t)=>{
      const angle=tau*a,xx=lerp(x0,x1,t),fade=clamp((half-.55-Math.abs(xx))/.75,0,1);
      const grooves=.30*(.5+.5*Math.cos(48*angle))**3*fade;
      return point(angle,xx,lerp(r0,r1,t)-grooves);
    },m.wine,"fluted oxblood roller "+i);
  }
  for(const s of [-1,1]){
    cylinder(w,7.08,7.08,.32,V(s*4.12,0,0),m.wine,"wheel cheek","x");
    cylinder(w,4.95,4.95,.28,V(s*4.32,0,0),m.trim,"machined wheel hub","x");
    cylinder(w,3.85,3.85,.19,V(s*4.54,0,0),m.wineCut,"recessed hub","x");
    cylinder(w,1.65,1.65,.5,V(s*4.76,0,0),m.steel,"journal","x");
  }
  return w;
}
function gripPanels(g){
  const inset=m.shell.clone(),lips=m.trim.clone();
  inset.side=lips.side=T.DoubleSide;
  for(const s of [-1,1]){
    const loc=(u,v,size=1,lift=.18)=>{
      const a=(u*2-1)*size,t=.544+.313*a,span=.262*size*Math.max(0,1-Math.abs(u*2-1)**4)**.52;
      const p=skirtPoint(t,s,.485+.042*Math.cos(u*PI)+(2*v-1)*span);
      p.x+=s*lift;return p;
    };
    sheet(g,130,26,(u,v)=>loc(u,v,1,.12),lips,"grip trim",{reverse:s>0});
    sheet(g,130,26,(u,v)=>loc(u,v,.965,.21),inset,"recessed grip panel",{reverse:s>0});
    for(const u of [.075,.925]){
      const p=loc(u,.5,.965,.27),tangent=loc(u+.001,.5).sub(loc(u-.001,.5));
      const up=loc(u,.502).sub(loc(u,.498)),n=tangent.cross(up).normalize();if(n.x*s<0)n.negate();
      const fastener=new T.Group();g.add(fastener);fastener.position.copy(p);fastener.quaternion.setFromUnitVectors(V(0,1,0),n);
      cylinder(fastener,.85,.88,.20,V(0,.02,0),m.steel,"retaining screw","y",32);
      const cut=put(fastener,new T.BoxGeometry(1.08,.06,.16),m.seam,"machined slot");cut.position.y=.13;cut.rotation.y=.49;
    }
  }
}
function hallmark(g){
  const map=tex(512,176,(ctx,w,h)=>{
    ctx.clearRect(0,0,w,h);ctx.fillStyle="#928b8c";ctx.textAlign="center";
    ctx.font="italic 105px Georgia";ctx.fillText("Index",w/2,h*.71);
  });
  const ink=printed(map,{transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
  const stamp=sheet(g,24,30,(u,v)=>{const q=lerp(-.23,.23,v),t=lerp(.873,.912,u);
    return shellPoint(t,q).addScaledVector(surfaceNormal(t,q),.055);},ink,"palm hallmark");
  const uv=stamp.geometry.attributes.uv;for(let i=0;i<uv.count;i++){const t=uv.getX(i),q=uv.getY(i);uv.setXY(i,q,1-t);}
}
function underside(g){
  const under=m.base.clone();under.side=T.DoubleSide;
  sheet(g,256,12,(u,v)=>{
    const [t,q]=perimeter(u),p=shellPoint(t,q);return V(p.x*.935*v,1.35,p.z*.941*v);
  },under,"moulded underside");
  function pad(x,z,rx,rz){
    const sh=new T.Shape();sh.absellipse(0,0,rx,rz,0,tau,false,0);
    const geo=new T.ExtrudeGeometry(sh,{depth:.48,bevelEnabled:true,bevelThickness:.25,bevelSize:.3,bevelSegments:3,curveSegments:34});
    const obj=put(g,geo,m.rubber,"glide pad");obj.rotation.x=PI/2;obj.position.set(x,1.2,z);
  }
  for(const s of [-1,1]){pad(s*18,-39,5.4,11);pad(s*18.6,40,6,10.5);}
  cylinder(g,5.8,5.8,.45,V(0,1.26,-4),m.seam,"optical recess");
  cylinder(g,3.1,3.1,.55,V(0,.93,-4),m.optic,"optical glass");
  for(const s of [-1,1])for(const z of [-33,33]){
    cylinder(g,1.38,1.38,.36,V(s*11,1.18,z),m.steel,"underside screw");
    const slot=put(g,new T.BoxGeometry(1.75,.16,.34),m.seam,"screw slot");slot.position.set(s*11,.96,z);slot.rotation.y=.46;
  }
  const plate=tex(512,240,(ctx,w,h)=>{ctx.clearRect(0,0,w,h);ctx.textAlign="center";
    ctx.fillStyle="#827d7f";ctx.font="bold 53px Georgia";ctx.fillText("INDEX",w/2,89);
    ctx.font="22px monospace";ctx.fillText("MODEL  01   /   2.0 MM",w/2,142);ctx.fillRect(98,170,316,2);});
  const label=put(g,new T.PlaneGeometry(24,11.25),printed(plate,{transparent:true,depthWrite:false}),"bottom inscription");
  label.rotation.x=PI/2;label.position.set(0,1.29,16);
}
export function buildMouse(){
  const group=new T.Group();group.name="INDEX";
  ringSurface(group,288,(t,q,v)=>skirtPoint(t,q,v),m.shell,"continuous thumb-scalloped chassis",true,18);
  ringSurface(group,288,(t,q,v)=>{const p=skirtPoint(t,q,0);p.x*=.982+.018*v;p.z*=.982+.018*v;p.y-=.63*(1-v);return p;},m.trim,"thin metal parting band");
  ringSurface(group,288,(t,q,v)=>{const p=skirtPoint(t,q,0),gain=.957+.031*Math.sin(v*PI*.65);
    p.x*=gain;p.z*=gain;p.y=lerp(1.35,p.y-.62,v);return p;},m.base,"lower housing",true,10);
  capPatch(group,80,40,(a,b)=>[a,2*b-1],m.seam,"button well",underKey);
  gripPanels(group);underside(group);palm(group);hallmark(group);
  const keys={left:key(group,-1),right:key(group,1)};
  const roller=wheel(group),dial=instrument(group);
  group.updateMatrixWorld(true);
  return {group,keys,roller,dial};
}
