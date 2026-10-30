import type { ScanRegion } from '../camera/scan-region.ts'

export function pixelCrop(region: ScanRegion, width: number, height: number) {
  if (![width, height, region.x, region.y, region.width, region.height].every(Number.isFinite) || width <= 0 || height <= 0 || region.width <= 0 || region.height <= 0) return null
  const x = Math.max(0, Math.ceil(region.x * width))
  const y = Math.max(0, Math.ceil(region.y * height))
  const right = Math.min(width, Math.floor((region.x + region.width) * width))
  const bottom = Math.min(height, Math.floor((region.y + region.height) * height))
  if (right <= x || bottom <= y) return null
  return { x, y, width: right - x, height: bottom - y }
}

export function drawScanRegion(video: HTMLVideoElement, canvas: HTMLCanvasElement, region: ScanRegion): boolean {
  if (video.paused || video.readyState < 2) return false
  const crop = pixelCrop(region, video.videoWidth, video.videoHeight)
  if (!crop) return false
  const scale = Math.min(1, 1280 / Math.max(crop.width, crop.height))
  const width = Math.max(1, Math.round(crop.width * scale))
  const height = Math.max(1, Math.round(crop.height * scale))
  // Assigning either dimension clears the canvas and resets its context, even if unchanged.
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Không thể đọc vùng quét trên thiết bị này.')
  context.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height)
  return true
}
