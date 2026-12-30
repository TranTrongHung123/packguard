import { DialogClose } from '../../components/dialog-close'
import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../../components/ui/button'
import type { useRecording } from '../recording/use-recording'
import { isShipmentCode } from '../employee/shipment-code'

export type CameraTool = 'manual' | 'settings' | 'incident' | 'help'
export type CodeRefresh = { reload: () => void; loading: boolean; error: string }

function CameraHelp({ refresh, expanded = false }: { refresh?: CodeRefresh; expanded?: boolean }) {
  const steps = (
    <ol className="list-decimal space-y-2 pl-5 text-sm leading-6">
      <li>Đặt máy để thấy trọn bàn đóng hàng.</li>
      <li>Quét mã vận đơn. Với mã mới, đối chiếu nhãn rồi xác nhận.</li>
      <li>
        Khi thấy <strong>REC</strong> và đúng mã đơn, bắt đầu đóng hàng.
      </li>
      <li>Quét mã tiếp theo để lưu video và chuyển đơn.</li>
      <li>
        Sau đơn cuối, bấm <strong>Kết thúc &amp; lưu</strong>.
      </li>
    </ol>
  )
  return (
    <div className="camera-help">
      {expanded ? (
        steps
      ) : (
        <details
          className="packing-guide"
          onToggle={({ currentTarget }) => {
            if (currentTarget.open) currentTarget.scrollIntoView({ block: 'nearest' })
          }}
        >
          <summary>Hướng dẫn đóng hàng</summary>
          {steps}
        </details>
      )}
      {refresh && (
        <div className="refresh-codes">
          <Button variant="ghost" disabled={refresh.loading} onClick={refresh.reload}>
            {refresh.loading ? 'Đang tải…' : 'Tải lại danh sách mã'}
          </Button>
          {refresh.error && <p role="alert">{refresh.error}</p>}
        </div>
      )}
    </div>
  )
}

type Props = {
  tool: CameraTool
  close: () => void
  submitCode: (code: string) => void
  refresh?: CodeRefresh
  allowed: string[]
  resetRegion: () => void
  recording: Pick<
    ReturnType<typeof useRecording>,
    'state' | 'sound' | 'soundEnabled' | 'allowRetake' | 'unlockAudio'
  >
  interrupt: () => void
}

const titles = {
  help: 'Hướng dẫn đóng hàng',
  manual: 'Nhập mã vận đơn',
  settings: 'Tùy chọn camera',
  incident: 'Dừng do sự cố',
}

export function CameraTools({
  tool,
  close,
  allowed,
  resetRegion,
  recording,
  submitCode,
  refresh,
  interrupt,
}: Props) {
  const [code, setCode] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const capturing = recording.state.status === 'recording'
  const valid = isShipmentCode(code) && recording.state.code !== code

  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    // The keyboard can cover the bottom of a fixed dialog without resizing the camera.
    const viewport = tool === 'manual' ? window.visualViewport : null
    const fit = () => {
      if (!viewport) return
      const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      element.style.top = viewport.offsetTop + 'px'
      element.style.bottom = bottom + 'px'
      element.style.setProperty('--visible-height', viewport.height + 'px')
    }
    viewport?.addEventListener('resize', fit)
    viewport?.addEventListener('scroll', fit)
    fit()
    element.querySelector('input')?.focus({ preventScroll: true })
    return () => {
      viewport?.removeEventListener('resize', fit)
      viewport?.removeEventListener('scroll', fit)
      element.close()
    }
  }, [tool])

  return (
    <dialog
      ref={dialog}
      className="camera-sheet"
      aria-labelledby="tool-title"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="sheet-body">
        <div className="card-header-row">
          <h2 id="tool-title">{titles[tool]}</h2>
          <DialogClose close={close} />
        </div>
        {tool === 'help' ? (
          <CameraHelp expanded refresh={refresh} />
        ) : tool === 'incident' ? (
          <>
            <p className="subtitle">
              Dừng quay đơn <strong>{recording.state.code}</strong> và lưu phần video đã quay?
            </p>
            <Button variant="danger" onClick={interrupt}>
              Dừng do sự cố
            </Button>
            <Button variant="outline" onClick={close}>
              Tiếp tục quay
            </Button>
          </>
        ) : (
          <>
            <p className={capturing ? 'sheet-status capturing' : 'sheet-status'} role="status">
              {capturing && (
                <>
                  Đang quay <strong>{recording.state.code}</strong> ·{' '}
                </>
              )}
              Tạm dừng quét tự động
            </p>
            {tool === 'manual' ? (
              <form
                className="grid gap-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (!valid) return
                  close()
                  submitCode(code)
                }}
              >
                <label className="field">
                  <span className="sr-only">Mã vận đơn</span>
                  <input
                    value={code}
                    onChange={(event) => setCode(event.target.value.trim())}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="off"
                    maxLength={80}
                    placeholder="Nhập mã trên nhãn"
                    enterKeyHint="done"
                  />
                </label>
                {code && !isShipmentCode(code) && (
                  <p role="alert" className="auth-alert">
                    Chỉ nhập chữ không dấu, số, dấu - hoặc _.
                  </p>
                )}
                {code === recording.state.code && (
                  <p role="status" className="subtitle">
                    Đang quay đơn này.
                  </p>
                )}
                <Button disabled={!valid}>{allowed.includes(code) ? 'Xác nhận mã' : 'Kiểm tra mã'}</Button>
                {!capturing && allowed.includes(code) && (
                  <>
                    <Button
                      variant="outline"
                      type="button"
                      onClick={() => {
                        recording.allowRetake(code)
                        close()
                      }}
                    >
                      Cho phép quay lại
                    </Button>
                    <p className="subtitle">Video mới sẽ được lưu riêng.</p>
                  </>
                )}
              </form>
            ) : (
              <>
                <div className="sheet-option">
                  <h3>Vùng quét</h3>
                  <p className="subtitle">Kéo khung để di chuyển, kéo góc để đổi kích thước.</p>
                  <Button
                    variant="outline"
                    onClick={() => {
                      resetRegion()
                      close()
                    }}
                  >
                    Đặt lại vùng quét
                  </Button>
                </div>
                <div className="sheet-option">
                  <h3>Âm thanh</h3>
                  <p className="subtitle" role="status">
                    {recording.sound}
                  </p>
                  {!recording.soundEnabled && (
                    <Button variant="outline" onClick={recording.unlockAudio}>
                      Bật âm thanh
                    </Button>
                  )}
                </div>
                <CameraHelp refresh={!capturing ? refresh : undefined} />
              </>
            )}
          </>
        )}
      </div>
    </dialog>
  )
}
