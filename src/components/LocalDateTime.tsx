'use client'

import { formatDateTime } from '@/lib/dates'
import { useHydrated } from '@/lib/useHydrated'

/** Renders a timestamp in the browser's timezone (the server only knows UTC). */
export default function LocalDateTime({ iso }: { iso: string | null | undefined }) {
  return <>{useHydrated() ? formatDateTime(iso) : '…'}</>
}
