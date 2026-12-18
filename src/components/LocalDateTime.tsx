'use client'

import { formatDateTime } from '@/lib/dates'
import { useLocale } from '@/i18n/client'
import { useHydrated } from '@/lib/useHydrated'

/** Renders a timestamp in the browser's timezone (the server only knows UTC). */
export default function LocalDateTime({ iso }: { iso: string | null | undefined }) {
  const locale = useLocale()
  return <>{useHydrated() ? formatDateTime(iso, locale) : '…'}</>
}
