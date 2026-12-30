import { useMemo, useState, type FormEvent } from 'react'
import { Button } from '../../components/ui/button'
import { backend } from '../../lib/supabase'
import { useProfile } from '../auth/auth-context'
import { parseShipments } from '../employee/shipment-code'
import { ShipmentList } from '../employee/shipments-page'
import { useShipments } from '../employee/use-shipments'

export function ShopSettings() {
  const { shop_id } = useProfile()
  const shipments = useShipments(shop_id)
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const parsed = useMemo(() => parseShipments(input), [input])

  async function readFile(file: File) {
    setBusy(true)
    setError('')
    try {
      if (file.size > 1024 * 1024) throw new Error()
      setInput(await file.text())
    } catch {
      setInput('')
      setError('Không đọc được tệp. Hãy chọn tệp CSV hoặc TXT một cột, tối đa 1 MB.')
    } finally {
      setBusy(false)
    }
  }

  async function importCodes(event: FormEvent) {
    event.preventDefault()
    const { codes, repeated } = parsed
    if (busy || !codes.length || parsed.error) return
    setBusy(true)
    setError('')
    try {
      const { data, error } = await backend()
        .from('shipments')
        .upsert(
          codes.map((tracking_code) => ({ shop_id, tracking_code })),
          {
            onConflict: 'shop_id,tracking_code',
            ignoreDuplicates: true,
          },
        )
        .select('id')
      if (error) throw error
      setMessage(`Đã thêm ${data.length} mã mới. Bỏ qua ${codes.length + repeated - data.length} mã trùng.`)
      setInput('')
      setOpen(false)
      shipments.reload()
    } catch {
      setError('Chưa xác nhận được kết quả nhập. Kiểm tra mạng rồi thử lại. Mã đã có sẽ được giữ nguyên.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="workspace">
      <div className="page-title-bar">
        <h1>Mã vận đơn</h1>
        <Button
          size="sm"
          disabled={busy}
          aria-expanded={open}
          onClick={() => {
            setOpen(!open)
            setMessage('')
            setError('')
          }}
        >
          {open ? 'Đóng' : '+ Thêm mã'}
        </Button>
      </div>
      {open && (
        <form className="panel mb-4 space-y-3" onSubmit={importCodes}>
          <h2>Thêm mã trước ca đóng hàng</h2>
          <p className="subtitle">
            Mã có sẵn sẽ tự chuyển đơn khi quét. Nhân viên có thể xác nhận từng mã mới tại bàn khi có mạng.
          </p>
          <label className="field">
            Dán một cột hoặc nhập mỗi dòng một mã
            <textarea
              rows={5}
              autoCapitalize="none"
              autoCorrect="off"
              disabled={busy}
              value={input}
              maxLength={150000}
              onChange={(event) => {
                setInput(event.target.value)
                setError('')
              }}
            />
          </label>
          <label className="field">
            Hoặc chọn tệp CSV, TXT một cột
            <input
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void readFile(file)
              }}
            />
          </label>
          <p className="subtitle" role="status">
            {parsed.codes.length} / 1.000 mã · {parsed.repeated} dòng trùng
          </p>
          {(error || parsed.error) && (
            <p className="auth-alert" role="alert">
              {error || parsed.error}
            </p>
          )}
          <Button disabled={busy || !!parsed.error || !parsed.codes.length}>
            {busy ? 'Đang xử lý…' : 'Thêm vào danh sách'}
          </Button>
        </form>
      )}
      {message && (
        <p className="success-note" role="status">
          {message}
        </p>
      )}
      <ShipmentList {...shipments} />
    </main>
  )
}
