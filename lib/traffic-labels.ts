export type TrafficCount = {
  key: string
  visitors: number
  pageviews: number
}

export type LabeledCount = {
  label: string
  visitors: number
  pageviews: number
}

const REFERRER_LABELS: Record<string, string> = {
  direct: 'Direct',
  '(direct)': 'Direct',
  'google.com': 'Google',
  'www.google.com': 'Google',
  'facebook.com': 'Facebook',
  'www.facebook.com': 'Facebook',
  'm.facebook.com': 'Facebook',
  'l.facebook.com': 'Facebook',
  'lm.facebook.com': 'Facebook',
  'instagram.com': 'Instagram',
  'www.instagram.com': 'Instagram',
  'l.instagram.com': 'Instagram',
  't.co': 'X',
  'x.com': 'X',
  'twitter.com': 'X',
  'www.bing.com': 'Bing',
  'bing.com': 'Bing',
  'duckduckgo.com': 'DuckDuckGo',
  'pinterest.com': 'Pinterest',
  'www.pinterest.com': 'Pinterest',
  'earthenminersdesigns.com': 'This site',
  'www.earthenminersdesigns.com': 'This site',
  others: 'Other',
}

export function labelReferrer(host: string): string {
  const normalized = host.trim().toLowerCase().replace(/\.$/, '')
  if (!normalized) return 'Direct'
  const known = REFERRER_LABELS[normalized]
  if (known) return known
  if (normalized === 'google.com' || normalized.endsWith('.google.com')) return 'Google'
  if (normalized.endsWith('facebook.com') || normalized.endsWith('.fb.com')) return 'Facebook'
  if (normalized.endsWith('instagram.com')) return 'Instagram'
  if (normalized === 't.co' || normalized.endsWith('twitter.com') || normalized.endsWith('.x.com')) {
    return 'X'
  }
  return normalized
}

export function labelPage(path: string, titles: ReadonlyMap<string, string>): string {
  if (path === '/') return 'Home'
  if (path === '/shop') return 'The Vault'
  if (path === '/workbench') return 'Workbench'
  if (path === '/mark') return 'Know Mark'
  if (path.startsWith('/shop/')) {
    const id = decodeURIComponent(path.slice('/shop/'.length).split('/')[0] ?? '')
    return titles.get(id) || 'A piece'
  }
  if (path === 'others' || path === 'Others') return 'Other'
  return path
}

export function labelSharedLink(source: string): string {
  const trimmed = source.trim()
  if (!trimmed || trimmed.toLowerCase() === 'others') return 'Other'
  return trimmed
}

export function mergeCounts(
  rows: TrafficCount[],
  labelOf: (key: string) => string,
): LabeledCount[] {
  const grouped = new Map<string, LabeledCount>()
  for (const row of rows) {
    const label = labelOf(row.key)
    const existing = grouped.get(label)
    if (existing) {
      existing.visitors += row.visitors
      existing.pageviews += row.pageviews
      continue
    }
    grouped.set(label, {
      label,
      visitors: row.visitors,
      pageviews: row.pageviews,
    })
  }
  return [...grouped.values()].sort(
    (a, b) => b.visitors - a.visitors || b.pageviews - a.pageviews || a.label.localeCompare(b.label),
  )
}

/** Inclusive UTC dates for the 30 days before today. */
export function closed30DayWindow(now = new Date()): { since: Date; until: Date } {
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const since = new Date(todayUtc)
  since.setUTCDate(since.getUTCDate() - 30)
  const until = new Date(todayUtc)
  until.setUTCDate(until.getUTCDate() - 1)
  until.setUTCHours(23, 59, 59, 999)
  return { since, until }
}

export function rolling30DayWindow(now = new Date()): { since: Date; until: Date } {
  return {
    since: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000),
    until: now,
  }
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

const LIVE_DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'America/Chicago',
})

export function formatSavedRange(periodStart: string, periodEnd: string): string {
  return `${formatUtcDate(periodStart)} – ${formatUtcDate(periodEnd)}`
}

export function formatLiveRange(sinceIso: string, untilIso: string): string {
  const since = new Date(sinceIso)
  const until = new Date(untilIso)
  if (Number.isNaN(since.getTime()) || Number.isNaN(until.getTime())) return 'Last 30 days'
  return `${LIVE_DATE_FORMAT.format(since)} – ${LIVE_DATE_FORMAT.format(until)}`
}

function formatUtcDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return isoDate
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  return DATE_FORMAT.format(new Date(Date.UTC(year, month - 1, day)))
}
