import { useState, type FormEvent } from 'react'
import { backend } from '../../lib/supabase'
import { loginEmail, manageAccount, validPassword } from './account-api'
import { Button } from '../../components/ui/button'

export function RegistrationForm({ onBack }: { onBack: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    if (!validPassword(password) || password !== form.get('confirm')) { setError('Mật khẩu cần ít nhất 12 ký tự, tối đa 72 byte và hai lần nhập phải giống nhau.'); return }
    setBusy(true); setError('')
    const username = String(form.get('username')).trim().toLowerCase()
    try {
      await manageAccount({ action: 'register', username, password, shopName: String(form.get('shopName')), employeeCode: String(form.get('employeeCode')) })
      const { error } = await backend().auth.signInWithPassword({ email: loginEmail(username), password })
      if (error) setError('Đã tạo shop. Hãy quay lại đăng nhập bằng tên và mật khẩu vừa chọn.')
    } catch (error) { setError(error instanceof Error ? error.message : 'Không tạo được shop. Nếu đã gửi yêu cầu, hãy thử đăng nhập trước khi tạo lại.') }
    finally { setBusy(false) }
  }
  return <main className="auth-card">
    <p className="eyebrow">PACKGUARD</p><h1>Tạo shop</h1><p className="text-sm text-slate-600">Tạo tài khoản chủ shop để bắt đầu quản lý nhân viên và video đóng hàng.</p>
    <form className="space-y-4" onSubmit={(e) => { void submit(e) }}>
      <label className="field">Tên shop<input name="shopName" maxLength={120} required disabled={busy} autoComplete="organization" /></label>
      <label className="field">Tên đăng nhập chủ shop<input name="username" minLength={4} maxLength={40} pattern="[a-zA-Z0-9][a-zA-Z0-9_.\-]{3,39}" autoCapitalize="none" autoCorrect="off" autoComplete="username" required disabled={busy} /></label>
      <p className="text-xs text-slate-500">Tên đăng nhập duy nhất, 4–40 chữ, số, dấu chấm, gạch ngang hoặc gạch dưới. Không cần email.</p>
      <label className="field">Mã chủ shop<input name="employeeCode" defaultValue="OWNER" maxLength={40} pattern="[A-Za-z0-9_\-]+" required disabled={busy} /></label>
      <label className="field">Mật khẩu<input name="password" type="password" minLength={12} maxLength={72} autoComplete="new-password" required disabled={busy} /></label>
      <label className="field">Nhập lại mật khẩu<input name="confirm" type="password" minLength={12} maxLength={72} autoComplete="new-password" required disabled={busy} /></label>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <Button className="w-full" disabled={busy}>{busy ? 'Đang tạo shop…' : 'Tạo shop và đăng nhập'}</Button>
    </form>
    <Button variant="outline" disabled={busy} onClick={onBack}>Đã có tài khoản · Đăng nhập</Button>
  </main>
}
