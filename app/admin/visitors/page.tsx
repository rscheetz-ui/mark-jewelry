import VisitorsReport from '@/components/admin/VisitorsReport'
import { getLiveTraffic, listTrafficSnapshots } from '@/lib/traffic-analytics'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export default async function AdminVisitorsPage() {
  const [live, saved, titles] = await Promise.all([
    getLiveTraffic(),
    listTrafficSnapshots(),
    pieceTitles(),
  ])

  return (
    <VisitorsReport
      live={live}
      snapshots={saved.ok ? saved.snapshots : []}
      snapshotsMessage={saved.ok ? null : saved.message}
      titles={titles}
    />
  )
}

async function pieceTitles(): Promise<Map<string, string>> {
  const supabase = await createClient()
  const { data } = await supabase.from('shop_inventory').select('id, title')
  const titles = new Map<string, string>()
  for (const row of data ?? []) {
    if (typeof row.id === 'string' && typeof row.title === 'string' && row.title.trim()) {
      titles.set(row.id, row.title.trim())
    }
  }
  return titles
}
