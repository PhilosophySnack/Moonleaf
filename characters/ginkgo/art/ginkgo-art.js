// Landmarks are in pixels of ginkgo-cat-front-traced-tail-root.png.
const GINKGO_VIEW = { width: 704, height: 535, scale: .41, centerX: 664, centerY: 633 };
const GINKGO_INK = "#111111", GINKGO_RIM = "#faf8f2";

const GINKGO_EARS = [
  { outer: [308, 322], inner: [508, 181], pivot: [398, 265], scale: 2.30,
    rim: [[308, 322], [295, 238, 308, 144, 342, 96], [353, 77, 363, 67, 383, 78],
      [427, 95, 480, 144, 508, 181]] },
  { outer: [850, 327], inner: [648, 178], pivot: [760, 269], scale: 1.96,
    rim: [[648, 178], [688, 135, 724, 115, 768, 139], [808, 158, 850, 156, 869, 184],
      [887, 212, 883, 232, 858, 242], [862, 270, 855, 309, 850, 327]],
    fold: [[737, 181], [768, 231, 809, 257, 858, 242]] },
];
function ginkgoEarMap(ear, cut) {
  const tilt = ear.tilt.value - EAR_POSES.relaxed.tilt - ear.side * .025;
  const fold = ear.fold.value - EAR_POSES.relaxed.fold, turn = ear.turn.value - EAR_POSES.relaxed.turn;
  const [cx, cy] = cut.pivot;
  const angle = .94 * tilt, swing = ear.side * Math.sin(angle) * .88;
  const drop = 1 - Math.cos(angle) + .22 * fold;
  return (x, y) => {
    // The root line slopes from the temple to the crown. Pin its two ends
    // while the cartilage, skin and fold crease move above it.
    const across = (x - cut.outer[0]) / (cut.inner[0] - cut.outer[0]);
    const baseY = cut.outer[1] + across * (cut.inner[1] - cut.outer[1]);
    const height = Math.max(0, baseY - y), weight = smoothFraction(height / 100);
    const u = (x - cx) / (ear.side * cut.scale), v = (y - cy) / cut.scale;
    const [skinX, skinY] = ear.skinAt(u, v);
    return [x + height * swing + weight * ear.side * cut.scale * (skinX - u - .10 * turn * u),
      y + height * drop + weight * cut.scale * (skinY - v)];
  };
}
function traceGinkgoEar(path, map, curves) {
  let start = curves[0];
  for (const [x1,y1,x2,y2,x3,y3] of curves.slice(1)) {
    traceEarCurve(path, map, [start, [x1,y1], [x2,y2], [x3,y3]], 16);
    start = [x3,y3];
  }
}

function paintGinkgoRoom(ctx, w, h) {
  const shade = ctx.createRadialGradient(w * .48, h * .41, 0, w * .48, h * .41, w * .74);
  shade.addColorStop(0, "#f6e8c9"); shade.addColorStop(1, "#e8d4ae");
  ctx.fillStyle = shade; ctx.fillRect(0, 0, w, h);
}
const ginkgoHip = new Path2D("M830 969 C821 1018 805 1064 777 1097");
const ginkgoTailLayer = new GinkgoTailLayer();
// Source-image coordinates. The cheek outlines flow into this hidden jaw arc.
const GINKGO_JAW = [[365,567],[421,600],[509,604],[580,604],[664,604],[738,598],[794,567]];
const GINKGO_HEAD = { left: 120, top: 0, width: 920, height: 654, neckX: 583, neckY: 567 };

function ginkgoCanvas(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  return canvas;
}

function ginkgoJawPath(points, mask = false) {
  const path = new Path2D();
  path.moveTo(...points[0]);
  path.bezierCurveTo(...points[1], ...points[2], ...points[3]);
  path.bezierCurveTo(...points[4], ...points[5], ...points[6]);
  if (mask) {
    path.lineTo(960, points[6][1]); path.lineTo(960, 0);
    path.lineTo(200, 0); path.lineTo(200, points[0][1]); path.closePath();
  }
  return path;
}

