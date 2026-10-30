import { useState } from 'react'
import { Button } from '../../components/ui/button'
import type { ScanResult } from './scan-policy'

const labels = { searching: 'Đang tìm mã trong vùng quét', candidate: 'Đang xác nhận mã ổn định', accepted: 'Đã nhận mã hợp lệ', duplicate: 'Mã đã nhận — bỏ qua lặp', invalid: 'Mã ngoài danh sách — bỏ qua' }
export function ScannerPanel({ enabled, locked, allowed, onAllowed, result, error, readOnly = false }: {
  enabled: boolean; locked: boolean; allowed: string[]; onAllowed: (codes: string[]) => void; result: ScanResult; error: string; readOnly?: boolean
}) {
  const [draft, setDraft] = useState(allowed.join('\n'))
  const [validation, setValidation] = useState('')
  function apply() {
    const codes = [...new Set(draft.split(/\r?\n/).map((code) => code.trim()).filter(Boolean))]
    if (!codes.length || codes.length > 100 || codes.some((code) => !/^[A-Za-z0-9_-]{1,80}$/.test(code))) {
      setValidation('Nhập 1–100 mã, mỗi dòng một mã (chữ, số, gạch ngang/gạch dưới; tối đa 80 ký tự).'); return
    }
    onAllowed(codes); setValidation('Đã áp dụng danh sách demo.')
  }
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 text-sm">
    <h2 className="font-semibold">Bộ quét mã vận đơn</h2>
    <p className="my-3" role="status">{!enabled ? 'Bộ quét đang dừng' : error || labels[result.status]}</p>
    {enabled && result.code && <p className="break-all font-mono font-semibold">{result.code}</p>}
    <label className="mt-4 block" htmlFor="demo-codes">{readOnly ? 'Danh sách vận đơn của shop' : 'Danh sách hợp lệ · dữ liệu demo'}</label>
    <textarea id="demo-codes" className="mt-2 w-full rounded-lg border border-slate-300 p-3 font-mono" rows={3} value={readOnly ? allowed.join('\n') : draft} readOnly={readOnly} disabled={locked} onChange={(event) => setDraft(event.target.value)} />
    {!readOnly && <Button variant="outline" className="mt-2 w-full" disabled={locked} onClick={apply}>Áp dụng danh sách</Button>}
    <p role="status" className="mt-2 text-xs">{validation}</p>
    <p className="mt-3 text-xs leading-5 text-slate-600">Chỉ nhận mã khớp chính xác danh sách. Đưa trọn một mã vào vùng quét và giữ rõ nét đến khi có tín hiệu bắt đầu quay. Thay danh sách khi camera đã dừng.</p>
    {!readOnly && <a className="mt-3 inline-block text-emerald-800 underline" href="/demo-barcodes.html" target="_blank" rel="noreferrer">Mở / in nhãn demo A, B, C</a>}
  </section>
}
