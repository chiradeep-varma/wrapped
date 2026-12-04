'use client'

import { AnimatePresence, motion, MotionConfig } from 'framer-motion'
import dynamic from 'next/dynamic'
import { useRouter, useSearchParams } from 'next/navigation'
import { createContext, Suspense, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Wrapped2026 } from '@/lib/wrapped2026'
import { In, Label, scenesFor, type Build, type Scene } from './scenes'
import * as F from './shapes'

const Field = dynamic(() => import('./field'), { ssr: false })
const SetShape = createContext<(s: F.Shape) => void>(() => {})

export default function Page() {
  const [shape, setShape] = useState<F.Shape | null>(null)
  return (
    <SetShape.Provider value={setShape}>
      <Field shape={shape} />
      <Suspense fallback={null}>
        <Edition />
      </Suspense>
    </SetShape.Provider>
  )
}

function Edition() {
  const params = useSearchParams()
  const user = params.get('user')
  if (user) return <Story key={user} query={`user=${encodeURIComponent(user)}`} />
  return <Landing />
}

// Settled window size; shapes are rebuilt to fit when it changes.
let resizeTimer: ReturnType<typeof setTimeout> | undefined
const useViewport = () =>
  useSyncExternalStore(
    (cb) => {
      const on = () => {
        clearTimeout(resizeTimer)
        resizeTimer = setTimeout(cb, 250)
      }
      window.addEventListener('resize', on)
      return () => window.removeEventListener('resize', on)
    },
    () => `${innerWidth}x${innerHeight}`,
    () => '1440x900',
  )

