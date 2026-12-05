// Every scene of the 2026 edition is the same N particles in a new arrangement. Ink 0 = you (ember), 1 = an agent (blue);
// wherever it is data-driven, the share of blue particles is your real agent share.
import type { Wrapped2026 } from '@/lib/wrapped2026'

export const N = 14000
export const HUMAN = '#ff7a45' // you: ember
export const AGENT = '#4f86ff' // the machine: electric blue
export const VIS_H = 2 * 10 * Math.tan((22.5 * Math.PI) / 180) // world units visible at z=0 (camera z=10, fov 45)

export type Shape = {
  pos: Float32Array
  ink: Float32Array
  alpha: Float32Array
  /** Particles before `core` form the figure; the rest are dust. */
  core: number
  spin?: [number, number, number]
  tilt?: [number, number, number]
  /** Fraction of the visible width/height to shift the figure by. */
  offset?: [number, number]
  size?: number
  glow?: number
  /** Rock side to side by this many radians instead of spinning (for figures that read best from one side). */
  rock?: number
  /** Arrival order per particle, 0..1 (default: random), spread over `stagger` of the morph, which takes `morph` seconds. */
  delay?: Float32Array
  stagger?: number
  morph?: number
}

type Put = (x: number, y: number, z: number, ink: number, alpha?: number) => void
type Rand = () => number

const rng = (seed: number): Rand => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483646, 7) + 1
const TAU = Math.PI * 2

function build(seed: number, draw: (put: Put, rand: Rand, budget: number) => void, opts: Omit<Shape, 'pos' | 'ink' | 'alpha' | 'core'> = {}): Shape {
  const s: Shape = { pos: new Float32Array(N * 3), ink: new Float32Array(N), alpha: new Float32Array(N), core: 0, ...opts }
  const rand = rng(seed)
  let i = 0
  const put: Put = (x, y, z, ink, alpha = 1) => {
    if (i >= N) return
    s.pos[i * 3] = x
    s.pos[i * 3 + 1] = y
    s.pos[i * 3 + 2] = z
    s.ink[i] = ink
    s.alpha[i] = alpha
    i++
  }
  draw(put, rand, Math.floor(N * 0.9))
  s.core = i
  while (i < N) {
    const [x, y, z] = ball(rand, 9, 5)
    put(x, y, z - 3, rand(), 0.06 + rand() * 0.08)
  }
  return s
}

/** Random point in a spherical shell between radius r0 and r1. */
function ball(rand: Rand, r1: number, r0 = 0): [number, number, number] {
  const u = rand() * 2 - 1
  const th = rand() * TAU
  const r = r0 + (r1 - r0) * Math.cbrt(rand())
  const q = Math.sqrt(1 - u * u)
  return [r * q * Math.cos(th), r * u, r * q * Math.sin(th)]
}

const inkOf = (rand: Rand, share: number) => (rand() < share ? 1 : 0)
/** Two clean regions instead of speckle: position `u` (0..1) past 1 - share turns blue, with a soft seam. */
const split = (rand: Rand, u: number, share: number, soft = 0.08) => (share <= 0 ? 0 : rand() < Math.min(Math.max((u - (1 - share)) / soft + 0.5, 0), 1) ? 1 : 0)

/** Scale the figure (not the dust) to fit the screen, allowing for how it spins. */
function fit(s: Shape, aspect: number, fw: number, fh: number, vertical = false): Shape {
  const [sx, sy, sz] = s.spin ?? [0, 0, 0]
  let ex = 1e-3
  let ey = 1e-3
  for (let i = 0; i < s.core; i++) {
    const x = s.pos[i * 3]
    const y = s.pos[i * 3 + 1]
    const z = s.pos[i * 3 + 2]
    ex = Math.max(ex, Math.abs(x), sy ? Math.hypot(x, z) : 0, sz ? Math.hypot(x, y) : 0)
    ey = Math.max(ey, Math.abs(y), sx ? Math.hypot(y, z) : 0, sz ? Math.hypot(x, y) : 0)
  }
  if (vertical) [ex, ey] = [ey, ex]
  const k = Math.min((VIS_H * aspect * fw) / (2 * ex), (VIS_H * fh) / (2 * ey))
  for (let i = 0; i < s.core * 3; i++) s.pos[i] *= k
  return s
}

