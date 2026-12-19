const GROOM_TIMES = [0,.72,2.45,3.75,5.20,5.55,7.02,7.50,9.08,9.65];
const GROOM_LABELS = ["移重心","从胸前抬爪","低头舔爪","抬爪到耳侧","贴住耳侧","沿脸颊擦下","松爪","前爪落地","重心回正"];
function groomEase(t) {
  t = Math.max(0, Math.min(1, t));
  return t*t*t*(10+t*(-15+6*t));
}
function groomMix(a,b,t) { return a+(b-a)*t; }
function groomCurve(a,b,c,d,t) {
  const s = 1-t;
  return s*s*s*a + 3*s*s*t*b + 3*s*t*t*c + t*t*t*d;
}

class GinkgoGrooming {
  constructor() {
    this.legs = [-1,1].map(side => new CatForeleg({
      side, shoulder:{x:570+side*111,y:781,z:0}, planted:{x:570+side*55,y:1140,z:36},
      humerus:187, forearm:190, palm:42
    }));
    this.index = 1;
    this.active = false;
    this.weight = this.load = this.bow = this.tilt = this.lick = 0;
    this.contact = this.press = this.stroke = 0;
  }
  get leg() { return this.legs[this.index]; }
  start() {
    if (this.active) return;
    this.index = 1-this.index;
    this.time = 0;
    this.release = null;
    this.active = true;
    this.advance(0);
  }
  settle() {
    if (!this.active || this.release) return;
    this.release = {time:0, paw:{...this.leg.paw}, flex:this.leg.flexion,
      weight:this.weight, bow:this.bow, tilt:this.tilt, lick:this.lick, load:this.load};
  }
  finish() {
    for (const leg of this.legs) leg.reach(leg.planted,0);
    this.active = false;
    this.weight = this.load = this.bow = this.tilt = this.lick = 0;
    this.contact = this.press = this.stroke = 0;
  }
  advance(dt) {
    if (!this.active) return;
    this.stepSeconds = Math.min(.12,Math.max(0,dt));
    if (this.release) {
      const r = this.release;
      r.time += this.stepSeconds;
      r.blend = groomEase(r.time/1.24);
      for (const key of ["weight","bow","tilt","lick"]) this[key] = r[key]*(1-r.blend);
      this.load = r.load*(1-groomEase((r.time-1.02)/.42));
      this.label = "前爪落地";
      if (r.time >= 1.44) this.finish();
      return;
    }
    const t = this.time += this.stepSeconds, times = GROOM_TIMES;
    if (t >= times.at(-1)) { this.finish(); return; }
    this.phase = times.findIndex(end => end > t)-1;
    this.u = (t-times[this.phase])/(times[this.phase+1]-times[this.phase]);
    const ramp = (a,b) => groomEase((t-a)/(b-a));
    this.load = ramp(0,.82)*(1-ramp(9.08,9.65));
    this.weight = ramp(.60,2.28)*(1-ramp(7.55,9.05));
    this.bow = ramp(1.0,2.45)*(1-ramp(3.75,5.15));
    this.tilt = ramp(3.45,5.18)*(1-ramp(6.65,7.95));
    this.lick = this.phase === 2 ? Math.sin(Math.PI*this.u)**2 : 0;
    this.label = GROOM_LABELS[this.phase];
  }

  // Two consecutive material deformations also used to place the shoulders
  // and neck. Both are exactly the identity below the ribcage.
  ribRow(y) {
    const upper = groomEase((965-y)/388), chest = Math.exp(-(((y-747)/152)**2))*upper;
    return {scale:1+.052*chest*this.load,
      shift:-this.leg.side*(32*this.load*upper+8*this.bow*chest)};
  }
  ribHeight(x) {
    return 1-.075*this.bow-.026*this.load +
      .105*this.weight*this.leg.side*Math.max(-1,Math.min(1,(x-578)/250));
  }
  bodyPoint(x,y) {
    const row = this.ribRow(y);
    const px = 578+(x-578)*row.scale+row.shift;
    return {x:px, y:y<965 ? 965+(y-965)*this.ribHeight(px) : y};
  }
  shoulder(leg) {
    const working = leg === this.leg, lift = working ? this.weight : 0;
    const p = this.bodyPoint(leg.shoulder.x,leg.shoulder.y);
    return {x:p.x+leg.side*15*lift, y:p.y-77*lift, z:34*lift+8*this.load};
  }

