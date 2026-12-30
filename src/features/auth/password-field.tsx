import { useId, useState } from 'react'

export function PasswordField({
  disabled,
  confirm,
  newPassword,
  current,
  title,
  placeholder,
}: {
  disabled: boolean
  confirm?: boolean
  newPassword?: boolean
  current?: boolean
  title?: string
  placeholder?: string
}) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  const label = title ?? (confirm ? 'Xác nhận mật khẩu' : 'Mật khẩu')
  const name = current ? 'currentPassword' : confirm ? 'confirm' : 'password'
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-input-wrap">
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          maxLength={newPassword ? 72 : undefined}
          autoComplete={newPassword ? 'new-password' : 'current-password'}
          required
          disabled={disabled}
          placeholder={placeholder ?? (confirm ? 'Nhập lại mật khẩu' : 'Nhập mật khẩu')}
        />
        <button
          className="password-toggle"
          type="button"
          disabled={disabled}
          aria-pressed={visible}
          aria-label={(visible ? 'Ẩn ' : 'Hiện ') + label.toLowerCase()}
          onClick={() => setVisible(!visible)}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {!visible && <path d="M3 3l18 18" />}
          </svg>
        </button>
      </div>
    </div>
  )
}
