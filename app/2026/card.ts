// Share images: every slide as the finale's card, drawn from its data at 1080 × 1350 (Instagram's 4:5).
// The layout is the on-screen card's 420-unit grid (see Colophon in scenes.tsx), so saves match what the end shows.
import type { Wrapped2026 } from '@/lib/wrapped2026'
import type { Build, CardText } from './scenes'
import { HUMAN } from './shapes'

const NIGHT = '#141118'
const PAPER = '#f3ede2'
const MUTED = '#8f8a83'
const RULE = 'rgba(243, 237, 226, 0.14)'
const OUT = 1080 // pixels across
const U = OUT / 420 // pixels per card unit
const PAD = 27
const WIN = { x: PAD, y: 56, w: 420 - PAD * 2, h: 180 }
const TITLE = { top: 256, h: 38 }
const LINE = { top: 303, size: 14.5, lh: 14.5 * 1.3 }
const GRID = { top: 303 + 14.5 * 1.3 * 2 + 16, col: (420 - PAD * 2 - 18) / 2, gap: 18, row: 1 + 8 + 8.5 * 1.2 + 5 + 20 * 1.15, rowGap: 14 }
const FOOT = { mid: 525 - 22 - 11, avatar: 22 }

/** Type sizes (in card units) that keep a title on one line and a value inside its column; shared with the on-screen card. */
export const titleSize = (s: string) => Math.min(36, 860 / s.length)
export const valueSize = (s: string) => Math.min(20, 405 / s.length)

/** `size` of the window's particles relative to the live field, tuned to look like the end card's window on screen. */
const PARTICLES = 1.8

export async function cardImage(w: Wrapped2026, text: CardText, build: Build): Promise<Blob> {
  const vars = getComputedStyle(document.querySelector('.zine') ?? document.body)
  const serif = vars.getPropertyValue('--font-serif').trim() || 'Georgia, serif'
  const mono = vars.getPropertyValue('--font-plex').trim() || 'ui-monospace, monospace'
  const fonts = [`italic 400 36px ${serif}`, `400 20px ${serif}`, `400 10px ${mono}`]
  const aspect = WIN.w / WIN.h
  const [{ still }, shape, avatar] = await Promise.all([
    import('./field'),
    Promise.resolve((text.art ?? build)(aspect)),
    picture(w.avatarUrl),
    ...fonts.map((f) => document.fonts.load(f).catch(() => null)),
  ])

  const c = document.createElement('canvas')
  c.width = OUT
  c.height = OUT * 1.25
  const g = c.getContext('2d')!
  g.scale(U, U) // from here on, card units

  g.fillStyle = NIGHT
  g.fillRect(0, 0, 420, 525)

  // The window: the page's own dusk behind the slide's particles, landed.
  const sky = g.createRadialGradient(210, WIN.y + WIN.h * 0.45, 0, 210, WIN.y + WIN.h * 0.45, WIN.w * 0.62)
  sky.addColorStop(0, '#2e2838')
  sky.addColorStop(1, '#1c1823')
  g.fillStyle = sky
  g.fillRect(WIN.x, WIN.y, WIN.w, WIN.h)
  g.drawImage(still(shape, WIN.w * U, WIN.h * U, PARTICLES), WIN.x, WIN.y, WIN.w, WIN.h)

  // Header: bottoms on one line, 12 above the window.
  g.fillStyle = PAPER
  type(g, `italic 400 21px ${serif}`, 'Co-Authored', PAD, 44 - 21, 21)
  g.fillStyle = MUTED
  type(g, `400 8.5px ${mono}`, 'GITHUB WRAPPED 2026', 420 - PAD, 44 - 8.5, 8.5, 8.5 * 0.25, 'right')

  // Title: one line, shrunk to fit, sitting on the bottom of its slot.
  const t = titleSize(text.title)
  g.fillStyle = text.color ?? HUMAN
  g.font = `italic 400 ${t}px ${serif}`
  type(g, g.font, fit(g, text.title, WIN.w), PAD, TITLE.top + TITLE.h - t * 1.05, t * 1.05)

  // The line: two lines at most.
  g.fillStyle = 'rgba(243, 237, 226, 0.85)'
  g.font = `400 ${LINE.size}px ${serif}`
  wrap(g, text.line, WIN.w, 2).forEach((l, i) => type(g, g.font, l, PAD, LINE.top + i * LINE.lh, LINE.lh))

  // Stats: a 2 × 2 grid of rule, label, value.
  text.stats.slice(0, 4).forEach(([label, value], i) => {
    const x = PAD + (i % 2) * (GRID.col + GRID.gap)
    const y = GRID.top + Math.floor(i / 2) * (GRID.row + GRID.rowGap)
    g.fillStyle = RULE
    g.fillRect(x, y, GRID.col, 1)
    g.fillStyle = MUTED
    g.font = `400 8.5px ${mono}`
    type(g, g.font, fit(g, label.toUpperCase(), GRID.col, 8.5 * 0.2), x, y + 9, 8.5 * 1.2, 8.5 * 0.2)
    g.fillStyle = PAPER
    g.font = `400 ${valueSize(value)}px ${serif}`
    type(g, g.font, fit(g, value, GRID.col), x, y + 9 + 8.5 * 1.2 + 5, 20 * 1.15)
  })

  // Credit: avatar and handle, on the card's bottom edge.
  let x = PAD
  if (avatar) {
    g.save()
    g.beginPath()
    g.arc(x + FOOT.avatar / 2, FOOT.mid, FOOT.avatar / 2, 0, Math.PI * 2)
    g.clip()
    g.drawImage(avatar, x, FOOT.mid - FOOT.avatar / 2, FOOT.avatar, FOOT.avatar)
    g.restore()
    x += FOOT.avatar + 8
  }
  g.fillStyle = PAPER
  type(g, `400 10px ${mono}`, fit(g, `@${w.login}`, 420 - PAD - x, 1.2, `400 10px ${mono}`), x, FOOT.mid - 6.5, 13, 1.2)

  // The hairline frame the card wears on screen.
  g.strokeStyle = 'rgba(243, 237, 226, 0.16)'
  g.lineWidth = 1
  g.strokeRect(0.5, 0.5, 419, 524)

  return new Promise<Blob>((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error('Could not encode the card'))), 'image/png'))
}