  place(pose, ears) {
    if (!this.active) return;
    const leg = this.leg, side = leg.side, foot = leg.planted;
    const support = this.legs[1-this.index];
    support.reach(support.planted,0,this.shoulder(support));
    let pressure = 0, earWeight = 0;
    if (this.release) {
      const r = this.release, u = r.blend ?? 0;
      leg.reach({x:groomMix(r.paw.x,foot.x,u)+side*28*Math.sin(Math.PI*u),
        y:groomMix(r.paw.y,foot.y,u), z:groomMix(r.paw.z,foot.z,u)},r.flex*(1-u),this.shoulder(leg));
    } else {
      const phase = this.phase, t = groomEase(this.u);
      const point = (x,y,z,flex) => ({x,y,z,flex});
      const ground = point(foot.x,foot.y,foot.z,0);
      const mouth = pose.world(588+side*58,513);
      const lip = point(mouth[0],mouth[1],130,1.04);
      const cut = GINKGO_EARS[this.index], ear = ears.ears[this.index];
      const top = ginkgoEarMap(ear,cut)(cut.outer[0],cut.outer[1]-8);
      // A single material curve follows the temple around the full cheek.
      // Its tangent supplies the surface normal even while the head turns.
      const cheek = u => pose.world(
        groomCurve(top[0],581+side*350,581+side*353,581+side*222,u),
        groomCurve(top[1]+19,398,479,549,u));
      const surfaceAt = u => {
        const p = cheek(u), a = cheek(Math.max(0,u-.004)), b = cheek(Math.min(1,u+.004));
        const dx=b[0]-a[0], dy=b[1]-a[1], length=Math.hypot(dx,dy);
        return {x:p[0],y:p[1],nx:side*dy/length,ny:-side*dx/length};
      };
      this.stroke = phase < 5 ? 0 : phase === 5 ? t : 1;
      const surface = surfaceAt(this.stroke);
      const atFace = (surface,gap) => point(surface.x+gap*surface.nx,surface.y+gap*surface.ny,119,.94);
      const high = atFace(surfaceAt(0),26), low = atFace(surfaceAt(1),26);
      const away = atFace(surfaceAt(1),79);
      const keys = [ground,ground,lip,lip,high,high,low,away,ground,ground];
      const a=keys[phase], b=keys[phase+1], arc=Math.sin(Math.PI*t);
      let target = point(groomMix(a.x,b.x,t),groomMix(a.y,b.y,t),groomMix(a.z,b.z,t),groomMix(a.flex,b.flex,t));
      if (phase === 5) target = atFace(surface,26);
      if (phase === 1 || phase === 3 || phase === 7) {
        target.x += side*arc*(phase === 3 ? 65 : 42);
        target.z += arc*(phase === 3 ? 24 : 95);
        if (phase === 3) target.y -= 34*arc;
      }
      leg.reach(target,target.flex,this.shoulder(leg));
      this.normal = {x:surface.nx,y:surface.ny};
      if (phase >= 3 && phase <= 6) {
        const dx=leg.paw.x-surface.x, dy=leg.paw.y-surface.y;
        const normalGap=dx*surface.nx+dy*surface.ny;
        const tangentGap=Math.abs(dy*surface.nx-dx*surface.ny);
        pressure = groomEase((44-normalGap)/20)*(1-groomEase((tangentGap-12)/27))
          *(1-groomEase((Math.abs(leg.paw.z-119)-8)/23));
        earWeight = 1-groomEase(this.stroke/.38);
      }
    }
    // Separate loading and rebound times. Repainting a paused frame does
    // not integrate the contact twice.
    this.contact += (pressure-this.contact)*-Math.expm1(-(pressure>this.contact ? 20 : 10)*this.stepSeconds);
    this.press = this.contact*earWeight;
    this.stepSeconds = 0;
  }
}

