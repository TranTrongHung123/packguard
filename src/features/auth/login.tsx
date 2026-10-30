import { useState, type FormEvent } from 'react'
import { backend } from '../../lib/supabase'
import { Button } from '../../components/ui/button'
import { loginEmail } from './account-api'
import { RegistrationForm } from './registration-form'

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

function ShieldCheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  )
}

export function Login({ initialError }: { initialError: string }) {
  const [error, setError] = useState(initialError)
  const [busy, setBusy] = useState(false)
  const [register, setRegister] = useState(false)
  const [showPass, setShowPass] = useState(false)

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
    <div className="auth-page">
      <main className="auth-shell">
        <aside className="auth-hero">
          <div className="flex items-center gap-2.5">
            <span className="brand-mark brand-mark-light">P</span>
            <span className="text-lg font-bold tracking-tight text-white">PackGuard</span>
          </div>

          <div className="auth-hero-body">
            <span className="auth-hero-pill">
              <ShieldCheckIcon />
              <span>Hệ thống bằng chứng đóng gói</span>
            </span>
            <h2>Tự động ghi hình & đối soát đơn hàng theo mã vận đơn</h2>
            <p>
              Quét mã tự động quay cho nhân viên tại bàn đóng gói, lưu trữ đám mây và tra cứu tức thì cho chủ shop.
            </p>
          </div>

          <ul className="auth-hero-features">
            <li>Quét mã tự động chuyển phiên quay</li>
            <li>Lưu trữ & đồng bộ video gốc an toàn</li>
            <li>Tra cứu & tải video đối soát nhanh chóng</li>
          </ul>
        </aside>

        <section className="auth-panel">
          <div className="auth-mobile-brand">
            <span className="brand-mark">P</span>
            <div>
              <strong className="block text-base font-bold text-slate-900">PackGuard</strong>
              <span className="text-xs text-slate-500">Quản lý video đóng gói đơn hàng</span>
            </div>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Chế độ xác thực">
            <button
              type="button"
              role="tab"
              aria-selected={!register}
              className={`auth-tab ${!register ? 'active' : ''}`}
              disabled={busy}
              onClick={() => {
                setRegister(false)
                setError('')
              }}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={register}
              className={`auth-tab ${register ? 'active' : ''}`}
              disabled={busy}
              onClick={() => {
                setRegister(true)
                setError('')
              }}
            >
              Tạo shop mới
            </button>
          </div>

          <div className="auth-header">
            <h1>{register ? 'Tạo tài khoản Chủ shop' : 'Chào mừng quay lại'}</h1>
            <p>
              {register
                ? 'Khởi tạo cửa hàng của bạn để bắt đầu quản lý nhân viên và video.'
                : 'Đăng nhập bằng tài khoản Chủ shop hoặc Nhân viên đóng hàng.'}
            </p>
          </div>

          {register ? (
            <RegistrationForm onBack={() => setRegister(false)} />
          ) : (
            <form onSubmit={(event) => { void submit(event) }} className="auth-form">
              <label className="field">
                <span>Tên đăng nhập</span>
                <input
                  name="login"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  disabled={busy}
                  placeholder="Nhập tên đăng nhập của bạn"
                />
              </label>

              <label className="field">
                <span>Mật khẩu</span>
                <div className="password-input-wrap">
                  <input
                    name="password"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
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

              {error && (
                <p role="alert" className="auth-alert">
                  {error}
                </p>
              )}

              <Button className="w-full" disabled={busy}>
                {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
              </Button>

              <p className="auth-switch-hint">
                Chưa có cửa hàng trên PackGuard?{' '}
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
      </main>
    </div>
  )
}