const portrait = (aspect: number) => aspect < 0.85
const up = (aspect: number, landscape = 0.08) => (portrait(aspect) ? 0.13 : landscape)

// ---------- scenes ----------

/** Two orbs circling each other: you and (maybe) the machine. */
export const swarm = (share: number, aspect: number, fast = false) =>
  fit(
    build(
      3,
      (put, rand, B) => {
        for (let k = 0; k < B; k++) {
          const agent = rand() < share
          const [x, y, z] = ball(rand, 1, 0.72)
          put(x + (agent ? 1.6 : -1.6) * (share ? 1 : 0), y, z, agent ? 1 : 0, 0.5 + rand() * 0.5)
        }
      },
      { spin: [0, fast ? 1.6 : 0.35, 0], tilt: [0.35, 0, 0.12], offset: [0, up(aspect, 0.16)], size: 4.4 },
    ),
    aspect,
    0.62,
    0.36,
  )

/** Between scenes: the particles loosen into a slow, dim haze filling the screen, so a lead-in line can be read over them. */
export const haze = (share: number, aspect: number) =>
  build(
    47,
    (put, rand, B) => {
      for (let k = 0; k < B; k++) {
        const a = rand() * TAU
        const r = Math.sqrt(rand())
        put(Math.cos(a) * r * VIS_H * aspect * 0.75, (rand() - 0.5) * VIS_H * 1.1, Math.sin(a) * r * 5 - 1.5, inkOf(rand, share), 0.12 + rand() * 0.28)
      }
    },
    { spin: [0, 0.05, 0], size: 3 },
  )

/** Type made of particles, set in the edition's serif. */
/** Left of the split is you, right of it the machine; the split sits at your agent share. `share` < 0 = a soft decorative blend. */
export async function words(text: string, share: number, aspect: number, italic = true, scale = 1): Promise<Shape> {
  const family = getComputedStyle(document.querySelector('.zine') ?? document.body).getPropertyValue('--font-serif').trim() || 'Georgia, serif'
  const font = `${italic ? 'italic ' : ''}400 200px ${family}`
  await document.fonts.load(font, text).catch(() => null)
  const lines = text.split('\n')
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.font = font
  c.width = Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width))) + 60
  c.height = lines.length * 190 + 80
  ctx.font = font
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  lines.forEach((l, i) => ctx.fillText(l, 30, 40 + 95 + i * 190))
  const data = ctx.getImageData(0, 0, c.width, c.height).data
  const pts: number[] = []
  for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x += 2) if (data[(y * c.width + x) * 4 + 3] > 128) pts.push(x, y)

  return fit(
    build(hash(text), (put, rand, B) => {
      for (let k = 0; k < B && pts.length; k++) {
        const j = Math.floor(rand() * (pts.length / 2)) * 2
        const ink = split(rand, pts[j] / c.width, share < 0 ? 0.5 : share, share < 0 ? 0.6 : 0.08)
        put((pts[j] + rand() * 2 - c.width / 2) / 100, -(pts[j + 1] + rand() * 2 - c.height / 2) / 100, (rand() - 0.5) * 0.3, ink, 0.55 + rand() * 0.45)
      }
    }, { offset: [0, up(aspect, 0.1)], size: 3.4, glow: 0.85 }),
    aspect,
    0.86 * scale,
    (portrait(aspect) ? 0.34 : 0.46) * scale,
  )
}

/**
 * Your contribution graph, GitHub-style: a week per column, a day per row, four levels of brightness.
 * The squares light up week by week from January; days an agent co-signed carry blue.
 */
