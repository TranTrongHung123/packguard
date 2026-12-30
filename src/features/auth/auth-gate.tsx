import { useEffect, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { backend, supabase, type Profile } from '../../lib/supabase'
import { AuthContext } from './auth-context'
import { Button } from '../../components/ui/button'
import { Login } from './login'

export function AuthGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [state, setState] = useState<{ loading: boolean; profile: Profile | null; signedIn: boolean; error: string }>({ loading: true, profile: null, signedIn: false, error: '' })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!supabase) return
    let mounted = true
    let generation = 0
    let currentUser: string | null = null
    const load = async (id: string | null) => {
      const request = ++generation
      if (!id) { if (mounted) setState({ loading: false, profile: null, signedIn: false, error: '' }); return }
      const { data, error } = await backend().from('profiles').select('*').eq('id', id).maybeSingle()
      if (!mounted || request !== generation || id !== currentUser) return
      // A transient network failure must not unmount an active recorder.
      if (error) {
        setState((previous) => previous.profile?.id === id ? { ...previous, error: 'Chưa kiểm tra lại được quyền truy cập; kiểm tra kết nối mạng.' }
          : { loading: false, profile: null, signedIn: true, error: 'Không tải được quyền truy cập. Kiểm tra mạng rồi thử lại.' })
        return
      }
      setState({ loading: false, signedIn: true, profile: data?.active ? data : null,
        error: !data ? 'Phiên đăng nhập đã hết hạn hoặc tài khoản chưa được cấp quyền. Vui lòng đăng nhập lại.' : !data.active ? 'Tài khoản đang tạm khóa. Vui lòng liên hệ chủ shop.' : '' })
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // Do not await Supabase calls inside this callback (Auth holds a lock).
      const id = session?.user.id ?? null
      if (id !== currentUser) {
        currentUser = id; generation++
        setState({ loading: !!id, profile: null, signedIn: !!id, error: '' })
      }
      setTimeout(() => { if (mounted && currentUser === id) void load(id) }, 0)
    })
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return
      if (error) setState({ loading: false, profile: null, signedIn: false, error: 'Không đọc được phiên đăng nhập.' })
      else if (generation === 0) { currentUser = data.session?.user.id ?? null; void load(currentUser) }
    })
    const refresh = () => { if (!document.hidden && currentUser && navigator.onLine) void load(currentUser) }
    const timer = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    return () => { mounted = false; generation++; subscription.unsubscribe(); clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [revision])
  if (!supabase) return <main className="auth-card"><h1>Chưa thể kết nối</h1><p>Vui lòng liên hệ người quản trị để kiểm tra cấu hình ứng dụng.</p></main>
  if (state.loading) return <main className="auth-loading" role="status"><img width="44" height="44" src="/app-icon.svg?v=2" alt="PackGuard" /><p>Đang tải PackGuard…</p></main>
  if (state.profile) return <AuthContext.Provider value={state.profile}>{children}</AuthContext.Provider>
  if (state.signedIn) return <main className="auth-card"><p role="alert" className="text-sm text-danger">{state.error}</p><div className="flex gap-2"><Button className="flex-1" onClick={() => setRevision((n) => n + 1)}>Thử lại</Button><Button className="flex-1" variant="dangerOutline" onClick={() => { void backend().auth.signOut({ scope: 'local' }) }}>Đăng xuất</Button></div></main>
  // Clear the previous user's route before login. An active session keeps its current page.
  if (pathname !== '/') return <Navigate to="/" replace />
  return <Login initialError={state.error} />
}