/** Ask the field for a new arrangement whenever `key` (or the window) changes. */
function useShape(build: Build, key: string) {
  const set = useContext(SetShape)
  const viewport = useViewport()
  useEffect(() => {
    let live = true
    const [vw, vh] = viewport.split('x').map(Number)
    Promise.resolve(build(vw / vh)).then((s) => live && set(s))
    return () => {
      live = false
    }
    // `key` stands in for everything `build` closes over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, viewport, set])
}

// ---------- the front door ----------

function Landing() {
  const router = useRouter()
  const [name, setName] = useState('')
  const login = name.trim().replace(/^@/, '')
  useShape(async (x) => ({ ...(await F.words(x < 0.85 ? 'Co-\nAuthored' : 'Co-Authored', -1, x)), offset: [0, x < 0.85 ? 0.2 : 0.17] }), 'landing')

  return (
    <main className="captions fixed inset-0 flex flex-col justify-between px-[6vw] py-[6vh]">
      <header>
        <In d={-0.8}><Label>GitHub Wrapped 2026</Label></In>
      </header>
      <h1 className="sr-only">Co-Authored: GitHub Wrapped 2026</h1>

      <div className="mt-auto space-y-6 pb-[4vh]">
        <In>
          <p className="serif max-w-[22ch] text-[clamp(1.7rem,3.6vw,3rem)] leading-[1.05]">
            The year you stopped <span className="italic" style={{ color: F.HUMAN }}>coding alone</span>.
          </p>
        </In>
        <In d={0.25}>
          <form
            className="w-full max-w-3xl"
            onSubmit={(e) => {
              e.preventDefault()
              if (login) router.push(`/2026?user=${encodeURIComponent(login)}`)
            }}
          >
            <label className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[clamp(0.95rem,1.7vw,1.2rem)]">
              <span className="opacity-55">$ git log --author=</span>
              <input
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="your-username"
                aria-label="GitHub username"
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                className="min-w-[10ch] flex-1 border-b border-white/40 bg-transparent py-1 outline-none placeholder:text-white/30 focus:border-white"
                style={{ caretColor: F.HUMAN }}
              />
              <span className="opacity-55">--since=2026</span>
            </label>
            <button type="submit" disabled={!login} className="mt-6 bg-[#f3ede2] px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-[#0b0a0e] transition-opacity disabled:opacity-30">
              Wrap my year ↵
            </button>
          </form>
        </In>
      </div>

    </main>
  )
}

// ---------- waiting & failing ----------

const WAIT_LINES = ['Waking the swarm', 'Reading a year of git log', 'Looking for co-authors', 'Judging your commit messages, gently', 'Counting the spikes']

function Waiting() {
  const [k, setK] = useState(0)
  useShape((x) => F.swarm(0.4, x, true), 'waiting')
  useEffect(() => {
    const t = setInterval(() => setK((v) => (v + 1) % WAIT_LINES.length), 1500)
    return () => clearInterval(t)
  }, [])
  return (
    <main className="captions fixed inset-x-0 bottom-[12vh] flex justify-center" aria-busy>
      <Label>{WAIT_LINES[k]}…</Label>
    </main>
  )
}

function Jam({ message }: { message: string }) {
  useShape((x) => F.swarm(0, x), 'jam')
  return (
    <main className="captions fixed inset-x-[8vw] bottom-[10vh] space-y-6">
      <Label>Something went sideways</Label>
      <h1 className="serif max-w-[22ch] text-[clamp(2rem,5vw,4rem)] italic leading-[1]">{message}</h1>
      <a href="/2026" className="inline-block text-[11px] uppercase tracking-[0.2em] underline underline-offset-4">← Try another name</a>
    </main>
  )
}

// ---------- the story ----------

function Story({ query }: { query: string }) {
  const [w, setW] = useState<Wrapped2026 | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/wrapped/2026?${query}`)
      .then(async (r) => {
        const json = await r.json()
        if (r.ok) setW(json)
        else setError(json.error ?? 'Something went sideways.')
      })
      .catch(() => setError('Could not reach GitHub. Check your connection.'))
  }, [query])

  if (error) return <Jam message={error} />
  if (!w) return <Waiting />
  return <Reel w={w} />
}

const INTRO = 2.6 // seconds a lead-in line holds the screen

/** One screen: its lead-in line over drifting haze, then the particles take shape and the stat arrives. */
function Beat({ s, share }: { s: Scene; share: number }) {
  const [main, setMain] = useState(!s.intro)
  useShape(main ? s.build : (x) => F.haze(share, x), main ? 'main' : 'intro')
  useEffect(() => {
    if (main) return
    const t = setTimeout(() => setMain(true), INTRO * 1000)
    return () => clearTimeout(t)
  }, [main])

  return (
    <>
      <AnimatePresence>
        {!main && (
          <motion.div
            key="intro"
            className="absolute inset-0 flex items-center justify-center px-[8vw]"
            initial={{ opacity: 0, y: 14, filter: 'blur(10px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -14, filter: 'blur(10px)', transition: { duration: 0.5 } }}
            transition={{ delay: 0.25, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          >
            <p className="serif max-w-[20ch] text-center text-[clamp(2.2rem,5.2vw,4.6rem)] leading-[1.02]">{s.intro}</p>
          </motion.div>
        )}
      </AnimatePresence>
      {main && s.el}
    </>
  )
}

function Reel({ w }: { w: Wrapped2026 }) {
  const [page, setPage] = useState({ i: 0, turn: 0 }) // `turn` only grows, so replays restart timers and animations
  const [paused, setPaused] = useState(false)
  const downAt = useRef(0)
  const scenes = scenesFor(w, () => setPage((p) => ({ i: 0, turn: p.turn + 1 })))
  const last = scenes.length - 1
  const s = scenes[page.i]

  const go = (d: number) =>
    setPage((p) => {
      const i = Math.min(Math.max(p.i + d, 0), last)
      return i === p.i ? p : { i, turn: p.turn + 1 }
    })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <MotionConfig reducedMotion="user">
      <main
        className="captions fixed inset-0 select-none"
        onPointerDown={() => {
          downAt.current = Date.now()
          setPaused(true)
        }}
        onPointerUp={() => setPaused(false)}
        onPointerLeave={() => setPaused(false)}
        onClick={(e) => {
          // A long press only pauses; the share card and its buttons keep their own clicks.
          if (Date.now() - downAt.current > 350 || (e.target as HTMLElement).closest('[data-nav=off]')) return
          go(e.clientX < window.innerWidth * 0.3 ? -1 : 1)
        }}
      >
        <AnimatePresence mode="wait">
          <motion.section key={`${s.id}-${page.turn}`} className="absolute inset-0" exit={{ opacity: 0, filter: 'blur(6px)', transition: { duration: 0.35 } }}>
            <Beat s={s} share={w.agents.share} />
          </motion.section>
        </AnimatePresence>

        <div className="pointer-events-none absolute inset-x-[6vw] top-[3.2vh] flex gap-1.5">
          {scenes.map((sc, j) => (
            <div key={sc.id} className="h-[2px] flex-1 overflow-hidden bg-white/15">
              {j === page.i && sc.dur > 0 ? (
                <div
                  key={page.turn}
                  className="h-full bg-[#f3ede2]"
                  style={{ animation: `z-fill ${sc.dur + (sc.intro ? INTRO : 0)}s linear forwards`, animationPlayState: paused ? 'paused' : 'running' }}
                  onAnimationEnd={() => go(1)}
                />
              ) : (
                <div className="h-full bg-[#f3ede2]" style={{ width: j <= page.i ? '100%' : '0%' }} />
              )}
            </div>
          ))}
        </div>
      </main>
    </MotionConfig>
  )
}
