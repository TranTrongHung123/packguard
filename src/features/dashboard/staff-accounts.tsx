import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { backend, type Profile } from '../../lib/supabase'
import { useProfile } from '../auth/auth-context'
import { manageAccount } from '../auth/account-api'
import { PasswordField } from '../auth/password-field'
import { Button } from '../../components/ui/button'
import { RefreshButton, SearchField } from '../../components/list-tools'

type Notice = { text: string; error?: boolean; memberId?: string }

export function StaffAccounts() {
  const profile = useProfile()
  const [members, setMembers] = useState<Profile[]>([])
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [target, setTarget] = useState<Profile | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setLoadError(false)
      const rows: Profile[] = []
      for (let start = 0; ; start += 500) {
        const { data, error } = await backend()
          .from('profiles')
          .select('*')
          .eq('shop_id', profile.shop_id)
          .eq('role', 'employee')
          .order('employee_code')
          .range(start, start + 499)
        if (error) throw error
        rows.push(...data)
        if (data.length < 500) break
      }
      if (!cancelled) {
        setMembers(rows.filter((row) => row.role === 'employee'))
        setLoading(false)
      }
    }
    void load().catch(() => {
      if (!cancelled) {
        setLoadError(true)
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [profile.shop_id, revision])

  const [adding, setAdding] = useState(false)
  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return members
    return members.filter(
      (m) =>
        m.employee_code.toLowerCase().includes(q) || (m.username && m.username.toLowerCase().includes(q)),
    )
  }, [members, search])

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setNotice(null)
    const element = event.currentTarget
    const form = new FormData(element)
    try {
      const result = await manageAccount({
        action: 'create_employee',
        username: String(form.get('username')).trim().toLowerCase(),
        employeeCode: String(form.get('employeeCode')).trim(),
        password: String(form.get('password')),
      })
      element.reset()
      setAdding(false)
      setSearch('')
      setNotice({ text: `Đã tạo tài khoản ${result.username}.` })
    } catch (error) {
      setNotice({
        error: true,
        text:
          error instanceof Error ? error.message : 'Chưa rõ kết quả. Kiểm tra danh sách trước khi tạo lại.',
      })
    } finally {
      setBusy(false)
      setRevision((n) => n + 1)
    }
  }

  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!target) return
    setBusy(true)
    setNotice(null)
    const element = event.currentTarget
    const form = new FormData(element)
    try {
      await manageAccount({
        action: 'reset_employee',
        employeeId: target.id,
        password: String(form.get('password')),
        currentPassword: String(form.get('currentPassword')),
      })
      element.reset()
      setTarget(null)
      setNotice({ memberId: target.id, text: `Đã đặt lại mật khẩu cho ${target.employee_code}.` })
    } catch (error) {
      setNotice({
        memberId: target.id,
        error: true,
        text: error instanceof Error ? error.message : 'Chưa cập nhật được mật khẩu. Hãy thử lại.',
      })
    } finally {
      setBusy(false)
      setRevision((n) => n + 1)
    }
  }

  async function toggle(member: Profile) {
    if (
      member.active &&
      !window.confirm(`Khóa tài khoản ${member.employee_code}? Nhân viên sẽ mất quyền truy cập shop.`)
    )
      return
    setBusy(true)
    setNotice(null)
    try {
      const { error } = await backend().rpc('set_employee_active', {
        p_id: member.id,
        p_active: !member.active,
      })
      if (error) throw error
      setNotice({
        memberId: member.id,
        text: `Đã ${member.active ? 'khóa' : 'mở khóa'} tài khoản ${member.employee_code}.`,
      })
      setRevision((n) => n + 1)
    } catch {
      setNotice({
        memberId: member.id,
        error: true,
        text: 'Chưa cập nhật được quyền nhân viên. Hãy thử lại.',
      })
    } finally {
      setBusy(false)
    }
  }

  const feedback = notice && (
    <p role={notice.error ? 'alert' : 'status'} className={notice.error ? 'auth-alert' : 'success-note'}>
      {notice.text}
    </p>
  )
  return (
    <main className="workspace">
      <div className="page-title-bar">
        <h1>Nhân viên</h1>
        <Button
          size="sm"
          aria-expanded={adding}
          disabled={busy}
          onClick={() => {
            setAdding(!adding)
            setNotice(null)
            setTarget(null)
          }}
        >
          {adding ? 'Đóng' : '+ Thêm nhân viên'}
        </Button>
      </div>
      <div className="space-y-4">
        {!adding && !notice?.memberId && feedback}
        {adding && (
          <section className="panel space-y-4">
            <h2>Thêm nhân viên</h2>
            <form
              className="space-y-3.5"
              onSubmit={(e) => {
                void create(e)
              }}
            >
              <label className="field">
                <span>Mã nhân viên</span>
                <input
                  name="employeeCode"
                  maxLength={40}
                  pattern="[A-Za-z0-9_\-]+"
                  required
                  disabled={busy}
                  placeholder="Ví dụ NV01"
                />
              </label>
              <label className="field">
                <span className="flex items-center justify-between gap-2">
                  Tên đăng nhập <span className="hint">4–40 ký tự</span>
                </span>
                <input
                  name="username"
                  minLength={4}
                  maxLength={40}
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="off"
                  required
                  disabled={busy}
                  placeholder="Chọn tên đăng nhập"
                />
              </label>
              <PasswordField
                newPassword
                title="Mật khẩu đăng nhập"
                placeholder="Tạo mật khẩu"
                disabled={busy}
              />
              {!notice?.memberId && feedback}
              <Button className="w-full" disabled={busy}>
                {busy ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
              </Button>
            </form>
          </section>
        )}

        <section className="panel space-y-4">
          <div className="card-header-row">
            <h2>Danh sách{!loading && !loadError && ` (${filteredMembers.length})`}</h2>
            <RefreshButton
              disabled={busy || loading}
              reload={() => {
                setNotice(null)
                setRevision((n) => n + 1)
              }}
            />
          </div>
          <SearchField value={search} update={setSearch} label="Tìm mã hoặc tên đăng nhập" maxLength={60} />
          {loadError && (
            <p className="auth-alert" role="alert">
              Chưa tải được danh sách. Bấm Làm mới để thử lại.
            </p>
          )}
          {notice?.memberId && !filteredMembers.some((member) => member.id === notice.memberId) && feedback}
          {loading && !members.length ? (
            <p role="status" className="py-8 text-center text-sm text-muted">
              Đang tải danh sách nhân viên…
            </p>
          ) : filteredMembers.length === 0 ? (
            !loadError && (
              <p className="empty-state">
                {search.trim() ? 'Không tìm thấy nhân viên.' : 'Chưa có nhân viên.'}
              </p>
            )
          ) : (
            <ul className="divide-y divide-rule wrap-anywhere">
              {filteredMembers.map((member) => {
                const isResetting = target?.id === member.id
                return (
                  <li key={member.id} className="py-3.5">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">{member.employee_code}</span>
                          {member.username && (
                            <span className="rounded-md bg-raised px-2 py-0.5 font-mono text-xs text-muted">
                              @{member.username}
                            </span>
                          )}
                          {member.active ? (
                            <span className="status-pill badge-emerald">Hoạt động</span>
                          ) : (
                            <span className="status-pill badge-red">Đã khóa</span>
                          )}
                        </div>
                      </div>

                      {member.role === 'employee' && !isResetting && (
                        <div className="flex flex-wrap gap-2 sm:shrink-0">
                          <Button
                            disabled={busy}
                            variant={member.active ? 'dangerOutline' : 'secondary'}
                            size="sm"
                            className="flex-1 sm:flex-none"
                            onClick={() => {
                              void toggle(member)
                            }}
                          >
                            {member.active ? 'Khóa tài khoản' : 'Mở khóa'}
                          </Button>
                          <Button
                            disabled={busy}
                            variant="outline"
                            size="sm"
                            className="flex-1 sm:flex-none"
                            onClick={() => {
                              setAdding(false)
                              setTarget(member)
                              setNotice(null)
                            }}
                          >
                            Đặt lại mật khẩu
                          </Button>
                        </div>
                      )}
                    </div>

                    {!isResetting && notice?.memberId === member.id && <div className="mt-3">{feedback}</div>}
                    {isResetting && (
                      <form
                        className="mt-3 space-y-3 rounded-xl border border-warning/35 bg-warning-bg p-3.5"
                        onSubmit={(e) => {
                          void reset(e)
                        }}
                      >
                        <h3 className="text-sm font-semibold text-warning">
                          Đặt lại mật khẩu cho {member.employee_code}
                        </h3>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <PasswordField
                            current
                            title="Mật khẩu chủ shop"
                            placeholder="Nhập mật khẩu hiện tại"
                            disabled={busy}
                          />
                          <PasswordField
                            newPassword
                            title="Mật khẩu mới của nhân viên"
                            placeholder="Nhập mật khẩu mới"
                            disabled={busy}
                          />
                        </div>
                        {notice?.memberId === member.id && feedback}
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" className="flex-1 sm:flex-none" disabled={busy}>
                            Lưu mật khẩu mới
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => {
                              setTarget(null)
                              setNotice(null)
                            }}
                          >
                            Hủy
                          </Button>
                        </div>
                      </form>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}
