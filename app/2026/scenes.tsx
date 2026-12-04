'use client'

import { animate, motion } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Wrapped2026 } from '@/lib/wrapped2026'
import * as F from './shapes'

const { HUMAN, AGENT } = F
export const NIGHT = '#0b0a0e'
export const PAPER = '#f3ede2'
const EASE = [0.16, 1, 0.3, 1] as const
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const n = (x: number) => x.toLocaleString('en-US')
const pct = (x: number) => `${Math.round(x * 100)}%`
const day = (d: string, opts: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' }) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' })
const and = (xs: string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(xs)

export type Build = (aspect: number) => F.Shape | Promise<F.Shape>
/** `intro` is the lead-in line shown alone for a moment before the scene's stat arrives. */
export type Scene = { id: string; dur: number; intro?: string; build: Build; el: ReactNode }

// ---------- type ----------

export function Label({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`text-[11px] font-medium uppercase tracking-[0.25em] sm:text-xs ${className}`}>{children}</p>
}

/** Captions arrive once the particles have mostly landed. */
export function In({ d = 0, className = '', children }: { d?: number; className?: string; children: ReactNode }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14, filter: 'blur(8px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ delay: 1.1 + d, duration: 0.9, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}

const Top = ({ children }: { children: ReactNode }) => <div className="absolute inset-x-[6vw] top-[8vh] flex flex-wrap items-baseline justify-between gap-3">{children}</div>
const Bottom = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`absolute inset-x-[6vw] bottom-[9vh] ${className}`}>{children}</div>
const H = 'serif text-[clamp(2.3rem,5.4vw,4.8rem)] leading-[0.98]'
const Fact = ({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) => (
  <div>
    <Label className="opacity-55">{label}</Label>
    <p className="serif mt-1 text-[clamp(1.6rem,3.2vw,2.8rem)] leading-none">{value}</p>
    {note && <p className="mt-1.5 text-xs opacity-75 sm:text-sm">{note}</p>}
  </div>
)

function Count({ to, d = 0 }: { to: number; d?: number }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    const c = animate(0, to, { delay: 1.1 + d, duration: 1.8, ease: EASE, onUpdate: (x) => setV(Math.round(x)) })
    return () => c.stop()
  }, [to, d])
  return <>{n(v)}</>
}

// ---------- the issue ----------

