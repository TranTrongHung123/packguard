import { BrowserMultiFormatOneDReader } from '@zxing/browser'
import { BarcodeFormat, ChecksumException, DecodeHintType, FormatException, NotFoundException } from '@zxing/library'
import { drawScanRegion } from './crop.ts'
import type { ScanRegion } from '../camera/scan-region.ts'

export function createBarcodeDecoder() {
  // One-dimensional shipping labels only. Avoid running unrelated 2D decoders each frame.
  return new BrowserMultiFormatOneDReader(new Map([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF]],
  ]))
}

export function createRegionReader(video: HTMLVideoElement, getRegion: () => ScanRegion, canvas = document.createElement('canvas')) {
  const reader = createBarcodeDecoder()
  let geometry = ''
  let lastFrameTime = -1
  return () => {
    const region = getRegion()
    const nextGeometry = `${video.videoWidth},${video.videoHeight},${region.x},${region.y},${region.width},${region.height}`
    // Moving the ROI/rotating the image invalidates previous stability evidence.
    if (nextGeometry !== geometry) { geometry = nextGeometry; return null }
    if (video.currentTime === lastFrameTime) return null
    lastFrameTime = video.currentTime
    if (!drawScanRegion(video, canvas, region)) return null
    try { return reader.decodeFromCanvas(canvas).getText() }
    catch (error) {
      if (error instanceof NotFoundException || error instanceof ChecksumException || error instanceof FormatException) return null
      throw error
    }
  }
}
