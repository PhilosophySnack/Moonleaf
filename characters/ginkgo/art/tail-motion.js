// p5 使用像素；Planck 使用米、秒和弧度。屏幕向下是重力方向。
const TAIL_SCALE = 680;
const TAIL_STEP = 1 / 120;
const TAIL_PLAYBACK_RATE = 1.35;
const TAIL_LENGTH = .366;
const MAX_LOWERING_RATE = 1.45; // 每模拟秒可放下的尾高比例。
const LOWERING_TRANSIT = .24; // Travel time of the lift command across the whole tail, in simulation seconds.
const TAP_HEIGHTS = [.54, .38, .29, .13]; // 三拍的抬尾幅度，最后一个值用于收尾的小回弹。
const TAP_TRANSIT = .19; // 拍击指令从尾根传到尾尖的时间（播放秒）。
// Normal-tailed cats in Xu et al. (2016), doi:10.1038/srep31583, had 22 vertebrae.
// Mivart, The Cat, ch. III: length increases to about Cd10, then decreases.
// Relative joint spacings (including discs) are a fit to that trend in this drawing.
const CAUDAL_VERTEBRAE = 22;
const ROOT_REFINED_VERTEBRAE = 8; // 尾根至第二道虎斑后，约占尾长的 40%。
const LONGEST_VERTEBRA = 10;
const vertebraLengths = Array.from({ length: CAUDAL_VERTEBRAE }, (_, index) => {
  const cd = index + 1;
  if (cd <= LONGEST_VERTEBRA) {
    return .60 + .40 * Math.sin((cd - 1) / (LONGEST_VERTEBRA - 1) * Math.PI / 2);
  }
  const distal = (cd - LONGEST_VERTEBRA) / (CAUDAL_VERTEBRAE - LONGEST_VERTEBRA);
  return 1 - .78 * distal ** 1.35;
});
const totalVertebraLength = vertebraLengths.reduce((sum, value) => sum + value, 0);
const tailSegments = [];
let cumulativeLength = 0;
for (const [index, length] of vertebraLengths.entries()) {
  const parts = index < ROOT_REFINED_VERTEBRAE ? 3 : 2;
  for (let part = 0; part < parts; part++) {
    tailSegments.push({
      end: (cumulativeLength + length * (part + 1) / parts) / totalVertebraLength,
      cd: index + 1 + part / parts, parts,
    });
  }
  cumulativeLength += length;
}

// lift 控制抬高整条尾巴，curl 独立控制远端的屈曲（弧度）。
// 时间、延迟、角度是为这只坐姿小猫选取的动画参数。
const TAIL_POSES = [
  { time: 0,    lift: 0,   curl: 0 },
  { time: 1.55, lift: 1,   curl: .12 },
  { time: 2.45, lift: 1,   curl: .56 },
  { time: 3.45, lift: 1,   curl: .25 },
  { time: 5.65, lift: 0,   curl: 0 },
  { time: 7.05, lift: 0,   curl: 0 },
  { time: 8.45, lift: .52, curl: .20 },
  { time: 9.35, lift: .52, curl: .08 },
  { time: 10.7, lift: .96, curl: .38 },
  { time: 12.3, lift: .96, curl: .14 },
  { time: 14.4, lift: 0,   curl: 0 },
  { time: 15.3, lift: 0,   curl: 0 },
];

function smoothFraction(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (10 + t * (-15 + 6 * t));
}

function tailProfile(along) {
  // Wada 等（1994）图 6–7 展示了不同肌区产生的局部弯曲。
  // Cameron-Beaumont（1997）图 5.1 记录了竖尾的外形。以下按本图的侧向投影近似。
  const shaft = smoothFraction(along / .44);
  return {
    rest: .075 + .15 * (1 - smoothFraction(along / .41)),
    upright: -.68 - .83 * shaft,
    hook: smoothFraction((along - .75) / .25),
    steer: .07 + .28 * along * along,
  };
}

