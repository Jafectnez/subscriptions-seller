import { cookies } from 'next/headers'
import { LOCALE_COOKIE, toLocale, type Locale } from './config'
import { translate, type Translate } from './translate'

export async function getLocale(): Promise<Locale> {
  return toLocale((await cookies()).get(LOCALE_COOKIE)?.value)
}

export async function getT(): Promise<Translate> {
  const locale = await getLocale()
  return (key, params) => translate(locale, key, params)
}
