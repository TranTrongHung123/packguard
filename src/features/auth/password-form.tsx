import { useState, type FormEvent } from 'react'
import { backend } from '../../lib/supabase'
import { manageAccount, validPassword } from './account-api'
import { PasswordField } from './password-field'
import { Button } from '../../components/ui/button'

export function PasswordForm({ required = false, onDone }: { required?: boolean; onDone?: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const element = event.currentTarget,
      form = new FormData(element)
    const password = String(form.get('password')),
      currentPassword = String(form.get('currentPassword'))
    if (!validPassword(password) || password !== form.get('confirm') || password === currentPassword) {
      setIsError(true)
      setMessage('Mật khẩu mới phải khác mật khẩu hiện tại và hai lần nhập phải trùng khớp nhau.')
      return
    }
    setBusy(true)
    setMessage('')
    setIsError(false)
    try {
      const {
        data: { session },
      } = await backend().auth.getSession()
      if (!session?.user.email) throw new Error('Đăng nhập lại trước khi đổi mật khẩu.')
      await manageAccount({ action: 'change_password', password, currentPassword })
      element.reset()
      const { error } = await backend().auth.signInWithPassword({ email: session.user.email, password })
      if (error) throw new Error('Đã đổi mật khẩu. Vui lòng đăng nhập lại bằng mật khẩu mới.')
      setIsError(false)
      setMessage('Đã cập nhật mật khẩu mới thành công.')
      onDone?.()
    } catch (error) {
      setIsError(true)
      setMessage(error instanceof Error ? error.message : 'Không cập nhật được mật khẩu. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }
  const Heading = required ? 'h1' : 'h2'
  return (
    <section className={required ? 'auth-card' : 'panel space-y-4'}>
      <div>
        <Heading className={required ? 'text-xl font-semibold' : ''}>Đổi mật khẩu</Heading>
      </div>
      <form
        className="space-y-3.5"
        onSubmit={(e) => {
          void submit(e)
        }}
      >
        <PasswordField
          current
          title="Mật khẩu hiện tại"
          placeholder="Nhập mật khẩu đang dùng"
          disabled={busy}
        />
        <PasswordField newPassword title="Mật khẩu mới" placeholder="Nhập mật khẩu mới" disabled={busy} />
        <PasswordField
          newPassword
          confirm
          title="Xác nhận mật khẩu mới"
          placeholder="Nhập lại mật khẩu mới"
          disabled={busy}
        />
        {message && (
          <p
            role={isError ? 'alert' : 'status'}
            className={`rounded-xl border p-3 text-sm ${
              isError
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            {message}
          </p>
        )}
        <Button className="w-full sm:w-auto" disabled={busy}>
          {busy ? 'Đang cập nhật…' : 'Lưu mật khẩu mới'}
        </Button>
      </form>
      {required && (
        <Button
          className="mt-4 w-full"
          variant="dangerOutline"
          disabled={busy}
          onClick={() => {
            void backend().auth.signOut({ scope: 'local' })
          }}
        >
          Đăng xuất
        </Button>
      )}
    </section>
  )
}
