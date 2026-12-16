'use client'

import { Analytics } from '@vercel/analytics/next'

/** Records public page views. Admin and login are Mark’s own traffic. */
export default function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => {
        try {
          const path = new URL(event.url).pathname
          if (path.startsWith('/admin') || path.startsWith('/login')) return null
        } catch {
          return event
        }
        return event
      }}
    />
  )
}
