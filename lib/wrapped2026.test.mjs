// Run with `npm test` (Node strips the TypeScript types itself).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agentOf, buildWrapped, cleanMessage, coAuthors } from './wrapped2026.ts'

/** A made-up but believable year of raw GitHub data, the same every run. */
function sampleYear(now = '2026-12-04T12:00:00Z') {
  let seed = 2026
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = (xs) => xs[Math.floor(rand() * xs.length)]
  const solo = ['fix typo', 'wip', 'fix: streak off by one', 'feat: dark mode', 'fix build', 'refactor auth', 'update readme', 'fix: flaky test', 'chore: bump deps', 'fix lint']
  const assisted = [
    'feat(api): cache GraphQL responses per user\n\nAdds a 10 minute in-memory cache keyed by login so repeat visits do not burn through the rate limit.',
    'refactor: split calendar parsing into pure helpers\n\nMoves streak, weekday and busiest-day logic out of the route so it can be unit tested without network access.',
    'fix: handle users with zero contributions\n\nPreviously the busiest-day reducer returned undefined and the page crashed on an empty year.',
  ]
  const trailer = {
    Claude: 'Claude <noreply@anthropic.com>',
    Copilot: 'Copilot <175728472+Copilot@users.noreply.github.com>',
    Cursor: 'Cursor Agent <cursoragent@cursor.com>',
  }

  const days = []
  const coauthored = []
  const all = []
  for (const d = new Date('2026-01-01T00:00:00Z'); d.toISOString().slice(0, 10) <= now.slice(0, 10); d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10)
    const month = d.getUTCMonth()
    const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6
    const count = rand() < (weekend ? 0.3 : 0.82) ? Math.ceil(rand() ** 2 * 11 * (1 + month / 9)) : 0
    days.push({ date, contributionCount: count })
    for (let c = 0; c < count; c++) {
      const sha = `${date}-${c}`
      // Agents arrive in March and take a bigger share each month after.
      if (month >= 2 && rand() < (month - 1) * 0.06) {
        const agent = rand() < 0.62 ? 'Claude' : rand() < 0.7 ? 'Copilot' : 'Cursor'
        const item = { sha, date: `${date}T15:00:00Z`, repo: 'side-quest', message: `${pick(assisted)}\n\nCo-authored-by: ${trailer[agent]}` }
        coauthored.push(item)
        all.push(item)
      } else if (rand() < 0.04) {
        const item = { sha, date: `${date}T11:00:00Z`, repo: 'flowstate', message: `${pick(solo)}\n\nCo-authored-by: Priya Raman <priya@example.com>` }
        coauthored.push(item)
        all.push(item)
      } else {
        all.push({ sha, date: `${date}T22:00:00Z`, repo: 'side-quest', message: pick(solo) })
      }
    }
  }

  const weeks = []
  for (let i = 0; i < days.length; i += 7) weeks.push({ contributionDays: days.slice(i, i + 7) })
  const newest = (xs) => [...xs].reverse()
  const repo = (name, lang, totalCount) => ({ repository: { name, primaryLanguage: { name: lang } }, contributions: { totalCount } })
  return {
    now,
    user: {
      login: 'test-reader',
      name: 'Test Reader',
      avatarUrl: '',
      contributionsCollection: {
        totalCommitContributions: 1102,
        totalPullRequestContributions: 64,
        totalPullRequestReviewContributions: 112,
        totalIssueContributions: 23,
        totalRepositoryContributions: 9,
        contributionCalendar: { totalContributions: days.reduce((a, d) => a + d.contributionCount, 0), weeks },
        commitContributionsByRepository: [repo('side-quest', 'TypeScript', 412), repo('pixel-pet', 'Swift', 268), repo('flowstate', 'TypeScript', 197), repo('tiny-db', 'Python', 121)],
      },
    },
    commits: { total: all.length, items: newest(all).slice(0, 100) },
    coauthored: { total: coauthored.length, items: newest(coauthored).slice(0, 300), oldest: coauthored.slice(0, 100) },
  }
}

test('recognises agent trailers, and not people who happen to share a name', () => {
  assert.equal(agentOf('Claude', 'noreply@anthropic.com'), 'Claude')
  assert.equal(agentOf('Claude Opus 5.5', 'noreply@anthropic.com'), 'Claude')
  assert.equal(agentOf('aider (claude-sonnet)', 'noreply@aider.chat'), 'Aider')
  assert.equal(agentOf('Copilot', '175728472+Copilot@users.noreply.github.com'), 'Copilot')
  assert.equal(agentOf('Cursor Agent', 'cursoragent@cursor.com'), 'Cursor')
  assert.equal(agentOf('Claude Monet', 'claude@monet.fr'), null)
  assert.equal(agentOf('Devin Smith', 'devin@example.com'), null)
})

test('parses trailers and strips them from the message', () => {
  const msg = 'fix: thing\n\nbody\n\nCo-authored-by: Claude <noreply@anthropic.com>\nco-authored-by: Ana <ana@x.dev>'
  assert.deepEqual(coAuthors(msg).map((a) => a.name), ['Claude', 'Ana'])
  assert.equal(cleanMessage(msg), 'fix: thing\n\nbody')
})

test('builds a sane year from realistic data', () => {
  const w = buildWrapped(sampleYear())
  assert.equal(w.calendar[0].date, '2026-01-01')
  assert.equal(w.calendar.at(-1).date, '2026-12-04')
  assert.equal(w.total, w.calendar.reduce((a, d) => a + d.count, 0))
  assert.ok(w.streak.days > 0 && w.streak.start <= w.streak.end)
  assert.ok(w.agents.share > 0 && w.agents.share < 1)
  assert.equal(w.agents.breakdown[0].name, 'Claude')
  assert.ok(w.agents.firstContact.date >= '2026-03-01')
  assert.equal(w.agents.topHuman.name, 'Priya Raman')
  assert.ok(w.messages.agentVerbosity > 2, 'agent messages in the fixture are much longer')
  assert.equal(w.languages[0].name, 'TypeScript')
  assert.ok(Math.abs(w.languages.reduce((a, l) => a + l.share, 0) - 1) < 0.1)
  assert.equal(w.commits, 1102)
})

test('best week is a real 7-day window and the greenest month adds up', () => {
  const w = buildWrapped(sampleYear())
  const days = w.calendar.filter((d) => d.date >= w.bestWeek.start && d.date <= w.bestWeek.end)
  assert.equal(days.length, 7)
  assert.equal(w.bestWeek.count, days.reduce((a, d) => a + d.count, 0))
  for (let i = 6; i < w.calendar.length; i++) {
    assert.ok(w.calendar.slice(i - 6, i + 1).reduce((a, d) => a + d.count, 0) <= w.bestWeek.count)
  }
  const month = String(w.bestMonth.month + 1).padStart(2, '0')
  assert.equal(w.bestMonth.count, w.calendar.filter((d) => d.date.slice(5, 7) === month).reduce((a, d) => a + d.count, 0))
})

test('an empty year does not crash', () => {
  const raw = sampleYear()
  raw.user.contributionsCollection.contributionCalendar = { totalContributions: 0, weeks: [] }
  raw.user.contributionsCollection.commitContributionsByRepository = []
  raw.commits = { total: 0, items: [] }
  raw.coauthored = { total: 0, items: [], oldest: [] }
  const w = buildWrapped(raw)
  assert.equal(w.agents.agentCommits, 0)
  assert.equal(w.archetype.name, 'The Purist')
  assert.equal(w.busiest, null)
  assert.equal(w.messages.topWord, null)
  assert.equal(w.bestWeek, null)
  assert.equal(w.bestMonth, null)
})
