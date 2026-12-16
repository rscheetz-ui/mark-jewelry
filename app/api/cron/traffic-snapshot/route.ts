import { NextResponse } from 'next/server'
import { saveTrafficSnapshot } from '@/lib/traffic-analytics'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

/**
 * Saves the previous 30 days of public traffic into traffic_snapshots.
 * Called by Supabase pg_cron on the 1st of each month.
 * Auth: Authorization: Bearer CRON_SECRET
 */
async function handle(request: Request) {
  const secret = process.env.CRON_SECRET
  const auth = request.headers.get('authorization')
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const result = await saveTrafficSnapshot()
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.message }, { status: 502 })
  }

  return NextResponse.json({
    ok: true,
    period_start: result.periodStart,
    period_end: result.periodEnd,
    visitors: result.visitors,
    pageviews: result.pageviews,
  })
}

export function GET(request: Request) {
  return handle(request)
}

export function POST(request: Request) {
  return handle(request)
}
