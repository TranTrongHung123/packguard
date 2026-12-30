import { useProfile } from './auth-context'
import { PasswordForm } from './password-form'
import { Button } from '../../components/ui/button'

export function AccountPage({ shopName, onLogout }: { shopName: string; onLogout: () => Promise<void> }) {
  const profile = useProfile()
  const owner = profile.role === 'owner'
  return (
    <main className="workspace">
      <h1>Tài khoản</h1>
      <div className="account-layout">
        <section className="panel space-y-5">
          <div className="flex items-center gap-3">
            <span className="account-avatar" aria-hidden="true">
              {(shopName || 'PG').slice(0, 2).toUpperCase()}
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
          <Button variant="dangerOutline" className="w-full" onClick={() => void onLogout()}>
            Đăng xuất
          </Button>
        </section>
        <PasswordForm />
      </div>
    </main>
  )
}
