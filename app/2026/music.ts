// The 2026 soundtrack, co-authored like the year it scores. Original and generative, built live with Web Audio
// (no audio files, nothing licensed).
//   You: a warm electric piano states a phrase, over a soft pad, bass and kick, with loose keyboard-typing clicks.
//   The machine: a glassy voice answers the phrase a bar later, quantised and an octave up, over exact digital ticks.
//   How much the machine answers is your agent share; a Purist plays alone.

const BPM = 96
const S16 = 60 / BPM / 4 // one sixteenth note
const BLOCK = 32 // two bars per chord: a call, then its answer
const VOLUME = 0.85
// Dmaj9 → Bm9 → Gmaj9 → Asus2 (MIDI), with the phrase you play over each.
const CHORDS = [
  [50, 57, 61, 64, 66],
  [47, 54, 57, 61, 62],
  [43, 50, 54, 57, 61],
  [45, 52, 57, 59, 64],
]
const PHRASES = [
  [78, 76, 73, 69, 76],
  [74, 73, 69, 66, 73],
  [74, 71, 69, 66, 69],
  [76, 71, 69, 64, 71],
]
const CALL = [0, 3, 6, 8, 11] // your timing, in sixteenths
const ANSWER = [16, 18, 20, 22, 24, 26, 28, 30] // the machine's: every other sixteenth, exactly
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const chance = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

class Music {
  private ctx: AudioContext | null = null
  private master!: GainNode
  private warm!: BiquadFilterNode // your bus
  private glass!: GainNode // the machine's bus
  private reverb!: ConvolverNode
  private timer: ReturnType<typeof setInterval> | null = null
  private next = 0
  private step = 0
  private answers = 0 // notes the machine plays back per phrase
  private machine = 0 // level of the machine's voice
  private muted = false

  /** Create or wake the audio. Browsers only allow this inside a tap or click, so call it from one. */
  unlock() {
    if (!this.ctx) this.build()
    void this.ctx!.resume()
  }

  /** Start the loop; `share` (0..1) decides how much the machine answers you. */
  start(share: number) {
    if (!this.ctx) this.build()
    this.answers = share <= 0 ? 0 : share < 0.15 ? 3 : share < 0.45 ? 5 : 8
    this.machine = share <= 0 ? 0 : 0.6 + 0.6 * share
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

  /** The story is paused: freeze the music with it (nothing is scheduled while the clock is stopped). */
  setPaused(paused: boolean) {
    if (!this.ctx || !this.timer) return
    void (paused ? this.ctx.suspend() : this.ctx.resume())
  }

  /** Lead-in lines: muffle everything so the words have the room. */
  hush(on: boolean) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.warm.frequency.setTargetAtTime(on ? 520 : 3200, t, on ? 0.25 : 0.6)
    this.glass.gain.setTargetAtTime(on ? 0.3 : 1, t, 0.4)
  }