export function graph(w: Wrapped2026, aspect: number): Shape {
  const cal = w.calendar
  const offset = new Date(`${cal[0]?.date ?? '2026-01-01'}T00:00:00Z`).getUTCDay()
  const cols = Math.ceil((cal.length + offset) / 7)
  const bands = portrait(aspect) ? 2 : 1 // phones: Jan–Jun above Jul–Dec
  const per = Math.ceil(cols / bands)
  const C = 0.2 // cell pitch
  const S = 0.125 // square size: leaves GitHub's gap between days
  const bandH = 7 * C + 0.55
  const max = Math.max(1, ...cal.map((d) => d.count))
  const level = (n: number) => (n ? 1 + Math.min(3, Math.floor(4 * Math.sqrt(n / max))) : 0)
  const weight = cal.map((d) => 4 + level(d.count) * 18)
  const sum = weight.reduce((a, b) => a + b, 0)
  const cols01: number[] = []
  const s = build(53, (put, rand, B) => {
    cal.forEach((d, i) => {
      const col = Math.floor((i + offset) / 7)
      const row = (i + offset) % 7
      const band = Math.floor(col / per)
      const x = ((col % per) - (per - 1) / 2) * C
      const y = (3 - row) * C - band * bandH + ((bands - 1) * bandH) / 2
      const lv = level(d.count)
      const agentShare = d.count ? Math.min(d.agent, d.count) / d.count : 0
      for (let j = Math.max(Math.round((weight[i] / sum) * B), 2); j > 0; j--) {
        put(x + (rand() - 0.5) * S, y + (rand() - 0.5) * S, (rand() - 0.5) * 0.02, lv ? inkOf(rand, agentShare) : 0.5, lv ? 0.3 + lv * 0.17 : 0.07)
        cols01.push(col / Math.max(cols - 1, 1))
      }
    })
  }, { tilt: [-0.2, 0, 0], offset: [0, portrait(aspect) ? 0.2 : 0.12], size: portrait(aspect) ? 1.6 : 2.5, stagger: 0.72, morph: 4.2 }) // phones: tiny cells need finer particles
  const delay = new Float32Array(N)
  for (let i = 0; i < N; i++) delay[i] = i < cols01.length ? cols01[i] : 1
  s.delay = delay
  return fit(s, aspect, 0.9, portrait(aspect) ? 0.5 : 0.4)
}

/** Co-authorship as a double helix: your strand is whole; the machine's strand only lights up where an agent co-signed. */
export const helix = (w: Wrapped2026, aspect: number) => {
  const share = w.agents.share
  const RUNGS = 48
  const agentRung = (k: number) => ((k * 0.618034) % 1) < share // golden-ratio spread, so agent rungs are evenly mixed in
  const vertical = portrait(aspect)
  return fit(
    build(
      17,
      (put, rand, B) => {
        const L = 9
        const R = 1.15
        const TURNS = 3.2
        const at = (t: number, phase: number): [number, number, number] => {
          const a = t * TURNS * TAU + phase
          return [(t - 0.5) * L, Math.cos(a) * R, Math.sin(a) * R]
        }
        for (let k = 0; k < B; k++) {
          const kind = rand()
          if (kind < 0.62) {
            // the two strands
            const t = rand()
            const mine = kind < 0.31
            const [x, y, z] = at(t, mine ? 0 : Math.PI)
            const lit = mine || agentRung(Math.floor(t * RUNGS))
            put(x + (rand() - 0.5) * 0.08, y + (rand() - 0.5) * 0.08, z + (rand() - 0.5) * 0.08, mine ? 0 : 1, lit ? 0.6 + rand() * 0.4 : 0.07)
          } else {
            // rungs: full bridges for co-authored commits, half bridges for solo ones
            const r = Math.floor(rand() * RUNGS)
            const t = (r + 0.5) / RUNGS
            const a = at(t, 0)
            const b = at(t, Math.PI)
            const both = agentRung(r)
            const s = both ? rand() : rand() * 0.5
            put(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s, both ? s : 0, 0.35 + rand() * 0.3)
          }
        }
      },
      { spin: [0.45, 0, 0], tilt: [0, 0, vertical ? Math.PI / 2 - 0.15 : -0.16], offset: [0, vertical ? (aspect > 0.5 ? 0.24 : 0.17) : 0.13], size: 4 },
    ),
    aspect,
    vertical ? 0.62 : 0.92,
    vertical ? (aspect > 0.5 ? 0.3 : 0.4) : 0.4, // phones: clear of the controls above and the caption below
    vertical,
  )
}

/** First contact: two orbs touching, a bright seam where they meet. */
export const contact = (aspect: number) =>
  fit(
    build(
      23,
      (put, rand, B) => {
        for (let k = 0; k < B; k++) {
          if (rand() < 0.08) {
            const a = rand() * TAU
            const r = 0.62 * Math.sqrt(rand())
            put(0, Math.cos(a) * r, Math.sin(a) * r, 0.5, 1)
            continue
          }
          const agent = rand() < 0.5
          const [x, y, z] = ball(rand, 1.3, 1.05)
          put(x + (agent ? 1.2 : -1.2), y, z, agent ? 1 : 0, 0.45 + rand() * 0.55)
        }
      },
      { spin: [0, 0.22, 0], tilt: [0.25, 0, 0], offset: [0, portrait(aspect) ? 0.22 : 0.2], size: 4.2 },
    ),
    aspect,
    0.62,
    0.34,
  )

