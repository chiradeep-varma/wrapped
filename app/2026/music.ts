// The 2026 soundtrack: original and generative, built live with Web Audio (no audio files, nothing licensed).
// Kept to the middle and low end: a warm pad on top, bass and a soft kick underneath (you), and a low, steady
// pulse on the beat (the machine), as loud as your agent share. A Purist hears no pulse.

const BPM = 96
const S16 = 60 / BPM / 4 // one sixteenth note
const BLOCK = 32 // two bars per chord
const VOLUME = 0.85
// Dmaj9 → Bm9 → Gmaj9 → Asus2 (MIDI)
const CHORDS = [
  [50, 57, 61, 64, 66],
  [47, 54, 57, 61, 62],
  [43, 50, 54, 57, 61],
  [45, 52, 57, 59, 64],
]
const PULSE = [1, 2, 1, 3, 1, 2, 4, 2] // which chord tone the machine plays on each eighth
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

class Music {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private warm!: BiquadFilterNode // your bus
  private machineBus!: GainNode
  private reverb!: ConvolverNode
  private timer: ReturnType<typeof setInterval> | null = null
  private next = 0
  private step = 0
  private machine = 0 // level of the machine's pulse
  private muted = false

  /** Create or wake the audio. Browsers only allow this inside a tap or click, so call it from one. */
  unlock() {
    // iPhone: web audio counts as "ambient" and is muted by the silent switch unless it says it is playback.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'playback'
    if (!this.ctx) this.build()
    void this.ctx!.resume()
  }

  /** Start the loop; `share` (0..1) sets how loud the machine's pulse is. */
  start(share: number) {
    if (!this.ctx) this.build()
    this.machine = share <= 0 ? 0 : 0.5 + 0.7 * share
    if (this.timer) return
    const now = this.ctx!.currentTime
    this.next = now + 0.1
    this.step = 0
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setValueAtTime(0, now)
    this.master.gain.linearRampToValueAtTime(this.muted ? 0 : VOLUME, now + 2)
    this.timer = setInterval(() => this.schedule(), 25)
  }