/**
 * Text in a CSS-style line box: `top` and `lineH` as the on-screen card lays it out, the baseline placed from the
 * font's own ascent and descent the way a browser does. `spacing` is letter-spacing, set by hand (canvas support for
 * it is too new to count on), which is fine for the monospaced labels that use it.
 */
function type(g: CanvasRenderingContext2D, font: string, s: string, x: number, top: number, lineH: number, spacing = 0, align: 'left' | 'right' = 'left') {
  g.font = font
  g.textAlign = 'left'
  g.textBaseline = 'alphabetic'
  const m = g.measureText(s)
  const size = parseFloat(font.match(/([\d.]+)px/)![1])
  const ascent = m.fontBoundingBoxAscent ?? size * 0.9
  const descent = m.fontBoundingBoxDescent ?? size * 0.25
  const base = top + (lineH - ascent - descent) / 2 + ascent
  const chars = [...s]
  const widths = spacing ? chars.map((ch) => g.measureText(ch).width) : []
  const width = spacing ? widths.reduce((a, b) => a + b + spacing, 0) : m.width
  let cx = align === 'right' ? x - width : x
  if (!spacing) return g.fillText(s, cx, base)
  chars.forEach((ch, i) => {
    g.fillText(ch, cx, base)
    cx += widths[i] + spacing
  })
}

/** `s`, cut short with an ellipsis if it is wider than `max` in the current (or given) font. */
function fit(g: CanvasRenderingContext2D, s: string, max: number, spacing = 0, font?: string) {
  if (font) g.font = font
  const width = (t: string) => g.measureText(t).width + spacing * [...t].length
  if (width(s) <= max) return s
  let t = s
  while (t && width(`${t}…`) > max) t = t.slice(0, -1)
  return `${t.trimEnd()}…`
}

/** Greedy word wrap into at most `lines` lines; the last one ends in an ellipsis if the text runs on. */
function wrap(g: CanvasRenderingContext2D, s: string, max: number, lines: number) {
  const out: string[] = []
  let cur = ''
  for (const word of s.split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word
    if (!cur || g.measureText(next).width <= max) cur = next
    else {
      out.push(cur)
      cur = word
    }
  }
  out.push(cur)
  if (out.length <= lines) return out
  // Too long: end the last line on a whole word, with an ellipsis.
  const words = out.slice(lines - 1).join(' ').split(' ')
  while (words.length > 1 && g.measureText(`${words.join(' ')}…`).width > max) words.pop()
  return [...out.slice(0, lines - 1), fit(g, `${words.join(' ').replace(/[\s,.:;]+$/, '')}…`, max)]
}

function picture(url: string) {
  return new Promise<HTMLImageElement | null>((done) => {
    if (!url) return done(null)
    const img = new Image()
    img.crossOrigin = 'anonymous' // GitHub serves avatars with CORS, so the canvas stays exportable
    img.onload = () => done(img)
    img.onerror = () => done(null)
    img.src = `${url}${url.includes('?') ? '&' : '?'}s=128`
  })
}