/** Seven columns, Sunday to Saturday. */
export const columns = (w: Wrapped2026, aspect: number) => {
  const max = Math.max(1, ...w.weekdays)
  const top = w.weekdays.indexOf(max)
  const heights = w.weekdays.map((v) => 0.25 + 3.4 * (v / max))
  const sum = heights.reduce((a, b) => a + b, 0)
  return fit(
    build(
      29,
      (put, rand, B) => {
        heights.forEach((h, d) => {
          for (let j = Math.round((h / sum) * B); j > 0; j--) {
            const a = rand() * TAU
            const r = 0.3 * Math.sqrt(rand())
            const y = rand()
            put((d - 3) * 1.05 + Math.cos(a) * r, -1.7 + y * h, Math.sin(a) * r, split(rand, y, w.agents.share, 0.04), d === top ? 0.75 + rand() * 0.25 : 0.3 + rand() * 0.3)
          }
        })
      },
      { tilt: [0.22, -0.4, 0], offset: [0, up(aspect, 0.14)], size: 4 },
    ),
    aspect,
    0.8,
    0.5,
  )
}

/** Top repos as a stack of spinning platters, sized by commits. */
export const platters = (w: Wrapped2026, aspect: number) => {
  const max = Math.max(1, ...w.repos.map((r) => r.commits))
  const radii = w.repos.map((r) => 0.45 + 1.9 * Math.sqrt(r.commits / max))
  const sum = radii.reduce((a, r) => a + r * r, 0)
  return fit(
    build(
      31,
      (put, rand, B) => {
        radii.forEach((R, i) => {
          for (let j = Math.round(((R * R) / sum) * B); j > 0; j--) {
            const a = rand() * TAU
            const r = R * (rand() < 0.3 ? 1 - rand() * 0.04 : Math.sqrt(rand())) // a crisp rim, a soft face
            put(Math.cos(a) * r, ((radii.length - 1) / 2) * 0.8 - i * 0.8, Math.sin(a) * r, split(rand, (r / R) ** 2, w.agents.share, 0.04), i === 0 ? 0.6 + rand() * 0.4 : 0.35 + rand() * 0.35)
          }
        })
      },
      { spin: [0, 0.3, 0], tilt: [0.45, 0, 0], offset: portrait(aspect) ? [0, 0.16] : [0.19, 0.04], size: 3.8 },
    ),
    aspect,
    portrait(aspect) ? 0.66 : 0.34,
    portrait(aspect) ? 0.36 : 0.62,
  )
}

/** Shipped: everything flying outward. */
export const burst = (w: Wrapped2026, aspect: number) =>
  fit(
    build(
      37,
      (put, rand, B) => {
        const rays = 180
        const dirs = Array.from({ length: rays }, () => ball(rand, 1, 0.999))
        for (let k = 0; k < B; k++) {
          const ray = Math.floor(rand() * rays)
          const [dx, dy, dz] = dirs[ray]
          const r = 0.25 + 2.6 * rand() ** 0.6
          put(dx * r, dy * r, dz * r, (ray * 0.618034) % 1 < w.agents.share ? 1 : 0, 0.25 + (r / 2.85) * 0.75)
        }
      },
      { spin: [0.04, 0.12, 0], offset: [0, up(aspect, 0.12)], size: 3.6 },
    ),
    aspect,
    0.7,
    0.5,
  )

// ---------- archetype figures: 3D pictograms sculpted from particle-filled capsules ----------

type V3 = [number, number, number]
type Part = { a: V3; b: V3; r1: number; r2: number; ink: number; alpha: number }
const P = (a: V3, b: V3, r1: number, r2 = r1, ink = 0, alpha = 1): Part => ({ a, b, r1, r2, ink, alpha })
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** Capsules through a chain of joints, tapering from r1 to r2. */
function limb(pts: V3[], r1: number, r2: number, ink = 0, alpha = 1): Part[] {
  return pts.slice(1).map((b, i) => P(pts[i], b, r1 + ((r2 - r1) * i) / (pts.length - 1), r1 + ((r2 - r1) * (i + 1)) / (pts.length - 1), ink, alpha))
}

