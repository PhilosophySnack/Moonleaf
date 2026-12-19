// Artwork units. Positive z is towards the viewer. Flexion is local to the
// forearm. These are the working ranges for this rig, in radians.
class CatForeleg {
  constructor({shoulder, planted, humerus, forearm, palm, side}) {
    Object.assign(this, {shoulder, planted, humerus, forearm, palm, side});
    this.limits = {elbowMin: .58, elbowMax: 2.76, wristMin: -.40, wristMax: 1.32};
    this.reach(planted, 0);
  }

  reach(target, flexion, shoulder = this.shoulder) {
    const {humerus:a, forearm:b, palm:c, limits} = this;
    const flex = Math.max(limits.wristMin, Math.min(limits.wristMax, flexion));
    // Combine forearm and flexed paw into one effective link, solve the
    // elbow, then unfold that link at the wrist without moving the contact.
    const link = Math.hypot(b+c*Math.cos(flex), c*Math.sin(flex));
    const offset = Math.atan2(c*Math.sin(flex), b+c*Math.cos(flex));
    const radius = angle => Math.sqrt(a*a + link*link - 2*a*link*Math.cos(angle+offset));
    const dx = target.x-shoulder.x, dy = target.y-shoulder.y, dz = target.z-shoulder.z;
    const distance = Math.hypot(dx,dy,dz);
    const u = distance > .001 ? [dx/distance,dy/distance,dz/distance] : [0,1,0];
    // The elbow folds behind the chest. A small outward component keeps its
    // plane distinct as the wrist travels forward and across the shoulder.
    const pole = [this.side*.27,.46,-1];
    const perpendicular = p => {
      const dot = p[0]*u[0]+p[1]*u[1]+p[2]*u[2];
      return p.map((v,i) => v-dot*u[i]);
    };
    let v = perpendicular(pole);
    if (Math.hypot(...v) < .001) v = perpendicular(this.bendPlane ?? [1,0,0]);
    if (Math.hypot(...v) < .001) v = perpendicular(Math.abs(u[0])<.8 ? [1,0,0] : [0,1,0]);
    const norm = Math.hypot(...v);
    v = this.bendPlane = v.map(n => n/norm);
    const minReach=radius(limits.elbowMin), maxReach=radius(limits.elbowMax);
    const margin=12;
    const soften = gap => {
      const t=Math.max(0,gap/margin);
      return margin*t*t*(2-t);
    };
    let d=distance;
    if (distance<minReach+margin) d=minReach+soften(distance-minReach);
    else if (distance>maxReach-margin) d=maxReach-soften(maxReach-distance);
    const along = (d*d+a*a-link*link)/(2*d);
    const bend = Math.sqrt(Math.max(0,a*a-along*along));
    const point = (long, lateral) => ({
      x:shoulder.x+long*u[0]+lateral*v[0], y:shoulder.y+long*u[1]+lateral*v[1],
      z:shoulder.z+long*u[2]+lateral*v[2]
    });
    const heading = Math.atan2(-bend,d-along);
    this.root = shoulder;
    this.elbow = point(along,bend);
    this.wrist = point(along+b*Math.cos(heading-offset),bend+b*Math.sin(heading-offset));
    this.paw = point(d,0);
    this.flexion = flex;
    this.angle = Math.atan2(this.paw.x-this.wrist.x,this.paw.y-this.wrist.y);
  }
}
