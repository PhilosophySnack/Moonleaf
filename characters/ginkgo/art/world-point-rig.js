// Planar reconstruction of the StickDemoScene tracking rule.
// Source: https://wiggle.three.tools/gl-frame?scene=StickDemoScene
class WorldPointRig {
  constructor() {
    this.bones = Array.from({ length: 3 }, () => ({
      x: 0, y: 0, angle: 0, offset: 0, markerX: 0, markerY: 0,
    }));
    this.initialized = false;
  }

  // Each span is the vector between two endpoints in the authored pose.
  update(x, y, spans, seconds) {
    // At 60 Hz the demo advances twice, each time closing 8.5% of the gap.
    const gain = -Math.expm1(120 * seconds * Math.log1p(-.085));
    let parentOffset = 0, incomingLength = 0;
    for (let i = 0; i < this.bones.length; i++) {
      const bone = this.bones[i], span = spans[i];
      const length = Math.hypot(span.x, span.y);
      const bindAngle = Math.atan2(span.y, span.x);
      let angle = bindAngle + parentOffset;
      if (i > 0) {
        const targetX = x + incomingLength * Math.cos(angle);
        const targetY = y + incomingLength * Math.sin(angle);
        if (this.initialized) {
          bone.markerX += gain * (targetX - bone.markerX);
          bone.markerY += gain * (targetY - bone.markerY);
        } else {
          bone.markerX = targetX;
          bone.markerY = targetY;
        }
        // Keep the free marker in world space; only its direction rotates the bone.
        const dx = bone.markerX - x, dy = bone.markerY - y;
        if (Math.hypot(dx, dy) > 1e-9) angle = Math.atan2(dy, dx);
        else if (this.initialized) angle = bone.angle;
      }
      bone.angle = angle;
      bone.offset = Math.atan2(Math.sin(angle - bindAngle), Math.cos(angle - bindAngle));
      bone.x = x + length * Math.cos(angle);
      bone.y = y + length * Math.sin(angle);
      x = bone.x;
      y = bone.y;
      parentOffset = bone.offset;
      incomingLength = length;
    }
    this.initialized = true;
    return this.bones;
  }
}
