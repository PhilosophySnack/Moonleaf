// The bind mesh is straight. s is material distance along it, independent of pose.
const GINKGO_LENGTH = 675;
const GINKGO_FLOOR = 1180;
const ginkgoUnits = (TAIL_LENGTH * TAIL_SCALE) / GINKGO_LENGTH;
const GINKGO_PELVIS = { x: 742, y: 993, z: -45, yaw: -0.22 };
function ginkgoRadius(s) {
  return 61 + 26 * smoothFraction((s - 0.1) / 0.53) - 18 * smoothFraction((s - 0.73) / 0.27);
}
function bendRamp(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}
const GINKGO_SHAPE = {
  // Muscle directions in the sagittal solver, never screen-space ink positions.
  idleAngle(s) {
    return 0.63 - 2.05 * bendRamp((s - 0.035) / 0.63) - 2.11 * bendRamp((s - 0.7) / 0.31);
  },
  radiusAt(s) {
    return ginkgoRadius(s) * ginkgoUnits;
  },
  formationDuration: 4.6,
  descent: { inertiaScale: 3.5, activeLinearDamping: 8 },
  // Each beat gives the muscles a target height, distal bend (radians), and
  // optional sideways sweep. The existing joint dynamics carry the movement.
  routines: {
    greeting: {
      title: "竖尾问候",
      beats: [
        { label: "舒展抬尾", duration: 2.15, lift: .87, curl: -.12 },
        { label: "尾尖向外打弯", duration: 1.15, lift: .94, curl: -1.55 },
        { label: "停一拍", duration: .85, lift: .94, curl: -1.55 }
      ]
    },
    sweep: {
      title: "低位扫尾",
      beats: [
        { label: "低低抬起", duration: 1.45, lift: .26, curl: .22 },
        { label: "向后扫", duration: 1.65, lift: .30, curl: .42, sweep: -1.02 },
        { label: "扫回身侧", duration: 1.75, lift: .24, curl: .15, sweep: .38 },
        { label: "轻轻回摆", duration: 1.30, lift: .21, curl: .23, sweep: -.62 }
      ]
    },
    flick: {
      title: "尾尖轻弹",
      beats: [
        { label: "抬到半高", duration: 1.65, lift: .46, curl: .03 },
        { label: "稳住尾根", duration: 1.00, lift: .46, curl: .03 },
        { label: "挑起尾尖", duration: .70, lift: .46, curl: 1.75 },
        { label: "松开", duration: .85, lift: .46, curl: -1.10 },
        { label: "再轻挑一下", duration: .62, lift: .46, curl: 1.25 },
        { label: "回稳", duration: .85, lift: .46, curl: .04 }
      ]
    }
  }
};
const GINKGO_COLLIDERS = [
  [
    [280, 930],
    [350, 680],
    [435, 578],
    [722, 580],
    [780, 687],
    [810, 864],
    [755, 1045],
    [637, 1160]
  ],
  [
    [318, 336],
    [425, 205],
    [680, 197],
    [837, 318],
    [873, 443],
    [782, 552],
    [442, 563],
    [291, 456]
  ]
].map((poly) => poly.map(([x, y]) => [x * ginkgoUnits, y * ginkgoUnits]));

function ginkgoDirection(a, b) {
  const x = b.x - a.x,
    y = b.y - a.y,
    z = b.z - a.z;
  const length = Math.max(1e-8, Math.hypot(x, y, z));
  return { x: x / length, y: y / length, z: z / length };
}
function ginkgoProject(p) {
  const perspective = (3300 - GINKGO_PELVIS.z) / (3300 - p.z);
  return { x: 590 + (p.x - 590) * perspective, y: 640 + (p.y - 640) * perspective, z: p.z };
}
class GinkgoTailMotion extends TailMotion {
  constructor(random = Math.random) {
    super(
      { x: GINKGO_PELVIS.x * ginkgoUnits, y: GINKGO_PELVIS.y * ginkgoUnits },
      GINKGO_FLOOR * ginkgoUnits,
      random,
      GINKGO_COLLIDERS,
      GINKGO_SHAPE
    );
    this.axial = this.links.map(() => ({
      yaw: new EarSpring(GINKGO_PELVIS.yaw, 0.87),
      roll: new EarSpring(0, 0.78)
    }));
    this.spatial = this.liftIntoSpace();
    this.previousSpatial = this.spatial;
  }

