import { Code128Reader } from '@zxing/library'

// Test/print fixture encoder (Code Set B). Not a camera source; never imported by src/.
export function barcodeFixture(text) {
  const values = [...text].map((char) => char.charCodeAt(0) - 32)
  const check = (104 + values.reduce((sum, value, index) => sum + value * (index + 1), 0)) % 103
  const modules = [104, ...values, check, 106].flatMap((code) =>
    Array.from(Code128Reader.CODE_PATTERNS[code]).flatMap((width, index) => Array(width).fill(index % 2 === 0)),
  )
  const row = [...Array(12).fill(false), ...modules, ...Array(12).fill(false)].flatMap((pixel) => [pixel, pixel, pixel])
  const width = row.length
  const height = 120
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const index = (y * width + x) * 4
    const value = row[x] && y >= 12 && y < height - 12 ? 0 : 255
    data.set([value, value, value, 255], index)
  }
  const bars = row.map((black, x) => black ? `<rect x="${x}" y="12" width="1" height="96"/>` : '').join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${text}"><rect width="100%" height="100%" fill="white"/><g fill="black">${bars}</g></svg>`
  return { width, height, data, svg }
}

// Area downsampling introduces gray edges like a small label displayed on a screen.
export function narrowBarcodeFixture(text, width = 260) {
  const source = barcodeFixture(text)
  const height = source.height
  const data = new Uint8ClampedArray(width * height * 4)
  const ratio = source.width / width
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const from = x * ratio, to = (x + 1) * ratio
    let sum = 0
    for (let sx = Math.floor(from); sx < Math.min(source.width, Math.ceil(to)); sx++) {
      const coverage = Math.max(0, Math.min(to, sx + 1) - Math.max(from, sx))
      sum += source.data[(y * source.width + sx) * 4] * coverage
    }
    const value = Math.round(sum / ratio)
    data.set([value, value, value, 255], (y * width + x) * 4)
  }
  return { width, height, data }
}
