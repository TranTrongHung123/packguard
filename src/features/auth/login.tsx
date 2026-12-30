import { useState, type FormEvent } from 'react'
import { backend } from '../../lib/supabase'
import { Button } from '../../components/ui/button'
import { loginEmail } from './account-api'
import { RegistrationForm } from './registration-form'

import { PasswordField } from './password-field'

export function Login({ initialError }: { initialError: string }) {
  const [error, setError] = useState(initialError)
  const [busy, setBusy] = useState(false)
  const [register, setRegister] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      const { error } = await backend().auth.signInWithPassword({
        email: loginEmail(String(form.get('login'))),
        password: String(form.get('password')),
      })
      if (error) setError('Tên đăng nhập hoặc mật khẩu chưa chính xác.')
    } catch {
      setError('Không kết nối được máy chủ. Vui lòng kiểm tra mạng.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-shell">
        <aside className="auth-hero">
          <div className="brand">
            <img src="/app-icon.svg?v=2" alt="" />
            PackGuard
          </div>
          <svg viewBox="0 0 360 208" fill="none" aria-hidden="true">
            <path d="m180 20 89 44v86l-89 44-89-44V64z" fill="#3b79f2" stroke="#aecaff" strokeWidth="2" />
            <path d="m91 64 89 45 89-45-89-44z" fill="#a5c7ff" />
            <path d="M180 109v85l89-44V64z" fill="#1747bf" />
            <path d="m128 46 90 44v28l15-7V82l-90-44z" fill="#fff" opacity=".86" />
            <path
              d="M72 34H44v30m244-30h28v30M44 145v30h28m244-30v30h-28"
              stroke="#e1ecff"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <path d="M31 105h298" stroke="#8dd4ff" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <h2>
            Quét mã để quay.
            <br />
            Tìm mã để xem lại.
          </h2>
        </aside>
        <section className="auth-panel">
          <div className="brand auth-mobile-brand">
            <img src="/app-icon.svg?v=2" alt="" />
            PackGuard
          </div>
          <h1>{register ? 'Tạo shop' : 'Đăng nhập'}</h1>
          {register ? (
            <RegistrationForm onBack={() => setRegister(false)} />
          ) : (
            <form
              onSubmit={(event) => {
                void submit(event)
              }}
              className="auth-form"
            >
              <label className="field">
                Tên đăng nhập
                <input
                  name="login"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  disabled={busy}
                  placeholder="Tên đăng nhập hoặc email"
                />
              </label>
              <PasswordField disabled={busy} />
              {error && (
                <p role="alert" className="auth-alert">
                  {error}
                </p>
              )}
              <Button className="w-full" disabled={busy}>
                {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
              </Button>
              <p className="auth-switch-hint">
                Chưa có shop?{' '}
                <button
                  type="button"
                  className="auth-text-link"
                  disabled={busy}
                  onClick={() => {
                    setRegister(true)
                    setError('')
                  }}
                >
                  Tạo shop mới
                </button>
              </p>
            </form>
          )}
        </section>
      </div>
    </main>
  )
}