  step(steer) {
    super.step(steer);
    const drive = bendRamp(this.formationTime / (GINKGO_SHAPE.formationDuration * 0.57));
    const curl = this.idleShapeWeight * (1 - this.lift) * drive;
    let yawLag = 0,
      rollLag = 0;
    this.links.forEach((link, i) => {
      const s = link.end,
        { yaw, roll } = this.axial[i];
      const turn = bendRamp((s - 0.52) / 0.48);
      const yawGoal = GINKGO_PELVIS.yaw + 0.55 * this.attention * (0.24 + 0.76 * s)
        - 0.95 * curl * turn + 1.32 * this.sweep * (.44 + .56 * s);
      const rollGoal =
        0.55 * (yaw.value - GINKGO_PELVIS.yaw) + 0.22 * Math.tanh(link.body.getAngularVelocity()) * s;
      yaw.follow(yawGoal + 0.62 * yawLag, 19 - 6 * s, TAIL_STEP);
      roll.follow(rollGoal + 0.65 * rollLag, 21 - 7 * s, TAIL_STEP);
      yawLag = yaw.value - yawGoal;
      rollLag = roll.value - rollGoal;
    });
    this.previousSpatial = this.spatial;
    this.spatial = this.liftIntoSpace(this.spatial);
  }

  liftIntoSpace(previous) {
    // Rotate each horizontal displacement about gravity: segment length and
    // floor height from Planck are preserved as it travels into/out of view.
    const nodes = [{ ...GINKGO_PELVIS, roll: 0, progress: 0, kx: 0, ky: 0, kz: 0 }];
    this.links.forEach((link, i) => {
      const a = this.currentNodes[i],
        b = this.currentNodes[i + 1],
        parent = nodes[i];
      const horizontal = (b.x - a.x) / ginkgoUnits,
        { yaw, roll } = this.axial[i];
      nodes.push({
        x: parent.x + horizontal * Math.cos(yaw.value),
        y: b.y / ginkgoUnits,
        z: parent.z + horizontal * Math.sin(yaw.value),
        roll: roll.value,
        progress: link.end,
        kx: 0,
        ky: 0,
        kz: 0
      });
    });
    const gain = -Math.expm1(-TAIL_STEP / 0.065);
    for (let i = 1; i < nodes.length - 1; i++) {
      const a = nodes[i - 1],
        p = nodes[i],
        b = nodes[i + 1];
      const before = ginkgoDirection(a, p),
        after = ginkgoDirection(p, b);
      const spacing = 0.5 * (b.progress - a.progress) * GINKGO_LENGTH;
      for (const axis of ["x", "y", "z"]) {
        const key = "k" + axis,
          target = (after[axis] - before[axis]) / spacing;
        p[key] = previous ? previous[i][key] + gain * (target - previous[i][key]) : target;
      }
    }
    return nodes;
  }

  spatialJoints() {
    const t = Math.max(0, Math.min(1, this.remainder / TAIL_STEP));
    return this.spatial.map((b, i) => {
      const a = this.previousSpatial[i],
        p = { progress: b.progress };
      for (const k of GINKGO_FIELDS) p[k] = a[k] + t * (b[k] - a[k]);
      return p;
    });
  }
}
const GINKGO_FIELDS = ["x", "y", "z", "roll", "kx", "ky", "kz"];
function createGinkgoTail() {
  return new GinkgoTailMotion();
}

