'use client'

import { LOCALES, LOCALE_COOKIE, type Locale } from '@/i18n/config'
import { useLocale, useT } from '@/i18n/client'

export default function LanguageSwitcher() {
  const locale = useLocale()
  const t = useT()

  function change(next: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
    // Full reload so the grids rebuild their column definitions too
    window.location.reload()
  }

  return (
    <select
      aria-label={t('Idioma')}
      value={locale}
      onChange={e => change(e.target.value as Locale)}
      className="bg-gray-800 text-gray-300 border border-gray-700 rounded-lg px-2 py-1 text-xs outline-none"
    >
      {LOCALES.map(l => <option key={l} value={l}>{l.toUpperCase()}</option>)}
    </select>
  )
}