// 对每一节独立求解有阻尼的角弹簧，预存固定物理步长下的解析系数。
function tailFollower(along, spacing, angle, parts) {
  const softness = smoothFraction((along - .28) / .68);
  const dampingRatio = .83 - .36 * softness;
  const responseTime = .070 + .125 * softness;
  const omega = 2 * dampingRatio / responseTime;
  const decay = dampingRatio * omega, oscillation = omega * Math.sqrt(1 - dampingRatio ** 2);
  const envelope = Math.exp(-decay * TAIL_STEP);
  const sine = envelope * Math.sin(oscillation * TAIL_STEP) / oscillation;
  const cosine = envelope * Math.cos(oscillation * TAIL_STEP);
  // 传播时间和每个关节分到的弯角都按局部骨长计算。
  const bendWeight = smoothFraction((along - .16) / .26) * (1 - .2 * smoothFraction((along - .82) / .18));
  // 同一尾椎被多个滤波环节串联后，按长度分摊原环节的平均传播延迟。
  const vertebraGain = -Math.expm1(-TAIL_STEP / (.48 * spacing * parts));
  const transferGain = parts * vertebraGain / (1 + (parts - 1) * vertebraGain);
  return { angle, velocity: 0, influence: Math.min(1, 8 * spacing),
    bendSignal: 0, transferGain, bendPerSignal: spacing * bendWeight,
    positionGain: cosine + decay * sine, velocityGain: sine,
    returnGain: -(omega ** 2) * sine, dampingGain: cosine - decay * sine };
}

// across 是毛皮上的固定横向坐标。外弯侧拉薄，内弯侧略鼓。
function tailEdge(point, across) {
  const stretch = 1 + across * point.bendStrain;
  const offset = point.radius * across / Math.sqrt(stretch);
  return [point.x + Math.sin(point.angle) * offset, point.y - Math.cos(point.angle) * offset];
}

const STUDY_BODY_CONTOURS = [
  [[218, 368], [248, 270], [300, 263], [352, 316], [365, 346], [356, 385], [247, 390]],
  [[217, 218], [244, 188], [301, 187], [333, 167], [333, 226], [315, 253], [294, 263], [248, 259]],
];

