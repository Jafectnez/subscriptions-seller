import type { MessageKey } from '@/i18n/translate'

/** Converts a display label to a URL/key-safe slug. Removes accents, collapses non-alphanumeric to underscores. */
export function slugify(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
}

/**
 * Validates an international phone number. Returns an error string if invalid, null if valid.
 * Accepts any format as long as it starts with + and has 7–15 digits total.
 */
export function validatePhone(raw: string): MessageKey | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (!trimmed.startsWith('+')) return 'Incluye el código de país, ej: +1 555 123-4567'
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length < 7)  return 'Número demasiado corto'
  if (digits.length > 15) return 'Número demasiado largo'
  return null
}

/** Deterministic integer hash of a string for stable index-based color assignment. */
export function hashString(s: string): number {
  let h = 0
  for (const c of s) h = (Math.imul(31, h) + c.charCodeAt(0)) | 0
  return Math.abs(h)
}
