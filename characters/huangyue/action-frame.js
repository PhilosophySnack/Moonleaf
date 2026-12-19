import { Matrix4, Vector3 } from 'three'

// Measure the deformed silhouette, including transitions into and out of
// side-lying poses. Apply only the overflow in the camera's plane.
export function createActionFrame(camera, actor, skins) {
  const modelView = new Matrix4(), axis = new Vector3()
  function setZoom(value) {
    if (camera.zoom === value) return
    camera.zoom = value
    camera.updateProjectionMatrix()
  }
  return function fit(active, height) {
    if (!active) { setZoom(1); return }
    actor.updateMatrix()
    const m = modelView.multiplyMatrices(camera.matrixWorldInverse, actor.matrix).elements
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity
    for (const vertices of skins) {
      for (let i = 0; i < vertices.length; i += 3) {
        const x = vertices[i], y = vertices[i+1], z = vertices[i+2]
        const u = m[0]*x + m[4]*y + m[8]*z + m[12]
        const v = m[1]*x + m[5]*y + m[9]*z + m[13]
        left = Math.min(left, u); right = Math.max(right, u)
        bottom = Math.min(bottom, v); top = Math.max(top, v)
      }
    }
    const w = camera.right - camera.left, h = camera.top - camera.bottom
    // Include the outline and one pixel of antialiasing. Unpadded previews
    // may be smaller than the entire silhouette even after centering.
    const rim = .0036 + h / height
    const zoom = Math.min(1, w / (right-left+2*rim), h / (top-bottom+2*rim))
    setZoom(zoom)
    const maxX = w/(2*zoom)-rim, maxY = h/(2*zoom)-rim
    const dx = Math.max(-maxX-left, Math.min(0, maxX-right))
    const dy = Math.max(-maxY-bottom, Math.min(0, maxY-top))
    if (dx) actor.position.addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld,0),dx)
    if (dy) actor.position.addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld,1),dy)
  }
}