class TailMotion {
  constructor(anchor, floorY, random = Math.random, bodyContours = STUDY_BODY_CONTOURS, shape = null) {
    this.anchor = anchor;
    this.random = random;
    this.shape = shape;
    this.idleShapeWeight = 1;
    this.formationTime = 0;
    this.poseIndex = 0;
    this.poseElapsed = 0;
    this.poseDuration = this.nextDuration();
    this.remainder = 0;
    this.attention = 0;
    this.links = [];
    this.rig = new WorldPointRig();
    this.spans = Array.from({ length: 3 }, () => ({ x: 0, y: 0 }));
    this.lift = TAIL_POSES[0].lift;
    this.liftCommand = this.lift;
    this.loweringWeight = 0;
    this.curl = TAIL_POSES[0].curl;
    this.dragLift = null;
    this.restCommand = null;
    this.floorTaps = null;
    this.action = null;
    this.sweep = 0;
    this.floorRest = false;
    this.wasDragging = false;
    // Sample the lift signal by material distance, independent of display rate or joint count.
    this.liftHistory = shape?.descent ? new Float64Array(Math.ceil(LOWERING_TRANSIT / TAIL_STEP) + 2) : null;
    this.historyHead = 0;
    this.floorY = floorY;
    this.world = new planck.World(planck.Vec2(0, 9.81));
    const pelvis = this.world.createBody();
    const floor = this.world.createBody();
    this.floorBody = floor;
    // 让碰撞面的外缘与画面里的地面重合（多边形自带碰撞边距）。
    const floorTop = (floorY - anchor.y) / TAIL_SCALE
      + planck.Settings.polygonRadius - planck.Settings.linearSlop;
    floor.createFixture(planck.Box(1, .1, planck.Vec2(0, floorTop + .1)), { friction: .65 });
    // 让卷起的尾尖沿躯干或脸颊滑过。位于身体内的尾根不参与身体碰撞。
    for (const contour of bodyContours) {
      const vertices = contour.map(([x, y]) => planck.Vec2((x - anchor.x) / TAIL_SCALE, (y - anchor.y) / TAIL_SCALE));
      pelvis.createFixture(planck.Polygon(vertices), { filterCategoryBits: 4, friction: .32 });
    }

    let pivot = planck.Vec2(0, 0);
    let parent = pelvis;
    let restY = anchor.y, previousLandingY = anchor.y;
    const floorMargin = planck.Settings.linearSlop * TAIL_SCALE;
    const landingBand = floorMargin / 4;
    // 动作曲线的两端固定在原始半椎节的中心，局部加密后仍按同一尾长位置取样。
    const firstCenter = vertebraLengths[0] / totalVertebraLength / 4;
    const lastCenter = (tailSegments.at(-2).end + 1) / 2;
    for (const [i, { end, cd, parts }] of tailSegments.entries()) {
      const start = i === 0 ? 0 : tailSegments[i - 1].end;
      const length = (end - start) * TAIL_LENGTH;
      const center = (start + end) / 2;
      const along = Math.max(0, (center - firstCenter) / (lastCenter - firstCenter));
      const bendLength = i === 0 ? length : (this.links[i - 1].length + length) / 2;
      const profile = tailProfile(along);
      profile.idleOffset = shape ? shape.idleAngle(center) - profile.rest : 0;
      const angle = shape?.formationDuration ? 0 : profile.rest + profile.idleOffset;
      // 按毛皮下缘计算贴地姿势。接近地面时逐渐压平目标弧线，各段仍维持原长。
      restY += length * TAIL_SCALE * Math.sin(profile.rest + (shape?.descent ? .22 : 0));
      const floorCenter = floorY - this.radiusAt(end) + (shape?.descent ? floorMargin * .5 : -floorMargin);
      const landingY = Math.min(restY, floorCenter)
        - landingBand * Math.log1p(Math.exp(-Math.abs(restY - floorCenter) / landingBand));
      const landingSlope = (landingY - previousLandingY) / (length * TAIL_SCALE);
      profile.landingOffset = Math.asin(Math.max(-1, Math.min(1, landingSlope))) - profile.rest;
      previousLandingY = landingY;
      const dx = length * Math.cos(angle);
      const dy = length * Math.sin(angle);
      const inertiaScale = shape?.descent?.inertiaScale ?? 1;
      const body = this.world.createDynamicBody({
        position: planck.Vec2(pivot.x + dx / 2, pivot.y + dy / 2),
        angle, angularDamping: shape?.descent ? 8 : 4, linearDamping: .20, allowSleep: false,
      });
      // 两端的圆共同提供这一节的质量、转动惯量及对地接触。
      for (const progress of [start, end]) {
        const radius = this.radiusAt(progress) / TAIL_SCALE;
        body.createFixture(planck.Circle(planck.Vec2((progress - center) * TAIL_LENGTH, 0), radius), {
          density: 100 * length, friction: .38, restitution: 0,
          filterCategoryBits: 2, filterMaskBits: along < .23 ? 1 : 1 | 4,
        });
      }
      // 细分后短节更容易在约束求解时急转；按细分倍率校正有效转动惯量。
      body.setMassData({ mass: body.getMass(), center: body.getLocalCenter(),
        I: body.getInertia() * parts ** 2 * inertiaScale });
      // Reighard & Jennings, figs. 8–9: the arch gives way to a groove around Cd8–9.
      // Gradually vary the planar bending allowance across this transition.
      // These limits are animation parameters. The first joint is sacrum–Cd1.
      const distalForm = smoothFraction((cd - 4) / 5);
      const range = i === 0 ? .83 : Math.min((.28 + .14 * distalForm) / parts, bendLength * (14 + 8 * distalForm));
      const joint = this.world.createJoint(new planck.RevoluteJoint({
        referenceAngle: 0, enableLimit: true, lowerAngle: -range, upperAngle: range,
        enableMotor: true, maxMotorTorque: 0,
      }, parent, body, pivot));
      // 用弹簧和阻尼近似椎间盘与周围韧带的被动抗弯。系数按本模型调校。
      // 骶尾连接单独驱动，其余连接按相邻两节的有效转动惯量分配力矩。
      const parentI = parent.getInertia(), childI = body.getInertia();
      const jointInertia = parentI * childI / (parentI + childI) / inertiaScale;
      const frequency = 28 - 10 * distalForm;
      // 中段在折返时可更快改变相邻椎节的夹角。
      const maxBendSpeed = i === 0 ? 1.65 : bendLength * (12 + 13 * along) * (1 + .6 * Math.sin(Math.PI * along) ** 2);
      const tapDelay = TAP_TRANSIT * (end - start) * (.65 + .70 * center);
      this.links.push({ body, joint, length, bendLength, end, along, profile, range, maxBendSpeed,
        span: this.spans[Math.min(2, Math.floor(center * 3))],
        tipWeight: smoothFraction((center - .38) / .60),
        tapGain: 1 / (1 + tapDelay * TAIL_PLAYBACK_RATE / TAIL_STEP),
        tapArrival: TAP_TRANSIT * center * (.65 + .35 * center),
        tapLiftReach: .13 + 1.42 * smoothFraction((center - .16) / .46)
          - .82 * smoothFraction((center - .65) / .35),
        tapStrikeReach: .10 + 1.65 * along ** 2,
        pose: angle, liftDelay: LOWERING_TRANSIT * center ** 1.25 / TAIL_STEP,
        follower: tailFollower(along, bendLength / TAIL_LENGTH, angle, parts),
        requestedBend: angle - parent.getAngle(),
        stiffness: jointInertia * frequency ** 2, damping: 1.4 * jointInertia * frequency });
      parent = body;
      pivot = planck.Vec2(pivot.x + dx, pivot.y + dy);
    }

    // 以伸直时支撑远端重量需要的力矩为尺度；粗壮的尾根承担整条尾巴。
    let distalMass = 0;
    let gravityTorque = 0;
    for (let i = this.links.length - 1; i >= 0; i -= 1) {
      const link = this.links[i];
      const { body, along, length } = link;
      const mass = body.getMass();
      gravityTorque += 9.81 * length * (distalMass + mass / 2);
      link.supportTorque = gravityTorque * (5 - along);
      distalMass += mass;
    }
    this.currentNodes = this.readNodes();
    this.previousNodes = this.currentNodes;
  }

