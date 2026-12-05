'use client'

import { animate, motion } from 'framer-motion'
import { useEffect, useState, type ReactNode } from 'react'
import type { Wrapped2026 } from '@/lib/wrapped2026'
import { deliver } from './deliver'
import { cardImage, titleSize, valueSize } from './card'
import * as F from './shapes'

const { HUMAN, AGENT } = F
export const NIGHT = '#141118'
export const PAPER = '#f3ede2'
const EASE = [0.16, 1, 0.3, 1] as const
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const n = (x: number) => x.toLocaleString('en-US')
const pct = (x: number) => `${Math.round(x * 100)}%`
const day = (d: string, opts: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' }) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' })
const short = { month: 'short', day: 'numeric' } as const
const and = (xs: string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(xs)
/** Shorten to `max` characters with an ellipsis, on a word boundary when there is one nearby. */
const clip = (s: string, max: number) => {
  if (s.length <= max) return s
  const cut = s.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.:;]+$/, '')}…`
}
type Stat = [label: string, value: string]
const facts = (...xs: (Stat | false | null)[]) => xs.filter((x): x is Stat => !!x)

export type Build = (aspect: number) => F.Shape | Promise<F.Shape>
/** A slide's share card: the finale's card, with its own words under the window. `art`: a wide window's own shape. */
export type CardText = { title: string; line: string; stats: Stat[]; color?: string; art?: Build }
/** `intro` is the lead-in line shown alone for a moment before the scene's stat arrives. */
export type Scene = { id: string; dur: number; intro?: string; build: Build; el: ReactNode; card?: CardText }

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

const Top = ({ children }: { children: ReactNode }) => <div className="absolute inset-x-[6vw] top-[calc(3.2vh+56px)] flex flex-wrap items-baseline justify-between gap-3">{children}</div>
const Bottom = ({ children, className = '' }: { children: ReactNode; className?: string }) => <div className={`absolute inset-x-[6vw] bottom-[9vh] ${className}`}>{children}</div>
const H = 'serif text-[clamp(2.3rem,5.4vw,4.8rem)] leading-[0.98]'
const Fact = ({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) => (
  <div>
    <Label className="opacity-70">{label}</Label>
    <p className="serif mt-1 text-[clamp(1.6rem,3.2vw,2.8rem)] leading-none">{value}</p>
    {note && <p className="mt-1.5 text-xs opacity-85 sm:text-sm [@media(max-height:700px)]:hidden">{note}</p>}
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
  const agents = a.breakdown.slice(0, 2).map((b) => b.name)
  const lowDay = w.weekdays.indexOf(Math.min(...w.weekdays))
  const remark =
    w.ship.reviews > w.ship.prs ? 'You reviewed more than you opened. Welcome to 2026, where the job is reading.'
    : w.ship.prs > w.ship.reviews ? 'More pull requests than reviews. Somebody has a queue with your name on it.'
    : 'As many reviews as pull requests. Perfectly balanced.'
  const finale: CardText = {
    title: w.archetype.name,
    line: w.archetype.line,
    color: a.agentCommits ? AGENT : HUMAN,
    stats: [['Contributions', n(w.total)], ['Agent share', pct(share)], ['Co-authored with', agents.length ? and(agents) : 'No one'], ['Typeset in', w.languages[0]?.name ?? '—']],
  }

  const all: (Scene | false | null)[] = [
    {
      id: 'cover',
      dur: 6,
      build: (x) => F.swarm(share, x),
      card: {
        title: 'A year of code.',
        line: agents.length ? `By @${w.login}, with ${and(agents)}.` : `By @${w.login}. Every line by hand.`,
        stats: [['Contributions', n(w.total)], ['Days you showed up', n(w.activeDays)], ['Agent share', pct(share)], ['Longest streak', `${w.streak.days} days`]],
      },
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
      card: {
        title: `${n(w.total)} contributions`,
        line: `${w.perDay.toFixed(1)} a day, every day of 2026.`,
        stats: facts(['Days you showed up', n(w.activeDays)], ['On weekends', pct(w.weekendShare)], !!w.busiest && ['Busiest day', day(w.busiest.date)], ['Longest streak', `${w.streak.days} days`]),
      },
      el: (
        <>
          <Bottom>
            <In><h2 className={H}>contributions in 2026.</h2></In>
            <In d={0.25} className="mt-5 flex gap-12">
              <Fact label="A day, every day" value={w.perDay.toFixed(1)} />
              <Fact label="On weekends" value={pct(w.weekendShare)} />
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
      card: {
        title: day(a.firstContact.date),
        line: `The first time ${a.firstContact.agent} signed one of your commits: “${clip(a.firstContact.subject, 60)}”`,
        color: AGENT,
        stats: [['Co-author', a.firstContact.agent], ['Repo', clip(a.firstContact.repo, 18)], ['Since then', a.agentCommits > 1 ? `${n(a.agentCommits - 1)} more` : 'None yet'], ['Agent share', pct(share)]],
      },
      el: (
        <>
          <Bottom className="space-y-4">
            <In><h2 className="serif text-[clamp(3rem,8vw,7rem)] leading-[0.9]">{day(a.firstContact.date)}.</h2></In>
            <In d={0.2}><p className="serif max-w-[24ch] text-[clamp(1.4rem,3vw,2.4rem)] italic leading-[1.1] opacity-90">The first time {a.firstContact.agent} signed one of your commits.</p></In>
            <In d={0.4} className="max-w-2xl space-y-3 text-xs sm:text-sm">
              <div className="border border-white/25 px-4 py-3 backdrop-blur-sm">
                <span className="opacity-70">{a.firstContact.repo} ›</span> {a.firstContact.subject}
              </div>
              <p className="opacity-85">{a.agentCommits > 1 ? `It was not the last. About ${n(a.agentCommits - 1)} more followed.` : 'It was also the last. One and done.'}</p>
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
      card: {
        title: pct(share),
        line: a.agentCommits ? 'of your public commits carry a second signature. (The agents that signed their work, anyway.)' : 'of your public commits had an agent on them. (In 2026. Every line by hand.)',
        color: a.agentCommits ? AGENT : HUMAN,
        stats: rows.map((r) => [clip(r.name, 20), n(r.commits)]),
      },
      el: (
        <>
          <Bottom className="grid items-end gap-6 sm:grid-cols-[auto_1fr] sm:gap-12">
            <In>
              <p className="serif text-[clamp(4.5rem,12vw,10rem)] leading-[0.8]">
                <Count to={Math.round(share * 100)} />%
              </p>
              <p className="serif mt-3 max-w-[30ch] text-[clamp(1.2rem,2.4vw,1.9rem)] leading-[1.15]">
                {a.agentCommits ? 'of your public commits carry a second signature.' : 'of your public commits had an agent on them.'}
              </p>
              <p className="serif mt-1.5 text-[clamp(1rem,1.9vw,1.5rem)] italic leading-[1.15] opacity-70">
                {a.agentCommits ? '(The agents that signed their work, anyway.)' : '(In 2026. Every line by hand.)'}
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
                <p className="pt-2 opacity-80 [@media(max-height:700px)]:hidden">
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
      card: {
        title: `A ${DAYS[topDay]} person.`,
        line: `${pct(w.weekdays[topDay] / Math.max(w.total, 1))} of your contributions landed on a ${DAYS[topDay]}.`,
        stats: facts(['Quietest day', DAYS[lowDay]], ['On weekends', pct(w.weekendShare)], !!w.busiest && ['Busiest date', day(w.busiest.date)], !!w.busiest && ['That day', `${n(w.busiest.count)} contributions`]),
      },
      el: (
        <>
          <Bottom>
            <In><h2 className={H}>You&apos;re a <span className="italic" style={{ color: HUMAN }}>{DAYS[topDay]}</span> person.</h2></In>
            <In d={0.2}><p className="mt-3 text-sm opacity-80 sm:text-base">{pct(w.weekdays[topDay] / Math.max(w.total, 1))} of your contributions landed on a {DAYS[topDay]}.</p></In>
          </Bottom>
        </>
      ),
    },
    w.languages.length > 0 && {
      id: 'stack',
      dur: 7,
      intro: 'One language did most of the talking.',
      build: (x) => F.words(w.languages[0].name, share, x),
      card: {
        title: clip(w.languages[0].name, 28),
        line: `${pct(w.languages[0].share)} of your 2026 commits were set in ${w.languages[0].name}.`,
        stats: w.languages.slice(1, 5).map((l) => [clip(l.name, 20), pct(l.share)]),
      },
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
      card: {
        title: clip(w.repos[0].name, 28),
        line: `${n(w.repos[0].commits)} commits. ${w.repos.length > 1 ? 'More of you than any other repo.' : 'All of you went here.'}`,
        stats: w.repos.slice(1, 5).map((r) => [clip(r.name, 20), n(r.commits)]),
      },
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
      card: {
        title: `“${clip(w.messages.topWord.word, 18)}”`,
        line: `Your favourite word. It opens ${w.messages.topWord.count} of your last ${w.messages.sample} commits.`,
        stats: facts(!!w.messages.shortest && ['Shortest message', `“${clip(w.messages.shortest, 15)}”`], w.messages.agentVerbosity !== null && ['Agent messages', `${w.messages.agentVerbosity.toFixed(1)}× longer`]),
      },
      el: (
        <>
          <Bottom className="max-w-2xl">
            <In><h2 className={H}>Your favourite word.</h2></In>
            <In d={0.25} className="mt-4 space-y-1.5 text-sm opacity-90 sm:text-base">
              <p>
                It opens <b className="font-semibold">{w.messages.topWord.count}</b> of your last {w.messages.sample} commits.
              </p>
              {w.messages.shortest && <p>Your shortest message: “{w.messages.shortest}”</p>}
              {w.messages.agentVerbosity !== null && (
                <p>
                  Messages an agent co-wrote ran <b className="font-semibold">{w.messages.agentVerbosity.toFixed(1)}×</b> longer than yours.
                </p>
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
      card: {
        title: 'Shipped.',
        line: remark,
        stats: [['Pull requests', n(w.ship.prs)], ['Reviews', n(w.ship.reviews)], ['Issues', n(w.ship.issues)], ['New repos', n(w.ship.newRepos)]],
      },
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
                {remark}
              </p>
            </In>
          </Bottom>
        </>
      ),
    },
    year && {
      id: 'graph',
      dur: 11,
      intro: "Now the part you've been waiting for: your graph.",
      build: (x) => F.graph(w, x),
      card: {
        title: `${n(w.activeDays)} squares lit up.`,
        art: () => ({ ...F.graph(w, 0.5), tilt: [0, 0, 0], size: 2.6 }), // Jan–Jun over Jul–Dec, flat, as on phones: bigger squares
        line: `Out of ${w.calendar.length} days so far: ${pct(w.activeDays / Math.max(w.calendar.length, 1))} of your year in colour.`,
        stats: facts(['Commits', n(w.commits)], ['Longest streak', `${w.streak.days} days`], !!w.bestWeek && ['Best week', `${n(w.bestWeek.count)} contributions`], !!w.bestMonth && ['Greenest month', MONTHS[w.bestMonth.month]]),
      },
      el: (
        <>
          <Top>
            <In>
              <Label className="flex gap-4">
                <span><b style={{ color: HUMAN }}>■</b> you</span>
                <span><b style={{ color: AGENT }}>■</b> you + an agent</span>
              </Label>
            </In>
          </Top>
          <Bottom>
            <In d={1.6}>
              <h2 className={H}>
                <span style={{ color: HUMAN }}>{n(w.activeDays)}</span> squares lit up.
              </h2>
            </In>
            <In d={1.8}><p className="mt-2 text-sm opacity-85 sm:text-base">Out of {w.calendar.length} days so far. That&apos;s {pct(w.activeDays / Math.max(w.calendar.length, 1))} of your year in colour.</p></In>
            <In d={2.1} className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
              <Fact label="Commits" value={n(w.commits)} note={`${(w.commits / Math.max(w.activeDays, 1)).toFixed(1)} per green day`} />
              <Fact label="Longest streak" value={`${w.streak.days} days`} note={`${day(w.streak.start, short)} → ${day(w.streak.end, short)}`} />
              {w.bestWeek && <Fact label="Best week" value={`${n(w.bestWeek.count)}`} note={`contributions, ${day(w.bestWeek.start, short)} → ${day(w.bestWeek.end, short)}`} />}
              {w.bestMonth && <Fact label="Greenest month" value={MONTHS[w.bestMonth.month]} note={`${n(w.bestMonth.count)} contributions`} />}
            </In>
          </Bottom>
        </>
      ),
    },
    {
      id: 'archetype',
      dur: 9,
      intro: 'All of that adds up to one thing.',
      build: (x) => F.figure(w, x),
      card: finale,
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
      build: () => {
        const g = cardGeometry()
        const s = F.inWindow(F.figure(w, g.win.w / g.win.h), g.figure.w, g.figure.h)
        return { ...s, offset: [0, g.figure.offsetY], size: 2.6, rock: 0.2 }
      },
      el: <Colophon w={w} text={finale} onReplay={replay} />,
    },
  ]
  // No card goes out with an empty stats grid: top sparse ones up with the year's headline numbers.
  const headline = facts(['Contributions', n(w.total)], ['Agent share', pct(share)], ['Longest streak', `${w.streak.days} days`])
  return all
    .filter((s): s is Scene => !!s)
    .map((s) => (!s.card || s.card.stats.length >= 2 ? s : { ...s, card: { ...s.card, stats: [...s.card.stats, ...headline.filter(([l]) => !s.card!.stats.some(([m]) => m === l))].slice(0, 2) } }))
}

// ---------- the share card ----------

/**
 * A 4:5 poster (Instagram portrait), laid out on a 420-unit grid and scaled to the screen; card.ts draws the saved
 * image on the same grid. The particle figure shows through the card's window; both read these numbers.
 */
function cardGeometry() {
  const vh = window.innerHeight
  const W = Math.min(window.innerWidth * 0.88, vh * 0.58, 440)
  const k = W / 420
  const top = Math.max(84, (vh - W * 1.25 - 72) / 2) // centred with its buttons, never under the top controls
  const pad = 27 * k
  const head = 56 * k // header strip, pad included
  const win = { w: W - pad * 2, h: 180 * k }
  return { W, H: W * 1.25, k, top, pad, head, win, figure: { w: win.w / vh, h: win.h / vh, offsetY: 0.5 - (top + head + win.h / 2) / vh } }
}

/** The finale: your card, on screen, with the particles showing through its window. Saving draws it afresh (card.ts). */
function Colophon({ w, text, onReplay }: { w: Wrapped2026; text: CardText; onReplay: () => void }) {
  const [saving, setSaving] = useState(false)
  const [g] = useState(cardGeometry)
  const u = (px: number) => px * g.k
  const solid = { background: NIGHT }

  const save = async () => {
    setSaving(true)
    try {
      await deliver(await cardImage(w, text, (x) => F.figure(w, x)), `co-authored-2026-${w.login}.png`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="absolute inset-0 flex flex-col items-center" style={{ paddingTop: g.top }}>
      <motion.div
        data-nav="off"
        className="relative flex flex-col"
        style={{ width: g.W, height: g.H, color: PAPER, boxShadow: '0 0 0 1px rgba(243,237,226,0.16)' }}
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1.2, duration: 1, ease: EASE }}
      >
        {/* Every size here is in card units and mirrored in card.ts, so the saved image matches this card. */}
        <div className="flex items-end justify-between" style={{ ...solid, height: g.head, padding: `0 ${g.pad}px ${u(12)}px` }}>
          <span className="serif italic" style={{ fontSize: u(21), lineHeight: 1, letterSpacing: 0 }}>Co-Authored</span>
          <span className="uppercase" style={{ fontSize: u(8.5), lineHeight: 1, letterSpacing: '0.25em', color: '#8f8a83' }}>GitHub Wrapped 2026</span>
        </div>
        <div className="flex" style={{ height: g.win.h }}>
          <div style={{ ...solid, width: g.pad }} />
          <div className="flex-1" />
          <div style={{ ...solid, width: g.pad }} />
        </div>
        <div className="flex flex-1 flex-col" style={{ ...solid, padding: `${u(20)}px ${g.pad}px ${u(22)}px` }}>
          {/* Fixed slots (one title line, two text lines), the same as every slide's saved card in card.ts. */}
          <div className="flex items-end" style={{ height: u(38) }}>
            <p className="serif italic" style={{ fontSize: u(titleSize(text.title)), lineHeight: 1.05, letterSpacing: 0, whiteSpace: 'nowrap', color: text.color ?? HUMAN }}>
              {text.title}
            </p>
          </div>
          <p className="serif overflow-hidden" style={{ fontSize: u(14.5), lineHeight: 1.3, height: u(14.5 * 1.3 * 2), letterSpacing: 0, marginTop: u(9), opacity: 0.85 }}>
            {text.line}
          </p>
          <div className="grid grid-cols-2" style={{ marginTop: u(16), marginBottom: u(14), columnGap: u(18), rowGap: u(14) }}>
            {text.stats.slice(0, 4).map(([label, v]) => (
              <div key={label} className="min-w-0 overflow-hidden" style={{ borderTop: '1px solid rgba(243,237,226,0.14)', paddingTop: u(8) }}>
                <p className="uppercase" style={{ fontSize: u(8.5), lineHeight: 1.2, letterSpacing: '0.2em', color: '#8f8a83', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</p>
                <p className="serif" style={{ fontSize: u(valueSize(v)), lineHeight: `${u(23)}px`, letterSpacing: 0, marginTop: u(5), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{v}</p>
              </div>
            ))}
          </div>
          <div className="mt-auto flex items-center" style={{ gap: u(8), fontSize: u(10), lineHeight: 'normal', letterSpacing: '0.12em' }}>
            {w.avatarUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`${w.avatarUrl}${w.avatarUrl.includes('?') ? '&' : '?'}s=64`} crossOrigin="anonymous" alt="" className="rounded-full" style={{ width: u(22), height: u(22) }} />
            )}
            <span>@{w.login}</span>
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
