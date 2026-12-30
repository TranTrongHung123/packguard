import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { transformRegion, type RegionAction, type ScanRegion } from './scan-region'

type Props = {
  region: ScanRegion
  onChange: (region: ScanRegion) => void
}
type Gesture = {
  id: number
  x: number
  y: number
  width: number
  height: number
  region: ScanRegion
  action: RegionAction
}
const corners = [
  ['nw', 'trên trái'],
  ['ne', 'trên phải'],
  ['sw', 'dưới trái'],
  ['se', 'dưới phải'],
] as const

export function ScanOverlay({ region, onChange }: Props) {
  const overlayRef = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  function begin(event: PointerEvent<HTMLButtonElement>, action: RegionAction) {
    const rect = overlayRef.current?.getBoundingClientRect()
    if (!rect || !event.isPrimary || event.button !== 0 || gesture.current || !rect.width || !rect.height)
      return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      width: rect.width,
      height: rect.height,
      region,
      action,
    }
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = gesture.current
    if (!current || current.id !== event.pointerId) return
    onChange(
      transformRegion(
        current.region,
        current.action,
        (event.clientX - current.x) / current.width,
        (event.clientY - current.y) / current.height,
      ),
    )
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    if (gesture.current?.id !== event.pointerId) return
    gesture.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
  }

  function keyboard(event: KeyboardEvent<HTMLButtonElement>, action: RegionAction) {
    const step = event.shiftKey ? 0.05 : 0.01
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    if (!delta[event.key]) return
    event.preventDefault()
    onChange(transformRegion(region, action, ...delta[event.key]))
  }

  return (
    <div ref={overlayRef} className="scan-overlay">
      <div
        className="scan-region"
        style={{
          left: `${region.x * 100}%`,
          top: `${region.y * 100}%`,
          width: `${region.width * 100}%`,
          height: `${region.height * 100}%`,
        }}
      >
        <button
          type="button"
          className="scan-move"
          aria-label="Di chuyển vùng quét"
          aria-describedby="region-help"
          onPointerDown={(event) => begin(event, 'move')}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
          onKeyDown={(event) => keyboard(event, 'move')}
        />
        {corners.map(([corner, label]) => (
          <button
            key={corner}
            type="button"
            className={`scan-handle ${corner}`}
            aria-label={`Đổi kích thước góc ${label}`}
            aria-describedby="region-help"
            onPointerDown={(event) => begin(event, corner)}
            onPointerMove={move}
            onPointerUp={finish}
            onPointerCancel={finish}
            onLostPointerCapture={finish}
            onKeyDown={(event) => keyboard(event, corner)}
          />
        ))}
      </div>
    </div>
  )
}
