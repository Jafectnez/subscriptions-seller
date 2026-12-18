import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  formatDate, formatDateTime,
  calcDays, todayISO, daysCell, daysStyle,
  formatDuration, isOnline,
} from './dates'

// Fixed reference time; tests that depend on the local day pin TZ to UTC
const TODAY = new Date('2025-05-18T06:00:00.000Z').getTime()

describe('formatDate', () => {
  it('returns "—" for null', ()  => expect(formatDate(null)).toBe('—'))
  it('returns "—" for undefined', () => expect(formatDate(undefined)).toBe('—'))
  it('returns "—" for empty string', () => expect(formatDate('')).toBe('—'))

  it('converts YYYY-MM-DD to DD/MM/YYYY', () => {
    expect(formatDate('2025-01-15')).toBe('15/01/2025')
  })

  it('handles end-of-year date', () => {
    expect(formatDate('2025-12-31')).toBe('31/12/2025')
  })

  it('passes through malformed strings unchanged', () => {
    expect(formatDate('not-a-date')).toBe('not-a-date')
    expect(formatDate('01/15/2025')).toBe('01/15/2025')
  })
})

describe('formatDateTime', () => {
  it('returns "—" for null', () => expect(formatDateTime(null)).toBe('—'))
  it('returns "—" for undefined', () => expect(formatDateTime(undefined)).toBe('—'))

  it('returns a non-empty string for a valid ISO timestamp', () => {
    const result = formatDateTime('2025-01-15T10:30:00Z')
    expect(result).not.toBe('—')
    expect(result.length).toBeGreaterThan(0)
  })
})

describe('calcDays', () => {
  beforeEach(() => { vi.stubEnv('TZ', 'UTC'); vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs() })

  it('returns 0 for today', () => {
    vi.setSystemTime(TODAY)
    expect(calcDays('2025-05-18')).toBe(0)
  })

  it('returns 1 for tomorrow', () => {
    vi.setSystemTime(TODAY)
    expect(calcDays('2025-05-19')).toBe(1)
  })

  it('returns -1 for yesterday', () => {
    vi.setSystemTime(TODAY)
    expect(calcDays('2025-05-17')).toBe(-1)
  })

  it('returns positive for future dates', () => {
    vi.setSystemTime(TODAY)
    expect(calcDays('2025-06-18')).toBe(31)
  })

  it('returns negative for past dates', () => {
    vi.setSystemTime(TODAY)
    expect(calcDays('2025-04-18')).toBe(-30)
  })
})

describe('local timezone', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('decides what "today" is', () => {
    vi.stubEnv('TZ', 'America/New_York')
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-05-18T02:00:00Z')) // still May 17 in New York
    expect(todayISO()).toBe('2025-05-17')
    expect(calcDays('2025-05-18')).toBe(1)
  })
})

describe('daysCell', () => {
  it('returns gray dash for null', () => {
    expect(daysCell(null)).toEqual({ label: '—', cls: 'text-gray-400' })
  })

  it('returns red for 0 (expired today)', () => {
    expect(daysCell(0)).toEqual({ label: '0', cls: 'text-red-400 font-medium' })
  })

  it('returns red for negative (past due)', () => {
    expect(daysCell(-5)).toEqual({ label: '-5', cls: 'text-red-400 font-medium' })
  })

  it('returns yellow for 1', () => {
    expect(daysCell(1)).toEqual({ label: '1', cls: 'text-yellow-400 font-medium' })
  })

  it('returns yellow at boundary 10 (not yet green)', () => {
    expect(daysCell(10)).toEqual({ label: '10', cls: 'text-yellow-400 font-medium' })
  })

  it('returns green at boundary 11', () => {
    expect(daysCell(11)).toEqual({ label: '11', cls: 'text-green-400 font-medium' })
  })

  it('returns green for large future values', () => {
    expect(daysCell(100)).toEqual({ label: '100', cls: 'text-green-400 font-medium' })
  })
})

describe('daysStyle', () => {
  it('returns null for null', () => expect(daysStyle(null)).toBeNull())
  it('returns null for undefined', () => expect(daysStyle(undefined)).toBeNull())

  it('returns red style for 0', () => {
    expect(daysStyle(0)).toEqual({ backgroundColor: '#7f1d1d', color: '#fca5a5' })
  })

  it('returns red style for negative', () => {
    expect(daysStyle(-3)).toEqual({ backgroundColor: '#7f1d1d', color: '#fca5a5' })
  })

  it('returns yellow style for 1–10', () => {
    expect(daysStyle(5)).toEqual({ backgroundColor: '#713f12', color: '#fde68a' })
  })

  it('returns yellow at boundary 10', () => {
    expect(daysStyle(10)).toEqual({ backgroundColor: '#713f12', color: '#fde68a' })
  })

  it('returns green at boundary 11', () => {
    expect(daysStyle(11)).toEqual({ backgroundColor: '#14532d', color: '#86efac' })
  })
})

describe('formatDuration', () => {
  it('formats 0 minutes when timestamps are equal', () => {
    const t = '2025-01-01T00:00:00Z'
    expect(formatDuration(t, t)).toBe('0m')
  })

  it('formats less than 60 minutes', () => {
    const from = '2025-01-01T10:00:00Z'
    const to   = '2025-01-01T10:45:00Z'
    expect(formatDuration(from, to)).toBe('45m')
  })

  it('formats exactly 60 minutes as 1h 0m', () => {
    const from = '2025-01-01T10:00:00Z'
    const to   = '2025-01-01T11:00:00Z'
    expect(formatDuration(from, to)).toBe('1h 0m')
  })

  it('formats 90 minutes as 1h 30m', () => {
    const from = '2025-01-01T10:00:00Z'
    const to   = '2025-01-01T11:30:00Z'
    expect(formatDuration(from, to)).toBe('1h 30m')
  })

  it('formats multi-hour sessions', () => {
    const from = '2025-01-01T08:00:00Z'
    const to   = '2025-01-01T10:20:00Z'
    expect(formatDuration(from, to)).toBe('2h 20m')
  })

  it('uses current time when disconnectedAt is null', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2025-01-01T11:00:00Z'))
    expect(formatDuration('2025-01-01T10:00:00Z', null)).toBe('1h 0m')
    vi.useRealTimers()
  })
})

describe('isOnline', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('returns false when disconnectedAt is set (regardless of lastSeen)', () => {
    vi.setSystemTime(new Date('2025-01-01T12:00:00Z'))
    expect(isOnline('2025-01-01T11:58:00Z', '2025-01-01T11:59:30Z')).toBe(false)
  })

  it('returns true when no disconnect and lastSeen was 1 minute ago', () => {
    vi.setSystemTime(new Date('2025-01-01T12:00:00Z'))
    expect(isOnline(null, '2025-01-01T11:59:00Z')).toBe(true)
  })

  it('returns false when no disconnect but lastSeen was 4 minutes ago', () => {
    vi.setSystemTime(new Date('2025-01-01T12:00:00Z'))
    expect(isOnline(null, '2025-01-01T11:56:00Z')).toBe(false)
  })

  it('returns false at exactly 3 minutes (threshold is strictly less than)', () => {
    vi.setSystemTime(new Date('2025-01-01T12:00:00Z'))
    expect(isOnline(null, '2025-01-01T11:57:00Z')).toBe(false)
  })
})
