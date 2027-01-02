import test from 'node:test'
import assert from 'node:assert/strict'
import { CameraController, type CameraState, type CameraEnvironment } from '../src/features/camera/camera-controller.ts'
import { localEndpoint, readerEndpoint, type CameraSource } from '../src/features/camera/network-camera.ts'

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

test('reopening prefers the last working rear lens without overriding a selected webcam', async () => {
  const requests: MediaTrackConstraints[] = []
  const devices = ['rear-a', 'usb', 'rear-b', 'rear-b']
  const context = setup(async (constraints) => {
    const deviceId = devices[requests.length]
    const { track, stream } = streamWith()
    track.getSettings = () => ({ facingMode: 'environment', deviceId })
    requests.push(constraints?.video as MediaTrackConstraints)
    return stream
  })
  const sources: CameraSource[] = [{ type: 'rear' }, { type: 'device', deviceId: 'usb' }, { type: 'rear' }, { type: 'rear' }]
  for (const source of sources) {
    await context.controller.start(source)
    assert.equal(context.latest().status, 'ready')
    context.controller.stop()
  }
  assert.deepEqual(requests.map((r) => r.deviceId), [undefined, { exact: 'usb' }, { ideal: 'rear-a' }, { ideal: 'rear-b' }])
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

test('playback can become ready when dimensions arrive without a video event', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const context = setup(async () => streamWith().stream)
  context.video.videoWidth = 0
  await context.controller.start()
  assert.equal(context.latest().status, 'starting')
  context.video.videoWidth = 1920
  t.mock.timers.tick(1000)
  assert.equal(context.latest().status, 'ready')
  context.controller.stop()
  t.mock.timers.tick(1000)
  assert.equal(context.latest().status, 'idle')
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

const network: CameraSource = { type: 'network', endpoint: localEndpoint, key: 'sample' }

test('a USB capture device is requested by exact id without a rear-camera constraint or audio', async () => {
  const item = streamWith()
  item.track.facingMode = 'user'
  let requested: MediaStreamConstraints | undefined
  const ctx = setup(async (constraints) => { requested = constraints; return item.stream })
  await ctx.controller.start({ type: 'device', deviceId: 'usb-camera' })
  assert.equal(ctx.latest().status, 'ready')
  assert.equal(requested?.audio, false)
  const video = requested?.video as MediaTrackConstraints
  assert.deepEqual(video.deviceId, { exact: 'usb-camera' })
  assert.equal(video.facingMode, undefined)
  ctx.controller.dispose()
  assert.equal(item.track.stops, 1)
})

test('WHEP allows loopback and HTTPS but never RTSP logins, query tokens or HTTP across the LAN', () => {
  assert.equal(readerEndpoint(localEndpoint).href, localEndpoint)
  assert.equal(readerEndpoint('https://shop.test:8889/channel/1/whep').pathname, '/channel/1/whep')
  for (const url of [
    'http://192.168.1.3/cam/whep', 'http://localhost.example/cam/whep',
    'rtsp://user:secret@camera.test:554/session', 'https://user:secret@shop.test/cam/whep',
    'https://shop.test/stream/whep?token=secret', 'https://shop.test/cam/whep#secret',
    'file:///cam/whep', 'https://example.org/other', 'bad address',
  ]) assert.throws(() => readerEndpoint(url), (e: Error) => !e.message.includes('secret'))
})

test('network preview and recorder use the same remote stream without requesting a local camera', async () => {
  const remote = streamWith()
  let signal!: AbortSignal
  let lost!: () => void
  const context = setup(async () => assert.fail(), {
    mediaDevices: undefined,
    openNetwork: async (source, cancel, onLost) => {
      assert.equal(source.endpoint, network.endpoint)
      signal = cancel
      lost = onLost
      return remote.stream
    },
  })
  await context.controller.start(network)
  assert.equal(context.latest().status, 'ready')
  assert.equal(context.video.srcObject, remote.stream)
  assert.equal(signal.aborted, false)
  lost()
  assert.equal(context.latest().status, 'error')
  assert.equal(remote.track.stops, 1)
  assert.equal(signal.aborted, true)
  assert.equal(context.video.srcObject, null)
  context.controller.dispose()
})

test('cancelling a pending remote session cannot close or replace a newly opened camera', async () => {
  const remote = streamWith()
  const rear = streamWith()
  const pending = deferred<MediaStream>()
  let lost!: () => void
  let signal!: AbortSignal
  const ctx = setup(async () => rear.stream, {
    openNetwork: (_source, cancel, onLost) => {
      lost = onLost
      signal = cancel
      return pending.promise
    },
  })
  const opening = ctx.controller.start(network)
  assert.equal(ctx.latest().requestPending, false)
  ctx.controller.stop()
  assert.equal(signal.aborted, true)
  await ctx.controller.start()
  lost()
  pending.resolve(remote.stream)
  await opening
  assert.equal(ctx.latest().status, 'ready')
  assert.equal(ctx.video.srcObject, rear.stream)
  assert.equal(remote.track.stops, 1)
  ctx.controller.dispose()
})

test('a stalled network handshake is aborted and an error never exposes credentials', async () => {
  const ctx = setup(async () => assert.fail(), {
    openNetwork: (_source, signal) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('secret')))
    }),
  }, 10)
  await ctx.controller.start(network)
  assert.equal(ctx.latest().status, 'error')
  assert.match(ctx.latest().message, /Hết thời gian/)
  assert.doesNotMatch(ctx.latest().message, /secret/)
  ctx.controller.dispose()
})
