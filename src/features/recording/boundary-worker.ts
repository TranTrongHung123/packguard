import { frameLabels } from './frame-labels.ts'

// Keep only a small grid of brightness values between frames. A large change
// helps locate a pan, but cannot by itself establish a cut.
let previous: Uint8Array | undefined
function moved(image: ImageData) {
  const side = 32
  const sample = new Uint8Array(side * side)
  let changed = 0
  for (let i = 0; i < sample.length; i++) {
    const x = Math.floor((i % side + .5) * image.width / side)
    const y = Math.floor((Math.floor(i / side) + .5) * image.height / side)
    const p = 4 * (y * image.width + x)
    sample[i] = (image.data[p] + image.data[p + 1] * 2 + image.data[p + 2]) >> 2
    if (previous && Math.abs(sample[i] - previous[i]) > 48) changed++
  }
  previous = sample
  return changed > .22 * sample.length
}

self.onmessage = ({ data }: MessageEvent<{ at: number; image: ImageData }>) => {
  self.postMessage({ at: data.at, labels: frameLabels(data.image), moved: moved(data.image) })
}
