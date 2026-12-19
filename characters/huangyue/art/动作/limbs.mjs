// All rest pivots are in the cat's Y-up, face-forward (+Z) anatomical space.
export const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
export const mix=(a,b,t)=>a+(b-a)*t;
export const ramp=(t,a,b)=>{if(t<=a)return 0;if(t>=b)return 1;const x=clamp((t-a)/(b-a));return x*x*x*(10+x*(-15+6*x));};
export const phase=(t,a,b,c,d)=>ramp(t,a,b)*(1-ramp(t,c,d));
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const mul=(a,s)=>a.map(v=>v*s);
export const vMix=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
export const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
export const len=a=>Math.hypot(...a);
const norm=a=>mul(a,1/Math.max(1e-12,len(a)));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const ident=[0,0,0,1];
const inv=q=>[-q[0],-q[1],-q[2],q[3]];
const qMul=(a,b)=>[...add(add(mul(a.slice(0,3),b[3]),mul(b.slice(0,3),a[3])),cross(a,b)),a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
function rotate(q,v){const u=mul(cross(q,v),2);return add(add(v,mul(u,q[3])),cross(q,u));}
function fromEuler([x,y,z]){
  const [a,b,c]=[x,y,z].map(v=>Math.cos(v/2)),[d,e,f]=[x,y,z].map(v=>Math.sin(v/2));
  return [d*b*c+a*e*f,a*e*c-d*b*f,a*b*f+d*e*c,a*b*c-d*e*f];
}
function euler([x,y,z,w]){
  const s=clamp(2*(x*z+w*y),-1,1);
  if(Math.abs(s)>.9999999)return [Math.atan2(2*(x*y+w*z),1-2*(x*x+z*z)),Math.asin(s),0];
  return [Math.atan2(2*(w*x-y*z),1-2*(x*x+y*y)),Math.asin(s),Math.atan2(2*(w*z-x*y),1-2*(y*y+z*z))];
}
function align(a,b){
  const u=norm(a),v=norm(b),w=1+dot(u,v);
  if(w<1e-8)return [...norm(cross(u,Math.abs(u[0])<.8?[1,0,0]:[0,1,0])),0];
  return norm([...cross(u,v),w]);
}
const fallback=[];
function bone(name,parent,stand,sit=stand){fallback.push({name,parent,stand,sit});}
bone('root',null,[0,0,0]);bone('pelvis','root',[0,.258,-.333],[0,.171,-.19]);
bone('spine','pelvis',[0,.269,-.2],[0,.198,-.12]);bone('chest','spine',[0,.279,-.04],[0,.23,-.01]);
bone('neck','chest',[0,.37,-.01],[0,.37,-.01]);bone('head','neck',[0,.48,0],[0,.49,0]);
export const PADS={};
for(const [side,sign] of [['L',1],['R',-1]]){
  const mirror=p=>[sign*p[0],p[1],p[2]];
  bone('scapula.'+side,'chest',mirror([.135,.278,-.015]),mirror([.11,.244,.016]));
  for(const [kind,standing,seated] of [
    ['fore',[[.139,.273,-.009],[.134,.157,-.023],[.129,.044,.006],[.128,0,.013]],[[.112,.238,.022],[.092,.140,.005],[.065,.046,.056],[.059,0,.076]]],
    ['hind',[[.151,.274,-.387],[.151,.158,-.352],[.158,.062,-.419],[.158,0,-.410]],[[.15,.189,-.203],[.174,.11,-.117],[.162,.052,-.203],[.159,0,-.123]]]
  ]){
    const names=['Upper','Lower','Paw'].map(n=>kind+n+'.'+side);
    names.forEach((name,i)=>bone(name,i?names[i-1]:kind==='fore'?'scapula.'+side:'pelvis',mirror(standing[i]),mirror(seated[i])));
    PADS[kind+'.'+side]=[mirror(standing[3]),mirror(seated[3])];
  }
}
let bones=new Map(fallback.map(b=>[b.name,b]));
export function configureRig(rig){
  if(!rig?.bones?.length)throw Error('Missing rig.bones');
  bones=new Map(rig.bones.map(b=>[b.name,{...b,parent:typeof b.parent==='number'?rig.bones[b.parent]?.name:b.parent}]));
}
export const bind=(name,pose)=>vMix(bones.get(name).stand,bones.get(name).sit,pose);
export const pad=(kind,side,pose)=>vMix(...PADS[kind+'.'+side],pose);
export function edit(sample,name,values){sample.bones[name]={...sample.bones[name],...values};}
export function world(sample,name){
  const bone=bones.get(name);
  if(!bone)return {p:[0,0,0],q:ident};
  const local=sample.bones[name]||{},p=bind(name,sample.pose),delta=local.t||[0,0,0];
  const rotation=local.r?fromEuler(local.r):ident;
  if(!bone.parent)return {p:add(p,delta),q:rotation};
  const parent=world(sample,bone.parent);
  return {p:add(parent.p,rotate(parent.q,add(sub(p,bind(bone.parent,sample.pose)),delta))),q:qMul(parent.q,rotation)};
}
export function actualPad(sample,kind,side){
  const name=kind+'Paw.'+side,b=world(sample,name);
  return add(b.p,rotate(b.q,sub(pad(kind,side,sample.pose),bind(name,sample.pose))));
}
export function solvePad(sample,kind,side,target,pawEuler=[0,0,0],support=false,{shoulderTravel=.048,followReach=false}={}){
  const [upper,lower,foot]=['Upper','Lower','Paw'].map(part=>kind+part+'.'+side);
  const rest=[upper,lower,foot].map(n=>bind(n,sample.pose)),ab=sub(rest[1],rest[0]),bc=sub(rest[2],rest[1]);
  const l1=len(ab),l2=len(bc),pawQ=fromEuler(pawEuler);
  const wrist=sub(target,rotate(pawQ,sub(pad(kind,side,sample.pose),rest[2])));
  let socket=world(sample,upper).p,ray=sub(wrist,socket);
  if(kind==='fore'&&bones.has('scapula.'+side)){
    const excess=len(ray)-(l1+l2-.002);
    if(excess>0){
      const name='scapula.'+side;
      const offset=rotate(inv(world(sample,bones.get(name).parent).q),mul(norm(ray),Math.min(shoulderTravel,excess)));
      edit(sample,name,{t:add(sample.bones[name]?.t||[0,0,0],offset)});
      socket=world(sample,upper).p;ray=sub(wrist,socket);
    }
  }
  const d=clamp(len(ray),Math.abs(l1-l2)+.0005,l1+l2-.00035),line=norm(ray);
  // Elbows point back; the knee folds forward. The pole follows body roll in side-lying clips.
  const parent=world(sample,bones.get(upper).parent);
  const restingLine=norm(add(ab,bc));
  const elbow=sub(ab,mul(restingLine,dot(ab,restingLine)));
  let pole=rotate(parent.q,len(elbow)>.00025?norm(elbow):[side==='L'?.11:-.11,0,kind==='fore'?-1:1]);
  // A raised typing wrist can pass straight through the fixed elbow pole.
  // Swing the whole bend plane with the reach instead of flipping at that point.
  if(followReach)pole=rotate(align(rotate(parent.q,restingLine),line),pole);
  let ortho=sub(pole,mul(line,dot(pole,line)));
  if(len(ortho)<.001)ortho=cross(line,[0,1,0]);
  const along=(l1*l1-l2*l2+d*d)/(2*d);
  const first=add(mul(line,along),mul(norm(ortho),Math.sqrt(Math.max(0,l1*l1-along*along))));
  const second=sub(mul(line,d),first);
  const up=align(ab,rotate(inv(parent.q),first));edit(sample,upper,{r:euler(up)});
  const mid=align(bc,rotate(inv(world(sample,upper).q),second));edit(sample,lower,{r:euler(mid)});
  edit(sample,foot,{r:euler(qMul(inv(world(sample,lower).q),pawQ))});
  const actual=actualPad(sample,kind,side);
  sample.contacts[kind+'.'+side]={target:[...target],actual,error:len(sub(actual,target)),support};
}