// Resample by material distance before smoothing: closely spaced distal joints
// do not acquire more influence on the skin than an equal length of the shaft.
const GINKGO_SKIN_WEIGHTS = [1, 8, 28, 56, 70, 56, 28, 8, 1];
function ginkgoRail(nodes) {
  const spans = 28,
    divisions = 4,
    stations = [];
  let j = 1;
  for (let i = 0; i <= spans; i++) {
    const s = i / spans;
    while (j < nodes.length - 1 && nodes[j].progress < s) j++;
    const a = nodes[j - 1],
      b = nodes[j],
      t = (s - a.progress) / (b.progress - a.progress);
    const p = {};
    for (const k of GINKGO_FIELDS) p[k] = a[k] + t * (b[k] - a[k]);
    stations.push(p);
  }
  // Share short turns between neighbouring skin stations in midair. Increase
  // that response as successive links settle onto the floor.
  const controls = stations.map((p, i) => {
    const clearance = GINKGO_FLOOR - p.y - ginkgoRadius(i / spans);
    const nearFloor = 1 - bendRamp((clearance - 18) / 125);
    const weight = (.55 + .45 * nearFloor) * bendRamp((Math.min(i, spans - i) - 1) / 3);
    if (!weight) return p;
    const filtered = { ...p };
    for (let j = 0; j < GINKGO_SKIN_WEIGHTS.length; j++) {
      const q = stations[Math.max(0, Math.min(spans, i + j - 4))];
      const gain = weight * GINKGO_SKIN_WEIGHTS[j] / 256;
      for (const field of GINKGO_FIELDS) filtered[field] += (q[field] - p[field]) * gain;
    }
    return filtered;
  });
  const mirror = (a, b) => Object.fromEntries(GINKGO_FIELDS.map((k) => [k, 2 * a[k] - b[k]]));
  controls.unshift(mirror(controls[0], controls[1]));
  controls.push(mirror(controls.at(-1), controls.at(-2)));
  const rail = [];
  for (let i = 0; i <= spans * divisions; i++) {
    const index = Math.min(spans - 1, Math.floor(i / divisions)),
      t = i / divisions - index,
      u = 1 - t;
    const a = controls[index],
      b = controls[index + 1],
      c = controls[index + 2],
      d = controls[index + 3];
    const w0 = u ** 3 / 6,
      w1 = (4 - 6 * t * t + 3 * t ** 3) / 6,
      w3 = t ** 3 / 6,
      w2 = 1 - w0 - w1 - w3;
    const p = { s: i / (spans * divisions) };
    for (const k of GINKGO_FIELDS) p[k] = w0 * a[k] + w1 * b[k] + w2 * c[k] + w3 * d[k];
    rail.push(p);
  }
  return rail;
}

const GINKGO_SECTORS = 32;
const ginkgoCircle = Array.from({ length: GINKGO_SECTORS }, (_, i) => {
  const a = (i * 2 * Math.PI) / GINKGO_SECTORS;
  return [Math.cos(a), Math.sin(a)];
});
function ginkgoTube(nodes) {
  const rail = ginkgoRail(nodes),
    rings = [];
  let nx = 0,
    ny = -1,
    nz = 0;
  for (let i = 0; i < rail.length; i++) {
    const p = rail[i],
      before = rail[Math.max(0, i - 1)],
      after = rail[Math.min(i + 1, rail.length - 1)];
    const t = ginkgoDirection(before, after);
    const twistRate = (after.roll - before.roll) / ((after.s - before.s) * GINKGO_LENGTH);
    // Soft tissue shares strain over a patch of skin on either side of the station.
    const curvature = {};
    for (const k of ["kx", "ky", "kz"]) {
      const at = (offset) => rail[Math.min(rail.length - 1, Math.max(0, i + offset))][k];
      curvature[k] = (at(-10) + 4 * at(-5) + 6 * p[k] + 4 * at(5) + at(10)) / 16;
    }
    // Parallel transport of the cross section, then material roll about the tangent.
    const dot = nx * t.x + ny * t.y + nz * t.z;
    nx -= dot * t.x;
    ny -= dot * t.y;
    nz -= dot * t.z;
    const inv = 1 / Math.hypot(nx, ny, nz);
    nx *= inv;
    ny *= inv;
    nz *= inv;
    const bx = t.y * nz - t.z * ny,
      by = t.z * nx - t.x * nz,
      bz = t.x * ny - t.y * nx;
    const radius = ginkgoRadius(p.s),
      c = Math.cos(p.roll),
      s = Math.sin(p.roll);
    function ring(capAngle) {
      const station = radius * Math.sin(capAngle),
        cap = Math.cos(capAngle);
      return ginkgoCircle.map(([cos, sin]) => {
        // Same point on the same elliptical section in every pose.
        const u = cap * radius * (cos * c - 0.84 * sin * s),
          v = cap * radius * (cos * s + 0.84 * sin * c);
        const dx = u * nx + v * bx,
          dy = u * ny + v * by,
          dz = u * nz + v * bz;
        const bend = curvature.kx * dx + curvature.ky * dy + curvature.kz * dz;
        // Longitudinal stretch = 1 - curvature dot offset. Preserve some
        // volume through thinning on the stretched side and bulging inside.
        const stretch = Math.hypot(1 - 0.55 * Math.tanh(bend / 0.55), twistRate * Math.hypot(u, v));
        let width = stretch ** -0.3;
        const inner = bend * width;
        if (inner > 0.65) width *= (0.65 + 0.22 * Math.tanh((inner - 0.65) / 0.22)) / inner;
        return ginkgoProject({
          x: p.x + t.x * station + dx * width,
          y: p.y + t.y * station + dy * width,
          z: p.z + t.z * station + dz * width
        });
      });
    }
    if (i === 0) for (let k = 8; k > 0; k--) rings.push({ s: p.s, vertices: ring((-k * Math.PI) / 16) });
    rings.push({ s: p.s, vertices: ring(0) });
    if (i === rail.length - 1)
      for (let k = 1; k <= 8; k++) rings.push({ s: p.s, vertices: ring((k * Math.PI) / 16) });
  }
  return rings;
}

