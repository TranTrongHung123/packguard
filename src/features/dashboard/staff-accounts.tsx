import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { backend, type Profile } from '../../lib/supabase'
import { useProfile } from '../auth/auth-context'
import { manageAccount } from '../auth/account-api'
import { Button } from '../../components/ui/button'

function RefreshIcon({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      className={spinning ? 'animate-spin' : ''}
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <polyline points="21 3 21 9 15 9" />
    </svg>
  )
}

export function StaffAccounts() {
  const profile = useProfile()
  const [members, setMembers] = useState<Profile[]>([])
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [isError, setIsError] = useState(false)
  const [target, setTarget] = useState<Profile | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      const rows: Profile[] = []
      for (let start = 0; ; start += 500) {
        const { data, error } = await backend()
          .from('profiles')
          .select('*')
          .eq('shop_id', profile.shop_id)
          .order('employee_code')
          .range(start, start + 499)
        if (error) throw error
        rows.push(...data)
        if (data.length < 500) break
      }
      if (!cancelled) {
        setMembers(rows)
        setLoading(false)
      }
    }
    void load().catch(() => {
      if (!cancelled) {
        setIsError(true)
        setMessage('Không tải được danh sách nhân viên. Bấm Làm mới để thử lại.')
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [profile.shop_id, revision])

  const staffOnly = useMemo(() => members.filter((m) => m.role === 'employee'), [members])
  const stats = useMemo(() => {
    return {
      totalMembers: members.length,
      totalStaff: staffOnly.length,
      activeStaff: staffOnly.filter((m) => m.active).length,
      lockedStaff: staffOnly.filter((m) => !m.active).length,
    }
  }, [members, staffOnly])

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return members
    return members.filter(
      (m) =>
        m.employee_code.toLowerCase().includes(q) ||
        (m.username && m.username.toLowerCase().includes(q)),
    )
  }, [members, search])

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setIsError(false)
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
      setIsError(false)
      setMessage(`Đã tạo tài khoản ${result.username} thành công. Nhân viên có thể đăng nhập ngay.`)
    } catch (error) {
      setIsError(true)
      setMessage(
        error instanceof Error
          ? error.message
          : 'Chưa xác nhận được kết quả. Kiểm tra danh sách trước khi tạo lại.',
      )
    } finally {
      setBusy(false)
      setRevision((n) => n + 1)
    }
  }

  async function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!target) return
    setBusy(true)
    setMessage('')
    setIsError(false)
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
      setIsError(false)
      setMessage(`Đã đặt lại mật khẩu mới cho nhân viên ${target.employee_code}.`)
    } catch (error) {
      setIsError(true)
      setMessage(
        error instanceof Error
          ? error.message
          : 'Chưa cập nhật được mật khẩu. Vui lòng kiểm tra kết nối và thử lại.',
      )
    } finally {
      setBusy(false)
      setRevision((n) => n + 1)
    }
  }

  async function toggle(member: Profile) {
    setBusy(true)
    setMessage('')
    setIsError(false)
    try {
      const { error } = await backend().rpc('set_employee_active', {
        p_id: member.id,
        p_active: !member.active,
      })
      if (error) throw error
      setIsError(false)
      setMessage(
        `Đã ${!member.active ? 'mở lại quyền hoạt động' : 'khóa tài khoản'} của nhân viên ${member.employee_code}.`,
      )
      setRevision((n) => n + 1)
    } catch {
      setIsError(true)
      setMessage('Không cập nhật được quyền nhân viên. Vui lòng thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="workspace">
      <div className="page-title-bar">
        <div>
          <h1>Quản lý nhân viên</h1>
          <p className="subtitle">
            Cấp tài khoản đóng hàng, phân quyền hoạt động và đặt lại mật khẩu cho nhân viên.
          </p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Tổng nhân viên</span>
          <strong className="stat-value">{stats.totalStaff}</strong>
        </div>
        <div className="stat-card stat-card-emerald">
          <span className="stat-label">Đang hoạt động</span>
          <strong className="stat-value text-emerald-800">{stats.activeStaff}</strong>
        </div>
        <div className="stat-card stat-card-red">
          <span className="stat-label">Đang khóa</span>
          <strong className="stat-value text-red-700">{stats.lockedStaff}</strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">Tổng tài khoản shop</span>
          <strong className="stat-value">{stats.totalMembers}</strong>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className={`mt-4 rounded-xl border p-3.5 text-sm ${
            isError ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {message}
        </div>
      )}

      <div className="owner-split-layout mt-5">
        <section className="panel space-y-4">
          <div>
            <h2>Thêm nhân viên mới</h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-600">
              Tạo tài khoản để nhân viên đăng nhập và quét mã đóng hàng trên điện thoại.
            </p>
          </div>
          <form className="space-y-3.5" onSubmit={(e) => { void create(e) }}>
            <label className="field">
              <span>Mã nhân viên</span>
              <input
                name="employeeCode"
                maxLength={40}
                pattern="[A-Za-z0-9_\-]+"
                required
                disabled={busy}
                placeholder="Ví dụ: NV01"
              />
            </label>
            <label className="field">
              <span>Tên đăng nhập</span>
              <input
                name="username"
                minLength={4}
                maxLength={40}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                required
                disabled={busy}
                placeholder="Ví dụ: shop.nv01"
              />
            </label>
            <label className="field">
              <span>Mật khẩu đăng nhập</span>
              <input
                name="password"
                type="password"
                maxLength={72}
                autoComplete="new-password"
                required
                disabled={busy}
                placeholder="Nhập mật khẩu cho nhân viên"
              />
            </label>
            <Button className="w-full" disabled={busy}>
              {busy ? 'Đang tạo tài khoản…' : 'Cấp tài khoản nhân viên'}
            </Button>
          </form>
        </section>

        <section className="panel space-y-4">
          <div className="card-header-row">
            <div>
              <h2>Danh sách tài khoản ({filteredMembers.length})</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Quản lý trạng thái hoạt động và mật khẩu của thành viên.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy || loading}
              onClick={() => setRevision((n) => n + 1)}
            >
              <RefreshIcon spinning={loading} />
              <span>Làm mới</span>
            </Button>
          </div>

          <label className="field">
            <span className="sr-only">Tìm nhân viên</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã nhân viên hoặc tên đăng nhập…"
              maxLength={60}
            />
          </label>

          {loading ? (
            <p role="status" className="py-8 text-center text-sm text-slate-500">
              Đang tải danh sách nhân viên…
            </p>
          ) : filteredMembers.length === 0 ? (
            <div className="empty-state">
              <p className="font-medium text-slate-700">Không tìm thấy tài khoản phù hợp.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filteredMembers.map((member) => {
                const isResetting = target?.id === member.id
                return (
                  <li key={member.id} className="py-3.5">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{member.employee_code}</span>
                          {member.username && (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                              @{member.username}
                            </span>
                          )}
                          {member.role === 'owner' ? (
                            <span className="status-pill badge-emerald">Chủ shop</span>
                          ) : member.active ? (
                            <span className="status-pill badge-emerald">Hoạt động</span>
                          ) : (
                            <span className="status-pill badge-red">Đã khóa</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          Tham gia: {new Date(member.created_at).toLocaleDateString('vi-VN')}
                        </p>
                      </div>

                      {member.role === 'employee' && (
                        <div className="flex flex-wrap gap-2 sm:shrink-0">
                          <Button
                            disabled={busy}
                            variant={member.active ? 'dangerOutline' : 'secondary'}
                            size="sm"
                            className="flex-1 sm:flex-none"
                            onClick={() => { void toggle(member) }}
                          >
                            {member.active ? 'Khóa tài khoản' : 'Mở quyền'}
                          </Button>
                          <Button
                            disabled={busy}
                            variant={isResetting ? 'outline' : 'warning'}
                            size="sm"
                            className="flex-1 sm:flex-none"
                            onClick={() => {
                              setTarget(isResetting ? null : member)
                              setMessage('')
                            }}
                          >
                            {isResetting ? 'Đóng' : 'Đặt lại mật khẩu'}
                          </Button>
                        </div>
                      )}
                    </div>

                    {isResetting && (
                      <form
                        className="mt-3 space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5"
                        onSubmit={(e) => { void reset(e) }}
                      >
                        <div>
                          <h3 className="text-sm font-semibold text-amber-950">
                            Đặt mật khẩu mới cho {member.employee_code}
                          </h3>
                          <p className="mt-0.5 text-xs text-amber-900/80">
                            Nhập mật khẩu chủ shop để xác nhận đặt lại mật khẩu cho nhân viên.
                          </p>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="field">
                            <span>Mật khẩu Chủ shop hiện tại</span>
                            <input
                              name="currentPassword"
                              type="password"
                              autoComplete="current-password"
                              required
                              disabled={busy}
                              placeholder="Xác nhận mật khẩu của bạn"
                            />
                          </label>
                          <label className="field">
                            <span>Mật khẩu mới cho {member.employee_code}</span>
                            <input
                              name="password"
                              type="password"
                              maxLength={72}
                              autoComplete="new-password"
                              required
                              disabled={busy}
                              placeholder="Nhập mật khẩu mới"
                            />
                          </label>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" disabled={busy}>
                            Lưu mật khẩu mới
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => setTarget(null)}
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
