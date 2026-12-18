export const LOCALES = ['es', 'en'] as const
export type Locale = (typeof LOCALES)[number]

export const DEFAULT_LOCALE: Locale = 'es'
export const LOCALE_COOKIE = 'locale'

export function toLocale(value: string | null | undefined): Locale {
  return LOCALES.find(l => l === value) ?? DEFAULT_LOCALE
}
