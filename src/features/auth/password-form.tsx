import { useState, type FormEvent } from 'react'
import { backend } from '../../lib/supabase'
import { manageAccount, validPassword } from './account-api'
import { Button } from '../../components/ui/button'

export function PasswordForm({ required = false, onDone }: { required?: boolean; onDone?: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const element = event.currentTarget, form = new FormData(element)
    const password = String(form.get('password')), currentPassword = String(form.get('currentPassword'))
    if (!validPassword(password) || password !== form.get('confirm') || password === currentPassword) {
      setMessage('Nhập mật khẩu mới khác mật khẩu hiện tại, ít nhất 12 ký tự, tối đa 72 byte; hai lần nhập phải giống nhau.'); return
    }
    setBusy(true); setMessage('')
    try {
      const { data: { session } } = await backend().auth.getSession()
      if (!session?.user.email) throw new Error('Đăng nhập lại trước khi đổi mật khẩu.')
      await manageAccount({ action: 'change_password', password, currentPassword })
      element.reset()
      const { error } = await backend().auth.signInWithPassword({ email: session.user.email, password })
      if (error) throw new Error('Đã đổi mật khẩu và thu hồi phiên cũ. Hãy đăng xuất rồi đăng nhập bằng mật khẩu mới.')
      setMessage('Đã đổi mật khẩu. Các phiên cũ đã được đăng xuất.'); onDone?.()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Chưa xác nhận được kết quả. Nếu mất mạng sau khi gửi, hãy thử đăng nhập bằng mật khẩu mới.') }
    finally { setBusy(false) }
  }
  return <section className={required ? 'auth-card' : 'panel max-w-xl'}>
    <h1 className="text-xl font-semibold">{required ? 'Đổi mật khẩu tạm' : 'Đổi mật khẩu'}</h1>
    <p className="my-3 text-sm text-slate-600">{required ? 'Bạn cần đặt mật khẩu riêng trước khi xem dữ liệu hoặc bắt đầu đóng hàng.' : 'Dùng mật khẩu hiện tại để xác nhận. Đổi thành công sẽ thu hồi các phiên đăng nhập cũ.'}</p>
    <form className="space-y-4" onSubmit={(e) => { void submit(e) }}>
      <label className="field">{required ? 'Mật khẩu tạm được cấp' : 'Mật khẩu hiện tại'}<input name="currentPassword" type="password" autoComplete="current-password" required disabled={busy} /></label>
      <label className="field">Mật khẩu mới<input name="password" type="password" minLength={12} maxLength={72} autoComplete="new-password" required disabled={busy} /></label>
      <label className="field">Nhập lại mật khẩu mới<input name="confirm" type="password" minLength={12} maxLength={72} autoComplete="new-password" required disabled={busy} /></label>
      {message && <p role="status" className="text-sm">{message}</p>}
      <Button disabled={busy}>{busy ? 'Đang đổi mật khẩu…' : 'Lưu mật khẩu mới'}</Button>
    </form>
    {required && <Button className="mt-4" variant="outline" disabled={busy} onClick={() => { void backend().auth.signOut({ scope: 'local' }) }}>Đăng xuất</Button>}
  </section>
}