  radiusAt(along) {
    if (this.shape) return this.shape.radiusAt(along);
    return 5.6 + 12.4 * (1 - along) ** .82;
  }

  nextDuration() {
    const nominal = TAIL_POSES[this.poseIndex + 1].time - TAIL_POSES[this.poseIndex].time;
    return nominal * (.8 + .5 * this.random());
  }

  resumeFromLift() {
    const goingDown = this.liftCommand <= this.lift;
    this.floorRest = goingDown;
    this.poseIndex = this.lift < .035 ? 4 : this.lift > .965 ? 1 : goingDown ? 3 : 0;
    this.poseDuration = this.nextDuration();
    this.poseElapsed = 0;
    if (this.poseIndex === 0 || this.poseIndex === 3) {
      // Rejoin the authored cycle at the actual height reached by the hand.
      const fraction = goingDown ? 1 - this.lift : this.lift;
      let lo = 0, hi = 1;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (smoothFraction(mid) < fraction) lo = mid;
        else hi = mid;
      }
      this.poseElapsed = this.poseDuration * (lo + hi) / 2;
    }
  }

  startAction(id) {
    const routine = this.shape?.routines?.[id];
    if (id !== "lower" && !routine) throw new RangeError("Unknown tail action");
    this.floorTaps = null;
    this.dragLift = null;
    this.action = {
      title: routine?.title ?? "受控放下", phase: routine ? "perform" : "raise",
      beats: routine?.beats, index: 0, elapsed: 0,
      from: { lift: this.lift, curl: this.curl, sweep: this.sweep }
    };
  }

  advanceAction() {
    const action = this.action;
    action.elapsed += TAIL_STEP;
    const formed = this.formationTime >= (this.shape?.formationDuration ?? 0);
    if (action.phase === "perform") {
      const beat = action.beats[action.index], from = action.from;
      const t = smoothFraction(action.elapsed / beat.duration);
      const target = {
        lift: from.lift + (beat.lift - from.lift) * t,
        curl: from.curl + (beat.curl - from.curl) * t,
        sweep: from.sweep + ((beat.sweep ?? 0) - from.sweep) * t
      };
      if (action.elapsed < beat.duration || (!formed && action.index === 0)) return target;
      if (action.index + 1 < action.beats.length) {
        action.index++;
        action.elapsed = 0;
        action.from = target;
        return target;
      }
    }
    if (action.phase === "raise") {
      if (action.elapsed < 2.8 || !formed) return { lift: 1, curl: .32, sweep: 0 };
    }
    if (action.phase !== "drop") {
      // Hand the live pose to the same supported descent used by the solo action.
      action.from = { lift: this.lift, curl: action.beats ? this.curl : .32 * this.lift, sweep: this.sweep };
      action.phase = "drop";
      action.elapsed = 0;
    }
    if (action.elapsed >= 4.1) {
      this.action = null;
      this.floorRest = true;
      this.poseIndex = 0;
      this.poseElapsed = 0;
      this.poseDuration = this.nextDuration();
    }
    const remaining = 1 - smoothFraction(action.elapsed / 1.68);
    return { lift: action.from.lift * remaining, curl: action.from.curl * remaining, sweep: action.from.sweep * remaining };
  }

  startFloorTaps() {
    this.action = null;
    this.dragLift = null;
    const entryDuration = .22 + .30 * this.lift;
    this.floorTaps = { beat: 0, age: 0, drive: 0, entryDuration };
    for (const link of this.links) {
      link.tapWave = 0;
      link.tapEntryOffset = link.body.getAngle() - link.profile.rest;
    }
    this.beginTapPhase("lift", entryDuration);
  }

  beginTapPhase(phase, duration) {
    const tap = this.floorTaps;
    tap.phase = phase;
    tap.time = 0;
    tap.duration = duration;
    tap.from = tap.drive;
  }

  advanceTapPhase() {
    const tap = this.floorTaps;
    if (tap.phase === "lift" && tap.time >= tap.duration + .035) {
      if (tap.beat === 3) this.beginTapPhase("settle", .34);
      else this.beginTapPhase("strike", .15);
    } else if (tap.phase === "strike" && tap.time > .075) {
      // 地面和身体都是静态物体，只有尾端接触地板才开始下一次回弹。
      const onFloor = this.links.some(({ end, body }) => {
        if (end < .90) return false;
        for (let edge = body.getContactList(); edge; edge = edge.next) {
          if (edge.other === this.floorBody && edge.contact.isTouching()) return true;
        }
        return false;
      });
      if (onFloor) {
        tap.beat++;
        this.beginTapPhase("lift", .21 - .03 * tap.beat);
      } else if (tap.time > .85) {
        this.beginTapPhase("settle", .34);
      }
    } else if (tap.phase === "settle" && tap.time >= tap.duration) {
      this.floorTaps = null;
      this.poseIndex = 0;
      this.poseElapsed = 0;
      this.poseDuration = this.nextDuration();
    }
  }

  step(pointerBend) {
    if (this.dragLift !== null) {
      this.floorTaps = null;
      this.action = null;
    }
    const tap = this.floorTaps;
    if (this.liftHistory && this.wasDragging && this.dragLift === null && !this.action && !tap) {
      this.resumeFromLift();
    }
    this.wasDragging = this.dragLift !== null;
    const command = this.action ? this.advanceAction() : (!tap && this.dragLift === null ? this.restCommand : null);
    const actionLift = command?.lift ?? null;
    this.sweep += ((command?.sweep ?? 0) - this.sweep) * -Math.expm1(-TAIL_STEP / .13);
    if (tap) {
      const dt = TAIL_STEP / TAIL_PLAYBACK_RATE;
      tap.time += dt;
      tap.age += dt;
      const goal = tap.phase === "lift" ? TAP_HEIGHTS[tap.beat] : tap.phase === "strike" ? -.17 : 0;
      tap.drive = tap.from + (goal - tap.from) * smoothFraction(tap.time / tap.duration);
    }
    const duration = this.shape?.formationDuration ?? 0;
    this.formationTime = Math.min(duration, this.formationTime + TAIL_STEP);
    const muscleGain = duration ? smoothFraction(this.formationTime / (duration * .57)) : 1;
    if (this.formationTime >= duration && actionLift === null && !(this.liftHistory && this.wasDragging)) {
      this.poseElapsed += TAIL_STEP;
    }
    if (this.poseElapsed >= this.poseDuration) {
      this.poseElapsed -= this.poseDuration;
      this.poseIndex = (this.poseIndex + 1) % (TAIL_POSES.length - 1);
      this.poseDuration = this.nextDuration();
    }
    const steer = this.dragLift === null && actionLift === null ? pointerBend : 0;
    this.attention += (steer - this.attention) * (1 - Math.exp(-TAIL_STEP / .15));
    const start = TAIL_POSES[this.poseIndex];
    const end = TAIL_POSES[this.poseIndex + 1];
    if (this.shape) {
      if (this.liftHistory && !tap && actionLift === null && this.dragLift === null) {
        if (end.lift < start.lift && end.lift === 0) this.floorRest = true;
        else if (this.lift > .95) this.floorRest = false;
      }
      const idle = !this.floorRest && !tap && actionLift === null && this.dragLift === null ? 1 : 0;
      const shapeTime = this.liftHistory && idle ? .55 : .22;
      this.idleShapeWeight += (idle - this.idleShapeWeight) * (1 - Math.exp(-TAIL_STEP / shapeTime));
    }
    const blend = smoothFraction(this.poseElapsed / this.poseDuration);
    const manualLift = this.dragLift ?? actionLift;
    const liftTarget = tap ? 0 : manualLift ?? (start.lift + (end.lift - start.lift) * blend);
    const curlTarget = command?.curl ?? (tap ? 0 : manualLift === null ? start.curl + (end.curl - start.curl) * blend : .32 * liftTarget);
    // 快速向下拖动或按下方向键时，先连续卸力，再由各关节跟随。
    if (this.liftHistory) {
      const change = (liftTarget - this.liftCommand) * -Math.expm1(-TAIL_STEP / .14);
      this.liftCommand += Math.max(-1.05 * TAIL_STEP, change);
    } else {
      this.liftCommand = Math.max(liftTarget, this.liftCommand - MAX_LOWERING_RATE * TAIL_STEP);
    }
    this.lift += (this.liftCommand - this.lift) * (1 - Math.exp(-TAIL_STEP / .10));
    if (this.liftHistory) {
      this.historyHead = (this.historyHead + 1) % this.liftHistory.length;
      this.liftHistory[this.historyHead] = this.lift;
    }
    const lowering = liftTarget < this.lift ? 1 : 0;
    this.loweringWeight += (lowering - this.loweringWeight) * (1 - Math.exp(-TAIL_STEP / .10));
    const landingBlend = this.loweringWeight * smoothFraction((.52 - this.lift) / .4);
    this.curl += (curlTarget - this.curl) * (1 - Math.exp(-TAIL_STEP / .24));
    const tapDrive = tap ? (tap.phase === "settle" ? 1 - smoothFraction(tap.time / tap.duration) : 1) : 0;
    let tapWave = tap?.drive ?? 0;
    for (const span of this.spans) { span.x = 0; span.y = 0; }
    for (const link of this.links) {
      const { profile, span } = link;
      let lift = this.lift, land = landingBlend;
      if (this.liftHistory) {
        const history = this.liftHistory, delay = link.liftDelay, whole = Math.floor(delay);
        const i = (this.historyHead + history.length - whole) % history.length;
        const j = (i + history.length - 1) % history.length;
        lift = history[i] + (history[j] - history[i]) * (delay - whole);
        land = (1 - this.idleShapeWeight) * smoothFraction(1 - lift / .70);
      }
      link.pose = profile.rest + (profile.upright - profile.rest) * lift - profile.hook * this.curl
        + profile.steer * this.attention * (.12 + .88 * lift) + profile.landingOffset * land;
      link.pose += this.idleShapeWeight * (1 - lift) * profile.idleOffset;
      link.pose *= muscleGain;
      if (tap) {
        // 每节只接收上一节的驱动，碰地换拍时保留还在向尾尖传播的弯曲。
        link.tapWave += link.tapGain * (tapWave - link.tapWave);
        tapWave = link.tapWave;
        const entry = 1 - smoothFraction((tap.age - link.tapArrival) / tap.entryDuration);
        // 上挑时中段先拱起，下拍时再把弯角移向末端。
        const liftMix = smoothFraction((tapWave + .06) / .12);
        const reach = link.tapStrikeReach + (link.tapLiftReach - link.tapStrikeReach) * liftMix;
        const tapPose = profile.rest + entry * link.tapEntryOffset - reach * tapWave;
        link.pose += tapDrive * (tapPose - link.pose);
      }
      span.x += link.length * Math.cos(link.pose);
      span.y += link.length * Math.sin(link.pose);
    }
    const [, middle, tip] = this.rig.update(0, 0, this.spans, TAIL_STEP / TAIL_PLAYBACK_RATE);
    const relativeTip = Math.atan2(Math.sin(tip.offset - middle.offset), Math.cos(tip.offset - middle.offset));
    // 中段跟随点的偏角驱动弯曲沿链条传递，尾尖跟随点只补充远端的相对弯曲。
    let bendSignal = Math.tanh(middle.offset / .35);
    const tipBend = .25 * Math.tanh(relativeTip / .55);
    let parentPose = 0, parentFollow = 0;
    for (const link of this.links) {
      const { joint, body, along, pose, follower, range, maxBendSpeed, supportTorque, stiffness, damping } = link;
      follower.bendSignal += follower.transferGain * (bendSignal - follower.bendSignal);
      bendSignal = follower.bendSignal;
      const target = parentFollow + (pose - parentPose) + follower.bendPerSignal * (bendSignal + link.tipWeight * tipBend);
      if (along === 0) {
        follower.angle = pose;
      } else {
        const offset = follower.angle - target;
        follower.angle = target + follower.positionGain * offset + follower.velocityGain * follower.velocity;
        follower.velocity = follower.returnGain * offset + follower.dampingGain * follower.velocity;
      }
      // 惯性弯曲按椎节所占弧长分配，避免尾尖的短节反复累加整段延迟。
      // 下一节接收上一节经过限位后的朝向。
      const followed = target + follower.influence * (follower.angle - target);
      const localDrive = tapDrive * (1 - .58 * link.tipWeight);
      const guided = followed + .84 * localDrive * (pose - followed);
      const desiredAngle = Math.max(-range, Math.min(range, guided - parentFollow));
      const feedForward = (desiredAngle - link.requestedBend) / TAIL_STEP;
      link.requestedBend = desiredAngle;
      parentPose = pose;
      parentFollow += desiredAngle;
      const angle = joint.getJointAngle();
      const error = desiredAngle - angle;
      const passiveTorque = -stiffness * angle - damping * joint.getJointSpeed();
      body.applyTorque(passiveTorque);
      joint.getBodyA().applyTorque(-passiveTorque);
      // 肌肉只能以有限的力矩追赶目标，实际位置和速度由物理引擎积分。
      const speed = (9 - 2 * along + 10 * localDrive) * error + (.72 + .22 * localDrive) * feedForward;
      // 尾根仍承重。放低时逐步卸去远端维持姿势的力，让重力和地面约束参与收尾。
      joint.setMaxMotorTorque(supportTorque * (1 - .68 * along * (1 - this.lift)) * (1 + 1.1 * localDrive));
      if (this.liftHistory) {
        // Damping dissipates motion; it cannot support a motionless link against gravity.
        body.setLinearDamping(tap ? .20 : this.shape.descent.activeLinearDamping);
      }
      const speedLimit = maxBendSpeed * (1 + 1.6 * localDrive);
      joint.setMotorSpeed(Math.max(-speedLimit, Math.min(speedLimit, speed)));
    }
    const tipNode = this.currentNodes.at(-1);
    if (tap && this.floorY - tipNode.y - tipNode.radius < 24) {
      // 拍到地面前缩短碰撞步长，同一股力矩贯穿三个子步，避免轻小的尾骨瞬间折起。
      this.world.setAutoClearForces(false);
      for (let i = 0; i < 3; i++) this.world.step(TAIL_STEP / 3, 500, 18);
      this.world.clearForces();
      this.world.setAutoClearForces(true);
    } else {
      this.world.step(TAIL_STEP, 1000, 12);
    }
    this.previousNodes = this.currentNodes;
    this.currentNodes = this.readNodes(this.previousNodes);
    if (tap) this.advanceTapPhase();
  }

  advance(elapsed, pointerBend) {
    // 切回后台标签页时忽略长时间的积压，常规帧率共用同一个物理步长。
    this.remainder += Math.min(.12, Math.max(0, elapsed)) * TAIL_PLAYBACK_RATE;
    while (this.remainder >= TAIL_STEP - 1e-12) {
      this.step(pointerBend);
      this.remainder -= TAIL_STEP;
    }
  }

  readNodes(previous) {
    const nodes = [{ ...this.anchor, radius: this.radiusAt(0), progress: 0 }];
    for (const link of this.links) {
      const end = link.body.getWorldPoint(planck.Vec2(link.length / 2, 0));
      nodes.push({
        x: this.anchor.x + end.x * TAIL_SCALE, y: this.anchor.y + end.y * TAIL_SCALE,
        radius: this.radiusAt(link.end), progress: link.end,
      });
    }

    // 有符号曲率 × 局部半径近似两侧的纵向应变。只对毛皮响应做时间平滑。
    const response = 1 - Math.exp(-TAIL_STEP / .055);
    nodes[0].bendStrain = nodes.at(-1).bendStrain = 0;
    for (let i = 1; i < nodes.length - 1; i++) {
      const a = nodes[i - 1], b = nodes[i], c = nodes[i + 1];
      const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y;
      const turn = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
      const spacing = (Math.hypot(ux, uy) + Math.hypot(vx, vy)) / 2;
      const strain = Math.max(-.32, Math.min(.32, b.radius * turn / spacing));
      b.bendStrain = previous ? previous[i].bendStrain + response * (strain - previous[i].bendStrain) : strain;
    }
    return nodes;
  }

  jointPositions() {
    const blend = Math.max(0, Math.min(1, this.remainder / TAIL_STEP));
    return this.currentNodes.map((current, i) => {
      const previous = this.previousNodes[i];
      return { x: previous.x + (current.x - previous.x) * blend,
        y: previous.y + (current.y - previous.y) * blend, radius: current.radius, progress: current.progress,
        bendStrain: previous.bendStrain + (current.bendStrain - previous.bendStrain) * blend };
    });
  }

  outlinePoints(nodes = this.jointPositions()) {
    // 三次 B 样条在骨节交界处保持切线和曲率连续。镜像控制点将两端固定在骨架上。
    const extend = (end, neighbour) => ({
      x: 2 * end.x - neighbour.x, y: 2 * end.y - neighbour.y,
      progress: 2 * end.progress - neighbour.progress, bendStrain: -neighbour.bendStrain,
    });
    const controls = [extend(nodes[0], nodes[1]), ...nodes, extend(nodes.at(-1), nodes.at(-2))];
    const points = [];
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = controls[i], b = controls[i + 1], c = controls[i + 2], d = controls[i + 3];
      const samples = Math.max(2, Math.ceil((c.progress - b.progress) * 185));
      const last = i === nodes.length - 2;
      for (let sample = 0; sample < samples || (last && sample === samples); sample++) {
        const t = sample / samples;
        const u = 1 - t;
        const w0 = u ** 3 / 6, w3 = t ** 3 / 6;
        const w1 = (4 - 6 * t * t + 3 * t ** 3) / 6, w2 = 1 - w0 - w1 - w3;
        const value = key => w0 * a[key] + w1 * b[key] + w2 * c[key] + w3 * d[key];
        const tangent = key => .5 * u * u * (b[key] - a[key]) + (.5 + t * u) * (c[key] - b[key])
          + .5 * t * t * (d[key] - c[key]);
        const progress = Math.max(0, Math.min(1, value("progress")));
        const cap = smoothFraction((progress - .975) / .025);
        const radius = this.radiusAt(progress);
        points.push({ x: value("x"), y: value("y"), angle: Math.atan2(tangent("y"), tangent("x")),
          radius: radius + (nodes.at(-1).radius - radius) * cap, progress, bendStrain: value("bendStrain") * (1 - cap) });
      }
    }
    return points;
  }
}
