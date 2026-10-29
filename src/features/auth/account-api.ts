import { backend, supabaseUrl } from '../../lib/supabase'
import type { AccountAction } from '../../../supabase/functions/_shared/account-input'
export { loginEmail, validPassword } from '../../../supabase/functions/_shared/account-input'

export async function manageAccount(input: AccountAction) {
  const { data: { session }, error } = await backend().auth.getSession()
  if (input.action !== 'register' && (error || !session)) throw new Error('Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.')
  let response: Response
  try {
    response = await fetch(`${supabaseUrl}/functions/v1/account-management`, {
      method: 'POST', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        ...(input.action !== 'register' && session ? { Authorization: `Bearer ${session.access_token}` } : {}) },
      body: JSON.stringify(input),
    })
  } catch {
    throw new Error('Mất kết nối, chưa xác nhận được kết quả. Kiểm tra danh sách tài khoản hoặc thử đăng nhập bằng mật khẩu mới trước khi gửi lại.')
  }
  const data = await response.json().catch(() => null) as { ok?: boolean; error?: string; username?: string } | null
  if (!response.ok || !data?.ok) throw new Error(data?.error || 'Chưa nhận được xác nhận từ máy chủ. Kiểm tra kết nối và thử lại.')
  return data
}
