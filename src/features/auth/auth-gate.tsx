import { useEffect, useState, type ReactNode } from 'react'
import { backend, supabase, type Profile } from '../../lib/supabase'
import { AuthContext } from './auth-context'
import { Button } from '../../components/ui/button'
import { Login } from './login'
import { PasswordForm } from './password-form'

export function AuthGate({ children }: { children: ReactNode }) {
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
        error: !data ? 'Phiên đăng nhập có thể đã bị thu hồi hoặc tài khoản chưa được cấp shop. Đăng xuất và đăng nhập lại; liên hệ chủ shop nếu vẫn gặp lỗi.' : !data.active ? 'Tài khoản đã bị khóa. Liên hệ chủ shop.' : '' })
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
  if (!supabase) return <main className="auth-card"><h1>Cần cấu hình Supabase</h1><p>Kiểm tra VITE_SUPABASE_URL và VITE_SUPABASE_PUBLISHABLE_KEY trong môi trường chạy ứng dụng.</p></main>
  if (state.loading) return <main className="auth-card" role="status">Đang kiểm tra đăng nhập…</main>
  if (state.profile?.must_change_password) return <PasswordForm required />
  if (state.profile) return <AuthContext.Provider value={state.profile}>{children}</AuthContext.Provider>
  if (state.signedIn) return <main className="auth-card"><p role="alert">{state.error}</p><Button onClick={() => setRevision((n) => n + 1)}>Thử lại</Button><Button variant="outline" onClick={() => { void backend().auth.signOut({ scope: 'local' }) }}>Đăng xuất</Button></main>
  return <Login initialError={state.error} />
}
