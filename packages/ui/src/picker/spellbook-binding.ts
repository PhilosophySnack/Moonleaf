// Coordinates use the closed cover's SVG drawing units. Group strokes by shade so
// a whole weave is one reusable pattern, including on the moving cover.
type Point = [number, number]
type Curve = (t: number) => Point
const halfTurn = Math.PI / 2
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const coord = ([x,y]: Point) => Math.round(x*100)/100 + ' ' + Math.round(y*100)/100
const polygon = (points: Point[]) => 'M' + points.map(coord).join('L') + 'Z'
const steps = (count: number, fn: Curve) => Array.from({length:count}, (_, i) => fn(i / (count - 1)))

function noise(i: number, j: number, seed: number) {
  const value = Math.sin(i * 127.1 + j * 311.7 + seed * 74.3) * 43758.5453
  return value - Math.floor(value)
}

function inks() {
  const paths = new Map<number, string[]>()
  return {
    add(luminance: number, path: string) {
      const shade = clamp(Math.round(luminance / 5) * 5, 10, 235)
      const strokes = paths.get(shade)
      if (strokes) strokes.push(path)
      else paths.set(shade, [path])
    },
    shapes() {
      return Array.from(paths, ([value, parts]) => ({
        color: `rgb(${value + 4} ${value} ${value + 2})`, d:parts.join('')
      }))
    }
  }
}

const columns = 25
const rows = 20
const rowHeight = 2.12
export const weaveHeight = rows * rowHeight

function weavePoint(column: number, row: number): Point {
  const angle = clamp(column / columns, 0, 1) * halfTurn
  const across = .84*(1-Math.cos(angle)) + .16*angle/halfTurn
  return [42.85 + 30.7*across, row * rowHeight + 11.8 * (1 - Math.sin(angle))]
}

function weave() {
  const crimps = inks(), crowns = inks()
  const warp = []
  for (let col = 0; col < columns; col++) {
    const [x] = weavePoint(col + .52, 0)
    const shine = Math.exp(-(((x - 55.1) / 7.1) ** 2))
    const bend = .11 * Math.sin(col * 2.1)
    warp.push('M' + coord([x,0]) + 'v' + weaveHeight)
    // Wrap whole rows beyond the tile so the curved yarns meet across its seam.
    for (let row = -6; row <= rows; row++) {
      const repeat = (row + rows) % rows
      const grain = noise(col, repeat, 2)
      const phase = .065 * Math.sin(repeat * 2 * Math.PI / rows + col * .37)
      const middle = col + .48 + phase + (noise(col,repeat,9) - .5) * .12
      const lift = row + bend + .13 * (noise(col,repeat,7) - .5)
      const width = .27 + grain * .14
      const knot = (dx: number,dy: number) => weavePoint(middle + dx,lift + dy)
      // Dark return of the horizontal thread underneath its neighbour.
      crimps.add(21 + 15 * grain, polygon([knot(-width,-.27),knot(width+.07,-.21),
        knot(width+.10,.26),knot(.02,.41),knot(-width,.28)]))
      const worn = noise(col,repeat,15)
      const value = 69 + 96 * shine + (worn - .52) * (44 + 58 * shine)
      const face = [knot(-width,-.19),knot(-width*.46,-.32),knot(width*.53,-.34),
        knot(width,-.21),knot(width-.03,.11),knot(.01,.23),knot(-width,.17)]
      crowns.add(value, polygon(face))
      if (worn > .38) {
        crowns.add(value + 16, polygon([knot(-width*.77,-.21),knot(width*.4,-.31),
          knot(width*.61,-.23),knot(-width*.65,-.11)]))
      }
    }
  }
  return {warp:warp.join(''),crimps:crimps.shapes(),crowns:crowns.shapes()}
}

