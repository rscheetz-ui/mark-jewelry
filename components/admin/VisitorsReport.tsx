import {
  formatLiveRange,
  formatSavedRange,
  labelPage,
  labelReferrer,
  labelSharedLink,
  mergeCounts,
  type LabeledCount,
} from '@/lib/traffic-labels'
import type { LiveTraffic, TrafficSnapshot } from '@/lib/traffic-analytics'

const numberFormat = new Intl.NumberFormat('en-US')

type Props = {
  live: LiveTraffic
  snapshots: TrafficSnapshot[]
  snapshotsMessage: string | null
  titles: ReadonlyMap<string, string>
}

export default function VisitorsReport({ live, snapshots, snapshotsMessage, titles }: Props) {
  return (
    <div className="min-h-screen bg-[#05070A] text-[#E0E6ED]">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-8 md:py-12">
        <header className="border-b border-[#27272A] pb-6 mb-8">
          <h1 className="display-font text-4xl md:text-5xl text-white">Visitors</h1>
          <p className="mt-3 text-sm text-[#A1A1AA] max-w-xl">
            Where people came from, and which pages they opened. A copy of each 30-day stretch is
            saved on the 1st of the month.
          </p>
        </header>

        {live.ok ? (
          <TrafficWindow
            heading="Last 30 days"
            range={formatLiveRange(live.since, live.until)}
            visitors={live.visitors}
            pageviews={live.pageviews}
            referrers={mergeCounts(live.referrers, labelReferrer)}
            pages={mergeCounts(live.pages, (path) => labelPage(path, titles))}
            sharedLinks={mergeCounts(live.utmSources, labelSharedLink)}
          />
        ) : (
          <p className="border border-[#27272A] bg-[#0A0C10] px-5 py-6 text-sm text-[#A1A1AA]">
            {live.message}
          </p>
        )}

        <section className="mt-14">
          <h2 className="display-font text-2xl text-white">Saved months</h2>
          <p className="mt-2 text-sm text-[#71717A]">
            Kept here so older visits stay after the live window moves on.
          </p>
          {snapshotsMessage ? (
            <p className="mt-6 text-sm text-[#A1A1AA]">{snapshotsMessage}</p>
          ) : snapshots.length === 0 ? (
            <p className="mt-6 text-sm text-[#71717A]">
              None yet. The first save runs on the 1st.
            </p>
          ) : (
            <div className="mt-8 space-y-10">
              {snapshots.map((snapshot) => (
                <TrafficWindow
                  key={`${snapshot.periodStart}-${snapshot.periodEnd}`}
                  level={3}
                  heading={formatSavedRange(snapshot.periodStart, snapshot.periodEnd)}
                  visitors={snapshot.visitors}
                  pageviews={snapshot.pageviews}
                  referrers={mergeCounts(snapshot.referrers, labelReferrer)}
                  pages={mergeCounts(snapshot.pages, (path) => labelPage(path, titles))}
                  sharedLinks={mergeCounts(snapshot.utmSources, labelSharedLink)}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function TrafficWindow({
  heading,
  range,
  visitors,
  pageviews,
  referrers,
  pages,
  sharedLinks,
  level = 2,
}: {
  heading: string
  range?: string
  visitors: number
  pageviews: number
  referrers: LabeledCount[]
  pages: LabeledCount[]
  sharedLinks: LabeledCount[]
  level?: 2 | 3
}) {
  const Title = level === 3 ? 'h3' : 'h2'
  return (
    <section>
      <Title className="display-font text-2xl text-white">{heading}</Title>
      {range ? <p className="mt-1 text-xs tracking-wide text-[#71717A]">{range}</p> : null}

      <dl className="mt-5 grid grid-cols-2 gap-3 max-w-md">
        <Stat label="Visitors" value={visitors} />
        <Stat label="Page views" value={pageviews} />
      </dl>

      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <CountList
          title="Where they came from"
          rows={referrers}
          metric="visitors"
          empty="No visits in this window yet."
        />
        <CountList
          title="Pages"
          rows={pages}
          metric="pageviews"
          empty="No pages in this window yet."
        />
      </div>

      <div className="mt-8 max-w-xl">
        <CountList
          title="Shared links"
          rows={sharedLinks}
          metric="visitors"
          empty="Tag a link you post with ?utm_source=facebook&utm_medium=social and it will show up here."
        />
      </div>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border border-[#27272A] bg-[#0A0C10] px-4 py-4">
      <dt className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#71717A]">{label}</dt>
      <dd className="mt-2 display-font text-3xl text-white tabular-nums">
        {numberFormat.format(value)}
      </dd>
    </div>
  )
}

function CountList({
  title,
  rows,
  metric,
  empty,
}: {
  title: string
  rows: LabeledCount[]
  metric: 'visitors' | 'pageviews'
  empty: string
}) {
  const max = Math.max(1, ...rows.map((row) => row[metric]))

  return (
    <div>
      <h3 className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#71717A] mb-4">
        {title}
      </h3>
      {rows.length === 0 ? (
        <p className="text-sm text-[#71717A]">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => {
            const value = row[metric]
            return (
              <li key={row.label}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-white truncate">{row.label}</span>
                  <span className="text-[#A1A1AA] tabular-nums shrink-0">
                    {numberFormat.format(value)}
                  </span>
                </div>
                <div className="mt-1.5 h-1 bg-[#27272A]" aria-hidden>
                  <div
                    className="h-full bg-[#14B8A6]"
                    style={{ width: `${Math.max(value > 0 ? 4 : 0, (value / max) * 100)}%` }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
