// 向外倾斜的角度（弧度）、耳廓开口朝向观察者的程度、向后压低的程度。
const EAR_POSES = {
  relaxed: { tilt: .37, turn: .44, fold: .08 },
  upright: { tilt: -.035, turn: .22, fold: 0 },
  airplane: { tilt: 1.34, turn: .88, fold: .94 },
};

class EarSpring {
  constructor(value, damping = 1) {
    this.value = value;
    this.velocity = 0;
    this.damping = damping;
  }

  follow(target, rate, dt, snap) {
    if (snap) {
      this.value = target;
      this.velocity = 0;
      return;
    }
    // 阻尼弹簧的解析解。改变目标时保留速度，欠阻尼的耳廓可以越过目标后回弹。
    const offset = this.value - target;
    const drag = this.damping * rate;
    const frequency = rate * Math.sqrt(1 - this.damping ** 2);
    const cosine = Math.cos(frequency * dt);
    const sineOverFrequency = frequency === 0 ? dt : Math.sin(frequency * dt) / frequency;
    const decay = Math.exp(-drag * dt);
    const speed = this.velocity;
    this.value = target + decay * (offset * cosine + (speed + drag * offset) * sineOverFrequency);
    this.velocity = decay * (speed * cosine - (drag * speed + rate * rate * offset) * sineOverFrequency);
  }
}

function earPulse(age, attack, hold, release) {
  if (age < 0 || age >= attack + hold + release) return 0;
  const t = age < attack ? age / attack : 1 - Math.max(0, age - attack - hold) / release;
  return t * t * (3 - 2 * t);
}

class CatEarMotion {
  constructor(random = Math.random) {
    this.random = random;
    this.pose = "relaxed";
    this.focusX = 0;
    this.quiet = 0;
    this.time = 0;
    this.nextFlick = 2.1 + random();
    this.cueTime = -10;
    this.cueSide = -1;
    this.ears = [-1, 1].map(side => {
      const length = side < 0 ? 84 : 88;
      return {
        side, length, flickTime: -10, flickStrength: 1,
        tilt: new EarSpring(EAR_POSES.relaxed.tilt, .88),
        turn: new EarSpring(EAR_POSES.relaxed.turn),
        fold: new EarSpring(EAR_POSES.relaxed.fold),
        middle: new EarSpring(EAR_POSES.relaxed.tilt, .66),
        tip: new EarSpring(EAR_POSES.relaxed.tilt, .40),
        skinTilt: new EarSpring(EAR_POSES.relaxed.tilt),
        rims: [-1, 1].map(edgeSide => new EarRim(edgeSide, length - EAR_CAP_HEIGHT)),
      };
    });
    this.update(0, true);
  }

  select(pose, paused) {
    if (!Object.hasOwn(EAR_POSES, pose)) return;
    this.pose = pose;
    this.cueTime = -10;
    for (const ear of this.ears) ear.flickTime = -10;
    if (paused) this.update(0, true);
  }

  listen(side, paused) {
    this.cueSide = side;
    // 暂停观察时直接显示听声反应最明显的一刻。
    this.cueTime = this.time - (paused ? .22 : 0);
    if (paused) this.update(0, true);
  }

  flick(index, strength = 1, delay = 0) {
    const ear = this.ears[index];
    ear.flickTime = this.time + delay;
    ear.flickStrength = strength;
  }

  advance(elapsed) {
    let remaining = Math.max(0, Math.min(.12, elapsed));
    while (remaining > 1e-8) {
      const dt = Math.min(remaining, 1 / 120);
      this.time += dt;
      if (this.time >= this.nextFlick) {
        if (this.pose === "relaxed" && this.time - this.cueTime > 1.3) {
          this.flick(this.random() < .5 ? 0 : 1);
        }
        this.nextFlick = this.time + 2.7 + 3.8 * this.random();
      }
      this.update(dt, false);
      remaining -= dt;
    }
  }

