/** AudioContext is unlocked only by the user's camera/start or enable-sound tap. */
export class AudioSignals {
  private context: AudioContext | null = null
  private report: (message: string, enabled: boolean) => void
  constructor(report: (message: string, enabled: boolean) => void) {
    this.report = report
  }
  async unlock() {
    try {
      this.context ??= new AudioContext()
      await this.context.resume()
      if (this.context.state !== 'running') throw new Error('suspended')
      this.report('Âm thanh đã bật. Video không thu âm.', true)
    } catch {
      this.report('Chưa bật được âm thanh. Kiểm tra âm lượng thiết bị rồi thử lại.', false)
    }
  }
  play(kind: 'start' | 'switch' | 'warning') {
    const context = this.context
    if (!context || context.state !== 'running') {
      this.report('Âm thanh bị tạm dừng. Hãy kiểm tra trạng thái quay trên màn hình.', false)
      return
    }
    const count = kind === 'switch' ? 2 : kind === 'warning' ? 3 : 1
    for (let index = 0; index < count; index++) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const start = context.currentTime + index * 0.22
      oscillator.frequency.value = kind === 'warning' ? 330 : 1100
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(0.18, start + 0.01)
      gain.gain.linearRampToValueAtTime(0, start + 0.12)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.14)
      oscillator.onended = () => {
        oscillator.disconnect()
        gain.disconnect()
      }
    }
  }
  close() {
    void this.context?.close().catch(() => {})
    this.context = null
  }
}
