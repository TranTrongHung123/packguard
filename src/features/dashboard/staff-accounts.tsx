import { useEffect, useState, type FormEvent } from 'react'
import { backend, type Profile } from '../../lib/supabase'
import { useProfile } from '../auth/auth-context'
import { manageAccount } from '../auth/account-api'
import { Button } from '../../components/ui/button'

export function StaffAccounts() {
  const profile = useProfile()
  const [members, setMembers] = useState<Profile[]>([])
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [target, setTarget] = useState<Profile | null>(null)
  useEffect(() => {
    let cancelled = false
    async function load() {
      const rows: Profile[] = []
      for (let start = 0; ; start += 500) {
        const { data, error } = await backend().from('profiles').select('*').eq('shop_id', profile.shop_id).order('employee_code').range(start, start + 499)
        if (error) throw error
        rows.push(...data)
        if (data.length < 500) break
      }
      if (!cancelled) { setMembers(rows); setLoading(false) }
    }
    void load().catch(() => { if (!cancelled) { setMessage('Không tải được nhân viên. Bấm tải lại danh sách để thử lại.'); setLoading(false) } })
    return () => { cancelled = true }
  }, [profile.shop_id, revision])
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage('')
    const element = event.currentTarget, form = new FormData(element)
    try {
      const result = await manageAccount({ action: 'create_employee', username: String(form.get('username')).trim().toLowerCase(), employeeCode: String(form.get('employeeCode')), password: String(form.get('password')) })
      element.reset(); setMessage(`Đã cấp tài khoản ${result.username}. Nhân viên phải đổi mật khẩu tạm khi đăng nhập lần đầu.`)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Chưa xác nhận được kết quả. Kiểm tra danh sách trước khi tạo lại.') }
    finally { setBusy(false); setRevision((n) => n + 1) }
  }
  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!target) return
    setBusy(true); setMessage('')
    const element = event.currentTarget, form = new FormData(element)
    try {
      await manageAccount({ action: 'reset_employee', employeeId: target.id, password: String(form.get('password')), currentPassword: String(form.get('currentPassword')) })
      element.reset(); setTarget(null); setMessage(`Đã cấp lại mật khẩu cho ${target.employee_code}. Phiên cũ đã bị thu hồi; nhân viên cần đổi mật khẩu tạm.`)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Chưa xác nhận được kết quả. Nếu mất mạng sau khi gửi, thử mật khẩu tạm vừa cấp trước khi cấp lại.') }
    finally { setBusy(false); setRevision((n) => n + 1) }
  }
  async function toggle(member: Profile) {
    setBusy(true); setMessage('')
    try {
      const { error } = await backend().rpc('set_employee_active', { p_id: member.id, p_active: !member.active })
      if (error) throw error
      setMessage('Đã cập nhật quyền nhân viên.'); setRevision((n) => n + 1)
    } catch { setMessage('Không cập nhật được quyền nhân viên.') }
    finally { setBusy(false) }
  }
  return <section className="panel space-y-5">
    <div><h2>Tài khoản nhân viên</h2><p className="mt-2 text-sm text-slate-600">Cấp tên đăng nhập và mật khẩu tạm. Gửi riêng cho đúng nhân viên; họ phải đổi mật khẩu trước khi truy cập dữ liệu.</p></div>
    <form className="space-y-3 rounded-xl border border-slate-200 p-4" onSubmit={(e) => { void create(e) }}>
      <h3 className="font-semibold">Thêm nhân viên</h3>
      <label className="field">Mã nhân viên<input name="employeeCode" maxLength={40} pattern="[A-Za-z0-9_\-]+" required disabled={busy} placeholder="NV01" /></label>
      <label className="field">Tên đăng nhập<input name="username" minLength={4} maxLength={40} autoCapitalize="none" autoCorrect="off" autoComplete="off" required disabled={busy} placeholder="shopban.nv01" /></label>
      <label className="field">Mật khẩu tạm<input name="password" type="password" minLength={12} maxLength={72} autoComplete="new-password" required disabled={busy} /></label>
      <p className="text-xs text-slate-500">Tên đăng nhập duy nhất trên hệ thống. Mật khẩu ít nhất 12 ký tự, tối đa 72 byte; ứng dụng không lưu hay hiển thị lại mật khẩu.</p>
      <Button disabled={busy}>Cấp tài khoản</Button>
    </form>
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">Danh sách nhân viên</h3><Button variant="outline" disabled={busy} onClick={() => setRevision((n) => n + 1)}>Tải lại danh sách</Button></div>
    {loading && <p role="status">Đang tải nhân viên…</p>}
    <ul className="divide-y divide-slate-200">{members.map((member) => <li key={member.id} className="space-y-2 py-3">
      <p className="break-all font-medium">{member.employee_code}{member.username ? ` · ${member.username}` : ''}</p>
      <p className="text-xs text-slate-600">{member.role === 'owner' ? 'Chủ shop' : member.active ? 'Đang hoạt động' : 'Đã khóa'}{member.must_change_password ? ' · Cần đổi mật khẩu tạm' : ''}</p>
      {member.role === 'employee' && <div className="flex flex-wrap gap-2"><Button disabled={busy} variant="outline" onClick={() => { void toggle(member) }}>{member.active ? 'Khóa' : 'Mở quyền'}</Button><Button disabled={busy} variant="outline" onClick={() => { setTarget(member); setMessage('') }}>Cấp lại mật khẩu</Button></div>}
    </li>)}</ul>
    {target && <form key={target.id} className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4" onSubmit={(e) => { void reset(e) }}>
      <h3 className="font-semibold">Cấp lại mật khẩu · {target.employee_code}</h3>
      <p className="text-sm">Thao tác sẽ thu hồi phiên đăng nhập hiện tại của nhân viên. Nên yêu cầu nhân viên kết thúc và lưu video đang quay trước khi thực hiện.</p>
      <label className="field">Mật khẩu hiện tại của bạn (chủ shop)<input name="currentPassword" type="password" autoComplete="current-password" required disabled={busy} /></label>
      <label className="field">Mật khẩu tạm mới cho nhân viên<input name="password" type="password" minLength={12} maxLength={72} autoComplete="new-password" required disabled={busy} /></label>
      <div className="flex flex-wrap gap-3"><Button disabled={busy}>Xác nhận cấp lại</Button><Button type="button" variant="outline" disabled={busy} onClick={() => setTarget(null)}>Hủy</Button></div>
    </form>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>
}