// The raster mask supplies the visible loops, but a pixel boundary cannot
// locate an almost horizontal edge to subpixel precision. Adjacent faces
// with opposite projected winding share a candidate silhouette segment.
function ginkgoSilhouette(rings, facing) {
  const segments = [];
  function add(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, length2 = dx * dx + dy * dy;
    if (length2 < 1e-8) return;
    segments.push({ a, dx, dy, inv: 1 / length2,
      left: Math.min(a.x, b.x) - 2, right: Math.max(a.x, b.x) + 2,
      top: Math.min(a.y, b.y) - 2, bottom: Math.max(a.y, b.y) + 2 });
  }
  const n = GINKGO_SECTORS;
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i].vertices, b = rings[i + 1].vertices, row = i * n;
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n, faces = facing[row + j];
      const first = faces & 1, second = faces >> 1;
      if (first !== second) add(a[j], b[k]);
      if (first !== (facing[row + (j + n - 1) % n] >> 1)) add(a[j], b[j]);
      if (i > 0 && second !== (facing[row - n + j] & 1)) add(a[j], a[k]);
    }
  }
  return segments;
}

function ginkgoOutlineSample(x, y, segments) {
  let nearest = 4, px = x, py = y;
  for (const edge of segments) {
    if (x < edge.left || x > edge.right || y < edge.top || y > edge.bottom) continue;
    const t = Math.max(0, Math.min(1, ((x - edge.a.x) * edge.dx + (y - edge.a.y) * edge.dy) * edge.inv));
    const sx = edge.a.x + t * edge.dx, sy = edge.a.y + t * edge.dy;
    const d2 = (sx - x) ** 2 + (sy - y) ** 2;
    if (d2 < nearest) { nearest = d2; px = sx; py = sy; }
  }
  return { x: px, y: py };
}