  stop() {
    if (!this.ctx || !this.timer) return
    clearInterval(this.timer)
    this.timer = null
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3)
  }

  setMuted(muted: boolean) {
    this.muted = muted
    if (this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : VOLUME, this.ctx.currentTime, 0.15)
  }

  /** Lead-in lines: muffle everything so the words have the room. */
  hush(on: boolean) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.warm.frequency.setTargetAtTime(on ? 480 : 1900, t, on ? 0.25 : 0.6)
    this.machineBus.gain.setTargetAtTime(on ? 0.35 : 1, t, 0.4)
  }

  /** The particles take shape: a soft, low rising whoosh. */
  swell() {
    if (!this.ctx || !this.timer) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const noise = ctx.createBufferSource()
    noise.buffer = this.noise(1.8)
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = 1.2
    band.frequency.setValueAtTime(180, t)
    band.frequency.exponentialRampToValueAtTime(1800, t + 1.4)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.1, t + 0.9)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.75)
    noise.connect(band).connect(gain)
    gain.connect(this.master)
    gain.connect(this.reverb)
    noise.start(t)
    noise.stop(t + 1.8)
  }

  private build() {
    const ctx = new AudioContext()
    this.ctx = ctx
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -16
    comp.ratio.value = 3
    comp.connect(ctx.destination)
    this.master = ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(comp)

    // Hall: decaying noise as an impulse response, darkened so it adds no hiss.
    this.reverb = ctx.createConvolver()
    const len = Math.floor(ctx.sampleRate * 3.2)
    const ir = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const data = ir.getChannelData(c)
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
    }
    this.reverb.buffer = ir
    const dark = ctx.createBiquadFilter()
    dark.type = 'lowpass'
    dark.frequency.value = 2200
    const wet = ctx.createGain()
    wet.gain.value = 0.4
    this.reverb.connect(dark).connect(wet).connect(this.master)

    // You: warm and rounded.
    this.warm = ctx.createBiquadFilter()
    this.warm.type = 'lowpass'
    this.warm.frequency.value = 1900
    this.warm.Q.value = 0.5
    this.warm.connect(this.master)
    this.warm.connect(this.reverb)

    // The machine: a dotted-eighth echo, then the hall.
    this.machineBus = ctx.createGain()
    const echo = ctx.createDelay(2)
    echo.delayTime.value = S16 * 3
    const feedback = ctx.createGain()
    feedback.gain.value = 0.3
    const echoTone = ctx.createBiquadFilter()
    echoTone.type = 'lowpass'
    echoTone.frequency.value = 1400
    this.machineBus.connect(this.master)
    this.machineBus.connect(this.reverb)
    this.machineBus.connect(echo)
    echo.connect(echoTone).connect(feedback).connect(echo)
    echoTone.connect(this.master)
  }

  private schedule() {
    const ctx = this.ctx!
    while (this.next < ctx.currentTime + 0.12) {
      this.play(this.step, this.next)
      this.next += S16
      this.step++
    }
  }

  private play(step: number, t: number) {
    const inBlock = step % BLOCK
    const chord = CHORDS[Math.floor(step / BLOCK) % CHORDS.length]
    if (inBlock === 0) this.pad(chord, t, BLOCK * S16)
    if ([0, 10, 16, 26].includes(inBlock)) this.bass(hz(chord[0] - 12), t, 5 * S16)
    if (inBlock % 8 === 0) this.kick(t, inBlock % 16 === 0 ? 0.42 : 0.28)
    // The machine: a low, exact pulse on every eighth, leaning in on the second bar.
    if (this.machine && inBlock % 2 === 0) {
      const level = 0.06 * this.machine * (inBlock >= 16 ? 1 : 0.65)
      this.pulse(hz(chord[PULSE[(inBlock / 2) % PULSE.length]]), t, level)
    }
  }

  private pad(chord: number[], t: number, dur: number) {
    const ctx = this.ctx!
    for (const note of chord.slice(1)) {
      for (const cents of [-6, 6]) {
        const osc = ctx.createOscillator()
        osc.type = 'sawtooth'
        osc.frequency.value = hz(note)
        osc.detune.value = cents
        const g = ctx.createGain()
        g.gain.setValueAtTime(0, t)
        g.gain.linearRampToValueAtTime(0.02, t + 1.5)
        g.gain.setValueAtTime(0.02, t + dur - 0.2)
        g.gain.linearRampToValueAtTime(0, t + dur + 1.6)
        osc.connect(g).connect(this.warm)
        osc.start(t)
        osc.stop(t + dur + 1.7)
      }
    }
  }

  private bass(f: number, t: number, dur: number) {
    const ctx = this.ctx!
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.16, t + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    g.connect(this.master)
    // The octave above keeps the bass line audible on phone speakers, which cannot play its fundamental.
    for (const [mult, amp] of [[1, 1], [2, 0.4]]) {
      const osc = ctx.createOscillator()
      osc.type = 'triangle'
      osc.frequency.value = f * mult
      const a = ctx.createGain()
      a.gain.value = amp
      osc.connect(a).connect(g)
      osc.start(t)
      osc.stop(t + dur + 0.05)
    }
  }

  private kick(t: number, level: number) {
    const ctx = this.ctx!
    const osc = ctx.createOscillator()
    osc.frequency.setValueAtTime(125, t)
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12)
    const g = ctx.createGain()
    g.gain.setValueAtTime(level, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36)
    osc.connect(g).connect(this.master)
    osc.start(t)
    osc.stop(t + 0.38)
  }

  /** The machine: a soft, round sine note that fades fast. */
  private pulse(f: number, t: number, level: number) {
    const ctx = this.ctx!
    const osc = ctx.createOscillator()
    osc.frequency.value = f
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32)
    osc.connect(g).connect(this.machineBus)
    osc.start(t)
    osc.stop(t + 0.35)
  }

  private noise(seconds: number) {
    const ctx = this.ctx!
    const buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * seconds)), ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return buf
  }
}

/** One soundtrack for the whole page; nothing touches audio until it is started. */
export const music = new Music()