function prepareGinkgoLayers(body) {
  const torso = ginkgoCanvas(body.naturalWidth, body.naturalHeight);
  const ctx = torso.getContext("2d");
  // Reconstruct the nape behind the head, including the area exposed in a turn.
  const join = 251;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, torso.width, join); ctx.clip();
  ctx.fillStyle = GINKGO_INK; ctx.strokeStyle = GINKGO_RIM; ctx.lineWidth = 8;
  const nape = new Path2D("M112 269 C132 235 156 207 203 192 C287 165 406 166 466 196 C499 210 522 231 544 270 Z");
  ctx.fill(nape); ctx.stroke(nape); ctx.restore();
  ctx.drawImage(body, 0, join, torso.width, torso.height-join, 0, join, torso.width, torso.height-join);
  const face = prepareGinkgoFace(body), faceCtx = face.getContext("2d");
  faceCtx.save();
  faceCtx.translate(-250,-323);
  faceCtx.globalCompositeOperation = "destination-in";
  faceCtx.fill(ginkgoJawPath(GINKGO_JAW, true)); faceCtx.restore();
  const {width,height} = GINKGO_HEAD;
  return {torso, face, head: ginkgoCanvas(width,height), turned: ginkgoCanvas(width,height),
    legBackplates: [-1,1].map(side => makeGinkgoLegBackplate(torso,side)),
    blendTorso: ginkgoCanvas(torso.width,torso.height),
    ribs: ginkgoCanvas(torso.width,torso.height), seated: ginkgoCanvas(torso.width,torso.height)};
}

function ginkgoSeatedBody(art,groom,mix) {
  const source = ginkgoGroomTorso(art,groom,mix);
  if (!groom?.active || (!groom.load && !groom.weight)) return source;
  const x0=250, y0=323, pivot=965-y0, w=source.width, h=source.height;
  const ribs=art.ribs.getContext("2d"), body=art.seated.getContext("2d");
  ribs.clearRect(0,0,w,h); body.clearRect(0,0,w,h);
  // Sample horizontal displacement and width on material rows first.
  for (let y=0;y<pivot;y+=6) {
    const size=Math.min(6,pivot-y), row=groom.ribRow(y0+y+size/2);
    ribs.drawImage(source,0,y,w,size,(578-x0)*(1-row.scale)+row.shift,y,w*row.scale,size);
  }
  // Shoulder height varies across the ribcage. Render integer-width columns
  // in artwork space before compositing, to keep the silhouette watertight.
  for (let x=0;x<w;x+=6) {
    const size=Math.min(6,w-x), scale=groom.ribHeight(x0+x+size/2);
    body.drawImage(art.ribs,x,0,size,pivot,x,pivot*(1-scale),size,pivot*scale);
  }
  body.drawImage(source,0,pivot,w,h-pivot,0,pivot,w,h-pivot);
  return art.seated;
}

function paintGinkgoHead(ctx, face, ears, expression, groom) {
  const [left, right] = GINKGO_EARS, leftMap = ginkgoEarMap(ears.ears[0], left), rightMap = ginkgoEarMap(ears.ears[1], right);
  const crown = new Path2D();
  crown.moveTo(295, 346); crown.lineTo(...left.outer); traceGinkgoEar(crown, leftMap, left.rim);
  crown.bezierCurveTo(549, 170, 606, 167, ...right.inner); traceGinkgoEar(crown, rightMap, right.rim);
  crown.lineTo(860, 346); ctx.fillStyle = GINKGO_INK; ctx.fill(crown);
  ctx.strokeStyle = GINKGO_RIM; ctx.lineWidth = 8; ctx.stroke(crown);
  const crease = new Path2D(); crease.moveTo(...rightMap(...right.fold[0])); traceGinkgoEar(crease, rightMap, right.fold);
  ctx.strokeStyle = "#898888"; ctx.lineWidth = 7; ctx.stroke(crease);
  ctx.drawImage(face, 250, 323);
  paintGinkgoEyes(ctx, expression, groom?.weight ?? 0);
}

