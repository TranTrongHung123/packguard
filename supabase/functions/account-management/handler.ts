import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../../src/lib/database.types.ts'
import { loginEmail, parseAccountAction } from '../_shared/account-input.ts'

type Client = SupabaseClient<Database>
type Dependencies = { admin: Client; userClient: (token: string) => Client; passwordClient: () => Client }
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store' }
class HttpError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
function sessionId(token: string) {
  // Called only after Auth.getUser has verified this exact JWT, or on a new Auth login.
  try {
    const claims = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (typeof claims.session_id === 'string') return claims.session_id as string
  } catch { /* Reject invalid claims. */ }
  throw new HttpError(401, 'Phiên đăng nhập không hợp lệ.')
}
export function accountHandler({ admin, userClient, passwordClient }: Dependencies) {
  const respond = (status: number, body: object) => Response.json(body, { status, headers: cors })
  async function limit(key: string, max: number, seconds: number) {
    const { data, error } = await admin.rpc('account_rate_limit', { p_key: key, p_limit: max, p_window_seconds: seconds })
    if (error) throw new HttpError(503, 'Dịch vụ tài khoản tạm thời chưa sẵn sàng.')
    if (!data) throw new HttpError(429, 'Đã thực hiện quá nhiều yêu cầu. Vui lòng thử lại sau.')
  }
  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (request.method !== 'POST') return respond(405, { error: 'Chỉ hỗ trợ POST.' })
    let proofToken: string | undefined
    try {
      // Bound input even when Content-Length is absent; never log request bodies or tokens.
      if (Number(request.headers.get('content-length') ?? 0) > 4096) throw new HttpError(413, 'Yêu cầu quá lớn.')
      const reader = request.body?.getReader()
      if (!reader) throw new HttpError(400, 'Thiếu dữ liệu.')
      let size = 0, text = ''
      const decoder = new TextDecoder()
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > 4096) { await reader.cancel(); throw new HttpError(413, 'Yêu cầu quá lớn.') }
        text += decoder.decode(value, { stream: true })
      }
      text += decoder.decode()
      let input
      try { input = parseAccountAction(JSON.parse(text)) } catch (error) { throw new HttpError(400, error instanceof SyntaxError ? 'Dữ liệu JSON không hợp lệ.' : (error as Error).message) }
      if (input.action === 'register') {
        await limit('register-global', 60, 3600)
        await limit(`register:${input.username}`, 5, 3600)
        const { data, error } = await admin.auth.admin.createUser({
          email: loginEmail(input.username), password: input.password, email_confirm: true,
          app_metadata: { packguard_provision: { kind: 'owner', username: input.username, shop_name: input.shopName, employee_code: input.employeeCode } },
        })
        if (error || !data.user) throw new HttpError(409, 'Không tạo được tài khoản. Tên đăng nhập có thể đã được dùng; hãy thử đăng nhập hoặc chọn tên khác.')
        return respond(201, { ok: true, username: input.username })
      }
      const authorization = request.headers.get('authorization') ?? ''
      if (!authorization.startsWith('Bearer ')) throw new HttpError(401, 'Vui lòng đăng nhập lại.')
      const token = authorization.slice(7)
      const { data: { user }, error: authError } = await admin.auth.getUser(token)
      if (authError || !user) throw new HttpError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')
      const caller = userClient(token)
      // RLS requires an extant Auth session, including for read of one's own profile.
      const { data: profile, error: profileError } = await caller.from('profiles').select('*').eq('id', user.id).maybeSingle()
      if (profileError || !profile?.active) throw new HttpError(403, 'Tài khoản không có quyền thực hiện thao tác này.')
      await limit(`account:${user.id}`, 20, 60)
      if (input.action !== 'change_password' && (profile.role !== 'owner' || profile.must_change_password)) throw new HttpError(403, 'Chỉ chủ shop được quản lý tài khoản nhân viên.')
      const actorSession = sessionId(token)
      if (input.action === 'create_employee') {
        const { data, error } = await admin.auth.admin.createUser({
          email: loginEmail(input.username), password: input.password, email_confirm: true,
          app_metadata: { packguard_provision: { kind: 'employee', username: input.username, employee_code: input.employeeCode, actor_id: user.id, actor_session_id: actorSession } },
        })
        if (error || !data.user) throw new HttpError(409, 'Không tạo được nhân viên. Kiểm tra tên đăng nhập, mã nhân viên đã tồn tại hoặc tải lại quyền truy cập.')
        return respond(201, { ok: true, username: input.username, employeeId: data.user.id })
      }
      const targetId = input.action === 'reset_employee' ? input.employeeId : user.id
      if (input.action === 'reset_employee') {
        const { data: target } = await caller.from('profiles').select('id, role, shop_id').eq('id', targetId).maybeSingle()
        if (!target || target.role !== 'employee' || target.shop_id !== profile.shop_id) throw new HttpError(403, 'Nhân viên không thuộc quyền quản lý của shop.')
      }
      // Capture the version BEFORE reauthentication; a concurrent reset invalidates the operation.
      const { data: targetData, error: targetError } = await admin.auth.admin.getUserById(targetId)
      if (targetError || !targetData.user) throw new HttpError(403, 'Tài khoản không khả dụng.')
      const proof = passwordClient()
      const { data: verified, error: passwordError } = await proof.auth.signInWithPassword({ email: user.email!, password: input.currentPassword })
      if (passwordError || verified.user?.id !== user.id || !verified.session) throw new HttpError(403, 'Mật khẩu hiện tại không đúng hoặc tài khoản không khả dụng.')
      proofToken = verified.session.access_token
      const { error } = await admin.auth.admin.updateUserById(targetId, {
        password: input.password,
        app_metadata: { packguard_password: {
          kind: input.action === 'reset_employee' ? 'reset' : 'change', nonce: crypto.randomUUID(),
          expected_nonce: targetData.user.app_metadata.packguard_password?.nonce ?? '',
          actor_id: user.id, actor_session_id: actorSession, proof_session_id: sessionId(proofToken),
        } },
      })
      if (error) throw new HttpError(409, 'Chưa đổi được mật khẩu. Có thể quyền hoặc mật khẩu vừa thay đổi; đăng nhập lại và thử bằng mật khẩu mới khác.')
      return respond(200, { ok: true })
    } catch (error) {
      return respond(error instanceof HttpError ? error.status : 500, { error: error instanceof HttpError ? error.message : 'Không xử lý được tài khoản. Vui lòng thử lại.' })
    } finally {
      if (proofToken) await admin.auth.admin.signOut(proofToken, 'local').catch(() => {})
    }
  }
}