// Smooth along each visible loop by distance in artwork units. As the tube
// turns back on itself, its apparent edge can jump from the shaft to the cap
// within a few samples. Keep distinct occlusion loops and their windings.
function ginkgoSmoothOutline(points) {
  const n = points.length, distance = [0];
  for (let i = 0; i < n; i++) {
    const a = points[i], b = points[(i + 1) % n];
    distance.push(distance[i] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const perimeter = distance[n];
  if (perimeter < 1) return points;
  const stride = Math.min(12, perimeter / 40);
  return points.map((_, i) => {
    let x = 0, y = 0;
    for (let k = 0; k < GINKGO_SKIN_WEIGHTS.length; k++) {
      const s = (distance[i] + (k - 4) * stride + perimeter) % perimeter;
      let lo = 0, hi = n;
      while (hi - lo > 1) {
        const mid = (lo + hi) >>> 1;
        if (distance[mid] <= s) lo = mid;
        else hi = mid;
      }
      const a = points[lo], b = points[hi % n];
      const t = (s - distance[lo]) / Math.max(1e-8, distance[hi] - distance[lo]);
      const w = GINKGO_SKIN_WEIGHTS[k] / 256;
      x += w * (a.x + (b.x - a.x) * t);
      y += w * (a.y + (b.y - a.y) * t);
    }
    return { x, y };
  });
}

// Small depth buffer for the tail only. It works in the regular 2-D canvas
// and distinguishes a real overlap from two nearby samples on one surface.
class GinkgoTailLayer {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.ctx = this.canvas.getContext("2d");
  }
  allocate(w, h) {
    if (this.pixels && w <= this.canvas.width && h <= this.canvas.height) return;
    this.canvas.width = Math.ceil(Math.max(w, this.pixels ? this.canvas.width : 0) / 64) * 64;
    this.canvas.height = Math.ceil(Math.max(h, this.pixels ? this.canvas.height : 0) / 64) * 64;
    const n = this.canvas.width * this.canvas.height;
    this.depth = new Float32Array(n);
    this.material = new Float32Array(n);
    this.crease = new Float32Array(n);
    this.pixels = this.ctx.createImageData(this.canvas.width, this.canvas.height);
  }
  triangle(a, b, c, sa, sb, sc) {
    const abx = b.x - a.x,
      aby = b.y - a.y,
      acx = c.x - a.x,
      acy = c.y - a.y;
    const area = abx * acy - aby * acx;
    if (Math.abs(area) < 1e-5) return area > 0;
    const iw = 1 / area,
      pitch = this.canvas.width;
    const left = Math.ceil(Math.min(a.x, b.x, c.x)),
      right = Math.floor(Math.max(a.x, b.x, c.x));
    const top = Math.ceil(Math.min(a.y, b.y, c.y)),
      bottom = Math.floor(Math.max(a.y, b.y, c.y));
    for (let y = top; y <= bottom; y++) {
      let u = ((left - a.x) * acy - (y - a.y) * acx) * iw,
        v = (abx * (y - a.y) - aby * (left - a.x)) * iw;
      let k = y * pitch + left;
      for (let x = left; x <= right; x++, k++, u += acy * iw, v -= aby * iw) {
        if (u < -0.00001 || v < -0.00001 || u + v > 1.00001) continue;
        const z = a.z + (b.z - a.z) * u + (c.z - a.z) * v;
        if (z > this.depth[k]) {
          this.depth[k] = z;
          this.material[k] = sa + (sb - sa) * u + (sc - sa) * v;
        }
      }
    }
    return area > 0;
  }
  render(nodes, scale, showMaterialPoints) {
    const rings = ginkgoTube(nodes);
    this.materialPoints = [];
    if (showMaterialPoints) {
      // Equal intervals in the bind tube. Track the two opposite meridians
      // through the very same projection used by the skin.
      for (let i = 1; i < 8; i++) {
        const shaft = rings[8 + Math.round(((rings.length - 17) * i) / 8)];
        this.materialPoints.push(
          [shaft.vertices[0], shaft.vertices[GINKGO_SECTORS / 2]].map((p) => ({ ...p }))
        );
      }
    }
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const ring of rings)
      for (const p of ring.vertices) {
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
    // Integer alignment in raster space avoids jitter from a changing tile origin.
    const ox = Math.floor(x0 * scale) - 3,
      oy = Math.floor(y0 * scale) - 3;
    const w = Math.ceil(x1 * scale) - ox + 4,
      h = Math.ceil(y1 * scale) - oy + 4;
    this.allocate(w, h);
    this.left = ox / scale;
    this.top = oy / scale;
    this.scale = scale;
    this.width = w;
    this.height = h;
    const pitch = this.canvas.width,
      n = pitch * h;
    this.depth.fill(-Infinity, 0, n);
    for (const ring of rings)
      for (const p of ring.vertices) {
        p.x = p.x * scale - ox;
        p.y = p.y * scale - oy;
      }
    const facing = new Uint8Array((rings.length - 1) * GINKGO_SECTORS);
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1],
        b = rings[i];
      for (let j = 0; j < GINKGO_SECTORS; j++) {
        const k = (j + 1) % GINKGO_SECTORS;
        const first = this.triangle(a.vertices[j], b.vertices[j], b.vertices[k], a.s, b.s, b.s);
        const second = this.triangle(a.vertices[j], b.vertices[k], a.vertices[k], a.s, b.s, a.s);
        facing[(i - 1) * GINKGO_SECTORS + j] = Number(first) | (Number(second) << 1);
      }
    }
    const { depth, material, crease } = this,
      max = 1e3,
      foldWidth = 4 * scale;
    crease.fill(max, 0, n);
    const adjacent = [-1, 1, -pitch, pitch];
    const boundary = new Map();
    this.hasCrease = false;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1, k = y * pitch + 1; x < w - 1; x++, k++) {
        if (depth[k] === -Infinity) continue;
        if (depth[k - pitch] === -Infinity) boundary.set(k, k + 1);
        if (depth[k + 1] === -Infinity) boundary.set(k + 1, k + 1 + pitch);
        if (depth[k + pitch] === -Infinity) boundary.set(k + 1 + pitch, k + pitch);
        if (depth[k - 1] === -Infinity) boundary.set(k + pitch, k);
        for (const d of adjacent) {
          if (depth[k + d] === -Infinity) continue;
          const separation = Math.abs(material[k] - material[k + d]);
          const depthGap = depth[k] - depth[k + d];
          if (separation <= 0.1 || depthGap <= 10) continue;
          const visible = bendRamp((separation - 0.1) / 0.14) * bendRamp((depthGap - 10) / 32);
          if (visible > 0) {
            this.hasCrease = true;
            crease[k] = Math.min(crease[k], (1 - visible) * foldWidth);
          }
        }
      }
    // Trace the visible mesh coverage, then stroke it as a continuous vector
    // path at canvas resolution. This also handles multiple loops at a crossing.
    const silhouette = ginkgoSilhouette(rings, facing);
    this.outline = new Path2D();
    while (boundary.size) {
      const first = boundary.keys().next().value,
        loop = [];
      let key = first;
      while (boundary.has(key)) {
        loop.push(key);
        const next = boundary.get(key);
        boundary.delete(key);
        key = next;
      }
      if (key !== first || loop.length < 6) continue;
      const count = Math.max(4, Math.round(loop.length / (6.5 * scale))),
        points = [];
      for (let i = 0; i < count; i++) {
        const start = Math.floor((i * loop.length) / count),
          end = Math.floor(((i + 1) * loop.length) / count);
        let x = 0,
          y = 0;
        for (let j = start; j < end; j++) {
          x += loop[j] % pitch;
          y += Math.floor(loop[j] / pitch);
        }
        const p = ginkgoOutlineSample(x / (end - start) - .5, y / (end - start) - .5, silhouette);
        points.push({ x: this.left + p.x / scale, y: this.top + p.y / scale });
      }
      const rim = ginkgoSmoothOutline(points);
      let a = rim.at(-1),
        b = rim[0];
      this.outline.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
      for (let i = 0; i < count; i++) {
        a = rim[i];
        b = rim[(i + 1) % count];
        this.outline.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
      this.outline.closePath();
    }
    if (!this.hasCrease) return;
    // Only ink a crease where the nearer surface actually occludes a distant
    // material station. No tip mark is stored or painted onto the neutral mesh.
    const rgba = this.pixels.data;
    for (let pass = 0; pass < 2; pass++) {
      const sign = pass === 0 ? 1 : -1,
        dy = sign * pitch;
      for (let row = 1; row < h - 1; row++) {
        const y = pass === 0 ? row : h - 1 - row;
        for (let col = 1; col < w - 1; col++) {
          const x = pass === 0 ? col : w - 1 - col,
            k = y * pitch + x,
            pixel = 4 * k;
          if (depth[k] === -Infinity) {
            rgba[pixel + 3] = 0;
            continue;
          }
          crease[k] = Math.min(
            crease[k],
            crease[k - sign] + 1,
            crease[k - dy] + 1,
            crease[k - dy - sign] + 1.414,
            crease[k - dy + sign] + 1.414
          );
          if (pass === 0) continue;
          const line = Math.max(0, Math.min(1, foldWidth + 0.5 - crease[k]));
          rgba[pixel] = 145;
          rgba[pixel + 1] = 144;
          rgba[pixel + 2] = 143;
          rgba[pixel + 3] = Math.round(255 * line);
        }
      }
    }
    // A reused tile may have been larger in the preceding frame.
    for (let x = 0; x < w; x++) {
      rgba[4 * x + 3] = 0;
      rgba[4 * ((h - 1) * pitch + x) + 3] = 0;
    }
    for (let y = 0; y < h; y++) {
      rgba[4 * y * pitch + 3] = 0;
      rgba[4 * (y * pitch + w - 1) + 3] = 0;
    }
    this.ctx.putImageData(this.pixels, 0, 0, 0, 0, w, h);
  }
  paint(ctx) {
    ctx.fillStyle = GINKGO_INK;
    ctx.fill(this.outline);
    if (this.hasCrease) {
      ctx.save();
      ctx.clip(this.outline);
      ctx.drawImage(
        this.canvas,
        0,
        0,
        this.width,
        this.height,
        this.left,
        this.top,
        this.width / this.scale,
        this.height / this.scale
      );
      ctx.restore();
    }
    ctx.strokeStyle = GINKGO_RIM;
    ctx.lineWidth = 8;
    ctx.stroke(this.outline);
  }
  paintMaterialPoints(ctx) {
    for (const pair of this.materialPoints) {
      pair.forEach((point, side) => {
        ctx.fillStyle = side === 0 ? "#a8d2c0" : "#e5bc85";
        ctx.beginPath();
        ctx.arc(point.x, point.y, 5, 0, 2 * Math.PI);
        ctx.fill();
      });
    }
  }
}
