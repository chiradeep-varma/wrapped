// 2026 edition ("Co-Authored"): raw GitHub data in, story-ready numbers out. Pure, so it runs under `npm test`.

export type CommitItem = { sha: string; message: string; date: string; repo: string }

export type Raw2026 = {
  now: string
  user: {
    login: string
    name: string | null
    avatarUrl: string
    contributionsCollection: {
      totalCommitContributions: number
      totalPullRequestContributions: number
      totalPullRequestReviewContributions: number
      totalIssueContributions: number
      totalRepositoryContributions: number
      contributionCalendar: {
        totalContributions: number
        weeks: { contributionDays: { contributionCount: number; date: string }[] }[]
      }
      commitContributionsByRepository: {
        repository: { name: string; primaryLanguage: { name: string } | null }
        contributions: { totalCount: number }
      }[]
    }
  }
  /** Search: the user's public 2026 commits, newest first (first page only). */
  commits: { total: number; items: CommitItem[] }
  /** Search: the user's public 2026 commits carrying a Co-authored-by trailer. */
  coauthored: { total: number; items: CommitItem[]; oldest: CommitItem[] }
}

export type Wrapped2026 = ReturnType<typeof buildWrapped>

// Checked in order: aider trailers name their model ("aider (claude-…)"), so aider goes before Claude.
const AGENTS: [string, RegExp][] = [
  ['Aider', /aider/i],
  ['Claude', /anthropic|^claude(\s+(opus|sonnet|haiku|fable|code)\b|\s*<)/i],
  ['Copilot', /copilot/i],
  ['Cursor', /cursoragent|cursor\.com/i],
  ['Codex', /codex|openai|chatgpt/i],
  ['Gemini', /gemini|jules|google-labs/i],
  ['Devin', /devin-ai|devin\[bot\]|cognition/i],
  ['Amp', /ampcode/i],
  ['Windsurf', /windsurf|codeium/i],
]

export function coAuthors(message: string) {
  return [...message.matchAll(/^co-authored-by:\s*(.*?)\s*<([^>]*)>\s*$/gim)].map((m) => ({ name: m[1], email: m[2] }))
}

export function agentOf(name: string, email: string): string | null {
  const who = `${name} <${email}>`
  return AGENTS.find(([, re]) => re.test(who))?.[0] ?? null
}

const agentsIn = (message: string) => new Set(coAuthors(message).map((a) => agentOf(a.name, a.email)).filter((a) => a !== null))

/** Message without trailers or "Generated with …" footers. */
export const cleanMessage = (m: string) =>
  m.split('\n').filter((l) => !/^\s*(co-authored-by|signed-off-by):/i.test(l) && !/generated with/i.test(l)).join('\n').trim()

const subject = (m: string) => cleanMessage(m).split('\n')[0].trim()
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

