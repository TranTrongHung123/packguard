import { useState, type FormEvent } from 'react'
import { backend } from '../../lib/supabase'
import { useProfile } from '../auth/auth-context'
import { Button } from '../../components/ui/button'
import { StaffAccounts } from './staff-accounts'

export function ShopSettings() {
  const profile = useProfile()
  const [codes, setCodes] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function importCodes(event: FormEvent) {
    event.preventDefault()
    const values = [...new Set(codes.split(/\r?\n/).map((v) => v.trim()).filter(Boolean))]
    if (!values.length || values.length > 100 || values.some((c) => !/^[A-Za-z0-9_-]{1,80}$/.test(c))) { setMessage('Nhập 1–100 mã, mỗi dòng một mã, dùng chữ, số, gạch ngang/gạch dưới, tối đa 80 ký tự.'); return }
    setBusy(true)
    try {
      const { data, error: lookupError } = await backend().from('shipments').select('tracking_code').eq('shop_id', profile.shop_id).in('tracking_code', values)
      if (lookupError) throw lookupError
      const existing = new Set(data.map((s) => s.tracking_code))
      const fresh = values.filter((c) => !existing.has(c))
      if (fresh.length) {
        const { error } = await backend().from('shipments').insert(fresh.map((tracking_code) => ({ shop_id: profile.shop_id, tracking_code })))
        if (error) throw error
      }
      setMessage(`Đã thêm ${fresh.length} mã; ${values.length - fresh.length} mã đã tồn tại được giữ nguyên.`); setCodes('')
    } catch { setMessage('Chưa nhập được danh sách. Có thể mã vừa được thêm ở thiết bị khác; thử lại để kiểm tra.') }
    finally { setBusy(false) }
  }
  return <main className="workspace"><p className="eyebrow">QUẢN LÝ SHOP</p><h1>Chuẩn bị ca đóng hàng</h1>
    <div className="session-grid mt-6">
      <form className="panel space-y-4" onSubmit={(e) => { void importCodes(e) }}><h2>Mã vận đơn hợp lệ</h2>
        <label className="field">Mỗi dòng một mã<textarea rows={8} value={codes} onChange={(e) => setCodes(e.target.value)} required /></label>
        <Button disabled={busy}>Thêm vào shop</Button><p className="text-xs text-slate-500">Nhân viên tải danh sách này trước khi mở camera. Mã đã xử lý không tự tạo phiên mới.</p>
      </form>
      <StaffAccounts />
    </div><p role="status" className="mt-4 text-sm">{message}</p>
  </main>
}