function paintGinkgoLick(ctx,pose,groom) {
  const [x,y]=pose.world(588,464), paw=groom.leg.paw;
  const dx=paw.x-x, dy=paw.y-y, distance=Math.hypot(dx,dy);
  const length=Math.min(48,Math.max(17,distance-31))*groom.lick;
  ctx.save(); ctx.translate(x,y); ctx.rotate(Math.atan2(dy,dx));
  ctx.scale(1,Math.min(1,length/9)); ctx.fillStyle="#e59c9b";
  ctx.beginPath();ctx.moveTo(0,-3);
  ctx.bezierCurveTo(.3*length,-5,.84*length,-12,length,-7);
  ctx.bezierCurveTo(length+3,1,.84*length,8,.55*length,7);
  ctx.quadraticCurveTo(.18*length,6,0,3);ctx.closePath();ctx.fill();ctx.restore();
}

// Orthographic projection of a rounded head. The muzzle is forward of the eyes,
// the temples sit farther back. This gives the two cheeks different apparent widths.
function ginkgoHeadProjection(expression, groom, contact = 0) {
  const weight = groom?.weight ?? 0, side = groom?.leg.side ?? 0, lick = groom?.lick ?? 0;
  const bow = groom?.bow ?? 0, tilt = groom?.tilt ?? 0;
  const yaw = .34 * expression.head.x * (1-weight) + side*(.16*weight+.105*tilt);
  const pitch = (.19 * expression.head.y + 1.85 * expression.pose.nod)*(1-weight) + .18*weight+.32*bow+.085*lick+.15*tilt;
  const sinY = Math.sin(yaw), cosY = Math.cos(yaw), sinP = Math.sin(pitch), cosP = Math.cos(pitch);
  const {neckX,neckY} = GINKGO_HEAD;
  const roll = .038 * expression.head.x*(1-weight) + side*(.065*weight+.22*tilt);
  const neck = groom?.active ? groom.bodyPoint(neckX,neckY) : {x:neckX,y:neckY};
  const dx = neck.x-neckX+18*sinY+side*(19*weight+14*tilt);
  const dy = neck.y-neckY+17*sinP+20*weight+20*bow+17*tilt;
  return {
    roll, dx, dy,
    project(x, y) {
      const u = x - neckX;
      const depth = 142 * Math.exp(-.5 * (u / 182) ** 2);
      const cheek = contact ? contact*Math.exp(-.5*((u-side*283)/69)**2) : 0;
      return [neckX + u*cosY + depth*sinY-side*6*cheek,
        neckY + (y-neckY)*cosP + (depth*cosY-u*sinY)*sinP + 7*cheek*(groom?.stroke ?? 0)];
    },
    world(x,y) {
      const [px,py] = this.project(x,y);
      const u = px-neckX, v = py-neckY;
      return [neckX+dx+u*Math.cos(roll)-v*Math.sin(roll), neckY+dy+u*Math.sin(roll)+v*Math.cos(roll)];
    },
    cosP, frontal: Math.abs(yaw) + Math.abs(pitch) < .0001
  };
}

