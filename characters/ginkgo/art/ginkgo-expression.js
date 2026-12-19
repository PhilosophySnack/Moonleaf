// Face controls use the original artwork's eye size and a common material pose.
// open: lid separation; slant: inner corner drop; arch: bend of the closed lid.
const GINKGO_EXPRESSIONS = {
  neutral: { label: "清醒", ears: "relaxed", open: 1, slant: 1, arch: 0, pupil: 1, cheek: 0, nod: 0, focus: .78 },
  happy:   { label: "开心", ears: "relaxed", tailAction: "greeting", open: .18, slant: .24, arch: -30, pupil: 1.06, cheek: 1, nod: .03, focus: .48 },
  curious: { label: "好奇", ears: "upright", tailPose: {lift:.45,curl:-.45,sweep:.1}, open: 1.26, slant: .22, arch: -4, pupil: 1.24, cheek: 0, nod: -.035, focus: 1 },
  angry:   { label: "生气", ears: "airplane", tailAction: "tap", tailPose: {lift:.15,curl:.28}, open: .64, slant: 1.48, arch: -2, pupil: .61, cheek: 0, nod: .045, focus: .62 },
  sleep:   { label: "入睡", ears: "relaxed", tailPose: {lift:0,curl:1.06,sweep:-.92}, open: 0, slant: .16, arch: 18, pupil: 1, cheek: 0, nod: .105, focus: 0 },
  wake:    { label: "唤醒", ears: "upright", tailPose: {lift:.22,curl:.3} }
};

class GinkgoExpression {
  constructor(random = Math.random) {
    this.random = random;
    this.state = "neutral";
    this.age = 0;
    this.pose = { ...GINKGO_EXPRESSIONS.neutral };
    this.pointer = { x: 0, y: 0 };
    this.gaze = { x: 0, y: 0 };
    this.head = { x: 0, y: 0 };
    this.follow = true;
    this.blinkIn = 3.2;
    this.lid = 1;
  }
  select(state, still = false) {
    this.state = state;
    this.age = still ? (state === "wake" ? .92 : 2) : 0;
    this.wakeStart = this.pose.open;
    this.blinkIn = 2.8 + this.random() * 2;
    this.update(0, still);
  }
  point(x = 0, y = 0) {
    const distance = Math.max(1, Math.hypot(x, y));
    this.pointer.x = x / distance;
    this.pointer.y = y / distance;
  }
  advance(seconds) {
    const dt = Math.min(.12, Math.max(0, seconds));
    this.age += dt;
    if (this.state === "wake" && this.age >= 2.05) {
      this.select("neutral");
    }
    this.blinkIn -= dt;
    if (this.blinkIn < -.24) this.blinkIn = 2.9 + this.random() * 3.1;
    this.update(dt, false);
  }
  update(dt, still) {
    const approach = (a, b, rate) => still ? b : a + (b - a) * -Math.expm1(-rate * dt);
    const waking = this.state === "wake", sleeping = this.state === "sleep";
    const target = GINKGO_EXPRESSIONS[waking ? "neutral" : this.state], face = this.pose;
    const open = waking ? this.wakeStart * (1 - bendRamp(this.age / .25))
      + .42 * bendRamp((this.age - .12) / .50) + .58 * bendRamp((this.age - .63) / .68) : target.open;
    face.open = approach(face.open, open, sleeping ? 2.5 : 10);
    for (const key of ["slant","arch","pupil","cheek","nod","focus"]) {
      const value = waking && key === "focus" ? target.focus * bendRamp((this.age - .48) / .95) : target[key];
      face[key] = approach(face[key], value, sleeping ? 2.2 : 7);
    }
    const blink = sleeping || waking ? 0 : earPulse(-this.blinkIn, .075, .025, .14);
    this.lid = face.open * (1 - blink);
    const focus = this.follow && !sleeping ? face.focus : 0;
    this.gaze.x = approach(this.gaze.x, this.pointer.x * focus, 15);
    this.gaze.y = approach(this.gaze.y, this.pointer.y * focus, 15);
    this.head.x = approach(this.head.x, this.gaze.x, 4);
    this.head.y = approach(this.head.y, this.gaze.y, 4);
  }
  get label() {
    if (this.state === "sleep") return this.age < 1.6 ? "正在入睡" : "熟睡";
    return GINKGO_EXPRESSIONS[this.state].label;
  }
}

