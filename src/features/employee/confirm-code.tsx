import { useState, useRef, useEffect } from 'react'
import { Button } from '../../components/ui/button'
import type { useRecording } from '../recording/use-recording'
import { backend } from '../../lib/supabase'
import type { ShipmentCheck } from './shipment-code'

const check: ShipmentCheck = async (code) => {
  const { data, error } = await backend()
    .rpc('confirm_shipment', { p_code: code })
    .abortSignal(AbortSignal.timeout(12000))
  if (error || (data !== 'pending' && data !== 'completed' && data !== 'interrupted')) throw new Error()
  return data
}

export function ConfirmCode({
  code,
  firstSeenAt,
  recording,
  dismiss,
  onConfirmed,
  busy,
  setBusy,
}: {
  busy: boolean
  setBusy: (busy: boolean) => void
  code: string
  firstSeenAt?: number
  recording: ReturnType<typeof useRecording>
  dismiss: () => void
  onConfirmed: (code: string) => void
}) {
  const mounted = useRef(true)
  const [failure, setFailure] = useState('')
  const [processed, setProcessed] = useState(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function confirm() {
    if (busy) return
    if (!navigator.onLine) {
      setFailure('Mất mạng. Dùng mã đã tải về hoặc thử lại khi có mạng.')
      return
    }
    setBusy(true)
    setFailure('')
    const result = await recording.confirmNew(code, check, firstSeenAt)
    if (!mounted.current) return
    setBusy(false)
    if (result === 'processed') {
      setProcessed(true)
      setFailure('Mã đã xử lý. Tải lại danh sách trước khi yêu cầu quay lại.')
    } else if (result === 'failed') {
      setFailure('Chưa xác nhận được mã. Kiểm tra mạng rồi thử lại.')
    } else if (result === 'confirmed') {
      onConfirmed(code)
    } else dismiss()
  }

  return (
    <section className="new-shipment" aria-label="Xác nhận vận đơn">
      <p>Mã mới · Đối chiếu với nhãn vận đơn</p>
      <strong>{code}</strong>
      {failure && <p role="alert">{failure}</p>}
      <div className="flex flex-wrap gap-2">
        {!processed && (
          <Button disabled={busy} onClick={() => void confirm()}>
            {busy ? 'Đang xác nhận…' : recording.state.code ? 'Thêm và chuyển đơn' : 'Thêm và quay'}
          </Button>
        )}
        <Button disabled={busy} variant="outline" onClick={dismiss}>
          {processed ? 'Đóng' : 'Bỏ qua'}
        </Button>
      </div>
    </section>
  )
}
