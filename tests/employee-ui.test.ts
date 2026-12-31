import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import type { RecordingState, SavedVideo } from '../src/features/recording/types.ts'

// Render the real TSX modules without a browser, camera, auth or network requests.
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
})
after(() => server.close())
const { RecordingPanel, RecordingError } = (await server.ssrLoadModule(
  '/src/features/recording/recording-panel.tsx',
)) as typeof import('../src/features/recording/recording-panel.tsx')
const { CameraTools } = (await server.ssrLoadModule(
  '/src/features/camera/camera-tools.tsx',
)) as typeof import('../src/features/camera/camera-tools.tsx')
const { CameraDock } = (await server.ssrLoadModule(
  '/src/features/camera/camera-dock.tsx',
)) as typeof import('../src/features/camera/camera-dock.tsx')
const { RecoveryVideos } = (await server.ssrLoadModule(
  '/src/features/recording/video-list.tsx',
)) as typeof import('../src/features/recording/video-list.tsx')
const { default: CameraPage } = (await server.ssrLoadModule(
  '/src/App.tsx',
)) as typeof import('../src/App.tsx')

const video: SavedVideo = {
  id: 'test-recovery',
  code: 'TEST-RECOVERY',
  employeeCode: 'TEST-NV',
  startedAt: 1000,
  durationMs: 2000,
  mimeType: 'video/mp4',
  blob: new Blob(['test-only']),
  outcome: 'incomplete',
}
const state: RecordingState = {
  status: 'error',
  code: null,
  startedAt: null,
  message: 'Không lưu được video cục bộ.',
  videos: [],
  recovery: [video],
  gaps: [],
}

test('splitting the camera UI keeps unsaved recovery data and actions visible outside disclosures', () => {
  const panel = renderToStaticMarkup(
    createElement(RecordingError, {
      state,
      retrySave: () => {},
      acknowledgeError: () => {},
    }),
  )
  assert.match(panel, /role="alert"/)
  assert.match(panel, /Không lưu được video cục bộ/)
  assert.match(panel, /Thử lưu lại video khôi phục/)
  assert.doesNotMatch(panel, /<details|Đã kiểm tra lỗi/)
  const recovery = renderToStaticMarkup(createElement(RecoveryVideos, { videos: [video] }))
  assert.match(recovery, /CHƯA LƯU/)
  assert.match(recovery, /TEST-RECOVERY/)
  assert.match(recovery, /download="TEST-RECOVERY-test-recovery.mp4"/)
  assert.doesNotMatch(recovery, /<details|Đã lưu cục bộ/)
})

test('camera contains its live preview and primary controls, while saved videos and shipment lists are separate', () => {
  const markup = renderToStaticMarkup(
    createElement(CameraPage, {
      allowed: ['TEST-A'],
      completed: [],
      identity: { shopId: 'test-shop', userId: 'test-user', employeeCode: 'TEST-NV' },
      onBusy: () => {},
    }),
  )
  assert.match(markup, /Hình ảnh trực tiếp từ camera sau/)
  assert.match(markup, /Bắt đầu camera/)
  assert.match(markup, /Nguồn hình/)
  assert.match(markup, /Webcam \/ USB/)
  assert.match(markup, /Camera IP \/ đầu ghi/)
  assert.doesNotMatch(markup, /name="readerKey"/)
  assert.match(markup, /class="camera-stage"/)
  assert.match(markup, /class="employee-header"/)
  assert.match(markup, /Hướng dẫn đóng hàng/)
  assert.doesNotMatch(markup, /class="camera-dock"/)
  assert.doesNotMatch(markup, /Safari|iPhone|MediaRecorder|dữ liệu demo|phía trước/)
  assert.doesNotMatch(markup, /KẾT THÚC &amp; LƯU<\/button>|DỪNG CAMERA<\/button>|Nhập mã hoặc quay lại/)
  const active = renderToStaticMarkup(
    createElement(RecordingPanel, {
      state: { ...state, recovery: [], status: 'recording', code: video.code, startedAt: Date.now() },
      employeeCode: 'TEST-NV',
    }),
  )
  assert.match(active, /Thời lượng/)
  assert.match(active, /REC/)
  assert.match(active, /TEST-RECOVERY/)
  assert.match(active, /TEST-NV/)
  assert.doesNotMatch(active, /DỪNG CAMERA|Sẵn sàng quét/)
  assert.doesNotMatch(markup, /aria-label="Video đã quay"|<textarea|Video trên thiết bị này/)
  assert.equal(renderToStaticMarkup(createElement(RecoveryVideos, { videos: [] })), '')
})