  /** The particles take shape: a rising whoosh, and the machine's two-note chime, like a commit landing. */
  swell() {
    if (!this.ctx || !this.timer) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const noise = ctx.createBufferSource()
    noise.buffer = this.noise(1.8)
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = 1.4
    band.frequency.setValueAtTime(300, t)
    band.frequency.exponentialRampToValueAtTime(5200, t + 1.4)
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.08, t + 0.9)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.75)
    noise.connect(band).connect(gain)
    gain.connect(this.master)
    gain.connect(this.reverb)
    noise.start(t)
    noise.stop(t + 1.8)
    this.bell(hz(81), t + 1.25, 0.05)
    this.bell(hz(88), t + 1.4, 0.04)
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

    // Hall: decaying noise as an impulse response.
    this.reverb = ctx.createConvolver()
    const len = Math.floor(ctx.sampleRate * 3.2)
    const ir = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let c = 0; c < 2; c++) {
      const data = ir.getChannelData(c)
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
    }
    this.reverb.buffer = ir
    const wet = ctx.createGain()
    wet.gain.value = 0.4
    this.reverb.connect(wet).connect(this.master)

    // You: warm, rounded, a little air.
    this.warm = ctx.createBiquadFilter()
    this.warm.type = 'lowpass'
    this.warm.frequency.value = 3200
    this.warm.Q.value = 0.5
    this.warm.connect(this.master)
    this.warm.connect(this.reverb)

    // The machine: a touch of bit-crush grit, then a dotted-eighth echo and the hall.
    this.glass = ctx.createGain()
    const crush = ctx.createWaveShaper()
    const curve = new Float32Array(1024)
    for (let i = 0; i < curve.length; i++) curve[i] = Math.round(((i / 1023) * 2 - 1) * 24) / 24
    crush.curve = curve
    const echo = ctx.createDelay(2)
    echo.delayTime.value = S16 * 3
    const feedback = ctx.createGain()
    feedback.gain.value = 0.36
    const echoTone = ctx.createBiquadFilter()
    echoTone.type = 'lowpass'
    echoTone.frequency.value = 3800
    this.glass.connect(crush)
    crush.connect(this.master)
    crush.connect(this.reverb)
    crush.connect(echo)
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
    const block = Math.floor(step / BLOCK) % CHORDS.length
    const chord = CHORDS[block]
    const phrase = PHRASES[block]

    if (inBlock === 0) this.pad(chord, t, BLOCK * S16)
    if ([0, 10, 16, 26].includes(inBlock)) this.bass(hz(chord[0] - 12), t, 5 * S16)
    if (inBlock % 8 === 0) this.kick(t, inBlock % 16 === 0 ? 0.42 : 0.28)

    // You state the phrase…
    const call = CALL.indexOf(inBlock)
    if (call >= 0) this.keys(hz(phrase[call]), t + (chance(step) - 0.5) * 0.012, call === 0 ? 0.13 : 0.1)
    // …and the machine answers: your notes, an octave up, on the grid, then walking back down.
    const answer = ANSWER.indexOf(inBlock)
    if (answer >= 0 && answer < this.answers) {
      const note = answer < phrase.length ? phrase[answer] : phrase[ANSWER.length - 1 - answer]
      this.bell(hz(note + 12), t, 0.055 * this.machine)
    }

    // Texture: you typing (loose), the machine ticking (exact).
    if (chance(step * 7.31) < 0.32) this.click(t + (chance(step * 3.7) - 0.5) * 0.02, 0.02 + chance(step) * 0.02)
    if (this.machine && inBlock % 4 === 2) this.tick(t, 0.012 * this.machine)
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
        g.gain.linearRampToValueAtTime(0.012, t + 1.5)
        g.gain.setValueAtTime(0.012, t + dur - 0.2)
        g.gain.linearRampToValueAtTime(0, t + dur + 1.6)
        osc.connect(g).connect(this.warm)
        osc.start(t)
        osc.stop(t + dur + 1.7)
      }
    }
  }

  /** Electric piano: a sine whose brightness (FM) blooms and fades, plus the tine's first click. */
  private keys(f: number, t: number, level: number) {
    const ctx = this.ctx!
    const car = ctx.createOscillator()
    car.frequency.value = f
    const mod = ctx.createOscillator()
    mod.frequency.value = f
    const depth = ctx.createGain()
    depth.gain.setValueAtTime(f * 2.2, t)
    depth.gain.exponentialRampToValueAtTime(f * 0.25, t + 0.9)
    mod.connect(depth).connect(car.frequency)
    const tine = ctx.createOscillator()
    tine.frequency.value = f * 7
    const tineGain = ctx.createGain()
    tineGain.gain.setValueAtTime(0.25, t)
    tineGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08)
    const amp = ctx.createGain()
    amp.gain.setValueAtTime(0, t)
    amp.gain.linearRampToValueAtTime(level, t + 0.006)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 2.4)
    car.connect(amp)
    tine.connect(tineGain).connect(amp)
    amp.connect(this.warm)
    for (const o of [car, mod, tine]) {
      o.start(t)
      o.stop(t + 2.5)
    }
  }

  /** The machine's voice: a bright, slightly inharmonic FM bell. */
  private bell(f: number, t: number, level: number) {
    const ctx = this.ctx!
    const car = ctx.createOscillator()
    car.frequency.value = f
    const mod = ctx.createOscillator()
    mod.frequency.value = f * 3.5
    const depth = ctx.createGain()
    depth.gain.setValueAtTime(f * 1.3, t)
    depth.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.35)
    mod.connect(depth).connect(car.frequency)
    const amp = ctx.createGain()
    amp.gain.setValueAtTime(0, t)
    amp.gain.linearRampToValueAtTime(level, t + 0.003)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.7)
    car.connect(amp).connect(this.glass)
    for (const o of [car, mod]) {
      o.start(t)
      o.stop(t + 0.75)
    }
  }

  private bass(f: number, t: number, dur: number) {
    const ctx = this.ctx!
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = f
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.15, t + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(g).connect(this.master)
    osc.start(t)
    osc.stop(t + dur + 0.05)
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

  /** A key being pressed: a short, bright tick of noise. */
  private click(t: number, level: number) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise(0.03)
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 3500
    const g = ctx.createGain()
    g.gain.setValueAtTime(level, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025)
    src.connect(hp).connect(g).connect(this.warm)
    src.start(t)
  }

  /** The machine keeping time: a tiny pure blip. */
  private tick(t: number, level: number) {
    const ctx = this.ctx!
    const osc = ctx.createOscillator()
    osc.frequency.value = 2900
    const g = ctx.createGain()
    g.gain.setValueAtTime(level, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.015)
    osc.connect(g).connect(this.glass)
    osc.start(t)
    osc.stop(t + 0.02)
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
