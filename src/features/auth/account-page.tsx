import { useEffect, useState } from 'react'
import { backend } from '../../lib/supabase'
import { useProfile } from './auth-context'
import { PasswordForm } from './password-form'
import { Button } from '../../components/ui/button'

function LogoutIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  )
}

export function AccountPage({
  busy = false,
  onLogout,
}: {
  busy?: boolean
  onLogout?: () => Promise<void>
}) {
  const profile = useProfile()
  const isOwner = profile.role === 'owner'
  const [shopName, setShopName] = useState<string>('')
  const [loadingShop, setLoadingShop] = useState(true)

  useEffect(() => {
    let cancelled = false
    async function loadShopName() {
      setLoadingShop(true)
      const { data } = await backend()
        .from('shops')
        .select('name')
        .eq('id', profile.shop_id)
        .maybeSingle()
      if (!cancelled) {
        setShopName(data?.name ?? '')
        setLoadingShop(false)
      }
    }
    void loadShopName().catch(() => {
      if (!cancelled) setLoadingShop(false)
    })
    return () => {
      cancelled = true
    }
  }, [profile.shop_id])

  async function handleLogout() {
    if (onLogout) {
      await onLogout()
    } else {
      await backend().auth.signOut({ scope: 'local' })
    }
  }

  const avatarInitials = profile.employee_code.slice(0, 2).toUpperCase()

  return (
    <main className="workspace">
      <div className="page-title-bar">
        <div>
          <h1>Tài khoản & Bảo mật</h1>
          <p className="subtitle">
            Quản lý thông tin tài khoản đăng nhập và cập nhật mật khẩu bảo mật.
          </p>
        </div>
      </div>

      <div className="owner-split-layout mt-5">
        <div className="space-y-4">
          <section className="panel space-y-4">
            <div className="flex items-center gap-3.5 border-b border-slate-100 pb-4">
              <div className="account-avatar" aria-hidden="true">
                {avatarInitials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-bold text-slate-900">
                    {profile.employee_code}
                  </h2>
                  <span className="status-pill badge-emerald">
                    {isOwner ? 'Chủ shop' : 'Nhân viên'}
                  </span>
                </div>
                <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                  {profile.username ? `@${profile.username}` : 'Tài khoản hệ thống'}
                </p>
              </div>
            </div>

            <dl className="info-list">
              <div className="info-row">
                <dt>Tên shop</dt>
                <dd className="font-semibold text-slate-900">
                  {loadingShop ? 'Đang tải…' : shopName || '—'}
                </dd>
              </div>
              <div className="info-row">
                <dt>Tên đăng nhập</dt>
                <dd className="font-mono text-slate-800">
                  {profile.username || 'Đăng nhập bằng email'}
                </dd>
              </div>
              <div className="info-row">
                <dt>{isOwner ? 'Mã chủ shop' : 'Mã nhân viên'}</dt>
                <dd className="font-semibold text-emerald-900">{profile.employee_code}</dd>
              </div>
              <div className="info-row">
                <dt>Vai trò</dt>
                <dd>{isOwner ? 'Quản trị viên cửa hàng (Chủ shop)' : 'Nhân viên đóng gói đơn hàng'}</dd>
              </div>
              <div className="info-row">
                <dt>Trạng thái tài khoản</dt>
                <dd className="flex items-center gap-1.5 text-emerald-800 font-medium">
                  <span className="h-2 w-2 rounded-full bg-emerald-600" />
                  <span>{profile.active ? 'Đang hoạt động' : 'Đã khóa'}</span>
                </dd>
              </div>
              <div className="info-row">
                <dt>Ngày tham gia</dt>
                <dd>{new Date(profile.created_at).toLocaleDateString('vi-VN')}</dd>
              </div>
            </dl>
          </section>

          <section className="panel flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Phiên đăng nhập hiện tại</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Đăng xuất tài khoản khỏi trình duyệt trên thiết bị này.
              </p>
            </div>
            <Button
              variant="dangerOutline"
              className="w-full sm:w-auto"
              disabled={busy}
              onClick={() => {
                void handleLogout()
              }}
            >
              <LogoutIcon />
              <span>Đăng xuất tài khoản</span>
            </Button>
          </section>
        </div>

        <div>
          <PasswordForm />
        </div>
      </div>
    </main>
  )
}