test('registration asks only for shop, login and two passwords', async () => {
  const { RegistrationForm } = await server.ssrLoadModule('/src/features/auth/registration-form.tsx')
  const markup = renderToStaticMarkup(createElement(RegistrationForm, { onBack() {} }))
  assert.deepEqual(
    [...markup.matchAll(/<input[^>]+name="([^"]+)"/g)].map((match) => match[1]),
    ['shopName', 'username', 'password', 'confirm'],
  )
  assert.deepEqual(
    [...markup.matchAll(/placeholder="([^"]+)"/g)].map((match) => match[1]),
    ['Nhập tên cửa hàng của bạn', 'Chọn tên đăng nhập', 'Tạo mật khẩu', 'Nhập lại mật khẩu'],
  )
  assert.match(markup, /id="username-hint"[^>]*>4–40 ký tự<\/span>/)
  assert.match(markup, /aria-describedby="username-hint"/)
  assert.doesNotMatch(markup, /OWNER|Mã chủ shop|employeeCode/)
})

test('the center button saves while recording and closes the camera only when idle', () => {
  function controls(status: RecordingState['status'], ready = true) {
    return renderToStaticMarkup(
      createElement(CameraDock, {
        ready,
        status,
        confirming: false,
        finish() {},
        stop() {},
        openTool() {},
      }),
    )
  }
  const opening = controls('idle', false)
  assert.match(opening, /HỦY MỞ CAMERA/)
  assert.doesNotMatch(opening, /is-idle|is-recording|stop-mark/)
  const idle = controls('idle')
  assert.match(idle, /shutter is-idle/)
  assert.match(idle, /DỪNG CAMERA/)
  assert.doesNotMatch(idle, /KẾT THÚC/)
  const recording = controls('recording')
  assert.match(recording, /KẾT THÚC &amp; LƯU/)
  assert.match(recording, /is-recording/)
  assert.doesNotMatch(idle, /stop-mark|is-recording/)
  assert.match(recording, /stop-mark/)
  assert.doesNotMatch(recording, /DỪNG CAMERA|is-idle/)
  assert.match(recording, /Nhập mã/)
  assert.match(recording, /Tùy chọn/)
  for (const status of ['saving', 'switching', 'starting'] as const) {
    const pending = controls(status)
    assert.equal(pending.match(/disabled=""/g)?.length, 3)
    assert.match(pending, /shutter-busy/)
    assert.doesNotMatch(pending, /DỪNG CAMERA|KẾT THÚC|is-idle|is-recording|stop-mark/)
  }
})

test('camera tools keep help, manual input and incident actions separate', () => {
  function sheet(tool: 'manual' | 'settings' | 'incident' | 'help') {
    return renderToStaticMarkup(
      createElement(CameraTools, {
        tool,
        close() {},
        submitCode() {},
        resetRegion() {},
        interrupt() {},
        allowed: [],
        recording: {
          state: { ...state, status: 'recording', recovery: [], code: 'TEST-01' },
          sound: 'Âm thanh đã bật.',
          soundEnabled: true,
          unlockAudio() {},
          allowRetake() {},
        },
      }),
    )
  }
  for (const tool of ['manual', 'settings'] as const) {
    const html = sheet(tool)
    assert.match(html, /<dialog[^>]+class="camera-sheet"/)
    assert.match(html, /Đang quay <strong>TEST-01/)
    assert.match(html, /Tạm dừng quét tự động/)
    assert.doesNotMatch(html, /Dừng do sự cố/)
  }
  assert.match(sheet('manual'), /enterKeyHint="done"/i)
  assert.match(sheet('settings'), /Đặt lại vùng quét/)
  assert.match(sheet('incident'), /Tiếp tục quay/)
  assert.match(sheet('help'), /Quét mã tiếp theo để lưu video và chuyển đơn/)
  assert.doesNotMatch(sheet('help'), /Tạm dừng quét tự động|<input/)
})

