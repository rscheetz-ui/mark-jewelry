import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/admin'
import {
  closed30DayWindow,
  isoDate,
  rolling30DayWindow,
  type TrafficCount,
} from '@/lib/traffic-labels'

export type LiveTraffic =
  | {
      ok: true
      since: string
      until: string
      visitors: number
      pageviews: number
      referrers: TrafficCount[]
      pages: TrafficCount[]
      utmSources: TrafficCount[]
    }
  | { ok: false; message: string }

export type TrafficSnapshot = {
  periodStart: string
  periodEnd: string
  visitors: number
  pageviews: number
  referrers: TrafficCount[]
  pages: TrafficCount[]
  utmSources: TrafficCount[]
  capturedAt: string
}

type VercelAuth = {
  token: string
  projectId: string
  teamId?: string
}

type QueryResult =
  | { ok: true; body: unknown }
  | { ok: false; status: number; message: string }

function oidcClaims(token: string): { projectId?: string; teamId?: string } {
  const segment = token.split('.')[1]
  if (!segment) return {}
  try {
    const json = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as {
      project_id?: unknown
      owner_id?: unknown
    }
    const projectId = typeof json.project_id === 'string' ? json.project_id : undefined
    const ownerId = typeof json.owner_id === 'string' ? json.owner_id : undefined
    return {
      projectId,
      teamId: ownerId?.startsWith('team_') ? ownerId : undefined,
    }
  } catch {
    return {}
  }
}

function usableCredential(token: string | undefined): string | undefined {
  const trimmed = token?.trim()
  if (!trimmed) return undefined
  const segment = trimmed.split('.')[1]
  if (!segment) return trimmed
  try {
    const json = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8')) as { exp?: unknown }
    if (typeof json.exp === 'number' && json.exp * 1000 <= Date.now()) return undefined
  } catch {
    return trimmed
  }
  return trimmed
}

function vercelAuth(): VercelAuth | null {
  const oidcRaw = process.env.VERCEL_OIDC_TOKEN?.trim()
  const claims = oidcRaw ? oidcClaims(oidcRaw) : {}
  const accessToken = usableCredential(process.env.VERCEL_ACCESS_TOKEN)
  const oidcToken = usableCredential(oidcRaw)
  const token = accessToken || oidcToken
  if (!token) return null
  const projectId = process.env.VERCEL_PROJECT_ID?.trim() || claims.projectId
  if (!projectId) return null
  const teamId = process.env.VERCEL_TEAM_ID?.trim() || claims.teamId
  return { token, projectId, teamId }
}

function publicMessage(status: number): string {
  if (status === 0) {
    return 'Live counts are not connected yet. Saved months still show here after the monthly save.'
  }
  if (status === 401 || status === 403) {
    return 'The server cannot read analytics right now.'
  }
  if (status === 402) {
    return 'Web Analytics is not turned on for the site yet. After it is enabled, visits from Google, Facebook, and shared links show up here.'
  }
  return 'Live counts are unavailable right now.'
}

const IGNORED_PAGES = new Set([
  '/favicon.ico',
  '/robots.txt',
  '/manifest.webmanifest',
  '/icon.png',
  '/apple-icon.png',
])

function isPublicPage(row: TrafficCount): boolean {
  const path = row.key
  if (IGNORED_PAGES.has(path)) return false
  return (
    !path.startsWith('/admin') &&
    !path.startsWith('/login') &&
    !path.startsWith('/api') &&
    !path.startsWith('/_next')
  )
}

function asNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value)
  }
  return 0
}

function asCounts(value: unknown): TrafficCount[] {
  if (!Array.isArray(value)) return []
  const rows: TrafficCount[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const row = item as { key?: unknown; visitors?: unknown; pageviews?: unknown }
    if (typeof row.key !== 'string' || !row.key.trim()) continue
    rows.push({
      key: row.key,
      visitors: asNumber(row.visitors),
      pageviews: asNumber(row.pageviews),
    })
  }
  return rows
}

async function vercelQuery(path: string, params: URLSearchParams): Promise<QueryResult> {
  const auth = vercelAuth()
  if (!auth) return { ok: false, status: 0, message: publicMessage(0) }

  const response = await fetch(`https://api.vercel.com${path}?${params}`, {
    headers: { Authorization: `Bearer ${auth.token}` },
    cache: 'no-store',
  })
  if (!response.ok) {
    console.error(`Web Analytics ${path} failed: ${response.status}`)
    return { ok: false, status: response.status, message: publicMessage(response.status) }
  }
  return { ok: true, body: await response.json() }
}

function analyticsParams(auth: VercelAuth, since: Date, until: Date, by?: string): URLSearchParams {
  const params = new URLSearchParams({
    projectId: auth.projectId,
    since: since.toISOString(),
    until: until.toISOString(),
  })
  if (auth.teamId) params.set('teamId', auth.teamId)
  if (by) {
    params.append('by', by)
    params.set('limit', '25')
  }
  return params
}

function totalsFromBody(body: unknown): { visitors: number; pageviews: number } | null {
  if (!body || typeof body !== 'object') return null
  const data = (body as { data?: unknown }).data
  const row = Array.isArray(data) ? data[0] : data
  if (!row || typeof row !== 'object') return null
  const record = row as Record<string, unknown>
  if (!('pageviews' in record) && !('visitors' in record)) return null
  return {
    visitors: asNumber(record.visitors),
    pageviews: asNumber(record.pageviews),
  }
}