// Replace each baked eye once with nearby fur sampled from the same cheek.
// Soft edges keep the grain continuous and require no pixel readback on file://.
function prepareGinkgoFace(body) {
  const clean = document.createElement("canvas");
  clean.width = body.naturalWidth; clean.height = 286; // Face through the underside of the jaw.
  const ctx = clean.getContext("2d");
  ctx.drawImage(body, 0, 0);
  for (const [x, w, sourceX] of [[122, 178, 176], [374, 173, 383]]) {
    const patch = document.createElement("canvas");
    patch.width = w; patch.height = 120;
    const c = patch.getContext("2d");
    c.drawImage(body, sourceX, 136, 90, 64, 0, 0, w, 120);
    c.globalCompositeOperation = "destination-in";
    for (const gradient of [c.createLinearGradient(0,0,w,0), c.createLinearGradient(0,0,0,120)]) {
      for (const [t,a] of [[0,0],[.10,1],[.90,1],[1,0]]) gradient.addColorStop(t, "rgba(0,0,0," + a + ")");
      c.fillStyle = gradient; c.fillRect(0,0,w,120);
    }
    ctx.drawImage(patch, x, 23);
  }
  return clean;
}

// Each eye's local x points inward. The light remains on the same screen side.
function paintGinkgoEyes(ctx, expression, grooming = 0) {
  const face = expression.pose, lid = expression.lid * (1-.94*grooming);
  // Eyes acquire the target first. As the neck turns, less eye rotation is needed.
  const lookX = expression.gaze.x - .38 * expression.head.x;
  const lookY = expression.gaze.y - .30 * expression.head.y;
  for (const [cx, side, width] of [[461,1,1],[710,-1,.95]]) {
    ctx.save(); ctx.translate(cx, 397); ctx.scale(side * width, 1);
    const slant = face.slant * (1-.84*grooming);
    const outer = -6 - 22 * slant, inner = 4 + 14 * slant;
    const arch = face.arch*(1-grooming)+9*grooming, upper = arch - 26 * lid, lower = arch + 66 * lid;
    const eye = new Path2D();
    eye.moveTo(-68, outer);
    eye.bezierCurveTo(-38, outer + upper, 39, inner + upper, 68, inner);
    eye.bezierCurveTo(39 + 9 * lid, inner + lower, -38 - 21 * lid, outer + lower + 18 * lid, -68, outer);
    eye.closePath();
    ctx.save(); ctx.clip(eye);
    const gold = ctx.createLinearGradient(0,-48,0,61);
    gold.addColorStop(0,expression.amber?"#936433":"#bcb76a");
    gold.addColorStop(1,expression.amber?"#e9ac53":"#dfd67c");
    ctx.fillStyle = gold; ctx.fillRect(-74,-100,148,205);
    const px = 14 + side * lookX * 32, py = -12 + lookY * 23;
    // The raised cheek hides the pupil and catchlight at the peak of a smile.
    ctx.globalAlpha *= 1 - face.cheek * (1 - bendRamp((lid - .18) / .35));
    ctx.fillStyle = "#101011"; ctx.beginPath();
    ctx.ellipse(px, py, 33 * face.pupil, 49 * Math.sqrt(face.pupil), 0, 0, 2*Math.PI); ctx.fill();
    ctx.fillStyle = "#faf9f3"; ctx.beginPath();
    ctx.arc(px - side * 12, py - 9, 7.1 * Math.min(1.1, face.pupil), 0, 2*Math.PI); ctx.fill();
    ctx.restore();
    const seam = 1 - bendRamp(lid / .34);
    if (seam > 0) {
      ctx.globalAlpha = seam; ctx.lineWidth = 5;
      ctx.strokeStyle = "#b7ad94"; ctx.beginPath(); ctx.moveTo(-66,outer);
      ctx.bezierCurveTo(-38, outer + arch, 39, inner + arch, 66, inner); ctx.stroke();
    }
    if (face.cheek > .02) {
      ctx.globalAlpha = .47 * face.cheek;
      ctx.fillStyle = "#cb8581"; ctx.beginPath(); ctx.ellipse(-41, 40, 16, 4, -.10, 0, 2*Math.PI); ctx.fill();
    }
    ctx.restore();
  }
}