test('the shared account theme selector has three labelled choices and reports storage failures', async () => {
  const { ThemePicker } = (await server.ssrLoadModule(
    '/src/features/theme/theme-picker.tsx',
  )) as typeof import('../src/features/theme/theme-picker.tsx')
  const { ThemeContext } = (await server.ssrLoadModule(
    '/src/features/theme/theme.ts',
  )) as typeof import('../src/features/theme/theme.ts')

  for (const preference of ['light', 'dark', 'system'] as const) {
    const saved = preference !== 'dark'
    const html = renderToStaticMarkup(
      createElement(
        ThemeContext.Provider,
        { value: { preference, saved, choose() {} } },
        createElement(ThemePicker),
      ),
    )
    assert.match(html, /<legend>Giao diện<\/legend>/)
    assert.deepEqual(
      [...html.matchAll(/<\/svg>([^<]+)<\/span>/g)].map((match) => match[1]),
      ['Sáng', 'Tối', 'Hệ thống'],
    )
    assert.equal(html.match(/type="radio"/g)?.length, 3)
    const selected = html.match(/<input[^>]+checked=""[^>]*>/g)
    assert.equal(selected?.length, 1)
    assert.ok(selected?.[0].includes(`value="${preference}"`))
    assert.equal(html.includes('role="status"'), !saved)
  }
})

test('shipment lists show shipment status in the row and avoid extra sync notes or empty filters', async () => {
  const { ShipmentList } = (await server.ssrLoadModule(
    '/src/features/employee/shipments-page.tsx',
  )) as typeof import('../src/features/employee/shipments-page.tsx')
  const props = { error: '', loading: false, reload() {} }
  const row = {
    id: 'test',
    tracking_code: 'TEST-08',
    status: 'completed',
    shop_id: 'test-shop',
    created_at: '2026-01-01',
  }
  for (const recordings of [undefined, new Map()]) {
    const full = renderToStaticMarkup(createElement(ShipmentList, { ...props, recordings, rows: [row] }))
    assert.match(full, /TEST-08/)
    assert.match(full, /status-pill completed">Đã đóng/)
    assert.doesNotMatch(full, /footnote|Trạng thái đơn được cập nhật/)
    const empty = renderToStaticMarkup(createElement(ShipmentList, { ...props, recordings, rows: [] }))
    assert.match(empty, /Chưa có mã vận đơn/)
    assert.doesNotMatch(empty, /filter-pills|footnote|<ul/)
    const offline = renderToStaticMarkup(
      createElement(ShipmentList, { ...props, recordings, rows: null, error: 'Mất kết nối' }),
    )
    assert.match(offline, /role="alert">Mất kết nối/)
    assert.doesNotMatch(offline, /Chưa có mã vận đơn/)
  }
})

test('list search exposes a labelled clear action only when there is a query', async () => {
  const { SearchField } = (await server.ssrLoadModule(
    '/src/components/list-tools.tsx',
  )) as typeof import('../src/components/list-tools.tsx')
  function render(value: string) {
    return renderToStaticMarkup(createElement(SearchField, { value, update() {} }))
  }
  assert.doesNotMatch(render(''), /clear-search/)
  assert.match(render('TEST-01'), /type="button"[^>]+aria-label="Xóa tìm kiếm"/)
  assert.match(render('TEST-01'), /aria-label="Tìm mã vận đơn"/)
})