// A padded cord follows the spine's cross-section. v runs from its recessed
// underside (-1) to the outer lip (+1). Each winding crosses that curved section.
// Tangencies of the visible lip and recessed lip. Both turn into the cloth at
// the left silhouette. A circular tube here would project a free, bulbous end.
const rails = [
  [43.3,24.6,43.3,24.6],[40.4,19.7,43.2,19.4],[39.7,12.1,43.6,14.3],
  [41.3,5.0,46.3,9.9],[46.2,-1.0,51,6.7],[53.5,-4.8,57.3,4.7],
  [62.4,-6.1,64.4,4.1],[72.7,-6.2,72.7,4.0]
]
function cordPoint(u: number, v: number): Point {
  const along = clamp(u,0,1) * (rails.length-1)
  const i = Math.min(Math.floor(along),rails.length-2), t=along-i
  const a=rails[Math.max(0,i-1)], b=rails[i], c=rails[i+1], d=rails[Math.min(i+2,rails.length-1)]
  const rail = (j: number) => b[j] + .5*t*((c[j]-a[j])+t*((2*a[j]-5*b[j]+4*c[j]-d[j])+t*(3*b[j]-a[j]-3*c[j]+d[j])))
  const mix=(v+1)*.5
  return [rail(2)*(1-mix)+rail(0)*mix,rail(3)*(1-mix)+rail(1)*mix]
}
function strip(a: Curve, b: Curve, samples = 29) {
  return polygon([...steps(samples,a),...steps(samples,b).reverse()])
}
function cord() {
  const volume = inks(), grooves = inks(), fibers = inks()
  const bands = 23
  for (let layer = 0; layer < bands; layer++) {
    const v = -1 + 2 * layer / bands
    const r = (v + 1) * .5
    const value = 16 + 120 * Math.exp(-(((r - .77) / .24) ** 2)) + r * 13
    volume.add(value,strip(t=>cordPoint(t,v),t=>cordPoint(t,v+2/bands+.012)))
  }
  for (let i = -1; i < 27; i++) {
    const pitch = 1 / 25
    const twist = .023 + noise(i,0,2) * .024
    const at = (s: number,offset: number) => cordPoint(i*pitch + (noise(i,0,18)-.5)*.018 + offset + twist*(s-.5)
      + .012*Math.sin(s*Math.PI*1.4+i*.4),-1 + 2*s)
    grooves.add(26+noise(i,0,1)*24,strip(s=>at(s,0),s=>at(s,.004+.003*Math.sin(s*Math.PI)),8))
    for(let filament=0;filament<24;filament++){
      const start=.06+noise(i,filament,10)*.87
      const end=Math.min(.99,start+.035+.12*noise(i,filament,11))
      const offset=.004+.034*noise(i,filament,12)
      const light=42+145*Math.exp(-(((start+.065-.74)/.28)**2))+(noise(i,filament,14)-.38)*85
      fibers.add(light,strip(s=>at(start+(end-start)*s,offset),
        s=>at(start+(end-start)*s,offset+.006*Math.sin(s*Math.PI)+.0015),4))
    }
  }
  const seams: Point[] =[[.22,.35],[.40,.51],[.57,.71],[.76,.87],[.9,.99]]
  const seam = ([a,b]: Point)=>strip(t=>cordPoint(a+(b-a)*t,-1.11),
    t=>cordPoint(a+(b-a)*t,-1.12-.20*Math.sin(t*Math.PI)),10)
  return {outline:strip(t=>cordPoint(t,-1),t=>cordPoint(t,1)),
    under:strip(t=>cordPoint(t,-1.48),t=>cordPoint(t,-.78)),
    seams:seams.map(seam).join(''),
    crest:strip(t=>cordPoint(t,.04),t=>cordPoint(t,.97)),
    volume:volume.shapes(),grooves:grooves.shapes(),fibers:fibers.shapes()}
}

let material: {bindingWeave: ReturnType<typeof weave>, bindingCord: ReturnType<typeof cord>} | undefined
export function bindingMaterial() {
  return material ??= {bindingWeave:weave(), bindingCord:cord()}
}
