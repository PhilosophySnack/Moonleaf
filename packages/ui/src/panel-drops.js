import {acquireGooFilter} from '@goopui/core'

// Goop supplies the viewport coordinates and particle physics. The filtered SVG group
// takes its bounds from the live circles, so three drops only need a small filter surface.
export function renderPanelDrops(host, params) {
  const doc = host.ownerDocument
  const svg = name => doc.createElementNS('http://www.w3.org/2000/svg', name)
  const surface = svg('svg')
  surface.setAttribute('width', '100%')
  surface.setAttribute('height', '100%')
  const group = svg('g')
  group.setAttribute('fill', 'var(--goop-color, currentColor)')
  surface.append(group)
  host.append(surface)

  let filter
  function setParams(next) {
    const lease = acquireGooFilter(doc, next)
    group.setAttribute('filter', 'url(#' + lease.id + ')')
    filter?.release()
    filter = lease
  }
  setParams(params)
  return {
    layer: host,
    setParams,
    // Escape layers have no button body or padding. SVG batches circle updates before paint.
    setBodyScale() {},
    setPadding() {},
    flush() {},
    createBlob() {
      const circle = svg('circle')
      circle.setAttribute('r', '1')
      circle.setAttribute('transform', 'scale(0)')
      circle.setAttribute('data-goop', 'blob')
      group.append(circle)
      return {
        set(x, y, radius, opacity = 1, sx = 1, sy = 1) {
          const r = Math.max(0, radius)
          circle.setAttribute('transform', `matrix(${r*sx} 0 0 ${r*sy} ${x} ${y})`)
          if (opacity !== 1) circle.setAttribute('opacity', opacity)
          else if (circle.hasAttribute('opacity')) circle.removeAttribute('opacity')
        },
        remove() { circle.remove() }
      }
    },
    destroy() {
      surface.remove()
      filter.release()
    }
  }
}