function drawGinkgoLayers(ctx, art, ears, expression, groom, carried) {
  const {left,top,width,height,neckX,neckY} = GINKGO_HEAD;
  let pose = ginkgoHeadProjection(expression,groom);
  let limbMix = 0;
  if (groom?.active) {
    groom.place(pose,ears);
    if (groom.contact > .001) pose = ginkgoHeadProjection(expression,groom,groom.contact);
    limbMix = groomEase((groom.leg.planted.y-groom.leg.paw.y)/30);
  }
  const head = art.head.getContext("2d");
  head.setTransform(1,0,0,1,-left,-top); head.clearRect(left,top,width,height);
  head.lineCap = head.lineJoin = "round";
  paintGinkgoHead(head, art.face, ears, expression,groom);
  let image = art.head;
  if (!pose.frontal) {
    // Sample at fixed output pixel boundaries. Adjacent strips share their
    // edge, even as the cursor crosses the centre or the canvas is scaled.
    image = art.turned;
    const dst = image.getContext("2d");
    dst.setTransform(1,0,0,1,0,0); dst.clearRect(0,0,width,height);
    let sx = 0, [firstX, prevY] = pose.project(left, top);
    let dx = Math.ceil(firstX - left);
    const end = Math.floor(pose.project(left+width,top)[0] - left);
    while (dx < end) {
      const next = Math.min(end, dx + 8);
      // Solve for the source x at the far edge using the local projection slope.
      let x = sx + (next-dx);
      for (let n = 0; n < 2; n++) {
        const px = pose.project(left+x,top)[0], slope = pose.project(left+x+1,top)[0]-px;
        x += (left+next-px) / slope;
      }
      const y = pose.project(left+x,top)[1];
      const shear = (y-prevY)/(next-dx);
      dst.setTransform(1,shear,0,pose.cosP,dx,prevY-top);
      dst.drawImage(art.head, sx,0,x-sx,height, 0,0,next-dx,height);
      sx = x; dx = next; prevY = y;
    }
  }
  const hinge = () => {
    ctx.translate(neckX+pose.dx,neckY+pose.dy);
    ctx.rotate(pose.roll); ctx.translate(-neckX,-neckY);
  };
  // The pale jaw outline appears only where the moving chin clears the torso.
  ctx.save(); hinge(); ctx.strokeStyle = GINKGO_RIM; ctx.lineWidth = 7;
  ctx.stroke(ginkgoJawPath(GINKGO_JAW.map(([x,y]) => pose.project(x,y)))); ctx.restore();
  if (limbMix) paintGinkgoLimb(ctx,groom,true,limbMix);
  if (carried) for (const paw of carried.paws) paintGinkgoLimb(ctx,paw,true,carried.mix);
  const torso = carried ? ginkgoGroomTorso(art,null,carried.mix,carried.torso) : ginkgoSeatedBody(art,groom,limbMix);
  ctx.drawImage(torso,250,323);
  if (carried) for (const paw of carried.paws) {
    paintGinkgoUpperArm(ctx,paw.leg,carried.mix);
    paintGinkgoLimb(ctx,paw,false,carried.mix);
  }
  if (limbMix) paintGinkgoUpperArm(ctx,groom.leg,limbMix);
  ctx.save(); hinge(); ctx.drawImage(image,left,top); ctx.restore();
  if (limbMix) paintGinkgoLimb(ctx,groom,false,limbMix);
  if (groom?.lick > .01) paintGinkgoLick(ctx,pose,groom);
  if (groom?.showBones) paintForelegBones(ctx,groom.legs);
}

function drawGinkgo(ctx, room, art, ears, tail, cue, showSkeleton, expression, groom, carried) {
  const v = GINKGO_VIEW;
  ctx.save(); ctx.drawImage(room, 0, 0);
  ctx.translate(v.width / 2, v.height / 2); ctx.scale(v.scale, v.scale); ctx.translate(-v.centerX, -v.centerY);
  ctx.lineCap = ctx.lineJoin = "round";
  const joints = tail.spatialJoints();
  ginkgoTailLayer.render(joints, Math.min(1.2, Math.max(.82, 1.5 * ctx.getTransform().a)), showSkeleton);
  ginkgoTailLayer.paint(ctx);
  drawGinkgoLayers(ctx, art, ears, expression,groom,carried);
  // This edge becomes an interior line only where the moving tail is behind it.
  ctx.lineWidth = 7; ctx.strokeStyle = GINKGO_RIM; ctx.stroke(ginkgoHip);
  ctx.save(); ctx.clip(ginkgoTailLayer.outline);
  ctx.lineWidth = 7; ctx.strokeStyle = "#939292"; ctx.stroke(ginkgoHip); ctx.restore();
  if (showSkeleton) {
    const projected = joints.map(p => ({ ...ginkgoProject(p), radius: ginkgoRadius(p.progress) }));
    paintTailSkeleton(ctx, projected);
    ginkgoTailLayer.paintMaterialPoints(ctx);
  }
  ctx.restore();
}