/** A quadratic curve from p0 through control c to p1, as a capsule chain. */
function curve(p0: V3, c: V3, p1: V3, r1: number, r2 = r1, ink = 0, alpha = 1, segs = 12): Part[] {
  const at = (t: number) => lerp3(lerp3(p0, c, t), lerp3(c, p1, t), t)
  return limb(Array.from({ length: segs + 1 }, (_, i) => at(i / segs)), r1, r2, ink, alpha)
}

/** Fill every part with particles in proportion to its surface, biased to the skin so the form reads. */
function sculpt(parts: Part[], put: Put, rand: Rand, budget: number) {
  const area = parts.map((p) => {
    const r = (p.r1 + p.r2) / 2
    return 2 * Math.PI * r * Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]) + 4 * Math.PI * r * r
  })
  const total = area.reduce((x, y) => x + y, 0)
  parts.forEach((p, i) => {
    for (let n = Math.max(Math.round((area[i] / total) * budget), 24); n > 0; n--) {
      const t = rand()
      const r = p.r1 + (p.r2 - p.r1) * t
      const c = lerp3(p.a, p.b, t)
      const [ox, oy, oz] = ball(rand, r, r * 0.72)
      put(c[0] + ox, c[1] + oy, c[2] + oz, p.ink, p.alpha * (0.5 + rand() * 0.5))
    }
  })
}

/** A standing pictogram person, feet on y=0, facing the camera; `arms` completes the pose. */
const person = (arms: Part[], head: V3 = [0, 3.52, 0.03]): Part[] => [
  ...limb([[0.2, 1.9, 0], [0.24, 1, 0.05], [0.28, 0.12, 0.1]], 0.18, 0.11),
  ...limb([[-0.2, 1.9, 0], [-0.24, 1, 0.05], [-0.28, 0.12, 0.1]], 0.18, 0.11),
  P([0.28, 0.08, 0.1], [0.31, 0.06, 0.4], 0.1, 0.09),
  P([-0.28, 0.08, 0.1], [-0.31, 0.06, 0.4], 0.1, 0.09),
  P([0, 1.85, 0], [0, 2.92, 0], 0.36, 0.42), // torso
  P([-0.45, 2.97, 0], [0.45, 2.97, 0], 0.16), // shoulders
  P([0, 3.05, 0], [head[0] * 0.5, 3.25, 0], 0.12), // neck
  P(head, head, 0.27), // head
  ...arms,
]

