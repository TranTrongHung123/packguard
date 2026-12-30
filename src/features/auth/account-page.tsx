import { useProfile } from './auth-context'
import { PasswordForm } from './password-form'
import { ThemePicker } from '../theme/theme-picker'
import { Button } from '../../components/ui/button'

export function AccountPage({ shopName, onLogout }: { shopName: string; onLogout: () => Promise<void> }) {
  const profile = useProfile()
  const owner = profile.role === 'owner'
  const logout = (
    <Button variant="dangerOutline" className="w-full" onClick={() => void onLogout()}>
      Đăng xuất
    </Button>
  )
  const account = (
    <div className="account-layout">
      <section className="panel space-y-5">
        <div className="flex items-center gap-3">
          <span className="account-avatar" aria-hidden="true">
            {(
              shopName
                ?.trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((word) => word[0])
                .join('') || 'PG'
            ).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h2 className="wrap-anywhere">{shopName || 'PackGuard'}</h2>
            <p className="subtitle">{owner ? 'Chủ shop' : 'Nhân viên đóng hàng'}</p>
          </div>
        </div>
        <dl className="info-list">
          <div className="info-row">
            <dt>Tên đăng nhập</dt>
            <dd>{profile.username || 'Đăng nhập bằng email'}</dd>
          </div>
          {!owner && (
            <div className="info-row">
              <dt>Mã nhân viên</dt>
              <dd>{profile.employee_code}</dd>
            </div>
          )}
        </dl>
        <ThemePicker />
        {owner && logout}
      </section>
      {owner ? (
        <PasswordForm />
      ) : (
        <>
          <details className="panel account-password">
            <summary>
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <rect x="4" y="10" width="16" height="11" rx="3" />
                <path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v3" />
              </svg>
              Đổi mật khẩu
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <PasswordForm embedded />
          </details>
          {logout}
        </>
      )}
    </div>
  )
  return owner ? (
    <main className="workspace">
      <h1>Tài khoản</h1>
      {account}
    </main>
  ) : (
    account
  )
}
