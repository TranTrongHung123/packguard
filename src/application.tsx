import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthGate } from './features/auth/auth-gate'
import { useProfile } from './features/auth/auth-context'
import { backend } from './lib/supabase'
import { SyncPanel } from './features/sync/sync-panel'
import { Button } from './components/ui/button'
import './App.css'
import './application.css'

const EmployeePage = lazy(() =>
  import('./features/employee-page').then((m) => ({ default: m.EmployeePage })),
)
const EmployeeShipmentsPage = lazy(() => import('./features/employee/shipments-page').then((m) => ({ default: m.EmployeeShipmentsPage })))
const EmployeeVideosPage = lazy(() => import('./features/employee/videos-page').then((m) => ({ default: m.EmployeeVideosPage })))
const Dashboard = lazy(() =>
  import('./features/dashboard/dashboard').then((m) => ({ default: m.Dashboard })),
)
const ShopSettings = lazy(() =>
  import('./features/dashboard/shop-settings').then((m) => ({ default: m.ShopSettings })),
)
const StaffAccounts = lazy(() =>
  import('./features/dashboard/staff-accounts').then((m) => ({ default: m.StaffAccounts })),
)
const AccountPage = lazy(() =>
  import('./features/auth/account-page').then((m) => ({ default: m.AccountPage })),
)

export default function Application() {
  return (
    <BrowserRouter>
      <AuthGate>
        <AuthenticatedApp />
      </AuthGate>
    </BrowserRouter>
  )
}

function VideoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <rect x="3" y="5" width="13" height="14" rx="2.5" />
      <path d="m16 10 5-3v10l-5-3v-4Z" />
    </svg>
  )
}

function BarcodeIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path d="M4 6v12M8 6v12M12 6v12M17 6v12M20 6v12" />
    </svg>
  )
}

function UsersIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 19c0-3.1 2.7-5.5 6-5.5s6 2.4 6 5.5" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16.5 14c2.5.3 4.5 2.1 4.5 5" />
    </svg>
  )
}

function CameraNavIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path d="M4 7h4l2-3h4l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  )
}

function UserCircleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c1.5-3.2 4.1-4.8 7-4.8s5.5 1.6 7 4.8" />
    </svg>
  )
}

function LogoutIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  )
}

function AuthenticatedApp() {
  const profile = useProfile()
  const location = useLocation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const owner = profile.role === 'owner'

  async function logout() {
    const { error } = await backend().auth.signOut({ scope: 'local' })
    if (error) setError('Chưa đăng xuất được. Vui lòng thử lại.')
  }

  const navItems = owner
    ? [
        { to: '/dashboard', label: 'Video', icon: <VideoIcon /> },
        { to: '/shipments', label: 'Mã vận đơn', icon: <BarcodeIcon /> },
        { to: '/staff', label: 'Nhân viên', icon: <UsersIcon /> },
        { to: '/account', label: 'Tài khoản', icon: <UserCircleIcon /> },
      ]
    : [
        { to: '/camera', label: 'Đóng hàng', icon: <CameraNavIcon /> },
        { to: '/shipments', label: 'Mã vận đơn', icon: <BarcodeIcon /> },
        { to: '/videos', label: 'Video', icon: <VideoIcon /> },
        { to: '/account', label: 'Tài khoản', icon: <UserCircleIcon /> },
      ]

  const guardNav = (e: React.MouseEvent) => {
    if (busy) e.preventDefault()
  }

  return (
    <div key={profile.id} className="app-frame">
      <header className="app-header">
        <div className="app-header-inner">
          <div className="flex items-center gap-2.5 font-bold text-slate-950">
            <span className="brand-mark">P</span>
            <div className="flex items-center gap-2">
              <span className="text-base tracking-tight">PackGuard</span>
              <span className="role-chip">
                {owner ? 'Chủ shop' : 'Nhân viên'}
              </span>
            </div>
          </div>

          <nav className="desktop-nav" aria-label="Điều hướng chính">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={guardNav}
                aria-disabled={busy}
                className="nav-item"
              >
                {item.icon}
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="header-actions">
            <NavLink
              to="/account"
              onClick={guardNav}
              aria-disabled={busy}
              className="user-badge"
              title="Xem tài khoản"
            >
              <span className="user-dot" />
              <span>{profile.employee_code}</span>
            </NavLink>
            <Button
              variant="dangerOutline"
              size="sm"
              className="desktop-logout-btn"
              disabled={busy}
              onClick={() => {
                void logout()
              }}
            >
              <LogoutIcon />
              <span>Đăng xuất</span>
            </Button>
          </div>
        </div>
      </header>

      {busy && (
        <div className="mx-auto w-full max-w-[1160px] px-4 pt-3 sm:px-6">
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
            Dừng camera và lưu video khôi phục trước khi chuyển trang hoặc đăng xuất.
          </p>
        </div>
      )}

      {error && (
        <div className="mx-auto w-full max-w-[1160px] px-4 pt-3 sm:px-6">
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
            {error}
          </p>
        </div>
      )}

      {!owner && <SyncPanel profile={profile} visible={location.pathname === '/videos'} compact={location.pathname === '/camera'} />}

      <Suspense
        fallback={
          <p className="workspace text-sm text-slate-600" role="status">
            Đang tải giao diện…
          </p>
        }
      >
        <Routes>
          <Route
            path="/camera"
            element={
              !owner ? <EmployeePage onBusy={setBusy} /> : <Navigate to="/dashboard" replace />
            }
          />
          <Route
            path="/dashboard"
            element={owner ? <Dashboard /> : <Navigate to="/camera" replace />}
          />
          <Route
            path="/shipments"
            element={owner ? <ShopSettings /> : <EmployeeShipmentsPage />}
          />
          <Route path="/videos" element={!owner ? <EmployeeVideosPage /> : <Navigate to="/dashboard" replace />} />
          <Route
            path="/staff"
            element={owner ? <StaffAccounts /> : <Navigate to="/camera" replace />}
          />
          <Route
            path="/shop"
            element={<Navigate to={owner ? '/shipments' : '/camera'} replace />}
          />
          <Route path="/account" element={<AccountPage busy={busy} onLogout={logout} />} />
          <Route
            path="*"
            element={<Navigate to={owner ? '/dashboard' : '/camera'} replace />}
          />
        </Routes>
      </Suspense>

      <nav className="mobile-bottom-nav" aria-label="Điều hướng di động">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={guardNav}
            aria-disabled={busy}
            className="mobile-nav-item"
          >
            {item.icon}
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
