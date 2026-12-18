import { describe, it, expect } from 'vitest'
import { COUNTRIES, joinPhone, splitPhone } from './phone'

describe('COUNTRIES', () => {
  it('has no repeated country', () => {
    expect(new Set(COUNTRIES.map(c => c.iso)).size).toBe(COUNTRIES.length)
  })
})

describe('splitPhone', () => {
  it('separates the dialing code', () => {
    expect(splitPhone('+504 9999-9999')).toEqual({ iso: 'HN', number: '99999999' })
  })

  it('picks the main country for a shared code', () => {
    expect(splitPhone('+1 555 123 4567')).toEqual({ iso: 'US', number: '5551234567' })
  })

  it('leaves a number without "+" untouched', () => {
    expect(splitPhone('9999-9999')).toEqual({ iso: null, number: '9999-9999' })
  })
})

describe('joinPhone', () => {
  it('builds the stored format', () => {
    expect(joinPhone('ES', '612 34-56-78')).toBe('+34 612345678')
  })

  it('is empty without digits', () => {
    expect(joinPhone('ES', ' ')).toBe('')
  })
})
