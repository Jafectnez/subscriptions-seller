import { describe, it, expect } from 'vitest'
import { escapeCsvField } from './csv'

describe('escapeCsvField', () => {
  it('returns empty string for null', () => {
    expect(escapeCsvField(null)).toBe('')
  })

  it('returns empty string for undefined', () => {
    expect(escapeCsvField(undefined)).toBe('')
  })

  it('returns empty string for empty string', () => {
    expect(escapeCsvField('')).toBe('')
  })

  it('returns plain value unchanged', () => {
    expect(escapeCsvField('hello world')).toBe('hello world')
  })

  it('wraps in quotes when value contains a comma', () => {
    expect(escapeCsvField('a,b')).toBe('"a,b"')
  })

  it('escapes double quotes and wraps', () => {
    expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""')
  })

  it('wraps in quotes when value contains a newline', () => {
    expect(escapeCsvField('line1\nline2')).toBe('"line1\nline2"')
  })

  it('handles multiple special chars together', () => {
    expect(escapeCsvField('a,b"c\nd')).toBe('"a,b""c\nd"')
  })

  it('returns numeric-looking value unchanged', () => {
    expect(escapeCsvField('12345')).toBe('12345')
  })
})