  update(dt, snap) {
    const rest = EAR_POSES[this.pose];
    for (const ear of this.ears) {
      const near = ear.side === this.cueSide;
      const attention = earPulse(this.time - this.cueTime - (near ? 0 : .12), .10, .36, .61)
        * (near ? 1 : .23) * (1 - this.quiet);
      const flickAge = this.time - ear.flickTime;
      const flick = earPulse(flickAge, .038, .045, .105) * (1 - this.quiet) * ear.flickStrength;
      const asymmetry = ear.side * (this.pose === "upright" ? .012 : .025);
      const tilt = rest.tilt + asymmetry + ((near ? .85 : -.12) - rest.tilt) * attention;
      const turn = rest.turn + ((near ? .98 : .1) - rest.turn) * attention + .16 * this.focusX * ear.side;
      const fold = rest.fold + (.18 - rest.fold) * attention;
      const pressure = ear.contact ?? 0;
      ear.tilt.follow(tilt + .40 * flick + .44 * pressure + (ear.headTilt ?? 0), 23, dt, snap);
      ear.turn.follow(turn + .13 * flick, 18, dt, snap);
      ear.fold.follow(fold + .28 * pressure + (ear.headFold ?? 0), 16, dt, snap);
      ear.middle.follow(ear.tilt.value, 28, dt, snap);
      ear.tip.follow(ear.middle.value, 18, dt, snap);
      ear.skinTilt.follow(ear.tilt.value, 26, dt, snap);
      ear.skinAt = updateEarSkin(ear, dt, snap);
    }
  }
}

// 沿软骨中线逐段转向，再沿局部法线放置耳缘和内耳的控制点。
// 耳根固定；同一高度的内外轮廓一起弯，弯曲时中线仍保持原来的长度。
function earSurface(ear, length) {
  const middle = .55 * Math.tanh((ear.middle.value - ear.tilt.value) / .55);
  const tip = Math.tanh(ear.tip.value - ear.tilt.value);
  const sections = 10;
  const spacing = length / sections;
  const spine = [{ x: 0, y: 0, angle: 0 }];
  for (let i = 1; i <= sections; i += 1) {
    const t = i / sections;
    const angle = t <= .5 ? 2 * t * middle : middle + (2 * t - 1) * (tip - middle);
    const previous = spine[i - 1];
    const heading = (previous.angle + angle) / 2;
    spine.push({ x: previous.x + spacing * Math.sin(heading),
      y: previous.y - spacing * Math.cos(heading), angle });
  }
  return (x, y) => {
    if (y >= 0) return [x, y];
    const section = Math.min(sections, -y / spacing);
    const i = Math.min(sections - 1, Math.floor(section));
    const fraction = section - i;
    const a = spine[i], b = spine[i + 1];
    const angle = a.angle + (b.angle - a.angle) * fraction;
    return [
      a.x + (b.x - a.x) * fraction + x * Math.cos(angle),
      a.y + (b.y - a.y) * fraction + x * Math.sin(angle),
    ];
  };
}

// 在相同高度上分别画两侧耳缘。靠脸一边斜向耳尖，外侧先向外展开再向内收。
// 绘制、皮肤原长和内耳开口都使用这对曲线。
const EAR_CAP_HEIGHT = 12;
const INNER_EDGE_X = [-30, -29, -14, 7];
const OUTER_EDGE_X = [30, 46, 48, 38];

function rimX(side, t) {
  const [root, lower, upper, shoulder] = side < 0 ? INNER_EDGE_X : OUTER_EDGE_X;
  const u = 1 - t;
  return u ** 3 * root + 3 * u * u * t * lower + 3 * u * t * t * upper + t ** 3 * shoulder;
}

// 一半形变随整条耳缘立即响应，另一半由局部皮肤延迟承担。
const LOCAL_SKIN_SHARE = .5;

// 每段比较自己两端的距离与原长。靠近耳根的皮肤较快受力，
// 更高处逐渐跟上。历史状态只在物理步更新，暂停重绘不会改变它。
class EarRim {
  constructor(side, height) {
    this.side = side;
    const count = 8;
    this.rest = Array.from({ length: count + 1 }, (_, i) => {
      const t = i / count;
      return [rimX(side, t), -height * t];
    });
    const root = this.rest[0], top = this.rest[count];
    this.restSpan = Math.hypot(top[0] - root[0], top[1] - root[1]);
    this.segments = this.rest.slice(1).map(([x, y], i) => ({
      length: Math.hypot(x - this.rest[i][0], y - this.rest[i][1]),
      rate: 42 - 20 * (i + .5) / count,
      load: new EarSpring(0),
    }));
    // 皮肤是连成一片的。按静止时的距离分摊伸缩量，邻近区域影响更大。
    const spread = .29 * count;
    this.influence = this.segments.map((_, i) => {
      const weights = this.segments.map((_, j) => Math.exp(-.5 * ((i - j) / spread) ** 2));
      const total = weights.reduce((sum, w) => sum + w, 0);
      return weights.map(w => w / total);
    });
  }

