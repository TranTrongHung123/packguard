import {
  BlobSource, EncodedPacketSink, EncodedVideoPacketSource, Input, MP4, Mp4OutputFormat,
  Output, StreamTarget, WEBM, WebMOutputFormat,
} from 'mediabunny'
import type { SavedVideo } from './types.ts'

// The recorder has one video track and no microphone. Copy encoded packets
// in decode order, so an excluded frame can't be recovered by seeking or
// downloading, and the retained frames are never re-encoded.
export async function extractOrder(video: SavedVideo, excludeTailMs: number, signal?: AbortSignal) {
  const input = new Input({ source: new BlobSource(video.blob), formats: [MP4, WEBM] })
  try {
    const track = await input.getPrimaryVideoTrack()
    const codec = await track?.getCodec()
    const decoderConfig = await track?.getDecoderConfig()
    if (!track || !codec || !decoderConfig) throw new Error('Missing video track')
    const start = await track.getFirstTimestamp()
    // Camera timestamps and performance.now() can have different origins.
    // Bound the cut from both ends (including any wait for confirmation).
    const end = Math.min(start + video.durationMs / 1000, await track.computeDuration() - excludeTailMs / 1000)
    if (!Number.isFinite(end) || end <= start) throw new Error('No frames before the next label')

    // Keep memory bounded on phones. The muxer can seek back to patch headers.
    let blob = new Blob()
    const target = new StreamTarget(new WritableStream({
      write({ data, position }) {
        const prefix = position > blob.size
          ? new Blob([blob, new Uint8Array(position - blob.size)])
          : blob.slice(0, position)
        blob = new Blob([prefix, data, blob.slice(position + data.byteLength)])
      },
    }), { chunked: true, chunkSize: 2 ** 20 })
    const format = video.mimeType.startsWith('video/mp4')
      ? new Mp4OutputFormat({ fastStart: false })
      : new WebMOutputFormat()
    const output = new Output({ format, target })
    const source = new EncodedVideoPacketSource(codec)
    output.addVideoTrack(source, { rotation: await track.getRotation() })
    // TUS retries must reproduce the same bytes, including the container date.
    output.setMetadataTags({ creationTime: new Date(video.startedAt) })
    const sink = new EncodedPacketSink(track)
    let length = 0
    await output.start()
    try {
      for await (const packet of sink.packets()) {
        signal?.throwIfAborted()
        if (packet.timestamp >= end) break
        const duration = Math.min(packet.duration, end - packet.timestamp)
        const timestamp = packet.timestamp - start
        await source.add(packet.clone({ timestamp, duration }), { decoderConfig })
        length = Math.max(length, timestamp + duration)
      }
      if (!length) throw new Error('Empty order video')
      await output.finalize()
    } catch (error) {
      await output.cancel().catch(() => {})
      throw error
    }
    if (!blob.size) throw new Error('Empty container')
    return { blob: blob.slice(0, blob.size, video.mimeType), durationMs: Math.round(length * 1000) }
  } finally {
    input.dispose()
  }
}
