const KITTEN_VIEW = { width: 704, height: 430, scale: 1.15, centerX: 362, centerY: 248 };
const KITTEN_TAIL_ROOT = { x: 342, y: 367 };
const KITTEN_FLOOR = 401;
// 对应正面坐姿的头颊和后腿。轮廓略收进毛皮，尾根位于后腿后方。
const KITTEN_COLLIDERS = [
  [[209, 199], [226, 165], [273, 147], [315, 159], [343, 195], [335, 221], [304, 239], [236, 233]],
  [[221, 253], [299, 241], [326, 273], [354, 320], [355, 357], [341, 384], [275, 394], [212, 378]],
];

const GINGER_EARS = {
  left: 234, right: 313, y: 176, scale: .82,
  fur: ["#eeb476", "#ca874e"], lining: ["#dc917f", "#f6c2a6"], ink: "#785033",
  paintTufts(ctx, at) {
    // 绒毛与内耳用同一套皮肤坐标，压耳时会随开口收拢。
    ctx.beginPath();
    ctx.moveTo(...at(-.94, .16));
    ctx.quadraticCurveTo(...at(-.70, .34), ...at(-.60, .63));
    ctx.quadraticCurveTo(...at(-.48, .50), ...at(-.53, .39));
    ctx.quadraticCurveTo(...at(-.28, .47), ...at(-.22, .57));
    ctx.quadraticCurveTo(...at(-.20, .41), ...at(-.31, .32));
    ctx.quadraticCurveTo(...at(.05, .37), ...at(.18, .46));
    ctx.quadraticCurveTo(...at(.18, .32), ...at(-.08, .20));
    ctx.lineTo(...at(.32, .23));
    ctx.lineTo(...at(.03, .04));
    ctx.closePath();
    ctx.fillStyle = "#ffdfb2";
    ctx.fill();
  },
};

function paintKittenRoom(ctx, w, h) {
  const wall = ctx.createLinearGradient(0, 0, w, h * .9);
  wall.addColorStop(0, "#d8e0cd");
  wall.addColorStop(.55, "#e8e6ce");
  wall.addColorStop(1, "#f2e6cc");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);
  const floor = ctx.createLinearGradient(0, h * .61, 0, h);
  floor.addColorStop(0, "#e6d7b8");
  floor.addColorStop(1, "#f5e5c7");
  ctx.fillStyle = floor;
  ctx.fillRect(0, h * .61, w, h * .39);
  // 斜照的窗光，过墙角后在地面上转折。
  ctx.fillStyle = "rgba(255, 247, 212, .43)";
  for (const x of [w * .49, w * .77]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + w * .24, 0);
    ctx.lineTo(x + w * .06, h * .61);
    ctx.lineTo(x - w * .21, h);
    ctx.lineTo(x - w * .45, h);
    ctx.lineTo(x - w * .18, h * .61);
    ctx.closePath();
    ctx.fill();
  }
  let seed = 91;
  const next = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  ctx.fillStyle = "rgba(105, 91, 59, .065)";
  for (let i = 0; i < 6500; i++) ctx.fillRect(next() * w, next() * h, 1, .8);
}

// 用尾长采样花纹；尾尖较密的关节不会挤密条纹。
function tailMarkPoint(points, progress, across) {
  let low = 0, high = points.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (points[mid].progress < progress) low = mid;
    else high = mid;
  }
  const a = points[low], b = points[high];
  const t = (progress - a.progress) / (b.progress - a.progress);
  const from = tailEdge(a, across), to = tailEdge(b, across);
  return [from[0] + t * (to[0] - from[0]), from[1] + t * (to[1] - from[1])];
}

function tailSilhouette(points) {
  const path = new Path2D();
  path.moveTo(...tailEdge(points[0], 1));
  for (const point of points) path.lineTo(...tailEdge(point, 1));
  const tip = points[points.length - 1];
  path.arc(tip.x, tip.y, tip.radius, tip.angle - Math.PI / 2, tip.angle + Math.PI / 2);
  for (let i = points.length - 1; i >= 0; i--) path.lineTo(...tailEdge(points[i], -1));
  path.closePath();
  return path;
}

// 在毛皮本身的坐标中画条纹。弯尾时连同条纹的边缘一起映射到当前表面。
const GINGER_STRIPES = [[.18,.058,.72], [.33,.047,.45], [.50,.066,.83],
  [.66,.045,.49], [.79,.064,.88], [.93,.055,.98]].map(([center, width, reach]) => {
  const stripe = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, u = 1 - t;
    const along = -.5 * u ** 3 - .68 * 3 * u * u * t + .10 * 3 * u * t * t + .28 * t ** 3;
    const across = 1.08 * u ** 3 + .52 * 3 * u * u * t + .12 * 3 * u * t * t - reach * t ** 3;
    stripe.push([center + width * along, across]);
  }
  for (let i = 1; i <= 12; i++) {
    const t = i / 12, u = 1 - t;
    const along = .28 * u * u + .78 * 2 * u * t + .5 * t * t;
    stripe.push([center + width * along, -reach * u * u - .15 * 2 * u * t + 1.08 * t * t]);
  }
  return stripe;
});

