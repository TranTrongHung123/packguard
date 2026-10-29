/** AudioContext is unlocked only by the user's camera/start or enable-sound tap. */
export class AudioSignals {
  private context: AudioContext | null = null
  private report: (message: string) => void
  constructor(report: (message: string) => void) { this.report = report }
  async unlock() {
    try {
      this.context ??= new AudioContext()
      await this.context.resume()
      if (this.context.state !== 'running') throw new Error('suspended')
      this.report('Âm thanh đã bật. Video không thu microphone.')
    } catch { this.report('Chưa bật được âm thanh. Bấm BẬT ÂM THANH và kiểm tra âm lượng thiết bị.') }
  }
  play(kind: 'start' | 'switch' | 'warning') {
    const context = this.context
    if (!context || context.state !== 'running') { this.report('Âm thanh bị tạm dừng. Bấm BẬT ÂM THANH; kiểm tra trạng thái quay trên màn hình.'); return }
    const count = kind === 'switch' ? 2 : kind === 'warning' ? 3 : 1
    for (let index = 0; index < count; index++) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const start = context.currentTime + index * .22
      oscillator.frequency.value = kind === 'warning' ? 330 : 1100
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(.18, start + .01)
      gain.gain.linearRampToValueAtTime(0, start + .12)
      oscillator.connect(gain); gain.connect(context.destination)
      oscillator.start(start); oscillator.stop(start + .14)
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
    }
  }
  close() { void this.context?.close().catch(() => {}); this.context = null }
}