function groupedFromBody(body: unknown, dimension: string, emptyKey: string): TrafficCount[] {
  if (!body || typeof body !== 'object') return []
  const data = (body as { data?: unknown }).data
  if (!Array.isArray(data)) return []
  const rows: TrafficCount[] = []
  for (const item of data) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const raw = record[dimension]
    const key = typeof raw === 'string' && raw.trim() ? raw.trim() : emptyKey
    const visitors = asNumber(record.visitors)
    const pageviews = asNumber(record.pageviews)
    if (visitors === 0 && pageviews === 0) continue
    rows.push({ key, visitors, pageviews })
  }
  return rows.sort(
    (a, b) => b.visitors - a.visitors || b.pageviews - a.pageviews || a.key.localeCompare(b.key),
  )
}

async function fetchTraffic(
  since: Date,
  until: Date,
): Promise<
  | {
      ok: true
      visitors: number
      pageviews: number
      referrers: TrafficCount[]
      pages: TrafficCount[]
      utmSources: TrafficCount[]
    }
  | { ok: false; message: string }
> {
  const auth = vercelAuth()
  if (!auth) return { ok: false, message: publicMessage(0) }

  const [totals, referrers, pages, utmSources] = await Promise.all([
    vercelQuery('/v1/query/web-analytics/visits/count', analyticsParams(auth, since, until)),
    vercelQuery(
      '/v1/query/web-analytics/visits/aggregate',
      analyticsParams(auth, since, until, 'referrerHostname'),
    ),
    vercelQuery(
      '/v1/query/web-analytics/visits/aggregate',
      analyticsParams(auth, since, until, 'requestPath'),
    ),
    vercelQuery(
      '/v1/query/web-analytics/visits/aggregate',
      analyticsParams(auth, since, until, 'utmSource'),
    ),
  ])

  if (!totals.ok) return { ok: false, message: totals.message }
  if (!referrers.ok) return { ok: false, message: referrers.message }
  if (!pages.ok) return { ok: false, message: pages.message }

  const counted = totalsFromBody(totals.body)
  if (!counted) return { ok: false, message: publicMessage(500) }

  const pageRows = groupedFromBody(pages.body, 'requestPath', '/').filter(isPublicPage)

  return {
    ok: true,
    visitors: counted.visitors,
    pageviews: counted.pageviews,
    referrers: groupedFromBody(referrers.body, 'referrerHostname', 'direct'),
    pages: pageRows,
    utmSources: utmSources.ok
      ? groupedFromBody(utmSources.body, 'utmSource', '').filter((row) => row.key !== '')
      : [],
  }
}

export async function getLiveTraffic(now = new Date()): Promise<LiveTraffic> {
  const { since, until } = rolling30DayWindow(now)
  const traffic = await fetchTraffic(since, until)
  if (!traffic.ok) return traffic
  return {
    ok: true,
    since: since.toISOString(),
    until: until.toISOString(),
    visitors: traffic.visitors,
    pageviews: traffic.pageviews,
    referrers: traffic.referrers,
    pages: traffic.pages,
    utmSources: traffic.utmSources,
  }
}

export async function listTrafficSnapshots(): Promise<
  { ok: true; snapshots: TrafficSnapshot[] } | { ok: false; message: string }
> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('traffic_snapshots')
    .select(
      'period_start, period_end, visitors, pageviews, referrers, pages, utm_sources, captured_at',
    )
    .order('period_end', { ascending: false })

  if (error) {
    console.error('traffic_snapshots read failed:', error.message)
    return { ok: false, message: 'Saved months could not be loaded.' }
  }

  const snapshots: TrafficSnapshot[] = []
  for (const row of data ?? []) {
    if (
      typeof row.period_start !== 'string' ||
      typeof row.period_end !== 'string' ||
      typeof row.captured_at !== 'string'
    ) {
      continue
    }
    snapshots.push({
      periodStart: row.period_start,
      periodEnd: row.period_end,
      visitors: asNumber(row.visitors),
      pageviews: asNumber(row.pageviews),
      referrers: asCounts(row.referrers),
      pages: asCounts(row.pages),
      utmSources: asCounts(row.utm_sources),
      capturedAt: row.captured_at,
    })
  }
  return { ok: true, snapshots }
}

export async function saveTrafficSnapshot(now = new Date()): Promise<
  | { ok: true; periodStart: string; periodEnd: string; visitors: number; pageviews: number }
  | { ok: false; message: string }
> {
  const { since, until } = closed30DayWindow(now)
  const traffic = await fetchTraffic(since, until)
  if (!traffic.ok) return traffic

  let supabase
  try {
    supabase = createServiceClient()
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not save the snapshot.',
    }
  }

  const periodStart = isoDate(since)
  const periodEnd = isoDate(until)
  const { error } = await supabase.from('traffic_snapshots').upsert(
    {
      period_start: periodStart,
      period_end: periodEnd,
      visitors: traffic.visitors,
      pageviews: traffic.pageviews,
      referrers: traffic.referrers,
      pages: traffic.pages,
      utm_sources: traffic.utmSources,
    },
    { onConflict: 'period_start,period_end' },
  )

  if (error) {
    console.error('traffic_snapshots save failed:', error.message)
    return { ok: false, message: 'The monthly snapshot could not be saved.' }
  }

  return {
    ok: true,
    periodStart,
    periodEnd,
    visitors: traffic.visitors,
    pageviews: traffic.pageviews,
  }
}
