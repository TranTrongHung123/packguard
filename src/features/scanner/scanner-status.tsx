import type { ScanResult } from './scan-policy'
import { isShipmentCode } from '../employee/shipment-code'

export function ScannerStatus({
  result,
  error,
  recording,
}: {
  result: ScanResult
  error: string
  recording: boolean
}) {
  if (error)
    return (
      <p role="alert" className="auth-alert">
        {error}
      </p>
    )
  if (result.status === 'invalid' && result.count === 2 && result.code && !isShipmentCode(result.code))
    return (
      <p role="status" className="recording-notice">
        Không nhận diện được mã vận đơn.{recording && ' Vẫn đang quay đơn hiện tại.'}
      </p>
    )
  return (
    <p className="scan-guide" role="status">
      {recording ? 'Quét mã tiếp theo để chuyển đơn' : 'Đưa mã vận đơn vào khung xanh'}
    </p>
  )
}
