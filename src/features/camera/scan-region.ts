/** Coordinates normalized to the full camera image, never the letterbox. */
export interface ScanRegion { x: number; y: number; width: number; height: number }
export const defaultRegion: ScanRegion = { x: 0.2, y: 0.35, width: 0.6, height: 0.3 }
// A wider target on upright phones leaves room for the full width of a shipping label.
export const portraitRegion: ScanRegion = { x: 0.1, y: 0.38, width: 0.8, height: 0.24 }
export const minimumRegionSize = 0.18
export type RegionAction = 'move' | 'nw' | 'ne' | 'sw' | 'se'
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export function transformRegion(region: ScanRegion, action: RegionAction, dx: number, dy: number): ScanRegion {
  if (action === 'move') return { ...region, x: clamp(region.x + dx, 0, 1 - region.width), y: clamp(region.y + dy, 0, 1 - region.height) }
  let left = region.x
  let top = region.y
  let right = left + region.width
  let bottom = top + region.height
  if (action.includes('w')) left = clamp(left + dx, 0, right - minimumRegionSize)
  if (action.includes('e')) right = clamp(right + dx, left + minimumRegionSize, 1)
  if (action.includes('n')) top = clamp(top + dy, 0, bottom - minimumRegionSize)
  if (action.includes('s')) bottom = clamp(bottom + dy, top + minimumRegionSize, 1)
  return { x: left, y: top, width: right - left, height: bottom - top }
}

// Match the camera's last native ratio through permission prompts and restarts.
// If the phone was rotated while stopped, rotate the placeholder as well.
export function previewSize(
  landscape: boolean,
  last: { width: number; height: number; landscape: boolean } | null,
) {
  const image = last ?? { width: 9, height: 16, landscape: false }
  return landscape === image.landscape
    ? { width: image.width, height: image.height }
    : { width: image.height, height: image.width }
}

export function containRect(width: number, height: number, videoWidth: number, videoHeight: number) {
  if (width <= 0 || height <= 0 || videoWidth <= 0 || videoHeight <= 0) return { left: 0, top: 0, width: 0, height: 0 }
  const scale = Math.min(width / videoWidth, height / videoHeight)
  const imageWidth = videoWidth * scale
  const imageHeight = videoHeight * scale
  return { left: (width - imageWidth) / 2, top: (height - imageHeight) / 2, width: imageWidth, height: imageHeight }
}
