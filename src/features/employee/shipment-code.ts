export const isShipmentCode = (code: string) => /^[A-Za-z0-9_-]{1,80}$/.test(code)

export type ShipmentCheck = (code: string) => Promise<'pending' | 'completed' | 'interrupted'>

export function parseShipments(input: string) {
  const unique = new Set<string>()
  let error = ''
  let repeated = 0
  let first = true
  for (const [index, line] of input.split(/\r\n?|\n/).entries()) {
    if (!line.trim()) continue
    const code = line
      .trim()
      .replace(/^"([^"]*)"$/, '$1')
      .trim()
    if (first && /^(mã vận đơn|ma van don|tracking_code)$/i.test(code)) {
      first = false
      continue
    }
    first = false
    if (!isShipmentCode(code)) {
      error = `Dòng ${index + 1} không hợp lệ. Mỗi dòng chỉ gồm một mã, tối đa 80 chữ cái không dấu, số, dấu - hoặc _.`
      break
    }
    if (unique.has(code)) repeated++
    unique.add(code)
    if (unique.size > 1000) {
      error = 'Hãy chia danh sách thành các lần nhập tối đa 1.000 mã.'
      break
    }
  }
  return { codes: [...unique], repeated, error }
}
