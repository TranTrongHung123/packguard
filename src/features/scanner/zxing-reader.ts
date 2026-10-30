import { BrowserMultiFormatOneDReader, BrowserQRCodeReader, HTMLCanvasElementLuminanceSource } from '@zxing/browser'
import { BarcodeFormat, BinaryBitmap, ChecksumException, DecodeHintType, FormatException, HybridBinarizer, NotFoundException, RGBLuminanceSource } from '@zxing/library'
import { drawScanRegion } from './crop.ts'
import type { ScanRegion } from '../camera/scan-region.ts'

function isDecodeMiss(error: unknown) {
  return error instanceof NotFoundException || error instanceof ChecksumException || error instanceof FormatException
}

export function createBarcodeDecoder() {
  const barcode = new BrowserMultiFormatOneDReader(new Map([
    [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF]],
  ]))
  const qr = new BrowserQRCodeReader()
  return {
    decodeFromCanvas(canvas: HTMLCanvasElement) {
      // Read pixels once, sharing the source between normal, contrast and QR attempts.
      const source = new HTMLCanvasElementLuminanceSource(canvas)
      const bitmap = new BinaryBitmap(new HybridBinarizer(source))
      // Keep the existing barcode fast path, including its checksum validation.
      // ScanPolicy applies the same exact whitelist to either payload.
      try { return barcode.decodeBitmap(bitmap) }
      catch (error) { if (!isDecodeMiss(error)) throw error }

      // Small labels can have gray edges that defeat ZXing's default row threshold.
      // Retry once with a contrast midpoint on a copy of the ROI luminance only.
      // The camera stream, canvas pixels and recorded video are never changed.
      const luminance = source.getMatrix()
      let darkest = 255, lightest = 0
      for (const value of luminance) { darkest = Math.min(darkest, value); lightest = Math.max(lightest, value) }
      if (lightest > darkest) {
        const threshold = (darkest + lightest) / 2
        const binary = luminance.map((value) => value < threshold ? 0 : 255)
        const contrastBitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(binary, source.getWidth(), source.getHeight())))
        try { return barcode.decodeBitmap(contrastBitmap) }
        catch (error) { if (!isDecodeMiss(error)) throw error }
      }
      return qr.decodeBitmap(bitmap)
    },
  }
}

export function createRegionReader(video: HTMLVideoElement, getRegion: () => ScanRegion, canvas = document.createElement('canvas')) {
  const reader = createBarcodeDecoder()
  let geometry = ''
  let lastFrameTime = -1
  return () => {
    const region = getRegion()
    const nextGeometry = `${video.videoWidth},${video.videoHeight},${region.x},${region.y},${region.width},${region.height}`
    // Moving the ROI/rotating the image invalidates previous stability evidence.
    if (nextGeometry !== geometry) {
      const changed = geometry !== ''
      geometry = nextGeometry
      if (changed) { lastFrameTime = video.currentTime; return null }
    }
    if (video.currentTime === lastFrameTime) return undefined
    lastFrameTime = video.currentTime
    if (!drawScanRegion(video, canvas, region)) return null
    try { return reader.decodeFromCanvas(canvas).getText() }
    catch (error) {
      if (isDecodeMiss(error)) return null
      throw error
    }
  }
}
