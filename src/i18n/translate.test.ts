import { describe, it, expect } from 'vitest'
import { toLocale } from './config'
import { en } from './en'
import { translate, translateText } from './translate'

describe('translate', () => {
  it('uses the Spanish key as the Spanish text', () => {
    expect(translate('es', 'Cancelar')).toBe('Cancelar')
  })

  it('translates to English and fills parameters', () => {
    expect(translate('en', '{count} cuentas', { count: 3 })).toBe('3 accounts')
  })

  it('returns unknown runtime text unchanged', () => {
    expect(translateText('en', 'duplicate key value')).toBe('duplicate key value')
  })

  it('keeps the same parameters in both languages', () => {
    const params = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()
    for (const [es, english] of Object.entries(en)) expect(params(english), es).toEqual(params(es))
  })
})

describe('toLocale', () => {
  it('falls back to Spanish', () => {
    expect(toLocale('en')).toBe('en')
    expect(toLocale('fr')).toBe('es')
    expect(toLocale(undefined)).toBe('es')
  })
})
