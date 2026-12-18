import { describe, it, expect } from 'vitest'
import { slugify, hashString } from './strings'

describe('slugify', () => {
  it('lowercases and replaces spaces with underscores', () => {
    expect(slugify('Precio Cliente')).toBe('precio_cliente')
  })

  it('removes accent marks', () => {
    expect(slugify('F. Creación')).toBe('f_creacion')
  })

  it('handles ñ and other diacritics', () => {
    expect(slugify('Año')).toBe('ano')
  })

  it('collapses consecutive non-alphanumeric chars into one underscore', () => {
    expect(slugify('a  --  b')).toBe('a_b')
  })

  it('strips leading and trailing underscores', () => {
    expect(slugify('  hello  ')).toBe('hello')
  })

  it('returns empty string for empty input', () => {
    expect(slugify('')).toBe('')
  })

  it('preserves digits', () => {
    expect(slugify('Plan 2025')).toBe('plan_2025')
  })

  it('handles already-slug input unchanged', () => {
    expect(slugify('precio_cliente')).toBe('precio_cliente')
  })
})

describe('hashString', () => {
  it('always returns a non-negative integer', () => {
    expect(hashString('test')).toBeGreaterThanOrEqual(0)
    expect(Number.isInteger(hashString('test'))).toBe(true)
  })

  it('is deterministic — same input yields same output', () => {
    expect(hashString('user@example.com')).toBe(hashString('user@example.com'))
  })

  it('produces different values for different inputs', () => {
    expect(hashString('a')).not.toBe(hashString('b'))
  })

  it('handles empty string without throwing', () => {
    expect(() => hashString('')).not.toThrow()
    expect(hashString('')).toBe(0)
  })
})