export function buildWrapped(raw: Raw2026) {
  const { user } = raw
  const cc = user.contributionsCollection
  const today = raw.now.slice(0, 10)

  // --- the calendar ---
  const coItems = [...new Map([...raw.coauthored.items, ...raw.coauthored.oldest].map((c) => [c.sha, c])).values()]
  const agentDays: Record<string, number> = {}
  for (const c of coItems) if (agentsIn(c.message).size) agentDays[c.date.slice(0, 10)] = (agentDays[c.date.slice(0, 10)] ?? 0) + 1

  const calendar = cc.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .filter((d) => d.date >= '2026-01-01' && d.date <= today)
    .map((d) => ({ date: d.date, count: d.contributionCount, agent: agentDays[d.date] ?? 0 }))

  let streak = { days: 0, start: '', end: '' }
  let run = 0
  calendar.forEach((d, i) => {
    run = d.count ? run + 1 : 0
    if (run > streak.days) streak = { days: run, start: calendar[i - run + 1].date, end: d.date }
  })

  const total = cc.contributionCalendar.totalContributions
  const busiest = calendar.reduce<(typeof calendar)[number] | null>((b, d) => (d.count > (b?.count ?? 0) ? d : b), null)
  const weekdays = [0, 0, 0, 0, 0, 0, 0]
  for (const d of calendar) weekdays[new Date(`${d.date}T00:00:00Z`).getUTCDay()] += d.count

  // Best 7 days in a row, and the greenest month.
  let bestWeek = { count: 0, start: '', end: '' }
  for (let i = 0, sum = 0; i < calendar.length; i++) {
    sum += calendar[i].count - (i >= 7 ? calendar[i - 7].count : 0)
    if (i >= 6 && sum > bestWeek.count) bestWeek = { count: sum, start: calendar[i - 6].date, end: calendar[i].date }
  }
  const months = Array<number>(12).fill(0)
  for (const d of calendar) months[Number(d.date.slice(5, 7)) - 1] += d.count
  const bestMonth = months.indexOf(Math.max(...months))

  // --- languages & repos, weighted by commits ---
  const byRepo = [...cc.commitContributionsByRepository].sort((a, b) => b.contributions.totalCount - a.contributions.totalCount)
  const langTotals: Record<string, number> = {}
  for (const r of byRepo) {
    const lang = r.repository.primaryLanguage?.name
    if (lang) langTotals[lang] = (langTotals[lang] ?? 0) + r.contributions.totalCount
  }
  const langSum = Object.values(langTotals).reduce((a, b) => a + b, 0)
  const languages = Object.entries(langTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, n]) => ({ name, share: n / langSum }))

  // --- co-authors ---
  const me = [user.login, user.name ?? ''].map((s) => s.toLowerCase()).filter(Boolean)
  const perAgent: Record<string, number> = {}
  const humans: Record<string, number> = {}
  let agentInSample = 0
  for (const c of raw.coauthored.items) {
    const found = agentsIn(c.message)
    if (found.size) agentInSample++
    found.forEach((a) => (perAgent[a] = (perAgent[a] ?? 0) + 1))
    for (const a of coAuthors(c.message)) {
      const who = `${a.name} ${a.email}`.toLowerCase()
      if (!agentOf(a.name, a.email) && !who.includes('[bot]') && !me.some((m) => who.includes(m))) humans[a.name] = (humans[a.name] ?? 0) + 1
    }
  }
  // shortcut: search pages are capped, so counts are scaled up from the newest-first sample; page through everything if exact numbers matter.
  const scale = raw.coauthored.items.length ? raw.coauthored.total / raw.coauthored.items.length : 0
  const agentCommits = Math.min(Math.round(agentInSample * scale), raw.commits.total)
  const breakdown = Object.entries(perAgent)
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => ({ name, commits: Math.round(n * scale) }))
  const [topHumanName, topHumanCount] = Object.entries(humans).sort((a, b) => b[1] - a[1])[0] ?? []

  const first = coItems
    .filter((c) => agentsIn(c.message).size)
    .sort((a, b) => a.date.localeCompare(b.date))[0]

  // --- commit messages (newest page of commits + the agent sample for comparison) ---
  const own = raw.commits.items.filter((c) => !/^merge /i.test(subject(c.message)) && subject(c.message))
  const words: Record<string, number> = {}
  for (const c of own) {
    const s = subject(c.message).toLowerCase()
    const w = s.match(/^([a-z]+)(\([^)]*\))?!?:/)?.[1] ?? s.match(/[a-z][a-z']*/)?.[0]
    if (w) words[w] = (words[w] ?? 0) + 1
  }
  const [topWord, topWordCount] = Object.entries(words).sort((a, b) => b[1] - a[1])[0] ?? []
  const solo = own.filter((c) => coAuthors(c.message).length === 0).map((c) => cleanMessage(c.message).length)
  const withAgent = coItems.filter((c) => agentsIn(c.message).size).map((c) => cleanMessage(c.message).length)

  const share = raw.commits.total ? agentCommits / raw.commits.total : 0
  const archetype =
    agentCommits === 0
      ? { name: 'The Purist', line: 'In the year of the agent, every public line was yours. Hand-set type.' }
      : share >= 0.6
        ? { name: 'The Conductor', line: "You stopped playing every instrument. Now you run the orchestra." }
        : share >= 0.25
          ? { name: 'The Centaur', line: 'Half human, half agent, entirely shipping.' }
          : { name: 'The Skeptic', line: 'You let the agents in. Supervised. Occasionally.' }

  return {
    year: 2026,
    login: user.login,
    name: user.name,
    avatarUrl: user.avatarUrl,
    total,
    commits: cc.totalCommitContributions,
    activeDays: calendar.filter((d) => d.count).length,
    perDay: calendar.length ? total / calendar.length : 0,
    weekendShare: total ? (weekdays[0] + weekdays[6]) / total : 0,
    calendar,
    streak,
    busiest,
    bestWeek: bestWeek.count ? bestWeek : null,
    bestMonth: total ? { month: bestMonth, count: months[bestMonth] } : null,
    weekdays,
    languages,
    repos: byRepo.slice(0, 5).map((r) => ({ name: r.repository.name, commits: r.contributions.totalCount, language: r.repository.primaryLanguage?.name ?? null })),
    ship: {
      prs: cc.totalPullRequestContributions,
      reviews: cc.totalPullRequestReviewContributions,
      issues: cc.totalIssueContributions,
      newRepos: cc.totalRepositoryContributions,
    },
    agents: {
      publicCommits: raw.commits.total,
      agentCommits,
      share,
      breakdown,
      topHuman: topHumanName ? { name: topHumanName, commits: Math.round(topHumanCount * scale) } : null,
      firstContact: first
        ? { date: first.date.slice(0, 10), agent: [...agentsIn(first.message)][0], subject: subject(first.message), repo: first.repo }
        : null,
    },
    messages: {
      sample: own.length,
      topWord: topWord ? { word: topWord, count: topWordCount } : null,
      shortest: own.map((c) => subject(c.message)).sort((a, b) => a.length - b.length)[0] ?? null,
      // How many times longer agent-co-authored messages are than solo ones (needs a few of each to mean anything).
      agentVerbosity: solo.length >= 3 && withAgent.length >= 3 ? avg(withAgent) / avg(solo) : null,
    },
    archetype,
  }
}