function paintGingerTail(ctx, points) {
  const outline = tailSilhouette(points);
  ctx.save();
  ctx.clip(outline);
  ctx.fillStyle = "#edad69";
  ctx.fill(outline);
  for (const stripe of GINGER_STRIPES) {
    ctx.beginPath();
    for (const [along, across] of stripe) ctx.lineTo(...tailMarkPoint(points, along, across));
    ctx.closePath();
    ctx.fillStyle = "#b87941";
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(...tailEdge(points[0], -.34));
  for (const p of points) ctx.lineTo(...tailEdge(p, -.34 - .15 * Math.sin(p.progress * Math.PI)));
  for (let i = points.length - 1; i >= 0; i--) ctx.lineTo(...tailEdge(points[i], -1.1));
  ctx.fillStyle = "rgba(142, 78, 43, .17)";
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "#785033";
  ctx.lineWidth = 1.15;
  ctx.lineJoin = "round";
  ctx.stroke(outline);
}

function paintTailSkeleton(ctx, nodes) {
  ctx.save();
  ctx.lineCap = "round";
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i], b = nodes[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const width = Math.min(a.radius * .38, Math.hypot(dx, dy) * .42);
    ctx.beginPath();
    ctx.moveTo(a.x + .18 * dx, a.y + .18 * dy);
    ctx.lineTo(a.x + .82 * dx, a.y + .82 * dy);
    ctx.strokeStyle = "#385c5b";
    ctx.lineWidth = width + Math.min(1.4, width * .4);
    ctx.stroke();
    ctx.strokeStyle = "#fff1cb";
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(a.x, a.y, i === 0 ? 3.6 : Math.max(.55, width * .30), 0, 2 * Math.PI);
    ctx.fillStyle = "#244a4a";
    ctx.fill();
  }
  ctx.restore();
}

function drawKitten(ctx, room, body, ears, tail, cue, showSkeleton = false) {
  const view = KITTEN_VIEW;
  ctx.save();
  ctx.drawImage(room, 0, 0, view.width, view.height);
  ctx.translate(view.width / 2, view.height / 2);
  ctx.scale(view.scale, view.scale);
  ctx.translate(-view.centerX, -view.centerY);
  ctx.save();
  ctx.translate(280, 400);
  ctx.scale(1, .15);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 102);
  shadow.addColorStop(0, "rgba(100, 72, 42, .26)");
  shadow.addColorStop(.65, "rgba(118, 87, 54, .13)");
  shadow.addColorStop(1, "rgba(118, 87, 54, 0)");
  ctx.fillStyle = shadow;
  ctx.fillRect(-102, -102, 204, 204);
  ctx.restore();
  const joints = tail.jointPositions();
  const tap = tail.floorTaps;
  if (tap) {
    const tip = joints.at(-1);
    const proximity = Math.max(0, 1 - (tail.floorY - tip.y - tip.radius) / 100);
    const fadeIn = tap.beat === 0 && tap.phase === "lift" ? smoothFraction(tap.time / .12) : 1;
    const fadeOut = tap.phase === "settle" ? 1 - smoothFraction(tap.time / tap.duration) : 1;
    ctx.save();
    ctx.translate(tip.x - 15, tail.floorY + 1);
    ctx.scale(1, .08 + .08 * (1 - proximity));
    ctx.globalAlpha = fadeIn * fadeOut * proximity;
    const contactShadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 42);
    contactShadow.addColorStop(0, "rgba(104, 74, 39, .34)");
    contactShadow.addColorStop(1, "rgba(104, 74, 39, 0)");
    ctx.fillStyle = contactShadow;
    ctx.fillRect(-42, -42, 84, 84);
    ctx.restore();
  }
  paintGingerTail(ctx, tail.outlinePoints(joints));
  for (const ear of ears.ears) paintCatEar(ctx, ear, GINGER_EARS);
  // PNG 四周的透明区域保留在原画坐标内。前景后腿遮住尾根，头部遮住两侧耳根。
  ctx.drawImage(body, 159, 140, body.width * .2, body.height * .2);
  if (showSkeleton) paintTailSkeleton(ctx, joints);
  if (cue) {
    const age = ears.time - ears.cueTime;
    if (age >= 0 && age < .6) {
      ctx.beginPath();
      ctx.arc(cue.x, cue.y, 5 + age * 28, 0, 2 * Math.PI);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = `rgba(85, 105, 79, ${.55 * (1 - age / .6)})`;
      ctx.stroke();
    }
  }
  ctx.restore();
}
