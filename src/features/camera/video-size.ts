// A stream can settle on a different size after playback begins, even
// without another resize event. Never carry dimensions across openings.
export function observeVideoSize(video: HTMLVideoElement, fit: () => void) {
  let width = -1
  let height = -1
  const check = () => {
    if (width === video.videoWidth && height === video.videoHeight) return
    width = video.videoWidth
    height = video.videoHeight
    fit()
  }
  video.addEventListener('loadedmetadata', check)
  video.addEventListener('resize', check)
  // A cheap fallback for late orientation and WebRTC resolution changes.
  // Only measure the layout if the intrinsic dimensions actually changed.
  const timer = setInterval(check, 250)
  check()
  return () => {
    clearInterval(timer)
    video.removeEventListener('loadedmetadata', check)
    video.removeEventListener('resize', check)
  }
}
