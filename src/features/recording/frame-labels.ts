import {
  BinaryBitmap, BitArray, BarcodeFormat, DecodeHintType, FormatException, HybridBinarizer,
  MultiFormatOneDReader, QRCodeReader, RGBLuminanceSource,
} from '@zxing/library'
import { isShipmentCode } from '../employee/shipment-code.ts'

const hints = new Map([
  [DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF]],
])
const barcode = new MultiFormatOneDReader(hints)
const qr = new QRCodeReader()

function readQr(bitmap: BinaryBitmap, luma: Uint8ClampedArray, width: number, height: number) {
  try {
    return qr.decode(bitmap).getText()
  } catch (error) {
    // If ZXing found the finder patterns but misread the dimensions, retry
    // from a different scan direction. Do not rotate on ordinary misses.
    if (!(error instanceof FormatException)) throw error
    const rotated = new Uint8ClampedArray(luma.length)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) rotated[x * height + height - 1 - y] = luma[y * width + x]
    }
    const source = new RGBLuminanceSource(rotated, height, width)
    return qr.decode(new BinaryBitmap(new HybridBinarizer(source))).getText()
  }
}

// A barcode near the top edge may never cross the middle rows that ZXing
// normally tries. Sample evenly spaced rows, plus the QR on parcel labels.
export function frameLabels({ width, height, data }: Pick<ImageData, 'width' | 'height' | 'data'>) {
  const luma = new Uint8ClampedArray(width * height)
  for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
    luma[i] = (data[p] + data[p + 1] * 2 + data[p + 2]) >> 2
  }
  const bitmap = new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(luma, width, height)))
  const codes = new Set<string>()
  const row = new BitArray(width)
  const step = Math.max(1, Math.floor(height / 32))
  for (let y = Math.floor(step / 2); y < height; y += step) {
    try {
      const code = barcode.decodeRow(y, bitmap.getBlackRow(y, row), hints).getText()
      if (isShipmentCode(code)) codes.add(code)
    } catch { /* Most rows do not contain a barcode. */ }
  }
  try {
    const code = readQr(bitmap, luma, width, height)
    if (isShipmentCode(code)) codes.add(code)
  } catch { /* QR is optional. */ }
  return [...codes]
}
