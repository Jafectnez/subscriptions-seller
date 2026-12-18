import { describe, it, expect } from 'vitest'
import { parseLine, markDuplicateEmails } from './parsing'

describe('parseLine', () => {
  const valid = 'user@test.com|pass123|2025-01-01|2025-02-01|4|Netflix|Disney Plus'

  it('parses a fully-valid line with no errors', () => {
    const row = parseLine(valid, 0)
    expect(row.errors).toHaveLength(0)
    expect(row.email).toBe('user@test.com')
    expect(row.password).toBe('pass123')
    expect(row.creationDate).toBe('2025-01-01')
    expect(row.cutDate).toBe('2025-02-01')
    expect(row.profiles).toBe(4)
    expect(row.providerName).toBe('Netflix')
    expect(row.rowServiceName).toBe('Disney Plus')
    expect(row.index).toBe(0)
  })

  it('trims whitespace from all fields', () => {
    const row = parseLine('  user@test.com  |  pass  |  | 2025-01-02 |  1  ', 0)
    expect(row.email).toBe('user@test.com')
    expect(row.password).toBe('pass')
    expect(row.profiles).toBe(1)
    expect(row.errors).toHaveLength(0)
  })

  it('returns error for missing email', () => {
    const row = parseLine('|pass|2025-01-01|2025-01-02|1', 0)
    expect(row.errors).toContain('Correo requerido')
  })

  it('returns error for invalid email format', () => {
    const row = parseLine('notanemail|pass|||||1', 0)
    expect(row.errors).toContain('Correo inválido')
  })

  it('accepts missing password (optional field)', () => {
    const row = parseLine('user@test.com||2025-01-01|2025-01-02|1', 0)
    expect(row.errors).not.toContain('Contraseña requerida')
  })

  it('returns error for missing cut date', () => {
    const row = parseLine('user@test.com|pass|2025-01-01||1', 0)
    expect(row.errors).toContain('F.Corte requerida')
  })

  it('returns error for wrong creation date format', () => {
    const row = parseLine('user@test.com|pass|01/01/2025||1', 0)
    expect(row.errors).toContain('F.Creación debe ser YYYY-MM-DD')
  })

  it('returns error for wrong cut date format', () => {
    const row = parseLine('user@test.com|pass||01-01-2025|1', 0)
    expect(row.errors).toContain('F.Corte debe ser YYYY-MM-DD')
  })

  it('accepts empty creation date (optional field)', () => {
    const row = parseLine('user@test.com|pass||2025-01-02|1', 0)
    expect(row.errors).not.toContain('F.Creación debe ser YYYY-MM-DD')
  })

  it('returns error for profiles = 0', () => {
    const row = parseLine('user@test.com|pass|||0', 0)
    expect(row.errors).toContain('Perfiles debe ser ≥ 1')
    expect(row.profiles).toBe(0)
  })

  it('returns error for non-numeric profiles', () => {
    const row = parseLine('user@test.com|pass|||abc', 0)
    expect(row.errors).toContain('Perfiles debe ser ≥ 1')
    expect(row.profiles).toBe(0)
  })

  it('returns error for missing profiles field', () => {
    const row = parseLine('user@test.com|pass', 0)
    expect(row.errors).toContain('Perfiles debe ser ≥ 1')
  })

  it('collects multiple errors at once', () => {
    const row = parseLine('||||0', 0)
    expect(row.errors).toContain('Correo requerido')
    expect(row.errors).toContain('F.Corte requerida')
    expect(row.errors).toContain('Perfiles debe ser ≥ 1')
  })

  it('preserves the index in the returned row', () => {
    const row = parseLine(valid, 7)
    expect(row.index).toBe(7)
  })
})

describe('markDuplicateEmails', () => {
  it('does not modify rows with unique emails', () => {
    const rows = [
      parseLine('a@test.com|pass|||1', 0),
      parseLine('b@test.com|pass|||1', 1),
    ]
    markDuplicateEmails(rows)
    expect(rows[0].errors).not.toContain('Correo duplicado en el texto')
    expect(rows[1].errors).not.toContain('Correo duplicado en el texto')
  })

  it('marks both rows when the same email appears twice', () => {
    const rows = [
      parseLine('dup@test.com|pass|||1', 0),
      parseLine('dup@test.com|pass|||1', 1),
    ]
    markDuplicateEmails(rows)
    expect(rows[0].errors).toContain('Correo duplicado en el texto')
    expect(rows[1].errors).toContain('Correo duplicado en el texto')
  })

  it('marks all three rows when the same email appears three times', () => {
    const rows = [0, 1, 2].map(i => parseLine('dup@test.com|pass|||1', i))
    markDuplicateEmails(rows)
    rows.forEach(r => expect(r.errors).toContain('Correo duplicado en el texto'))
  })

  it('does not add the duplicate error twice if called twice', () => {
    const rows = [
      parseLine('dup@test.com|pass|||1', 0),
      parseLine('dup@test.com|pass|||1', 1),
    ]
    markDuplicateEmails(rows)
    markDuplicateEmails(rows)
    const count = rows[0].errors.filter(e => e === 'Correo duplicado en el texto').length
    expect(count).toBe(1)
  })

  it('only marks the duplicate pair, not the unique email', () => {
    const rows = [
      parseLine('dup@test.com|pass|||1', 0),
      parseLine('dup@test.com|pass|||1', 1),
      parseLine('unique@test.com|pass|||1', 2),
    ]
    markDuplicateEmails(rows)
    expect(rows[2].errors).not.toContain('Correo duplicado en el texto')
  })

  it('skips rows with empty email', () => {
    const rows = [
      parseLine('|pass|||1', 0),
      parseLine('|pass|||1', 1),
    ]
    markDuplicateEmails(rows)
    expect(rows[0].errors).not.toContain('Correo duplicado en el texto')
  })
})
