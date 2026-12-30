import { useEffect, useState } from 'react'
import { Button } from '../../components/ui/button'
import type { RecordingState } from './types'

const labels = { loading: 'Đang đọc dữ liệu', idle: 'Chờ mã hợp lệ', starting: 'Đang bắt đầu', recording: 'Đang quay', switching: 'Đang chuyển phiên', saving: 'Đang lưu', error: 'Lỗi ghi hình / lưu trữ' }
export function RecordingPanel({ state, finish, retrySave, acknowledgeError, employeeCode, interrupt }: {
  state: RecordingState; finish: () => Promise<void>; retrySave: () => void; acknowledgeError: () => void; employeeCode: string; interrupt: () => void
}) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (state.status !== 'recording') return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [state.status])
  return <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm sm:p-5" aria-label="Phiên đang quay">
    <h2 className="font-semibold" role="status">{state.status === 'recording' && <span className="mr-2 text-red-700">● REC</span>}{labels[state.status]}</h2>
    <p className="mt-2" role={state.status === 'error' ? 'alert' : 'status'}>{state.message}</p>
    {state.code && state.startedAt && <dl className="my-3 grid grid-cols-2 gap-2">
      <div><dt>Mã vận đơn</dt><dd className="break-all font-mono font-semibold">{state.code}</dd></div>
      <div><dt>Ngày, giờ ghi hình</dt><dd>{new Date(state.startedAt).toLocaleString('vi-VN')}</dd></div>
      <div><dt>Mã nhân viên</dt><dd>{employeeCode}</dd></div>
      <div><dt>Thời lượng</dt><dd>{Math.max(0, (now - state.startedAt) / 1000).toFixed(1)} giây</dd></div>
    </dl>}
    <Button className="mt-3 w-full" disabled={!['recording', 'switching', 'starting', 'saving'].includes(state.status)} onClick={() => { void finish() }}>KẾT THÚC & LƯU</Button>
    <Button variant="outline" className="mt-3 w-full" disabled={state.status !== 'recording'} onClick={interrupt}>Dừng do sự cố · Giữ video</Button>
    {state.recovery.length > 0 && <Button className="mt-3 w-full" variant="outline" onClick={retrySave}>Thử lưu lại video khôi phục</Button>}
    {state.status === 'error' && !state.recovery.length && <Button className="mt-3 w-full" variant="outline" onClick={acknowledgeError}>Đã kiểm tra lỗi · Tiếp tục</Button>}
  </section>
}