// Only the working limb is lifted out of the painted sit pose. Reconstruct
// the belly and the inside of the rear foot that it normally hides.
function makeGinkgoLegBackplate(torso, side) {
  const out = ginkgoCanvas(torso.width,torso.height), c = out.getContext("2d");
  const patch=ginkgoCanvas(torso.width,torso.height), fur=patch.getContext("2d");
  c.drawImage(torso,0,0);
  if (side > 0) {
    for (const layer of [c,fur]) { layer.translate(635,0); layer.scale(-1,1); }
  }
  const cut = new Path2D("M130 477 C153 550 192 685 193 750 C196 799 165 818 151 840 L151 863 L351 863 L351 746 L328 478 Z");
  const rear=side<0 ? 849 : 846, front=side<0 ? 852 : 851;
  const belly = new Path2D(`M106 455 L378 455 L378 ${front} C332 ${front+2} 323 850 319 822 C316 795 307 785 292 787 Q263 794 235 790 C220 788 214 799 209 817 C202 843 190 ${rear+1} 151 ${rear} L106 ${rear} Z`);
  fur.fillStyle = GINKGO_INK; fur.fill(belly);
  fur.strokeStyle = GINKGO_RIM; fur.lineWidth = 8; fur.stroke(belly);
  // Underlap the cut on opaque fur. This fills its antialiasing fringe
  // without exposing the patch beyond the two painted toe outlines.
  const underlap=new Path2D("M123 469 C146 546 185 681 186 750 C189 793 158 814 144 838 L144 867 L358 867 L358 740 L334 470 Z");
  c.globalCompositeOperation="destination-out"; c.fill(cut);
  c.clip(underlap); c.resetTransform(); c.globalCompositeOperation="destination-over"; c.drawImage(patch,0,0);
  return out;
}

function ginkgoGroomTorso(art, groom, mix, backplate) {
  if (mix <= 0) return art.torso;
  const bare = backplate ?? art.legBackplates[groom.index];
  if (mix >= 1) return bare;
  // Blend premultiplied silhouettes so the old foot actually disappears.
  const c = art.blendTorso.getContext("2d");
  c.save(); c.globalCompositeOperation = "copy"; c.globalAlpha = 1-mix; c.drawImage(art.torso,0,0);
  c.globalCompositeOperation = "lighter"; c.globalAlpha = mix; c.drawImage(bare,0,0); c.restore();
  return art.blendTorso;
}

// Draw the movable forearm from behind the elbow into the wrist. The
// humerus stays under the chest fur; a round outlined shoulder would read
// as a hinge cut into the body in the frontal view.
function ginkgoLegSkin(leg, groom, extra) {
  const skin = new Path2D(), pressure = groom.contact;
  const normal = groom.normal ?? {x:leg.side,y:0};
  const rotation = Math.atan2(normal.y,normal.x), co=normal.x, si=normal.y;
  const stations = [];
  const add = (x,y,r,soft=0) => stations.push({x,y,
    a:(r+extra)*(1-.22*pressure*soft), b:(r+extra)*(1+.13*pressure*soft)});
  const {elbow,wrist,paw} = leg;
  const at = (a,b,t) => ({x:groomMix(a.x,b.x,t),y:groomMix(a.y,b.y,t)});
  const start = at(leg.root,elbow,.76), mid = at(elbow,wrist,.56);
  const end = at(wrist,paw,.65);
  const fillet = (a,b,c,ra,rb,rc,soft) => {
    for (let i=1;i<=8;i++) {
      const t=i/8, p=at(at(a,b,t),at(b,c,t),t);
      add(p.x,p.y,groomMix(groomMix(ra,rb,t),groomMix(rb,rc,t),t),soft*t);
    }
  };
  add(start.x,start.y,39);
  fillet(start,elbow,mid,39,44,36,0);
  fillet(mid,wrist,end,36,30,37,.65);
  add(paw.x,paw.y,43,1);
  // Join the elliptical cross-sections at their support points, so the
  // wrist blends into the compressed paw without a seam or a hard corner.
  const extent = (s,nx,ny) => {
    const u=nx*co+ny*si, v=-nx*si+ny*co;
    const k=Math.hypot(s.a*u,s.b*v);
    return [(co*s.a*s.a*u-si*s.b*s.b*v)/k,(si*s.a*s.a*u+co*s.b*s.b*v)/k];
  };
  for (const [i,s] of stations.entries()) {
    skin.moveTo(s.x+s.a*co,s.y+s.a*si);
    skin.ellipse(s.x,s.y,s.a,s.b,rotation,0,2*Math.PI); skin.closePath();
    if (!i) continue;
    const p=stations[i-1], dx=s.x-p.x, dy=s.y-p.y, d=Math.hypot(dx,dy);
    if (d < .01) continue;
    const [ax,ay]=extent(p,-dy/d,dx/d), [bx,by]=extent(s,-dy/d,dx/d);
    skin.moveTo(p.x+ax,p.y+ay); skin.lineTo(p.x-ax,p.y-ay);
    skin.lineTo(s.x-bx,s.y-by); skin.lineTo(s.x+bx,s.y+by); skin.closePath();
  }
  return skin;
}

