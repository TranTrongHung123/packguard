import { useEffect, useState } from 'react'
import type { ScanResult } from './scan-policy'
import { isShipmentCode } from '../employee/shipment-code'

export function ScannerStatus({
  result,
  error,
  recording,
  notice,
}: {
  result: ScanResult
  error: string
  recording: boolean
  notice?: string
}) {
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setExpired(true), 4500)
    return () => clearTimeout(timer)
  }, [notice])
  if (error)
    return (
      <p role="alert" className="auth-alert">
        {error}
      </p>
    )
  if (notice && !expired) return <p role="status">{notice}</p>
  if (result.status === 'invalid' && result.count === 2 && result.code && !isShipmentCode(result.code))
    return (
      <p role="status" className="recording-notice">
        Không nhận diện được mã vận đơn.{recording && ' Vẫn đang quay đơn hiện tại.'}
      </p>
    )
  return (
    <p className="scan-guide" role="status">
      {recording ? 'Quét mã tiếp theo để chuyển đơn' : 'Đưa mã vận đơn vào khung'}
    </p>
  )
}