export function scenesFor(w: Wrapped2026, replay: () => void): Scene[] {
  const a = w.agents
  const share = a.share
  const year = w.total > 0
  const topDay = w.weekdays.indexOf(Math.max(...w.weekdays))
  const solo = Math.max(a.publicCommits - a.agentCommits, 0)
  const rows = [{ name: 'you, solo', commits: solo, agent: false }, ...a.breakdown.slice(0, 3).map((b) => ({ ...b, agent: true }))]
  const rowMax = Math.max(1, ...rows.map((r) => r.commits))

  const all: (Scene | false | null)[] = [
    {
      id: 'cover',
      dur: 6,
      build: (x) => F.swarm(share, x),
      el: (
        <>
          <Bottom>
            <In>
              <h1 className={H}>
                A year of code by <span style={{ color: HUMAN }}>@{w.login}</span>
                <br />
                and <span className="inline-block w-[4.5em] translate-y-[0.1em] border-b-[3px]" style={{ borderColor: AGENT }} />
              </h1>
            </In>
          </Bottom>
        </>
      ),
    },
    year && {
      id: 'total',
      dur: 7,
      intro: 'First: how often did you show up?',
      build: (x) => F.words(n(w.total), share, x, false),
      el: (
        <>
          <Bottom className="max-w-xl space-y-2 text-sm sm:text-base">
            <In><p>That&apos;s {w.perDay.toFixed(1)} a day, every day. You showed up on {w.activeDays} of them.</p></In>
            <In d={0.15}>
              <p className="opacity-75">
                {w.weekendShare >= 0.2 ? `${pct(w.weekendShare)} of it happened on weekends. Saturdays are a social construct.` : 'You mostly kept your weekends. Healthy. Suspicious, but healthy.'}
              </p>
            </In>
          </Bottom>
        </>
      ),
    },
    year && {
      id: 'ring',
      dur: 9,
      intro: 'Here\'s your whole year, one day at a time.',
      build: (x) => F.ring(w, x),
      el: (
        <>
          <Top>
            <In>
              <Label className="flex gap-4">
                <span><b style={{ color: HUMAN }}>●</b> you</span>
                <span><b style={{ color: AGENT }}>●</b> you + an agent</span>
              </Label>
            </In>
          </Top>
          <Bottom>
            <In className="grid grid-cols-3 gap-4">
              {w.busiest ? <Fact label="Busiest day" value={day(w.busiest.date)} note={`${w.busiest.count} contributions. What happened?`} /> : <span />}
              <Fact label="Longest run" value={`${w.streak.days} days`} note={`${day(w.streak.start, { month: 'short', day: 'numeric' })} → ${day(w.streak.end, { month: 'short', day: 'numeric' })}`} />
              <Fact label="Showed up" value={`${w.activeDays} days`} note={`out of ${w.calendar.length} so far`} />
            </In>
          </Bottom>
        </>
      ),
    },
    a.firstContact && {
      id: 'first',
      dur: 8,
      intro: 'Then, one day, something changed.',
      build: (x) => F.contact(x),
      el: (
        <>
          <Bottom className="space-y-4">
            <In><h2 className="serif text-[clamp(3rem,8vw,7rem)] leading-[0.9]">{day(a.firstContact.date)}.</h2></In>
            <In d={0.2}><p className="serif max-w-[24ch] text-[clamp(1.4rem,3vw,2.4rem)] italic leading-[1.1] opacity-90">The first time {a.firstContact.agent} signed one of your commits.</p></In>
            <In d={0.4} className="max-w-2xl space-y-3 text-xs sm:text-sm">
              <div className="border border-white/25 px-4 py-3 backdrop-blur-sm">
                <span className="opacity-55">{a.firstContact.repo} ›</span> {a.firstContact.subject}
              </div>
              <p className="opacity-75">{a.agentCommits > 1 ? `It was not the last. About ${n(a.agentCommits - 1)} more followed.` : 'It was also the last. One and done.'}</p>
            </In>
          </Bottom>
        </>
      ),
    },
    {
      id: 'share',
      dur: 10,
      intro: 'So who actually wrote your 2026?',
      build: (x) => F.helix(w, x),
      el: (
        <>
          <Bottom className="grid items-end gap-6 sm:grid-cols-[auto_1fr] sm:gap-12">
            <In>
              <p className="serif text-[clamp(4.5rem,12vw,10rem)] leading-[0.8]">
                <Count to={Math.round(share * 100)} />%
              </p>
              <p className="serif mt-3 max-w-[22ch] text-[clamp(1.2rem,2.4vw,1.9rem)] leading-[1.1]">
                {a.agentCommits ? (
                  <>of your public commits carry a second signature. <span className="italic opacity-75">The agents that signed their work, anyway.</span></>
                ) : (
                  <>of your public commits had an agent on them. <span className="italic opacity-75">In 2026. Every line by hand.</span></>
                )}
              </p>
            </In>
            <In d={0.4} className="w-full max-w-xl space-y-2 text-xs sm:text-sm">
              {rows.map((r, i) => (
                <div key={r.name} className="grid grid-cols-[6rem_1fr_3.5rem] items-center gap-3">
                  <span>{r.name}</span>
                  <div className="h-[3px] bg-white/10">
                    <motion.div
                      className="h-full"
                      style={{ background: r.agent ? AGENT : HUMAN, boxShadow: `0 0 12px ${r.agent ? AGENT : HUMAN}` }}
                      initial={{ width: 0 }}
                      animate={{ width: `${(r.commits / rowMax) * 100}%` }}
                      transition={{ delay: 1.8 + i * 0.12, duration: 1.2, ease: EASE }}
                    />
                  </div>
                  <span className="text-right tabular-nums">{n(r.commits)}</span>
                </div>
              ))}
              {a.topHuman && (
                <p className="pt-2 opacity-80">
                  Favourite human co-author: <b className="font-semibold">{a.topHuman.name}</b>, {n(a.topHuman.commits)} commits together.
                </p>
              )}
            </In>
          </Bottom>
        </>
      ),
    },
    year && {
      id: 'rhythm',
      dur: 7,
      intro: 'You had a favourite day of the week.',
      build: (x) => F.columns(w, x),
      el: (
        <>
          <Bottom>
            <In><h2 className={H}>You&apos;re a <span className="italic" style={{ color: HUMAN }}>{DAYS[topDay]}</span> person.</h2></In>
            <In d={0.2}><p className="mt-3 text-sm opacity-80 sm:text-base">{pct(w.weekdays[topDay] / Math.max(w.total, 1))} of your contributions landed on a {DAYS[topDay]}. That&apos;s the tall one.</p></In>
          </Bottom>
        </>
      ),
    },
    w.languages.length > 0 && {
      id: 'stack',
      dur: 7,
      intro: 'One language did most of the talking.',
      build: (x) => F.words(w.languages[0].name, share, x),
      el: (
        <>
          <Bottom>
            <In><p className="text-sm opacity-80 sm:text-base">{pct(w.languages[0].share)} of your 2026 commits were set in {w.languages[0].name}.</p></In>
            <In d={0.2} className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
              {w.languages.slice(1).map((l) => (
                <span key={l.name} className="serif text-[clamp(1.4rem,2.8vw,2.2rem)]">
                  {l.name} <span className="font-[family-name:var(--font-plex)] text-xs opacity-60">{pct(l.share)}</span>
                </span>
              ))}
            </In>
          </Bottom>
        </>
      ),
    },
    w.repos.length > 0 && {
      id: 'contents',
      dur: 8,
      intro: 'Some repos got more of you than others.',
      build: (x) => F.platters(w, x),
      el: (
        <>
          <Bottom className="w-auto max-w-[min(88vw,36rem)]">
            <ol>
              {w.repos.map((r, i) => (
                <In key={r.name} d={i * 0.1}>
                  <li className="flex items-baseline gap-3 py-[0.6vh]">
                    <span className="w-6 shrink-0 text-xs tabular-nums opacity-60">{String(i + 1).padStart(2, '0')}</span>
                    <span className={`serif min-w-0 truncate leading-[1.05] ${i === 0 ? 'text-[clamp(2rem,4.6vw,3.6rem)] italic' : 'text-[clamp(1.3rem,2.6vw,2rem)]'}`} style={i === 0 ? { color: HUMAN } : undefined}>
                      {r.name}
                    </span>
                    <span className="mb-[0.3em] min-w-6 flex-1 border-b border-dotted border-white/35" />
                    <span className="whitespace-nowrap text-xs tabular-nums">{n(r.commits)}</span>
                  </li>
                </In>
              ))}
            </ol>
          </Bottom>
        </>
      ),
    },
    w.messages.topWord && {
      id: 'messages',
      dur: 9,
      intro: 'We read your commit messages.',
      build: (x) => F.words(`“${w.messages.topWord!.word}”`, share, x),
      el: (
        <>
          <Bottom>
            <In><h2 className={H}>Your favourite word.</h2></In>
            <In d={0.25} className="mt-5 grid gap-5 sm:grid-cols-3">
              <Fact label="Opens" value={`${w.messages.topWord.count} commits`} note={`of your last ${w.messages.sample}`} />
              {w.messages.shortest && <Fact label="Shortest message" value={`“${w.messages.shortest}”`} note="Poetry, really." />}
              {w.messages.agentVerbosity !== null && (
                <Fact label="Agent verbosity" value={`${w.messages.agentVerbosity.toFixed(1)}×`} note="longer when an agent co-wrote it. Someone's chatty." />
              )}
            </In>
          </Bottom>
        </>
      ),
    },
    {
      id: 'ship',
      dur: 7,
      intro: 'And then you shipped.',
      build: (x) => F.burst(w, x),
      el: (
        <>
          <Bottom>
            <div className="grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-4">
              {([['pull requests', w.ship.prs], ['reviews', w.ship.reviews], ['issues', w.ship.issues], ['new repos', w.ship.newRepos]] as const).map(([label, v], i) => (
                <In key={label} d={i * 0.1}>
                  <p className="serif text-[clamp(3rem,7vw,6rem)] leading-[0.85]"><Count to={v} d={i * 0.1} /></p>
                  <Label className="mt-2 opacity-70">{label}</Label>
                </In>
              ))}
            </div>
            <In d={0.6}>
              <p className="serif mt-6 max-w-[34ch] text-[clamp(1.2rem,2.4vw,1.9rem)] italic leading-tight opacity-90">
                {w.ship.reviews > w.ship.prs ? 'You reviewed more than you opened. Welcome to 2026, where the job is reading.' : 'More pull requests than reviews. Somebody has a queue with your name on it.'}
              </p>
            </In>
          </Bottom>
        </>
      ),
    },
    !!w.avatarUrl && {
      id: 'portrait',
      dur: 7,
      intro: 'Before the big reveal, a portrait.',
      build: (x) => F.portraitOf(w, x, x < 0.85 ? 0.4 : 0.58, x < 0.85 ? 0.16 : 0.1),
      el: (
        <>
          <Bottom>
            <In><h2 className={H}>You, rebuilt in particles.</h2></In>
            <In d={0.2}><p className="mt-3 text-sm opacity-80 sm:text-base">Brightness became depth. Move through it.</p></In>
          </Bottom>
        </>
      ),
    },
    {
      id: 'archetype',
      dur: 9,
      intro: 'All of that adds up to one thing.',
      build: (x) => F.figure(w, x),
      el: (
        <>
          <Bottom className="max-w-[min(88vw,40rem)]">
            <In>
              <h2
                className="serif bg-clip-text pb-2 text-[clamp(3.4rem,8vw,7.5rem)] italic leading-[0.9] text-transparent"
                style={{ textShadow: 'none', backgroundImage: `linear-gradient(90deg, ${HUMAN}, ${a.agentCommits ? AGENT : HUMAN})` }}
              >
                {w.archetype.name}
              </h2>
            </In>
            <In d={0.25}><p className="serif mt-2 max-w-[26ch] text-[clamp(1.3rem,2.6vw,2.1rem)] leading-[1.1]">{w.archetype.line}</p></In>
          </Bottom>
        </>
      ),
    },
    {
      id: 'colophon',
      dur: 0,
      intro: 'Here\'s your year, on one card.',
      build: (x) => F.figure(w, x, cardGeometry().figure),
      el: <Colophon w={w} onReplay={replay} />,
    },
  ]
  return all.filter((s): s is Scene => !!s)
}

