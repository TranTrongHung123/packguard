import { useState, type FormEvent } from 'react'
import { backend } from '../../lib/supabase'
import { Button } from '../../components/ui/button'
import { loginEmail } from './account-api'
import { RegistrationForm } from './registration-form'

export function Login({ initialError }: { initialError: string }) {
  const [error, setError] = useState(initialError)
  const [busy, setBusy] = useState(false)
  const [register, setRegister] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('')
    const form = new FormData(event.currentTarget)
    try {
      const { error } = await backend().auth.signInWithPassword({ email: loginEmail(String(form.get('login'))), password: String(form.get('password')) })
      if (error) setError('Không đăng nhập được. Kiểm tra tên đăng nhập, mật khẩu và kết nối mạng.')
    } catch { setError('Không kết nối được Supabase. Vui lòng thử lại.') }
    finally { setBusy(false) }
  }
  if (register) return <RegistrationForm onBack={() => setRegister(false)} />
  return <main className="auth-card">
    <span className="brand-mark">P</span><p className="eyebrow">PACKGUARD</p><h1>Đăng nhập</h1>
    <p className="text-slate-600">Ghi hình đóng hàng và tra cứu video của shop.</p>
    <form onSubmit={(event) => { void submit(event) }} className="space-y-4">
      <label className="field">Tên đăng nhập hoặc email<input name="login" autoComplete="username" autoCapitalize="none" autoCorrect="off" required disabled={busy} /></label>
      <label className="field">Mật khẩu<input name="password" type="password" autoComplete="current-password" required disabled={busy} /></label>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
      <Button className="w-full" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</Button>
    </form>
    <Button variant="outline" disabled={busy} onClick={() => setRegister(true)}>Chưa có shop · Tạo shop</Button>
    <p className="text-xs text-slate-500">Nhân viên quên mật khẩu: nhờ chủ shop cấp mật khẩu tạm trong trang Quản lý. Chủ shop mất quyền đăng nhập cần liên hệ quản trị để xác minh và khôi phục.</p>
  </main>
}
