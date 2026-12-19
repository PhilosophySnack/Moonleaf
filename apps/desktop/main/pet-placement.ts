import type { Point, Rectangle, Size } from 'electron'

const gap = 12

function clamp(value: number, lo: number, hi: number) {
  return Math.round(Math.max(lo, Math.min(value, hi)))
}

function within(area: Rectangle, size: Size, x: number, y: number): Rectangle {
  return {
    x: clamp(x, area.x, area.x + area.width - size.width),
    y: clamp(y, area.y, area.y + area.height - size.height),
    ...size
  }
}

export function atCursor(area: Rectangle, size: Size, cursor: Point) {
  return within(area, size, cursor.x - size.width / 2, cursor.y - size.height * .88)
}

export function defaultSpot(area: Rectangle, size: Size, windows: Rectangle[]): Rectangle {
  const right = area.x + area.width
  const bottom = area.y + area.height
  const occupied = windows.filter(b =>
    b.x < right && b.x + b.width > area.x && b.y < bottom && b.y + b.height > area.y)
  const xs = [right - size.width - gap, area.x + gap]
  const ys = [bottom - size.height - gap, area.y + gap]
  for (const b of occupied) {
    xs.push(b.x - gap - size.width, b.x + b.width + gap)
    ys.push(b.y - gap - size.height, b.y + b.height + gap)
  }

  // Start at the bottom right. If no slot is free, keep the least overlap.
  const columns = new Set(xs.sort((a, b) => b - a))
  const rows = new Set(ys.sort((a, b) => b - a))
  let best = within(area, size, area.x, area.y)
  let minimum = Infinity
  for (const y of rows) {
    for (const x of columns) {
      const pos = within(area, size,
        clamp(x, area.x + gap, right - size.width - gap),
        clamp(y, area.y + gap, bottom - size.height - gap))
      const overlap = occupied.reduce((sum, b) => {
        const w = Math.min(pos.x + size.width, b.x + b.width + gap) - Math.max(pos.x, b.x - gap)
        const h = Math.min(pos.y + size.height, b.y + b.height + gap) - Math.max(pos.y, b.y - gap)
        return sum + Math.max(w, 0) * Math.max(h, 0)
      }, 0)
      if (overlap === 0) return pos
      if (overlap < minimum) {
        minimum = overlap
        best = pos
      }
    }
  }
  return best
}
