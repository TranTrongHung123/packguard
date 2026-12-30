export function formatDuration(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
}

export function formatDate(timestamp: string | number) {
  return new Date(timestamp).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export const syncLabels = {
  pending: 'Chờ đồng bộ',
  uploading: 'Đang tải lên',
  synced: 'Đã đồng bộ',
  error: 'Lỗi đồng bộ',
}
