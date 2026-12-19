import {opening,cardStart} from './spellbook-sequence.js'

const poses = new WeakMap()
const materials = new WeakMap()
const foilPainters = new WeakMap()

export function bindCardFoil(card, paint) {
  foilPainters.set(card, paint)
  return () => foilPainters.delete(card)
}

function reliefBounceAndShadow(azimuth, elevation) {
  const direction = azimuth * Math.PI / 180
  const length = 4.4 / Math.tan(elevation * Math.PI / 180)
  return {
    fillAzimuth: (azimuth + 157) % 360,
    dx: (-length * Math.cos(direction)).toFixed(2),
    dy: (-length * Math.sin(direction)).toFixed(2)
  }
}

// Neutral incidence matched to the approved raised paw and chest reflection.
const restAzimuth = 218, restElevation = 33
export const reliefRest = {
  azimuth: restAzimuth, elevation: restElevation,
  ...reliefBounceAndShadow(restAzimuth, restElevation)
}

function materialFor(svg) {
  if (!materials.has(svg)) materials.set(svg, {
    metal: svg.querySelector('[data-silver-light="metal"]'),
    foil: svg.querySelector('[data-silver-light="foil"]'),
    starGlint: svg.querySelector('[data-silver-light="star-glint"]'),
    reliefKeys: svg.querySelectorAll('[data-relief-light="key"]'),
    reliefFill: svg.querySelector('[data-relief-light="fill"]'),
    reliefShadow: svg.querySelector('[data-relief-shadow]'),
    scale: svg.viewBox.baseVal.width / 200,
    cardBack: svg.classList.contains('cat-card-back'),
    baseX: 0, baseY: 0
  })
  return materials.get(svg)
}

function lightRelief(material, u, v) {
  if (!material.reliefFill) return
  const azimuth = Math.round(restAzimuth + u * (u < 0 ? restAzimuth - 164 : 298 - restAzimuth))
  const elevation = Math.round(restElevation - v * (v < 0 ? 56 - restElevation : restElevation - 30))
  if (azimuth === material.azimuth && elevation === material.elevation) return
  material.azimuth = azimuth
  material.elevation = elevation
  for (const light of material.reliefKeys) {
    light.setAttribute('azimuth', azimuth)
    light.setAttribute('elevation', elevation)
  }
  const {fillAzimuth, dx, dy} = reliefBounceAndShadow(azimuth, elevation)
  material.starGlint?.setAttribute('gradientTransform', 'translate('+(u*7).toFixed(2)+' '+(v*4).toFixed(2)+')')
  material.reliefFill.setAttribute('azimuth', fillAzimuth)
  material.reliefShadow.setAttribute('dx', dx)
  material.reliefShadow.setAttribute('dy', dy)
}

function reflect(material, u, v) {
  const {metal, foil, scale, cardBack, baseX, baseY} = material
  const x = Math.round((baseX + u * (cardBack ? 65 : 37)) * scale)
  const y = Math.round((baseY + v * (cardBack ? 74 : 16)) * scale)
  const transform = 'translate(' + x + ' ' + y + ')'
  if (metal.getAttribute('gradientTransform') === transform) return
  metal.setAttribute('gradientTransform', transform)
  foil.setAttribute('gradientTransform', 'translate(' + (x * (cardBack ? .78 : -.78)) + ' ' + (y * .6) + ')')
}

// The foil and the visual plane are driven by the same damped pose. Nothing ticks at rest.
function aim(card, u, v, hovering) {
  let pose = poses.get(card)
  if (!pose) {
    pose = {u:0, v:0, frame:0, last:0}
    poses.set(card, pose)
  }
  card.toggleAttribute('data-card-lit', hovering)
  if (pose.targetU === u && pose.targetV === v && pose.hovering === hovering) return
  Object.assign(pose, {targetU:u, targetV:v, hovering})
  if (pose.frame) return
  pose.last = performance.now()
  function step(now) {
    pose.frame = 0
    if (!card.isConnected) { poses.delete(card); return }
    const decay = Math.exp(-Math.max(0, now - pose.last) / (pose.hovering ? 42 : 56))
    pose.last = now
    pose.u = pose.targetU + (pose.u - pose.targetU) * decay
    pose.v = pose.targetV + (pose.v - pose.targetV) * decay
    const settled = Math.max(Math.abs(pose.u - pose.targetU), Math.abs(pose.v - pose.targetV)) < .002
    if (settled) { pose.u = pose.targetU; pose.v = pose.targetV }
    card.toggleAttribute('data-card-tilting', !!(pose.u || pose.v))
    card.style.setProperty('--card-u', pose.u.toFixed(4))
    card.style.setProperty('--card-v', pose.v.toFixed(4))
    card.style.setProperty('--glint-x', (pose.u * 50).toFixed(2) + '%')
    card.style.setProperty('--glint-y', (pose.v * 50).toFixed(2) + '%')
    foilPainters.get(card)?.(pose.u, pose.v, pose.hovering || !settled)
    const back = card.querySelector('svg.cat-card-back')
    if (back) reflect(materialFor(back), pose.u, pose.v)
    if (!settled) pose.frame = requestAnimationFrame(step)
    else if (!pose.hovering) poses.delete(card)
  }
  pose.frame = requestAnimationFrame(step)
}

// Measure the stationary hit box; only its visual child is rotated.
export function updateCardGlint(previous, card, point) {
  if (point && card) {
    const bounds = card.getBoundingClientRect()
    const u = 2 * (point.x - bounds.left) / bounds.width - 1
    const v = 2 * (point.y - bounds.top) / bounds.height - 1
    if (Math.abs(u) <= 1 && Math.abs(v) <= 1) aim(card, u, v, true)
    else card = null
  } else {
    card = null
  }
  if (previous && previous !== card) aim(previous, 0, 0, false)
  return card
}

export function silverSurfaces(container) {
  const cards = [...container.querySelectorAll('.cat-card')]
  return [...container.querySelectorAll('.spellbook-surface')].filter(svg=>!svg.closest('.rear-board')).map(svg => {
    const card = svg.closest('.cat-card')
    return {
      material: materialFor(svg),
      hoverTarget: card || svg.closest('.card-specimen'),
      start: card ? cardStart(cards.indexOf(card)) : opening.coverStart,
      duration: card ? opening.cardTurn : opening.coverTravel,
      rotation: svg.closest('.fixed-page') ? Math.PI / 6 : Math.PI,
      side: card || svg.closest('.inside') ? -1 : 1
    }
  })
}

function pointerOverBoard(board, point) {
  if (!point) return false
  const {left, right, top, bottom} = board.getBoundingClientRect()
  return point.x >= left && point.x <= right && point.y >= top && point.y <= bottom
}

export function paintSilverLight(surfaces, elapsed, lightX, lightY, pointer) {
  for (const {material, start, duration, rotation, side, hoverTarget} of surfaces) {
    const angle = rotation * Math.min(1, Math.max(0, (elapsed - start) / duration))
    material.baseX = side * Math.cos(angle) * 37
    material.baseY = Math.sin(angle) * 12
    if (material.cardBack) {
      const pose = poses.get(hoverTarget)
      reflect(material, pose?.u ?? 0, pose?.v ?? 0)
    } else {
      reflect(material, lightX, lightY)
      if (material.reliefFill) {
        const tracking = pointerOverBoard(material.reliefFill.ownerSVGElement, pointer)
        lightRelief(material, tracking ? lightX : 0, tracking ? lightY : 0)
      }
    }
  }
}
