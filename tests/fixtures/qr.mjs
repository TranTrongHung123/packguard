import { BarcodeFormat, QRCodeWriter } from '@zxing/library'

// Synthetic shipping-code image for decoder tests only.
export function qrFixture(text) {
  const matrix = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 240, 240, new Map())
  const width = matrix.getWidth(), height = matrix.getHeight()
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const value = matrix.get(x, y) ? 0 : 255
    data.set([value, value, value, 255], (y * width + x) * 4)
  }
  return { width, height, data }
}
