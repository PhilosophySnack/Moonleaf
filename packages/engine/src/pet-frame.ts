import type { Box } from '../../contracts/src/core.ts'

// Placement, saved positions, gaze and snapping use the original frame. Only
// the native surface and its hit mask include the transparent motion margins.
export function windowFrame(box: Box, padding = 0): Box {
  const inset = Math.round(box.height * padding)
  return inset ? { ...box, y: box.y - inset, height: box.height + 2 * inset } : box
}

export function frameInset(windowHeight: number, padding = 0) {
  return Math.round(windowHeight * padding / (1 + 2 * padding))
}

export function logicalFrame(box: Box, padding = 0): Box {
  const inset = frameInset(box.height, padding)
  return inset ? { ...box, y: box.y + inset, height: box.height - 2 * inset } : box
}
