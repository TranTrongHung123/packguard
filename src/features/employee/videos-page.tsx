import { useLocation } from 'react-router-dom'
import { VideoList } from '../recording/video-list'
import { isShipmentCode } from './shipment-code'

export function EmployeeVideosPage() {
  const { state } = useLocation()
  const code = state?.shipmentCode
  const linkedCode = typeof code === 'string' && isShipmentCode(code) ? code : undefined
  return <VideoList key={linkedCode ?? ''} linkedCode={linkedCode} />
}