function paintGinkgoUpperArm(ctx,leg,mix) {
  const {root,wrist}=leg;
  const elbow={x:groomMix(leg.elbow.x,wrist.x,.12),y:groomMix(leg.elbow.y,wrist.y,.12)};
  const dx=elbow.x-root.x, dy=elbow.y-root.y;
  const length=Math.hypot(dx,dy);
  if (length < 1) return;
  const nx=-dy/length, ny=dx/length;
  ctx.save(); ctx.globalAlpha*=mix;
  const shape=new Path2D();
  shape.moveTo(root.x+nx*51,root.y+ny*51);
  shape.bezierCurveTo(root.x+.36*dx+nx*53,root.y+.36*dy+ny*53,
    elbow.x+nx*38,elbow.y+ny*38,elbow.x+nx*32,elbow.y+ny*32);
  shape.arc(elbow.x,elbow.y,32,Math.atan2(ny,nx),Math.atan2(ny,nx)-Math.PI,true);
  shape.quadraticCurveTo(root.x+.38*dx-nx*49,root.y+.38*dy-ny*49,root.x-nx*51,root.y-ny*51);
  shape.closePath();
  const fill=ctx.createLinearGradient(root.x,root.y,elbow.x,elbow.y);
  fill.addColorStop(0,"rgba(17,17,17,0)"); fill.addColorStop(.6,"#131213"); fill.addColorStop(1,"#151415");
  ctx.fillStyle=fill; ctx.fill(shape); ctx.restore();
}

function paintGinkgoLimb(ctx, groom, border, mix) {
  if (!mix) return;
  const leg=groom.leg, {elbow,paw}=leg;
  ctx.save(); ctx.globalAlpha *= mix;
  if (border) {
    ctx.fillStyle = GINKGO_RIM;
    ctx.fill(ginkgoLegSkin(leg,groom,3.6));
  } else {
    const ink = ctx.createLinearGradient(elbow.x,elbow.y,paw.x,paw.y);
    ink.addColorStop(0,"#111111"); ink.addColorStop(.23,"#151415");
    ink.addColorStop(.65,"#554f4d"); ink.addColorStop(1,"#a79f94");
    ctx.fillStyle=ink; ctx.fill(ginkgoLegSkin(leg,groom,0));
    const fur = ctx.createLinearGradient(elbow.x,elbow.y,paw.x,paw.y);
    fur.addColorStop(0,"#111111"); fur.addColorStop(.65,"#151416"); fur.addColorStop(1,"#211f20");
    ctx.fillStyle=fur; ctx.fill(ginkgoLegSkin(leg,groom,-3.8));
    ctx.translate(paw.x,paw.y);
    const n=groom.normal ?? {x:leg.side,y:0}, rotation=Math.atan2(n.y,n.x);
    ctx.rotate(rotation); ctx.scale(1-.22*groom.contact,1+.13*groom.contact);
    ctx.rotate(-rotation-leg.angle);
    ctx.strokeStyle="#595351"; ctx.lineWidth=2.5; ctx.beginPath();
    for (const x of [-11,10]) { ctx.moveTo(x,25); ctx.quadraticCurveTo(x+2,30,x,36); }
    ctx.stroke();
  }
  ctx.restore();
}

function paintForelegBones(ctx, legs) {
  ctx.save(); ctx.lineWidth = 4;
  for (const leg of legs) {
    ctx.strokeStyle = leg.side < 0 ? "#77cab4" : "#e7b17f";
    ctx.fillStyle = ctx.strokeStyle;
    const chain = [leg.root,leg.elbow,leg.wrist,leg.paw];
    ctx.beginPath(); ctx.moveTo(chain[0].x,chain[0].y);
    for (const p of chain.slice(1)) ctx.lineTo(p.x,p.y);
    ctx.stroke();
    for (const p of chain) { ctx.beginPath(); ctx.arc(p.x,p.y,6,0,2*Math.PI); ctx.fill(); }
  }
  ctx.restore();
}
