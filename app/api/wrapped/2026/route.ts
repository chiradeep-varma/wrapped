import { Octokit } from 'octokit'
import { NextResponse } from 'next/server'
import { buildWrapped, type CommitItem, type Raw2026 } from '@/lib/wrapped2026'

const FROM = '2026-01-01T00:00:00Z'
const END = '2026-12-31T23:59:59Z'
const MAX_PAGES = 5 // 500 co-authored commits read; the rest are extrapolated (see buildWrapped)

const QUERY = `query($login: String!, $from: DateTime!, $to: DateTime!) {
  user(login: $login) {
    login name avatarUrl
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions totalPullRequestContributions totalPullRequestReviewContributions totalIssueContributions totalRepositoryContributions
      contributionCalendar { totalContributions weeks { contributionDays { contributionCount date } } }
      commitContributionsByRepository(maxRepositories: 50) {
        repository { name primaryLanguage { name } }
        contributions { totalCount }
      }
    }
  }
}`

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  // The login goes into a search query string, so only accept what GitHub allows in a username.
  const login = params.get('user')?.trim() ?? ''
  if (!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(login)) {
    return NextResponse.json({ error: "That doesn't look like a GitHub username." }, { status: 400 })
  }
  const token = process.env.GITHUB_TOKEN
  if (!token) {
    return NextResponse.json({ error: 'GITHUB_TOKEN is missing from .env.local, so GitHub will not talk to us yet.' }, { status: 401 })
  }

  const octokit = new Octokit({ auth: token })
  const to = new Date(Math.min(Date.now(), Date.parse(END))).toISOString()
  const search = async (q: string, page = 1, order: 'asc' | 'desc' = 'desc') => {
    const { data } = await octokit.request('GET /search/commits', { q, sort: 'committer-date', order, per_page: 100, page })
    const items = data.items.map((i): CommitItem => ({
      sha: i.sha,
      message: i.commit.message,
      date: i.commit.committer?.date ?? i.commit.author.date,
      repo: i.repository.name,
    }))
    return { total: data.total_count, items }
  }

  try {
    const inYear = `author:${login} committer-date:2026-01-01..2026-12-31`
    const coQuery = `${inYear} "co-authored-by"`
    const [gql, commits, co] = await Promise.all([
      octokit.graphql<{ user: Raw2026['user'] | null }>(QUERY, { login, from: FROM, to }),
      search(inYear),
      search(coQuery),
    ])
    if (!gql.user) return NextResponse.json({ error: `No GitHub user called @${login}.` }, { status: 404 })

    const pages = Math.min(Math.ceil(co.total / 100), MAX_PAGES)
    const more = await Promise.all(Array.from({ length: Math.max(pages - 1, 0) }, (_, i) => search(coQuery, i + 2)))
    const items = [...co.items, ...more.flatMap((p) => p.items)]
    // Didn't reach the start of the year? Read the oldest page too, so "first contact" is really the first.
    const oldest = co.total > items.length ? (await search(coQuery, 1, 'asc')).items : []

    return NextResponse.json(buildWrapped({ now: to, user: gql.user, commits, coauthored: { total: co.total, items, oldest } }))
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    console.error('wrapped 2026:', e)
    if (/could not resolve to a user/i.test(message)) return NextResponse.json({ error: `No GitHub user called @${login}.` }, { status: 404 })
    if (/rate limit/i.test(message)) return NextResponse.json({ error: 'GitHub says slow down (rate limit). Try again in a minute.' }, { status: 429 })
    return NextResponse.json({ error: 'GitHub did not answer. Try again in a moment.' }, { status: 502 })
  }
}
