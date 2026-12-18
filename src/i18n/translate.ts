import { en } from './en'
import type { Locale } from './config'

/** Spanish text is the message key; English comes from the dictionary. */
export type MessageKey = keyof typeof en
export type Params = Record<string, string | number>
export type Translate = (key: MessageKey, params?: Params) => string

export function translate(locale: Locale, key: MessageKey, params?: Params): string {
  const template: string = locale === 'en' ? en[key] ?? key : key
  return params
    ? template.replace(/\{(\w+)\}/g, (match, name) => String(params[name] ?? match))
    : template
}

/** For text only known at runtime (API errors, stored labels). Unknown text is returned as is. */
export function translateText(locale: Locale, text: string): string {
  return translate(locale, text as MessageKey)
}