  update(attached, dt, snap) {
    const points = this.rest.map(([x, y]) => attached(x, y));
    this.root = points[0];
    this.top = points[points.length - 1];
    const span = Math.hypot(this.top[0] - this.root[0], this.top[1] - this.root[1]);
    this.spanLoad = Math.tanh(7 * (span / this.restSpan - 1));
    const strains = this.segments.map((segment, i) => {
      const a = points[i], b = points[i + 1];
      return Math.hypot(b[0] - a[0], b[1] - a[1]) / segment.length - 1;
    });
    this.segments.forEach((segment, i) => {
      const shared = this.influence[i].reduce((sum, w, j) => sum + w * strains[j], 0);
      segment.load.follow(Math.tanh(5 * shared), segment.rate, dt, snap);
    });
  }

  // 三次 B 样条让相邻段共同决定局部受力，段与段之间的曲率也连续。
  loadAt(t) {
    const last = this.segments.length - 1;
    const pos = t * this.segments.length - .5;
    const i = Math.floor(pos), u = pos - i, v = 1 - u;
    const load = j => this.segments[Math.max(0, Math.min(last, j))].load.value;
    return (v ** 3 * load(i - 1) + (4 - 6 * u * u + 3 * u ** 3) * load(i)
      + (4 - 6 * v * v + 3 * v ** 3) * load(i + 1) + u ** 3 * load(i + 2)) / 6;
  }

  compressionAt(t) {
    return (1 - LOCAL_SKIN_SHARE) * Math.max(0, -this.spanLoad)
      + LOCAL_SKIN_SHARE * Math.max(0, -this.loadAt(t));
  }
}

function updateEarSkin(ear, dt, snap) {
  const cartilage = earSurface(ear, ear.length);
  const height = ear.length - EAR_CAP_HEIGHT;
  const restTilt = EAR_POSES.relaxed.tilt + ear.side * .025;
  const angle = restTilt - ear.tilt.value + .45 * (ear.skinTilt.value - ear.tilt.value);
  const anchorX = .60 * (Math.cos(angle) - 1);
  const anchorY = .60 * Math.sin(angle);
  function attached(x, y) {
    const p = cartilage(x, y);
    const u = Math.max(0, Math.min(1, 1 + y / (.75 * height)));
    const weight = x * u * u * (3 - 2 * u);
    return [p[0] + weight * anchorX, p[1] + weight * anchorY];
  }
  for (const rim of ear.rims) rim.update(attached, dt, snap);
  return (x, y) => {
    const t = -y / height;
    if (t >= 1) return cartilage(x, y);
    const p = attached(x, y);
    if (t <= 0) return p;
    const bow = Math.sin(Math.PI * t);
    const innerX = rimX(-1, t), outerX = rimX(1, t);
    const across = 2 * (x - innerX) / (outerX - innerX) - 1;
    const side = Math.sign(across);
    const rim = ear.rims[side > 0 ? 1 : 0];
    const localLoad = rim.loadAt(t);
    const radius = Math.min(1, Math.abs(across));
    const envelope = radius * bow * bow;
    const spanWeight = (1 - LOCAL_SKIN_SHARE) * envelope;
    const localWeight = LOCAL_SKIN_SHARE * envelope * .8 * radius * (3 - 2 * radius);
    const tension = spanWeight * Math.max(0, rim.spanLoad) + localWeight * Math.max(0, localLoad);
    const spanBulge = 5.2 * spanWeight * Math.max(0, -rim.spanLoad);
    const localBulge = 4.6 * localWeight * Math.max(0, -localLoad);
    const chordX = rim.root[0] + (rim.top[0] - rim.root[0]) * t;
    const chordY = rim.root[1] + (rim.top[1] - rim.root[1]) * t;
    // 让内层与相邻耳缘共享位移，往软骨中线平滑减弱。
    const edgeX = side < 0 ? innerX : outerX;
    const edge = attached(edgeX, y);
    const outward = attached(edgeX + side, y);
    return [p[0] + tension * (chordX - edge[0]) + side * spanBulge + localBulge * (outward[0] - edge[0]),
      p[1] + tension * (chordY - edge[1]) + localBulge * (outward[1] - edge[1])];
  };
}

// 先沿原画曲线取材质点，再逐点形变，耳缘中间的伸缩也能画出来。
function traceEarCurve(ctx, at, points, steps = 20) {
  const [a, b, c, d = c] = points;
  const cubic = points.length === 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    const [wa, wb, wc, wd] = cubic
      ? [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3]
      : [u * u, 2 * u * t, t * t, 0];
    const x = wa * a[0] + wb * b[0] + wc * c[0] + wd * d[0];
    const y = wa * a[1] + wb * b[1] + wc * c[1] + wd * d[1];
    ctx.lineTo(...at(x, y));
  }
}

const STUDY_EAR_STYLE = {
  left: 238, right: 311, y: 204, scale: 1,
  fur: ["#435653", "#2a393b"], lining: ["#c49b8e", "#886e6c"],
};

