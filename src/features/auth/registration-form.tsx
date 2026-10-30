import { useState, type FormEvent } from 'react'
import { backend } from '../../lib/supabase'
import { loginEmail, manageAccount, validPassword } from './account-api'
import { Button } from '../../components/ui/button'

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-6.5 0-10-7-10-7a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  )
}

export function RegistrationForm({ onBack }: { onBack: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showPass, setShowPass] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    if (!validPassword(password) || password !== form.get('confirm')) {
      setError('Vui lòng nhập mật khẩu và xác nhận hai lần trùng khớp nhau.')
      return
    }
    setBusy(true)
    setError('')
    const username = String(form.get('username')).trim().toLowerCase()
    try {
      await manageAccount({
        action: 'register',
        username,
        password,
        shopName: String(form.get('shopName')).trim(),
        employeeCode: String(form.get('employeeCode')).trim(),
      })
      const { error } = await backend().auth.signInWithPassword({
        email: loginEmail(username),
        password,
      })
      if (error) setError('Đã tạo shop thành công. Hãy chuyển sang tab Đăng nhập để tiếp tục.')
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : 'Không tạo được shop. Vui lòng kiểm tra kết nối mạng và thử lại.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={(e) => { void submit(e) }}>
      <label className="field">
        <span>Tên cửa hàng (Shop)</span>
        <input
          name="shopName"
          maxLength={120}
          required
          disabled={busy}
          autoComplete="organization"
          placeholder="Ví dụ: Innova Shop"
        />
      </label>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <label className="field">
          <span>Tên đăng nhập</span>
          <input
            name="username"
            minLength={4}
            maxLength={40}
            pattern="[a-zA-Z0-9][a-zA-Z0-9_.\-]{3,39}"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="username"
            required
            disabled={busy}
            placeholder="Ví dụ: innova.owner"
          />
        </label>

        <label className="field">
          <span>Mã chủ shop</span>
          <input
            name="employeeCode"
            defaultValue="OWNER"
            maxLength={40}
            pattern="[A-Za-z0-9_\-]+"
            required
            disabled={busy}
            placeholder="OWNER"
          />
        </label>
      </div>

      <label className="field">
        <span>Mật khẩu</span>
        <div className="password-input-wrap">
          <input
            name="password"
            type={showPass ? 'text' : 'password'}
            maxLength={72}
            autoComplete="new-password"
            required
            disabled={busy}
            placeholder="Nhập mật khẩu"
          />
          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowPass((v) => !v)}
            aria-label={showPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          >
            <EyeIcon open={showPass} />
          </button>
        </div>
      </label>

      <label className="field">
        <span>Xác nhận mật khẩu</span>
        <input
          name="confirm"
          type={showPass ? 'text' : 'password'}
          maxLength={72}
          autoComplete="new-password"
          required
          disabled={busy}
          placeholder="Nhập lại mật khẩu"
        />
      </label>

      {error && (
        <p role="alert" className="auth-alert">
          {error}
        </p>
      )}

      <Button className="w-full" disabled={busy}>
        {busy ? 'Đang khởi tạo shop…' : 'Tạo shop & Bắt đầu'}
      </Button>

      <p className="auth-switch-hint">
        Đã có tài khoản?{' '}
        <button type="button" className="auth-text-link" disabled={busy} onClick={onBack}>
          Đăng nhập ngay
        </button>
      </p>
    </form>
  )
}
