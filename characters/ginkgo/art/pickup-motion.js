const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
const spring=()=>({x:0,v:0});
function follow(s,target,rate,damping,dt){
  const a=(target-s.x)*rate*rate-2*damping*rate*s.v;
  s.v+=a*dt;s.x+=s.v*dt;
  return a;
}

// All distances are in model units. Use fixed steps so a fast pointer can
// deliver several input samples between two rendered frames.
export class PickupMotion {
  constructor(){this.reset();}
  reset(){
    this.phase='ground';this.clock=0;this.x=spring();this.z=spring();this.height=spring();
    this.hang=spring();this.lean=spring();this.arm=spring();this.wrist=spring();this.squash=spring();
    this.tx=this.tz=this.th=this.extension=0;this.right={x:1,z:0};this.dizzy=0;this.dizzyUntil=0;this.curiosity=0;
    this.reversals=[];this.stroke=null;this.impact=0;this.landTime=-10;this.carry=0;
  }
  grab(right){
    this.phase='held';this.tx=this.x.x;this.tz=this.z.x;this.th=this.height.x;
    this.right=right;this.stroke=null;this.reversals=[];this.impact=0;
  }
  steer(x,z,h,extension){this.tx=x;this.tz=z;this.th=Math.max(0,h);this.extension=clamp(extension,0,1);}
  pointer(x,y,t){
    if(!this.stroke){this.stroke={x,y,dx:0,dy:0,travel:0,time:t};return;}
    const s=this.stroke;
    const dx=x-s.x,dy=y-s.y,len=Math.hypot(dx,dy);
    if(len<.075)return;
    const nx=dx/len,ny=dy/len,dot=nx*s.dx+ny*s.dy,elapsed=Math.max(.008,t-s.time);
    if(this.height.x>.055&&dot<-.50&&s.travel>.135&&len/elapsed>.52&&elapsed<.46){
      this.reversals=this.reversals.filter(v=>t-v<1.85);
      if(!this.reversals.length||t-this.reversals.at(-1)>.09)this.reversals.push(t);
      if(this.reversals.length>=3)this.dizzyUntil=this.clock+2.25;
    }
    s.travel=dot>.40?s.travel+len:len;
    s.dx=nx;s.dy=ny;s.x=x;s.y=y;s.time=t;
  }
  release(){
    if(this.phase!=='held')return;
    if(this.height.x<.006&&this.hang.x<.04){
      this.phase='ground';this.height.x=this.height.v=0;this.stroke=null;return;
    }
    this.phase='fall';this.fallHang=this.hang.x;this.height.v=Math.min(this.height.v,.45);this.stroke=null;
  }
  advance(elapsed){
    this.carry+=Math.min(Math.max(0,elapsed),.12);
    const dt=1/120;
    while(this.carry+1e-9>=dt){this.step(dt);this.carry-=dt;}
  }
  step(dt){
    this.clock+=dt;
    let acceleration=0;
    if(this.phase==='held'){
      const ax=follow(this.x,this.tx,24,.94,dt),az=follow(this.z,this.tz,24,.94,dt);
      acceleration=ax*this.right.x+az*this.right.z;
      follow(this.height,this.th,24,.94,dt);
    }else{
      for(const axis of [this.x,this.z]){
        axis.v*=Math.exp(-(this.phase==='fall'?8:20)*dt);axis.x+=axis.v*dt;
      }
      if(this.phase==='fall'){
        this.height.v-=5.2*dt;this.height.x+=this.height.v*dt;
        if(this.height.x<=0){
          this.phase='land';this.landTime=this.clock;
          this.impact=clamp(-this.height.v,.30,3.1);this.height.x=this.height.v=0;
          this.squash.v+=1.55*this.impact;
        }
      }
    }
    const speed=this.x.v*this.right.x+this.z.v*this.right.z;
    const support=smooth(this.height.x/.21);
    const extension=this.phase==='held'?this.extension:this.phase==='fall'?support*this.fallHang:0;
    follow(this.hang,extension,13,.81,dt);
    follow(this.lean,clamp(-.12*speed-.008*acceleration,-.34,.34)*support,10,.68,dt);
    follow(this.arm,clamp(-.24*speed-.023*acceleration,-.88,.88)*support,8,.46,dt);
    follow(this.wrist,this.arm.x*1.12,10,.52,dt);
    follow(this.squash,0,17,.41,dt);
    const goal=this.clock<this.dizzyUntil?1:0;
    this.dizzy+=(goal-this.dizzy)*(1-Math.exp(-dt/(goal?.16:.53)));
    const curious=this.phase==='held'?1-this.dizzy:0;
    this.curiosity+=(curious-this.curiosity)*(1-Math.exp(-dt/(curious>this.curiosity?.11:.16)));
    if(Math.abs(this.curiosity-curious)<.001)this.curiosity=curious;
    if(this.phase==='land'&&this.clock-this.landTime>.78)this.phase='ground';
  }
  get active(){return this.phase!=='ground'||this.dizzy>.002||this.curiosity>0||Math.abs(this.hang.x)>.002;}
}
