import type { Locale } from '@/i18n/config'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** ISO date (YYYY-MM-DD) → DD/MM/YYYY. Null, empty, or malformed → "—". */
export function formatDate(date: string | null | undefined): string {
  if (!date || !DATE_RE.test(date)) return date || '—'
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

const LOCALES: Record<Locale, string> = { es: 'es-419', en: 'en-US' }

/** ISO datetime → localized date + time in the runtime (browser) timezone. Null → "—". */
export function formatDateTime(iso: string | null | undefined, locale: Locale = 'es'): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(LOCALES[locale], { dateStyle: 'short', timeStyle: 'short' })
}

/** Today's date as YYYY-MM-DD in the runtime (browser) timezone. */
export function todayISO(): string {
  // 'en-CA' produce YYYY-MM-DD, solo usado internamente — no se muestra al usuario
  return new Date().toLocaleDateString('en-CA')
}

/** Days between local today and isoDate. Positive = future, negative = past. */
export function calcDays(isoDate: string): number {
  const today = Date.parse(todayISO()) // medianoche UTC de la fecha local
  const [y, m, d] = isoDate.split('-').map(Number)
  const target = Date.UTC(y, m - 1, d)
  return Math.ceil((target - today) / 86_400_000)
}

/** Tailwind label + color class based on days remaining. */
export function daysCell(days: number | null): { label: string; cls: string } {
  if (days === null) return { label: '—', cls: 'text-gray-400' }
  if (days > 10)    return { label: String(days), cls: 'text-green-400 font-medium' }
  if (days > 0)     return { label: String(days), cls: 'text-yellow-400 font-medium' }
  return                   { label: String(days), cls: 'text-red-400 font-medium' }
}

/** Inline styles for AG Grid cells based on days remaining. Null/undefined → null (no style). */
export function daysStyle(
  days: number | null | undefined,
): { backgroundColor: string; color: string } | null {
  if (days == null) return null
  if (days > 10)   return { backgroundColor: '#14532d', color: '#86efac' }
  if (days > 0)    return { backgroundColor: '#713f12', color: '#fde68a' }
  return                  { backgroundColor: '#7f1d1d', color: '#fca5a5' }
}

/** Human-readable session duration. Uses current time when disconnectedAt is null. */
export function formatDuration(connectedAt: string, disconnectedAt: string | null): string {
  const from = new Date(connectedAt).getTime()
  const to   = disconnectedAt ? new Date(disconnectedAt).getTime() : Date.now()
  const mins = Math.round((to - from) / 60_000)
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`
}

/** True when session has no disconnect and last_seen is within the past 3 minutes. */
export function isOnline(disconnectedAt: string | null, lastSeen: string): boolean {
  return !disconnectedAt && Date.now() - new Date(lastSeen).getTime() < 3 * 60 * 1000
}
