import { useState, type FormEvent } from 'react'
import { backend } from '../../lib/supabase'
import { loginEmail, manageAccount, validPassword } from './account-api'
import { Button } from '../../components/ui/button'
import { PasswordField } from './password-field'

export function RegistrationForm({ onBack }: { onBack: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password'))
    if (!validPassword(password) || password !== form.get('confirm')) {
      setError(
        password !== form.get('confirm')
          ? 'Hai lần nhập mật khẩu chưa giống nhau.'
          : 'Mật khẩu quá dài. Hãy chọn mật khẩu ngắn hơn.',
      )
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
        employeeCode: 'OWNER',
      })
      const { error } = await backend().auth.signInWithPassword({
        email: loginEmail(username),
        password,
      })
      if (error) setError('Đã tạo shop. Hãy đăng nhập để tiếp tục.')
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
    <form
      className="auth-form"
      onSubmit={(e) => {
        void submit(e)
      }}
    >
      <label className="field">
        Tên shop
        <input
          name="shopName"
          maxLength={120}
          required
          disabled={busy}
          autoComplete="organization"
          placeholder="Nhập tên cửa hàng của bạn"
        />
      </label>
      <div className="field">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="shop-username">Tên đăng nhập</label>
          <span id="username-hint" className="hint">
            4–40 ký tự
          </span>
        </div>
        <input
          id="shop-username"
          name="username"
          minLength={4}
          maxLength={40}
          pattern="[a-zA-Z0-9][a-zA-Z0-9_.\-]{3,39}"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="username"
          required
          disabled={busy}
          placeholder="Chọn tên đăng nhập"
          aria-describedby="username-hint"
          onInput={(event) => event.currentTarget.setCustomValidity('')}
          onInvalid={({ currentTarget: input }) => {
            if (!input.validity.patternMismatch) return
            if (!/^[a-zA-Z0-9]/.test(input.value)) {
              input.setCustomValidity('Bắt đầu bằng chữ không dấu hoặc số.')
            } else if (input.value.length < 4) {
              input.setCustomValidity('Nhập ít nhất 4 ký tự.')
            } else {
              input.setCustomValidity('Chỉ dùng chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.')
            }
          }}
        />
      </div>
      <PasswordField disabled={busy} newPassword placeholder="Tạo mật khẩu" />
      <PasswordField disabled={busy} newPassword confirm />
      {error && (
        <p role="alert" className="auth-alert">
          {error}
        </p>
      )}
      <Button disabled={busy}>{busy ? 'Đang tạo shop…' : 'Tạo shop'}</Button>
      <p className="auth-switch-hint">
        Đã có tài khoản?{' '}
        <button type="button" className="auth-text-link" disabled={busy} onClick={onBack}>
          Đăng nhập
        </button>
      </p>
    </form>
  )
}
