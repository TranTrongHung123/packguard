import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import type { RecordingState, SavedVideo } from '../src/features/recording/types.ts'

// Render the real TSX modules without a browser, camera, auth or network requests.
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' })
after(() => server.close())
const { RecordingPanel } = await server.ssrLoadModule('/src/features/recording/recording-panel.tsx') as typeof import('../src/features/recording/recording-panel.tsx')
const { RecoveryVideos } = await server.ssrLoadModule('/src/features/recording/video-list.tsx') as typeof import('../src/features/recording/video-list.tsx')
const { default: CameraPage } = await server.ssrLoadModule('/src/App.tsx') as typeof import('../src/App.tsx')

const video: SavedVideo = { id: 'test-recovery', code: 'TEST-RECOVERY', employeeCode: 'TEST-NV', startedAt: 1000, durationMs: 2000, mimeType: 'video/mp4', blob: new Blob(['test-only']), outcome: 'incomplete' }
const state: RecordingState = { status: 'error', code: null, startedAt: null, message: 'Không lưu được video cục bộ.', videos: [], recovery: [video], gaps: [] }

test('splitting the camera UI keeps unsaved recovery data and actions visible outside disclosures', () => {
  const panel = renderToStaticMarkup(createElement(RecordingPanel, {
    state, employeeCode: 'TEST-NV', finish: async () => {}, retrySave: () => {}, acknowledgeError: () => {}, interrupt: () => {},
  }))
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
  const markup = renderToStaticMarkup(createElement(CameraPage, {
    allowed: ['TEST-A'], completed: [], identity: { shopId: 'test-shop', userId: 'test-user', employeeCode: 'TEST-NV' }, onBusy: () => {},
  }))
  assert.match(markup, /Hình ảnh trực tiếp từ camera sau/)
  assert.match(markup, /BẮT ĐẦU CAMERA/)
  assert.match(markup, /KẾT THÚC &amp; LƯU/)
  assert.match(markup, /<summary>Nhập mã \/ Quay lại<\/summary>/)
  assert.doesNotMatch(markup, /aria-label="Video đã quay"|<textarea|Video trên thiết bị này/)
  assert.equal(renderToStaticMarkup(createElement(RecoveryVideos, { videos: [] })), '')
})