const FIGURES: Record<string, () => Part[]> = {
  // Half you, half machine: an ember archer riding a blue horse body.
  'The Centaur': () => [
    P([-1, 1.62, 0], [0.7, 1.68, 0], 0.5, 0.48, 1), // barrel
    P([-1.05, 1.72, 0], [-1.05, 1.72, 0], 0.56, 0.56, 1), // haunch
    P([0.74, 1.64, 0], [0.74, 1.64, 0], 0.5, 0.5, 1), // chest
    ...limb([[-1.05, 1.35, 0.24], [-1.25, 0.75, 0.24], [-1.12, 0.38, 0.24], [-1.08, 0.05, 0.24]], 0.2, 0.09, 1),
    ...limb([[-0.9, 1.35, -0.24], [-1.05, 0.75, -0.24], [-0.92, 0.38, -0.24], [-0.86, 0.05, -0.24]], 0.2, 0.09, 1),
    ...limb([[0.76, 1.25, 0.24], [0.84, 0.7, 0.24], [0.82, 0.05, 0.24]], 0.15, 0.09, 1),
    ...limb([[0.76, 1.25, -0.24], [1.12, 0.95, -0.24], [1.06, 0.5, -0.24]], 0.15, 0.09, 1), // raised, mid-stride
    ...curve([-1.55, 1.95, 0], [-2.25, 1.85, 0], [-2.1, 0.75, 0], 0.13, 0.04, 1), // tail
    P([0.8, 1.9, 0], [0.95, 2.45, 0], 0.4, 0.36), // waist
    P([0.95, 2.45, 0], [1, 2.95, 0], 0.36, 0.42), // chest
    P([1, 2.98, -0.42], [1, 2.98, 0.42], 0.16),
    P([1.02, 3.08, 0], [1.05, 3.28, 0], 0.12),
    P([1.1, 3.55, 0], [1.1, 3.55, 0], 0.27), // head
    ...limb([[1, 2.98, 0.42], [1.45, 3.05, 0.45], [1.92, 3.1, 0.45]], 0.13, 0.09), // bow arm
    ...limb([[1, 2.98, -0.42], [0.55, 3.05, -0.25], [0.95, 3.1, 0.1]], 0.13, 0.09), // drawing arm
    ...curve([1.72, 4.05, 0.45], [2.45, 3.1, 0.45], [1.72, 2.15, 0.45], 0.055, 0.055, 0.5), // bow
    P([1.72, 4.05, 0.45], [0.95, 3.1, 0.1], 0.015, 0.015, 0.5, 0.6), // string
    P([0.95, 3.1, 0.1], [1.72, 2.15, 0.45], 0.015, 0.015, 0.5, 0.6),
    P([0.9, 3.1, 0.12], [2.7, 3.1, 0.45], 0.03, 0.03, 0.5), // arrow
    P([2.7, 3.1, 0.45], [2.92, 3.1, 0.45], 0.08, 0.005, 0.5),
  ],

  // The concert-hall view: a maestro in tails on the podium, back to us, baton high; facing us across the stage,
  // an orchestra of blue agents in two tiered, curved rows, their music rising to the baton.
  'The Conductor': () => {
    // Drawn in profile facing +x, then turned to face away from the camera (-z): (x, y, z) → (z, y, -x).
    const turn = (p: V3): V3 => [p[2], p[1], -p[0]]
    const maestro: Part[] = [
      ...limb([[-0.05, 2.3, -0.17], [-0.15, 1.4, -0.17], [-0.2, 0.58, -0.17]], 0.17, 0.1),
      ...limb([[0.05, 2.3, 0.17], [0.28, 1.42, 0.17], [0.3, 0.58, 0.17]], 0.17, 0.1),
      P([-0.2, 0.56, -0.17], [0.05, 0.54, -0.17], 0.09),
      P([0.3, 0.56, 0.17], [0.56, 0.54, 0.17], 0.09),
      P([0, 2.28, 0], [0.18, 3.28, 0], 0.34, 0.42), // torso, leaning in
      P([-0.12, 2.5, 0.14], [-0.6, 1.55, 0.2], 0.16, 0.05), // tailcoat tails
      P([-0.12, 2.5, -0.14], [-0.6, 1.55, -0.2], 0.16, 0.05),
      P([0.18, 3.3, -0.44], [0.18, 3.3, 0.44], 0.15),
      P([0.22, 3.38, 0], [0.26, 3.55, 0], 0.11),
      P([0.3, 3.82, 0], [0.3, 3.82, 0], 0.27),
      P([0.14, 3.99, 0], [-0.18, 3.85, 0], 0.15, 0.05), // hair
      ...limb([[0.18, 3.3, 0.44], [0.45, 3.85, 0.7], [0.62, 4.45, 0.8]], 0.12, 0.085), // baton arm, high
      P([0.62, 4.45, 0.8], [1.2, 5.05, 0.85], 0.03, 0.012, 0.5), // baton
      ...limb([[0.18, 3.3, -0.44], [0.55, 3.45, -0.95], [0.95, 3.75, -1.25]], 0.12, 0.085), // open arm
      P([0.95, 3.75, -1.25], [1.08, 3.85, -1.36], 0.075),
    ].map((p) => ({ ...p, a: turn(p.a), b: turn(p.b) }))
    const tip = turn([1.2, 5.05, 0.85])
    const parts: Part[] = [
      // podium
      ...[-0.36, 0, 0.36].flatMap((z) => [P([-0.45, 0.13, z], [0.45, 0.13, z], 0.14, 0.14, 0.5, 0.5), P([-0.45, 0.37, z], [0.45, 0.37, z], 0.14, 0.14, 0.5, 0.5)]),
      ...maestro,
    ]
    // The orchestra, fanned across the stage and facing the podium (and us).
    const heads: V3[] = []
    for (const [r, count, riser] of [[2.1, 5, 0], [3.05, 7, 0.45]] as const) {
      for (let i = 0; i < count; i++) {
        const a = ((-62 + (124 * i) / (count - 1)) * Math.PI) / 180
        const x = r * Math.sin(a)
        const z = -r * Math.cos(a)
        const [dx, dz] = [-Math.sin(a), Math.cos(a)] // toward the podium
        const b = riser
        if (riser) parts.push(P([x - dz * 0.3, b - 0.02, z + dx * 0.3], [x + dz * 0.3, b - 0.02, z - dx * 0.3], 0.06, 0.06, 0.5, 0.35)) // riser edge
        const head: V3 = [x + dx * 0.05, b + 1.2, z + dz * 0.05]
        heads.push(head)
        parts.push(
          P([x, b + 0.38, z], [x + dx * 0.04, b + 0.98, z + dz * 0.04], 0.19, 0.16, 1),
          P(head, head, 0.15, 0.15, 1),
          ...limb([[x, b + 0.36, z], [x + dx * 0.36, b + 0.4, z + dz * 0.36], [x + dx * 0.38, b + 0.05, z + dz * 0.38]], 0.09, 0.07, 1),
          P([x + dx * 0.62, b + 0.05, z + dz * 0.62], [x + dx * 0.62, b + 0.8, z + dz * 0.62], 0.015, 0.015, 0.5, 0.45),
          P([x + dx * 0.6 - dz * 0.17, b + 0.88, z + dz * 0.6 + dx * 0.17], [x + dx * 0.64 + dz * 0.17, b + 0.82, z + dz * 0.64 - dx * 0.17], 0.03, 0.03, 0.5, 0.45),
        )
      }
    }
    // Their music, rising to the baton: a few faint threads.
    for (const i of [1, 3, 7, 10]) {
      const h = heads[i]
      parts.push(...curve([h[0], h[1] + 0.3, h[2]], [(h[0] + tip[0]) / 2, 5.4, (h[2] + tip[2]) / 2], tip, 0.01, 0.008, 1, 0.3, 8))
    }
    return parts
  },

  // Arms folded, one small agent kept on a short leash.
  'The Skeptic': () => [
    ...person(
      [
        ...limb([[-0.45, 2.95, 0], [-0.55, 2.45, 0.3], [0.3, 2.55, 0.45]], 0.13, 0.1), // folded across
        ...limb([[0.45, 2.95, 0], [0.7, 2.35, 0.15], [1, 1.85, 0.3]], 0.13, 0.09), // holding the leash
      ],
      [0.06, 3.5, 0],
    ),
    ...curve([1, 1.85, 0.3], [1.75, 0.85, 0.5], [2.25, 1.15, 0.6], 0.02, 0.02, 0.5, 0.8), // leash
    P([2.45, 1.15, 0.6], [2.45, 1.15, 0.6], 0.32, 0.32, 1), // the agent
    P([2.45, 1.45, 0.6], [2.52, 1.72, 0.6], 0.02, 0.02, 1),
    P([2.53, 1.76, 0.6], [2.53, 1.76, 0.6], 0.06, 0.06, 1),
  ],

  // No machine at all: one figure holding a quill taller than they are.
  'The Purist': () => {
    const nib: V3 = [0.7, 2.3, 0.35]
    const top: V3 = [1.7, 5, 0.5]
    const d = [top[0] - nib[0], top[1] - nib[1]]
    const len = Math.hypot(d[0], d[1])
    const along: V3 = [d[0] / len, d[1] / len, 0]
    const across: V3 = [-along[1], along[0], 0]
    const vanes: Part[] = []
    for (let i = 0; i <= 26; i++) {
      const s = 0.3 + (0.7 * i) / 26
      const base = lerp3(nib, top, s)
      const L = 0.55 * Math.sin((Math.PI * (s - 0.3)) / 0.7) + 0.05
      for (const side of [1, -1]) {
        const tip: V3 = [base[0] + (across[0] * side - along[0] * 0.35) * L, base[1] + (across[1] * side - along[1] * 0.35) * L, base[2]]
        vanes.push(P(base, tip, 0.012, 0.008, 0, 0.8))
      }
    }
    return [
      ...person([
        ...limb([[0.45, 2.95, 0], [0.85, 2.55, 0.25], [0.95, 3.1, 0.42]], 0.13, 0.09),
        ...limb([[-0.45, 2.95, 0], [-0.6, 2.3, 0.05], [-0.62, 1.7, 0.1]], 0.13, 0.09),
      ]),
      P(nib, top, 0.035, 0.02),
      P(nib, [0.62, 2.02, 0.33], 0.035, 0.004),
      ...vanes,
    ]
  },
}

