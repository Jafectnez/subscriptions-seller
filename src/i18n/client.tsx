'use client'

import { createContext, useCallback, useContext } from 'react'
import { DEFAULT_LOCALE, type Locale } from './config'
import { translate, type MessageKey, type Params, type Translate } from './translate'

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE)

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
}

export function useLocale(): Locale {
  return useContext(LocaleContext)
}

export function useT(): Translate {
  const locale = useLocale()
  return useCallback((key: MessageKey, params?: Params) => translate(locale, key, params), [locale])
}
