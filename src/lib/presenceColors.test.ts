import { describe, it, expect } from 'vitest'
import { hashUserId } from './presenceColors'

const HEX_COLOR = /^#[0-9a-f]{6}$/

describe('hashUserId', () => {
  it('returns a valid 6-digit hex color', () => {
    expect(hashUserId('user-abc')).toMatch(HEX_COLOR)
  })

  it('is deterministic — same ID always returns the same color', () => {
    const id = 'stable-id-123'
    expect(hashUserId(id)).toBe(hashUserId(id))
  })

  it('assigns different colors to different IDs', () => {
    // Colors for distinct IDs assigned in sequence must differ
    const a = hashUserId('unique-id-alpha')
    const b = hashUserId('unique-id-beta')
    expect(a).not.toBe(b)
  })

  it('handles empty string without throwing', () => {
    expect(() => hashUserId('')).not.toThrow()
    expect(hashUserId('')).toMatch(HEX_COLOR)
  })
})
