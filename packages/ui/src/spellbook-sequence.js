export const opening = {duration: 2800, coverStart: 400, coverTravel: 1960, cardTurn: 1460}
export const closing = {duration: 1830}
export const cardStart = i => 870 + i * 145

// Space adjacent cards in widths of the open book. A pair keeps its original
// fan angle and height even as its centres move closer to the spine.
export function fanSeat(index, count) {
  const offset = index - (count - 1) / 2
  const x = offset * .315
  const archX = count === 2 ? offset * .54 : x
  const halfSpan = .42, sag = .119
  const height = .208 - sag * (archX / halfSpan) ** 2
  const angle = .69 * Math.atan(2 * sag * archX / halfSpan ** 2)
  return {x, height, angle}
}

function ease(value, from, to) {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

// Let the seal fold first, then reverse the original paper hinges. The
// closed cover rests for a moment before it sinks back into the desktop.
export function closingPosition(ms) {
  return 2370 - 2010 * ease(ms,255,1430) - 360 * ease(ms,1530,closing.duration)
}

// The fold, tilt and lift share the angle of the binding. Distances are in page widths.
function spreadAt(ms) {
  return ease(ms, opening.coverStart, opening.coverStart + opening.coverTravel)
}
function leafAt(spread, index) {
  return spread ** (1.25 + index * .19)
}
function pitchAt(spread) {
  return 88 * (1 - (1 - spread) ** 2.2)
}

export function animatePaperBook(root) {
  const animations = []
  const commonStart = document.timeline.currentTime
  // Sample the linkage once. Chromium interpolates the transforms on its own timeline.
  function track(element, pose) {
    const frames = Array.from({length: 71}, (_, i) => {
      const ms = opening.duration * i / 70
      return pose(spreadAt(ms), ms)
    })
    const animation = element.animate(frames, {duration: opening.duration, fill:'both'})
    if (commonStart != null) animation.startTime = commonStart
    animations.push(animation)
  }
  track(root.querySelector('.book-carriage'), (s, ms) => {
    const arrival = ease(ms, 0, 340)
    // A closed book occupies the right half of the spread. Keep its visible centre on stage.
    const x = -25 * (1 - ease(s, .02, .76))
    const y = 10 * (1 - arrival) + 52 * ease(s, .02, .57)
    return {transform:`translate(${x}%,${y}%) scale(${.84 + .16*arrival})`}
  })
  track(root.querySelector('.bound-volume'), s => ({transform:`rotateX(${pitchAt(s)}deg)`}))
  track(root.querySelector('.book-leaf'), s => ({transform:`rotateY(${-180*s}deg)`}))
  root.querySelectorAll('.turning-sheet').forEach((sheet, i) => {
    track(sheet, s => ({
      transform:`rotateY(${-180*leafAt(s,i)}deg) translateZ(.7px)`,
      visibility:s > .01 && s < .995 ? 'visible' : 'hidden'
    }))
  })
  const mounts = root.querySelectorAll('.card-mount')
  mounts.forEach((mount, i) => {
    const offset = Number(mount.dataset.offset)
    const restAngle = fanSeat(i, mounts.length).angle * 180 / Math.PI
    const slot = mount.querySelector('.card-slot')
    const leafYaw = s => offset < 0 ? 180*(1-leafAt(s,i)) : 0
    // The left foot is on the turning leaf. The right foot stays on the receiving page.
    track(mount, s => {
      const drift = offset > 0 ? -.37*(1-ease(s,.1,.90)) : 0
      const fromSpine = offset === 0 ? .24*(1-ease(s,.1,.90)) : 0
      return {transform:`translateX(calc(var(--seat) * ${drift} + var(--leaf) * ${fromSpine})) rotateY(${leafYaw(s)}deg)`}
    })
    track(slot, s => {
      const fold = ease(s, .21+i*.045, .87+i*.045)
      const turn = ease(s, .20+i*.045, .97+i*.014)
      const lift = ease(s, .34+i*.055, .98+i*.01)
      const sweep = Math.sin(Math.PI * lift)
      // Express the rise in the turning leaf's frame: the crease stays on the page
      // while the card climbs above the spread, including when its leaf is edge-on.
      const hinge = leafYaw(s) * Math.PI / 180
      const dx = -Math.sin(hinge)*lift, dz = Math.cos(hinge)*lift
      const pitch = -88*fold
      const yaw = (offset < 0 ? 360 : -540)*(1-turn)
      const roll = restAngle*lift + offset*13*sweep
      // Give the turning corners clearance, then settle the centre onto the low arch.
      const crest = .34*sweep*sweep
      return {transform:`translate3d(calc(var(--lift) * ${dx} + var(--leaf) * ${offset*.13*sweep} - var(--card-height) * ${Math.sin(hinge)*crest}),0,calc(1.6px + var(--lift) * ${dz} + var(--card-height) * ${Math.cos(hinge)*crest})) rotateX(${pitch}deg) rotateY(${yaw}deg) rotateZ(${roll}deg)`}
    })
    track(mount.querySelector('.paper-tab'), s => {
      const stand = ease(s,.21+i*.045,.60+i*.05)
      const release = ease(s,.41+i*.055,.71+i*.055)
      return {transform:`rotateX(${-62*stand*(1-release)}deg)`,opacity:stand*(1-release)*.9}
    })
  })
  return animations
}
