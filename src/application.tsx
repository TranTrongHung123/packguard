import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react'
import {
  createBrowserRouter,
  RouterProvider,
  useBlocker,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import { AuthGate } from './features/auth/auth-gate'
import { useProfile } from './features/auth/auth-context'
import { backend } from './lib/supabase'
import './App.css'
import './application.css'

const SyncPanel = lazy(() => import('./features/sync/sync-panel').then((m) => ({ default: m.SyncPanel })))
const EmployeePage = lazy(() => import('./features/employee-page').then((m) => ({ default: m.EmployeePage })))
const EmployeeShipmentsPage = lazy(() =>
  import('./features/employee/shipments-page').then((m) => ({ default: m.EmployeeShipmentsPage })),
)
const EmployeeVideosPage = lazy(() =>
  import('./features/employee/videos-page').then((m) => ({ default: m.EmployeeVideosPage })),
)
const Dashboard = lazy(() => import('./features/dashboard/dashboard').then((m) => ({ default: m.Dashboard })))
const ShopSettings = lazy(() =>
  import('./features/dashboard/shop-settings').then((m) => ({ default: m.ShopSettings })),
)
const StaffAccounts = lazy(() =>
  import('./features/dashboard/staff-accounts').then((m) => ({ default: m.StaffAccounts })),
)
const AccountPage = lazy(() =>
  import('./features/auth/account-page').then((m) => ({ default: m.AccountPage })),
)

const router = createBrowserRouter([
  {
    path: '*',
    element: (
      <AuthGate>
        <Session />
      </AuthGate>
    ),
  },
])

export default function Application() {
  return <RouterProvider router={router} />
}

function Session() {
  const profile = useProfile()
  return <AuthenticatedApp key={profile.id} />
}

function VideoIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="13" height="14" rx="2.5" />
      <path d="m16 10 5-3v10l-5-3v-4Z" />
    </svg>
  )
}

function BarcodeIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <path d="M4 6v12M8 6v12M12 6v12M17 6v12M20 6v12" />
    </svg>
  )
}

function UsersIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 19c0-3.1 2.7-5.5 6-5.5s6 2.4 6 5.5" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16.5 14c2.5.3 4.5 2.1 4.5 5" />
    </svg>
  )
}

function CameraNavIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <path d="M4 7h4l2-3h4l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  )
}

function UserCircleIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      aria-hidden="true"
    >
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c1.5-3.2 4.1-4.8 7-4.8s5.5 1.6 7 4.8" />
    </svg>
  )
}

function AuthenticatedApp() {
  const profile = useProfile()
  const location = useLocation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const owner = profile.role === 'owner'
  const [shopName, setShopName] = useState('')
  const blocker = useBlocker(busy)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  useEffect(() => {
    let current = true
    async function loadName() {
      const { data } = await backend().from('shops').select('name').eq('id', profile.shop_id).maybeSingle()
      if (current) setShopName(data?.name ?? '')
    }
    void loadName().catch(() => {
      /* Navigation remains available offline. */
    })
    return () => {
      current = false
    }
  }, [profile.shop_id])

  useEffect(() => {
    if (blocker.state !== 'blocked') return
    // Never replay a rejected navigation after the camera or recovery finishes.
    const id = window.setTimeout(blocker.reset, busy ? 3200 : 0)
    return () => window.clearTimeout(id)
  }, [busy, blocker])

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

  return (
    <div className={busy ? 'app-frame focus-mode' : 'app-frame'}>
      {!busy && (
        <header className="app-header">
          <div className="app-header-inner">
            <div className="brand">
              <img src="/app-icon.svg" alt="" />
              PackGuard
            </div>
            <nav className="desktop-nav" aria-label="Điều hướng chính">
              {navItems.map((item) => (
                <NavLink key={item.to} to={item.to} className="nav-item">
                  {item.icon}
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <NavLink to="/account" className="user-badge" title="Xem tài khoản">
              <span>{owner ? shopName || 'Chủ shop' : profile.employee_code}</span>
            </NavLink>
          </div>
        </header>
      )}
      {busy && blocker.state === 'blocked' && (
        <p className="nav-warning" role="status">
          Hãy lưu video và dừng camera trước khi rời trang.
        </p>
      )}

      {error && (
        <div className="mx-auto w-full max-w-[1160px] px-4 pt-3 sm:px-6">
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800"
          >
            {error}
          </p>
        </div>
      )}

      {!owner && (
        <Suspense fallback={null}>
          <SyncPanel
            profile={profile}
            visible={location.pathname === '/videos'}
            compact={location.pathname === '/camera'}
          />
        </Suspense>
      )}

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
            element={!owner ? <EmployeePage onBusy={setBusy} /> : <Navigate to="/dashboard" replace />}
          />
          <Route path="/dashboard" element={owner ? <Dashboard /> : <Navigate to="/camera" replace />} />
          <Route path="/shipments" element={owner ? <ShopSettings /> : <EmployeeShipmentsPage />} />
          <Route
            path="/videos"
            element={!owner ? <EmployeeVideosPage /> : <Navigate to="/dashboard" replace />}
          />
          <Route path="/staff" element={owner ? <StaffAccounts /> : <Navigate to="/camera" replace />} />
          <Route path="/shop" element={<Navigate to={owner ? '/shipments' : '/camera'} replace />} />
          <Route path="/account" element={<AccountPage shopName={shopName} onLogout={logout} />} />
          <Route path="*" element={<Navigate to={owner ? '/dashboard' : '/camera'} replace />} />
        </Routes>
      </Suspense>

      {!busy && (
        <nav className="mobile-bottom-nav" aria-label="Điều hướng di động">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} className="mobile-nav-item">
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  )
}