/**
 * Your archetype as a 3D figure. With `card`, it is sized to sit inside the share card's window
 * (`card` sizes are fractions of the screen height).
 */
export function figure(w: Wrapped2026, aspect: number, card?: { w: number; h: number; offsetY: number }): Shape {
  const parts = (FIGURES[w.archetype.name] ?? FIGURES['The Purist'])()
  const stage = w.archetype.name === 'The Conductor' // a whole stage, seen from the audience: look down a little, sway less
  const s = build(43, (put, rand, B) => sculpt(parts, put, rand, B), {
    tilt: stage ? [0.34, 0, 0] : [0.08, -0.32, 0],
    rock: card ? 0.2 : stage ? 0.22 : 0.42,
    offset: card ? [0, card.offsetY] : portrait(aspect) ? [0, 0.15] : [0.2, 0.03],
    size: card ? 2.6 : 3.4,
    glow: 0.85,
  })
  // centre the figure on its own bounding box
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < s.core; i++) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k], s.pos[i * 3 + k])
    hi[k] = Math.max(hi[k], s.pos[i * 3 + k])
  }
  for (let i = 0; i < s.core; i++) for (let k = 0; k < 3; k++) s.pos[i * 3 + k] -= (lo[k] + hi[k]) / 2
  if (!card) return fit(s, aspect, portrait(aspect) ? 0.84 : 0.5, portrait(aspect) ? 0.5 : 0.72)
  const k = Math.min((VIS_H * card.w * 0.86) / (hi[0] - lo[0]), (VIS_H * card.h * 0.86) / (hi[1] - lo[1]))
  for (let i = 0; i < s.core * 3; i++) s.pos[i] *= k
  return s
}

