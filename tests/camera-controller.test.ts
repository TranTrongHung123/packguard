import test from 'node:test'
import assert from 'node:assert/strict'
import { CameraController, type CameraState, type CameraEnvironment } from '../src/features/camera/camera-controller.ts'

// API-only test doubles. They never generate images or replace the app camera.
class TestTrack extends EventTarget {
  readyState = 'live'
  muted = false
  stops = 0
  facingMode = 'environment'
  stop() { this.stops++; this.readyState = 'ended' }
  getSettings() { return { facingMode: this.facingMode } }
}
class TestVideo extends EventTarget {
  srcObject: MediaStream | null = null
  muted = false
  playsInline = false
  paused = true
  readyState = 2
  videoWidth = 1920
  videoHeight = 1080
  async play() { this.paused = false }
  pause() { this.paused = true; this.dispatchEvent(new Event('pause')) }
}
function streamWith(track = new TestTrack()) {
  return { track, stream: { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream }
}
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
function setup(getUserMedia: (constraints?: MediaStreamConstraints) => Promise<MediaStream>, options: Partial<CameraEnvironment> = {}, timeout = 15000) {
  const states: CameraState[] = []
  const video = new TestVideo()
  const controller = new CameraController(video as unknown as HTMLVideoElement, {
    isSecureContext: true, mediaDevices: { getUserMedia, getSupportedConstraints: () => ({ facingMode: true }) }, ...options,
  }, (state) => states.push(state), timeout)
  return { controller, video, states, latest: () => states.at(-1)! }
}

test('open, stop, reopen requests rear camera without microphone and releases each stream', async () => {
  const streams = [streamWith(), streamWith()]
  let calls = 0
  const context = setup(async (constraints) => {
    assert.equal(constraints?.audio, false)
    assert.deepEqual((constraints?.video as MediaTrackConstraints).facingMode, { exact: 'environment' })
    return streams[calls++].stream
  })
  for (const item of streams) {
    await context.controller.start()
    assert.equal(context.latest().status, 'ready')
    assert.equal(context.video.srcObject, item.stream)
    assert.equal(context.video.muted, true)
    assert.equal(context.video.playsInline, true)
    context.controller.stop()
    assert.equal(context.latest().status, 'idle')
    assert.equal(context.video.srcObject, null)
    assert.equal(item.track.stops, 1)
  }
  context.controller.dispose()
})

test('double start and restart while a cancelled permission request is pending are blocked', async () => {
  const request = deferred<MediaStream>()
  const item = streamWith()
  let calls = 0
  const context = setup(() => { calls++; return request.promise })
  const opening = context.controller.start()
  await context.controller.start()
  context.controller.stop()
  await context.controller.start()
  assert.equal(calls, 1)
  assert.equal(context.latest().status, 'idle')
  assert.equal(context.latest().requestPending, true)
  request.resolve(item.stream)
  await opening
  assert.equal(item.track.stops, 1)
  assert.equal(context.video.srcObject, null)
  assert.equal(context.latest().requestPending, false)
  assert.equal(context.latest().status, 'idle')
  context.controller.dispose()
})

test('unmount while permission is pending releases late stream without state updates', async () => {
  const request = deferred<MediaStream>()
  const item = streamWith()
  const context = setup(() => request.promise)
  const opening = context.controller.start()
  context.controller.dispose()
  const count = context.states.length
  request.resolve(item.stream)
  await opening
  assert.equal(context.states.length, count)
  assert.equal(item.track.stops, 1)
})

for (const [name, message] of [
  ['NotAllowedError', 'Quyền camera'], ['NotFoundError', 'Không tìm thấy camera.'],
  ['OverconstrainedError', 'Không tìm thấy camera sau'], ['NotReadableError', 'Không thể truy cập camera'],
  ['AbortError', 'Không thể truy cập camera'], ['SecurityError', 'Quyền camera'],
]) {
  test(`reports ${name} and permits retry`, async () => {
    const item = streamWith()
    let calls = 0
    const context = setup(async () => {
      if (calls++ === 0) throw new DOMException('test error', name)
      return item.stream
    })
    await context.controller.start()
    assert.equal(context.latest().status, 'error')
    assert.ok(context.latest().message.startsWith(message))
    assert.doesNotMatch(context.latest().message, /Safari|iPhone|MediaRecorder/)
    assert.equal(context.latest().requestPending, false)
    await context.controller.start()
    assert.equal(context.latest().status, 'ready')
    context.controller.dispose()
  })
}

test('insecure origin and unsupported API fail before requesting access', async () => {
  for (const environment of [{ isSecureContext: false }, { mediaDevices: undefined }]) {
    let calls = 0
    const context = setup(async () => { calls++; return streamWith().stream }, environment)
    await context.controller.start()
    assert.equal(calls, 0)
    assert.equal(context.latest().status, 'error')
    context.controller.dispose()
  }
})

test('ready waits for playback and image dimensions', async () => {
  const item = streamWith()
  const context = setup(async () => item.stream)
  context.video.videoWidth = 0
  context.video.readyState = 0
  await context.controller.start()
  assert.equal(context.latest().status, 'starting')
  context.video.videoWidth = 1920
  context.video.readyState = 2
  context.video.dispatchEvent(new Event('loadeddata'))
  assert.equal(context.latest().status, 'ready')
  context.controller.dispose()
})

test('playback rejection releases tracks and allows reopening', async () => {
  const items = [streamWith(), streamWith()]
  let calls = 0
  const context = setup(async () => items[calls++].stream)
  context.video.play = async () => { throw new Error('play failed') }
  await context.controller.start()
  assert.equal(context.latest().status, 'error')
  assert.equal(items[0].track.stops, 1)
  assert.equal(context.video.srcObject, null)
  context.video.play = async () => { context.video.paused = false }
  await context.controller.start()
  assert.equal(context.latest().status, 'ready')
  context.controller.dispose()
})

test('playback completion from a stopped session cannot overwrite a new session', async () => {
  const playback = deferred<void>()
  const items = [streamWith(), streamWith()]
  let calls = 0
  const context = setup(async () => items[calls++].stream)
  context.video.play = () => playback.promise
  const first = context.controller.start()
  await Promise.resolve()
  context.controller.stop()
  context.video.play = async () => { context.video.paused = false }
  await context.controller.start()
  playback.reject(new Error('stale playback'))
  await first
  assert.equal(context.latest().status, 'ready')
  assert.equal(context.video.srcObject, items[1].stream)
  assert.equal(items[0].track.stops, 1)
  context.controller.dispose()
})

for (const event of ['ended', 'mute', 'pause', 'error', 'background']) {
  test(`${event} interruption releases camera and can restart`, async () => {
    const items = [streamWith(), streamWith()]
    let calls = 0
    const context = setup(async () => items[calls++].stream)
    await context.controller.start()
    if (event === 'background') context.controller.interrupt()
    else (event === 'ended' || event === 'mute' ? items[0].track : context.video).dispatchEvent(new Event(event))
    assert.equal(context.latest().status, 'error')
    assert.equal(items[0].track.stops, 1)
    assert.equal(context.video.srcObject, null)
    await context.controller.start()
    assert.equal(context.latest().status, 'ready')
    // Events from old tracks cannot affect the reopened camera.
    items[0].track.dispatchEvent(new Event('ended'))
    assert.equal(context.latest().status, 'ready')
    context.controller.dispose()
  })
}

test('startup timeout releases a camera that never produces an image', async () => {
  const item = streamWith()
  const context = setup(async () => item.stream, {}, 5)
  context.video.readyState = 0
  await context.controller.start()
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(context.latest().status, 'error')
  assert.equal(item.track.stops, 1)
  context.controller.dispose()
})

test('wrong-facing and ended tracks never become ready', async () => {
  for (const condition of ['front', 'ended']) {
    const item = streamWith()
    if (condition === 'front') item.track.facingMode = 'user'
    else item.track.readyState = 'ended'
    const context = setup(async () => item.stream)
    await context.controller.start()
    assert.equal(context.latest().status, 'error')
    assert.equal(item.track.stops, 1)
    context.controller.dispose()
  }
})

test('recording interruption callback runs before camera tracks are released', async () => {
  const item = streamWith()
  const video = new TestVideo()
  let called = false
  const controller = new CameraController(video as unknown as HTMLVideoElement, {
    isSecureContext: true,
    mediaDevices: { getUserMedia: async () => item.stream, getSupportedConstraints: () => ({ facingMode: true }) },
  }, () => {}, undefined, () => {
    called = true
    assert.equal(item.track.stops, 0)
    assert.equal(video.srcObject, item.stream)
  })
  await controller.start()
  controller.interrupt()
  assert.equal(called, true)
  assert.equal(item.track.stops, 1)
})
