import type { ScanResult } from './scan-policy'

const labels = { searching: 'Đưa mã vào khung xanh để quét', candidate: 'Đang xác nhận mã…', accepted: 'Đã nhận mã hợp lệ', duplicate: 'Đã nhận mã này', invalid: 'Mã không có trong danh sách của shop' }

export function ScannerStatus({ enabled, result, error }: { enabled: boolean; result: ScanResult; error: string }) {
  return <div className={`border-t px-4 py-3 text-sm sm:px-5 ${error || result.status === 'invalid' ? 'border-amber-100 bg-amber-50 text-amber-900' : 'border-slate-100 bg-slate-50 text-slate-600'}`}>
    <p role={enabled && error ? 'alert' : 'status'}>{!enabled ? 'Bộ quét đang tạm dừng' : error || labels[result.status]}</p>
    {enabled && result.code && <p className="mt-1 break-all font-mono font-semibold">{result.code}</p>}
  </div>
}