/** The finale: your avatar rebuilt in particles, brightness pushed forward into depth. Falls back to the title. */
export async function portraitOf(w: Wrapped2026, aspect: number, diameter: number, offsetY: number): Promise<Shape> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = `${w.avatarUrl}${w.avatarUrl.includes('?') ? '&' : '?'}s=160`
  try {
    if (!w.avatarUrl) throw new Error('no avatar')
    await img.decode()
  } catch {
    const s = swarm(Math.max(w.agents.share, 0), aspect)
    let r = 1e-3
    for (let i = 0; i < s.core; i++) r = Math.max(r, Math.hypot(s.pos[i * 3], s.pos[i * 3 + 2]), Math.abs(s.pos[i * 3 + 1]))
    const k = (VIS_H * diameter) / 2 / r / 1.25 // leave room for the tilt and the orbit
    for (let i = 0; i < s.core * 3; i++) s.pos[i] *= k
    return { ...s, offset: [0, offsetY], glow: 0.5 }
  }
  const S = 96
  const c = document.createElement('canvas')
  c.width = c.height = S
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, S, S)
  const px = ctx.getImageData(0, 0, S, S).data
  // The figure is whatever differs from the picture's own background (read along its edge), not whatever is bright:
  // otherwise a white-backed avatar, like GitHub's identicons, fills the whole disc and the pattern disappears.
  const bg = [0, 0, 0]
  for (let i = 0; i < S; i++) {
    for (const [x, y] of [[i, 0], [i, S - 1], [0, i], [S - 1, i]]) for (let c = 0; c < 3; c++) bg[c] += px[(y * S + x) * 4 + c] / (4 * S)
  }
  const s = build(
    hash(w.login),
    (put, rand, B) => {
      for (let k = 0, tries = 0; k < B && tries < B * 30; tries++) {
        const x = rand() * S
        const y = rand() * S
        if (Math.hypot(x - S / 2, y - S / 2) > S / 2) continue
        const o = (Math.floor(y) * S + Math.floor(x)) * 4
        const d = Math.min(1, Math.hypot(px[o] - bg[0], px[o + 1] - bg[1], px[o + 2] - bg[2]) / 160)
        if (rand() > 0.03 + d * 0.97) continue
        put((x - S / 2) / (S / 2), -(y - S / 2) / (S / 2), (d - 0.5) * 0.7, split(rand, x / S, w.agents.share, 0.06), 0.35 + d * 0.65)
        k++
      }
    },
    { offset: [0, offsetY], size: 3.4, glow: 0.7 },
  )
  // Exactly `diameter` (fraction of the screen height) across, so it fills the share card's window.
  const k = (VIS_H * diameter) / 2
  for (let i = 0; i < s.core * 3; i++) s.pos[i] *= k
  return s
}