// ---------- the share card ----------

/**
 * A 4:5 poster (Instagram portrait). Laid out on a 420px-wide grid and scaled, so the export matches the screen.
 * The particle figure shows through the card's window; both read these numbers.
 */
function cardGeometry() {
  const vh = window.innerHeight
  const W = Math.min(window.innerWidth * 0.88, vh * 0.58, 440)
  const k = W / 420
  const top = Math.max(vh * 0.07, 36)
  const pad = 27 * k
  const head = 56 * k // header strip, pad included
  const win = { w: W - pad * 2, h: 180 * k }
  return { W, H: W * 1.25, k, top, pad, head, win, figure: { w: win.w / vh, h: win.h / vh, offsetY: 0.5 - (top + head + win.h / 2) / vh } }
}

function Colophon({ w, onReplay }: { w: Wrapped2026; onReplay: () => void }) {
  const card = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const footer = useRef<HTMLDivElement>(null)
  const avatar = useRef<HTMLImageElement>(null)
  const handle = useRef<HTMLSpanElement>(null)
  const [saving, setSaving] = useState(false)
  const [g] = useState(cardGeometry)
  const u = (px: number) => px * g.k
  const agents = w.agents.breakdown.slice(0, 2).map((b) => b.name)
  const solid = { background: NIGHT }
  const stats: [string, string][] = [
    ['Contributions', n(w.total)],
    ['Agent share', pct(w.agents.share)],
    ['Co-authored with', agents.length ? and(agents) : 'No one'],
    ['Typeset in', w.languages[0]?.name ?? '—'],
  ]

  // Freeze what the particles are doing behind the window into the card, then render the card to a PNG.
  const save = async () => {
    const field = document.querySelector<HTMLCanvasElement>('[data-field] canvas')
    if (!card.current || !frame.current || !field) return
    setSaving(true)
    const snap = document.createElement('img')
    try {
      const r = frame.current.getBoundingClientRect()
      const fr = field.getBoundingClientRect()
      const k = field.width / fr.width
      const crop = document.createElement('canvas')
      crop.width = Math.round(r.width * k)
      crop.height = Math.round(r.height * k)
      const ctx = crop.getContext('2d')!
      ctx.fillStyle = NIGHT
      ctx.fillRect(0, 0, crop.width, crop.height)
      ctx.drawImage(field, (r.left - fr.left) * k, (r.top - fr.top) * k, crop.width, crop.height, 0, 0, crop.width, crop.height)
      snap.src = crop.toDataURL()
      snap.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'
      frame.current.appendChild(snap)
      await snap.decode()
      const { default: html2canvas } = await import('html2canvas')
      // html2canvas can place text a few pixels low (it measures font metrics before the font loads), which shows
      // next to the round avatar. So the avatar row is left out of its render and drawn here from the real layout.
      const scale = 1080 / g.W
      if (footer.current) footer.current.style.visibility = 'hidden'
      let out: HTMLCanvasElement
      try {
        out = await html2canvas(card.current, { backgroundColor: NIGHT, scale, useCORS: true })
      } finally {
        if (footer.current) footer.current.style.visibility = ''
      }
      const pen = out.getContext('2d')!
      pen.setTransform(1, 0, 0, 1, 0, 0)
      const origin = card.current.getBoundingClientRect()
      const at = (r: DOMRect) => ({ x: (r.left - origin.left) * scale, y: (r.top - origin.top) * scale, w: r.width * scale })
      if (avatar.current?.complete && avatar.current.naturalWidth) {
        const b = at(avatar.current.getBoundingClientRect())
        pen.save()
        pen.beginPath()
        pen.arc(b.x + b.w / 2, b.y + b.w / 2, b.w / 2, 0, Math.PI * 2)
        pen.clip()
        pen.drawImage(avatar.current, b.x, b.y, b.w, b.w)
        pen.restore()
      }
      if (handle.current) {
        const range = document.createRange()
        range.selectNodeContents(handle.current)
        const t = at(range.getBoundingClientRect())
        const cs = getComputedStyle(handle.current)
        pen.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * scale}px ${cs.fontFamily}`
        pen.letterSpacing = `${parseFloat(cs.letterSpacing) * scale}px`
        pen.fillStyle = cs.color
        pen.textBaseline = 'alphabetic'
        const text = handle.current.textContent ?? ''
        pen.fillText(text, t.x, t.y + pen.measureText(text).fontBoundingBoxAscent)
      }
      const a = document.createElement('a')
      a.href = out.toDataURL('image/png')
      a.download = `co-authored-2026-${w.login}.png`
      a.click()
    } finally {
      snap.remove()
      setSaving(false)
    }
  }

  return (
    <div className="absolute inset-0 flex flex-col items-center" style={{ paddingTop: g.top }}>
      <motion.div
        ref={card}
        data-nav="off"
        className="relative flex flex-col"
        style={{ width: g.W, height: g.H, color: PAPER, boxShadow: '0 0 0 1px rgba(243,237,226,0.16)' }}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.2, duration: 1, ease: EASE }}
      >
        {/* Explicit line heights and zero letter-spacing: html2canvas draws spaced text glyph by glyph and loses kerning. */}
        <div className="flex items-end justify-between" style={{ ...solid, height: g.head, padding: `0 ${g.pad}px ${u(12)}px` }}>
          <span className="serif italic" style={{ fontSize: u(21), lineHeight: 1, letterSpacing: 0 }}>Co-Authored</span>
          <span className="uppercase" style={{ fontSize: u(8.5), lineHeight: 1, letterSpacing: '0.25em', color: '#8f8a83' }}>GitHub Wrapped 2026</span>
        </div>
        <div className="flex" style={{ height: g.win.h }}>
          <div style={{ ...solid, width: g.pad }} />
          <div ref={frame} className="relative flex-1 overflow-hidden" />
          <div style={{ ...solid, width: g.pad }} />
        </div>
        <div className="flex flex-1 flex-col" style={{ ...solid, padding: `${u(20)}px ${g.pad}px ${u(22)}px` }}>
          <p className="serif italic" style={{ fontSize: u(36), lineHeight: 1.05, letterSpacing: 0, color: w.agents.agentCommits ? AGENT : HUMAN }}>
            {w.archetype.name}
          </p>
          <p className="serif" style={{ fontSize: u(14.5), lineHeight: 1.3, letterSpacing: 0, marginTop: u(9), opacity: 0.85 }}>
            {w.archetype.line}
          </p>
          <div className="grid grid-cols-2" style={{ marginTop: u(16), marginBottom: u(14), columnGap: u(18), rowGap: u(14) }}>
            {stats.map(([label, v]) => (
              <div key={label} style={{ borderTop: '1px solid rgba(243,237,226,0.14)', paddingTop: u(8) }}>
                <p className="uppercase" style={{ fontSize: u(8.5), lineHeight: 1.2, letterSpacing: '0.2em', color: '#8f8a83' }}>{label}</p>
                <p className="serif" style={{ fontSize: u(20), lineHeight: 1.15, letterSpacing: 0, marginTop: u(5) }}>{v}</p>
              </div>
            ))}
          </div>
          <div ref={footer} className="mt-auto flex items-center" style={{ gap: u(8), fontSize: u(10), lineHeight: 'normal', letterSpacing: '0.12em' }}>
            {w.avatarUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img ref={avatar} src={`${w.avatarUrl}${w.avatarUrl.includes('?') ? '&' : '?'}s=64`} crossOrigin="anonymous" alt="" className="rounded-full" style={{ width: u(22), height: u(22) }} />
            )}
            <span ref={handle}>@{w.login}</span>
          </div>
        </div>
      </motion.div>
      <In d={0.8}>
        <div data-nav="off" className="flex flex-wrap justify-center gap-3 text-[11px] uppercase tracking-[0.2em]" style={{ marginTop: '2.4vh' }}>
          <button onClick={save} disabled={saving} className="px-5 py-3 disabled:opacity-60" style={{ background: PAPER, color: NIGHT }}>
            {saving ? 'Saving…' : 'Save image'}
          </button>
          <button onClick={onReplay} className="border border-white/40 px-5 py-3">Watch again</button>
        </div>
      </In>
    </div>
  )
}
