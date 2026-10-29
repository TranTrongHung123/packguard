import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { AuthGate } from './features/auth/auth-gate'
import { useProfile } from './features/auth/auth-context'
import { backend } from './lib/supabase'
import { SyncPanel } from './features/sync/sync-panel'
import { Button } from './components/ui/button'
import { PasswordForm } from './features/auth/password-form'
import './App.css'
import './application.css'
const EmployeePage = lazy(() => import('./features/employee-page').then((m) => ({ default: m.EmployeePage })))
const Dashboard = lazy(() => import('./features/dashboard/dashboard').then((m) => ({ default: m.Dashboard })))
const ShopSettings = lazy(() => import('./features/dashboard/shop-settings').then((m) => ({ default: m.ShopSettings })))

export default function Application() {
  return <BrowserRouter><AuthGate><AuthenticatedApp /></AuthGate></BrowserRouter>
}
function AuthenticatedApp() {
  const profile = useProfile()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const owner = profile.role === 'owner'
  async function logout() {
    const { error } = await backend().auth.signOut({ scope: 'local' })
    if (error) setError('Chưa đăng xuất được. Vui lòng thử lại.')
  }
  return <div key={profile.id}>
    <header className="app-nav"><div className="flex items-center gap-2 font-bold"><span className="brand-mark">P</span>PackGuard</div>
      <nav aria-label="Điều hướng chính">
        <NavLink to="/camera" onClick={(e) => { if (busy) e.preventDefault() }} aria-disabled={busy}>Đóng hàng</NavLink>
        {owner && <><NavLink to="/dashboard" onClick={(e) => { if (busy) e.preventDefault() }} aria-disabled={busy}>Video</NavLink><NavLink to="/shop" onClick={(e) => { if (busy) e.preventDefault() }} aria-disabled={busy}>Quản lý</NavLink></>}
        <NavLink to="/account" onClick={(e) => { if (busy) e.preventDefault() }} aria-disabled={busy}>Tài khoản</NavLink>
      </nav><span className="text-xs text-slate-600">{profile.employee_code}</span><Button variant="outline" disabled={busy} onClick={() => { void logout() }}>Đăng xuất</Button>
    </header>
    {busy && <p className="mx-auto max-w-6xl px-5 pt-3 text-xs text-slate-600">Dừng camera và lưu video khôi phục trước khi chuyển trang hoặc đăng xuất.</p>}
    {error && <p role="alert">{error}</p>}
    <SyncPanel profile={profile} />
    <Suspense fallback={<p className="workspace" role="status">Đang tải giao diện…</p>}><Routes>
      <Route path="/camera" element={<EmployeePage onBusy={setBusy} />} />
      <Route path="/dashboard" element={owner ? <Dashboard /> : <Navigate to="/camera" replace />} />
      <Route path="/shop" element={owner ? <ShopSettings /> : <Navigate to="/camera" replace />} />
      <Route path="/account" element={<main className="workspace"><PasswordForm /></main>} />
      <Route path="*" element={<Navigate to={owner ? '/dashboard' : '/camera'} replace />} />
    </Routes></Suspense>
  </div>
}