function paintCatEar(ctx, ear, style = STUDY_EAR_STYLE) {
  const fold = ear.fold.value;
  const turn = ear.turn.value;
  ctx.save();
  ctx.translate(ear.side < 0 ? style.left : style.right, style.y + style.scale * 4 * fold);
  ctx.scale(ear.side * style.scale, style.scale);
  ctx.rotate(ear.tilt.value);
  ctx.scale(1 - .24 * fold, 1 - .11 * fold);
  const tipY = -ear.length;
  const skinHeight = ear.length - EAR_CAP_HEIGHT;
  const at = ear.skinAt;

  ctx.beginPath();
  ctx.moveTo(...at(rimX(-1, 0), 0));
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    ctx.lineTo(...at(rimX(-1, t), -skinHeight * t));
  }
  // 最高点偏向外侧。两条弧线在最高点共享水平切线，保留圆而有方向的耳尖。
  ctx.bezierCurveTo(...at(12, -skinHeight - 6), ...at(17, tipY), ...at(25, tipY));
  ctx.bezierCurveTo(...at(32, tipY), ...at(36, -skinHeight - 5), ...at(rimX(1, 1), -skinHeight));
  for (let i = steps - 1; i >= 0; i--) {
    const t = i / steps;
    ctx.lineTo(...at(rimX(1, t), -skinHeight * t));
  }
  ctx.bezierCurveTo(...at(17, 17), ...at(-28, 22), ...at(rimX(-1, 0), 0));
  const fur = ctx.createLinearGradient(-24, -.55 * skinHeight, 32, 4);
  fur.addColorStop(0, style.fur[0]);
  fur.addColorStop(1, style.fur[1]);
  ctx.fillStyle = fur;
  ctx.fill();
  if (style.ink) {
    ctx.strokeStyle = style.ink;
    ctx.lineJoin = "round";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // 耳廓转过来时能看见更多内侧；压低时，开口和外缘一起发生透视缩短。
  const opening = .53 + .47 * turn;
  // u 表示开口的横向位置，t 是沿耳廓的高度。开口随新的扇形耳缘一起展宽。
  function liningAt(u, t) {
    const inner = rimX(-1, t), outer = rimX(1, t);
    return at((inner + outer) / 2 + (outer - inner) / 2 * u * opening, -skinHeight * t);
  }
  ctx.beginPath();
  ctx.moveTo(...liningAt(-.64, .03));
  traceEarCurve(ctx, liningAt, [[-.64, .03], [-.91, .34], [-.78, .80], [-.38, .94]]);
  traceEarCurve(ctx, liningAt, [[-.38, .94], [-.04, 1.06], [.41, 1.04], [.59, .88]]);
  traceEarCurve(ctx, liningAt, [[.59, .88], [.92, .65], [.92, .25], [.65, .09]]);
  traceEarCurve(ctx, liningAt, [[.65, .09], [.30, .18], [-.30, .14], [-.64, .03]], 12);
  const lining = ctx.createLinearGradient(...liningAt(-.4, .92), ...liningAt(.7, .05));
  lining.addColorStop(0, style.lining[0]);
  lining.addColorStop(1, style.lining[1]);
  ctx.fillStyle = lining;
  ctx.fill();
  ctx.clip();
  ctx.lineCap = "round";
  for (const rim of ear.rims) {
    const side = rim.side;
    const lower = rim.compressionAt(.32);
    const upper = rim.compressionAt(.57);
    const compression = (lower + upper) / 2;
    if (compression === 0) continue;
    const start = [side * .48, .24];
    const end = [side * .40, .52 + .13 * upper];
    const fade = ctx.createLinearGradient(...liningAt(...start), ...liningAt(...end));
    fade.addColorStop(0, "rgba(100, 65, 64, 0)");
    fade.addColorStop(.42, `rgba(100, 65, 64, ${.45 * compression})`);
    fade.addColorStop(1, "rgba(100, 65, 64, 0)");
    ctx.beginPath();
    ctx.moveTo(...liningAt(...start));
    traceEarCurve(ctx, liningAt, [start, [side * (.40 - .26 * lower), .42], end], 12);
    ctx.lineWidth = .65 + .55 * compression;
    ctx.strokeStyle = fade;
    ctx.stroke();
  }
  if (style.paintTufts) style.paintTufts(ctx, liningAt);
  ctx.restore();
}

// The 3D baker uses the same stateful cartilage and rim solver as the sketch.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CatEarMotion, EAR_POSES, EAR_CAP_HEIGHT, rimX };
}
