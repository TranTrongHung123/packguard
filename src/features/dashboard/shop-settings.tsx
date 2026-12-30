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
      const text = await file.text()
      setInput(text)
      if (!text.trim()) setError('Tệp không có mã vận đơn.')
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
      const skipped = codes.length + repeated - data.length
      setMessage(
        data.length
          ? `Đã thêm ${data.length} mã.${skipped ? ` Bỏ qua ${skipped} mã trùng.` : ''}`
          : 'Tất cả mã đã có trong danh sách.',
      )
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
          <h2>Thêm mã vận đơn</h2>
          <label className="field">
            <span className="flex flex-wrap items-center justify-between gap-x-2">
              Nhập hoặc dán mã
              <span className="hint">Tối đa 1.000 mã</span>
            </span>
            <textarea
              placeholder="Mỗi dòng một mã"
              rows={4}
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
          <label className="file-picker">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 15V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" />
            </svg>
            <span>Chọn tệp CSV hoặc TXT</span>
            <span className="hint">1 cột, tối đa 1 MB</span>
            <input
              type="file"
              className="sr-only"
              accept=".csv,.txt,text/csv,text/plain"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void readFile(file)
              }}
            />
          </label>
          {parsed.repeated > 0 && !parsed.error && (
            <p className="hint" role="status">
              Sẽ bỏ qua {parsed.repeated} dòng trùng.
            </p>
          )}
          {(error || parsed.error) && (
            <p className="auth-alert" role="alert">
              {error || parsed.error}
            </p>
          )}
          <Button className="w-full sm:w-auto" disabled={busy || !!parsed.error || !parsed.codes.length}>
            {busy
              ? 'Đang xử lý…'
              : parsed.codes.length && !parsed.error
                ? `Thêm ${parsed.codes.length} mã`
                : 'Thêm mã'}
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
