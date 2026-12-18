import { todayISO } from './dates'
import type { MessageKey } from '@/i18n/translate'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DATE_RE  = /^\d{4}-\d{2}-\d{2}$/

export interface ParsedRow {
  index:          number
  email:          string
  password:       string
  creationDate:   string
  cutDate:        string
  profiles:       number
  providerName:   string
  rowServiceName: string
  errors:         MessageKey[]
}

/**
 * Parses one pipe-delimited account line and collects validation errors.
 * Formato: email | contraseña | YYYY-MM-DD (creación) | YYYY-MM-DD (corte) | perfiles | proveedor | servicio
 * Correo, fecha de corte y perfiles son obligatorios. Contraseña y fecha de creación son opcionales.
 * Si no se especifica fecha de creación se usa la fecha actual.
 */
export function parseLine(raw: string, index: number): ParsedRow {
  const parts = raw.split('|').map(p => p.trim())
  const [
    email = '', password = '',
    creationDate = '', cutDate = '', profilesRaw = '',
    providerName = '', rowServiceName = '',
  ] = parts

  const rawProfiles = parseInt(profilesRaw, 10)
  const profiles    = isNaN(rawProfiles) ? 0 : rawProfiles
  const errors: MessageKey[] = []

  if (!email)                                            errors.push('Correo requerido')
  else if (!EMAIL_RE.test(email))                        errors.push('Correo inválido')
  if (creationDate && !DATE_RE.test(creationDate))       errors.push('F.Creación debe ser YYYY-MM-DD')
  if (!cutDate)                                          errors.push('F.Corte requerida')
  else if (!DATE_RE.test(cutDate))                       errors.push('F.Corte debe ser YYYY-MM-DD')
  if (!profilesRaw || isNaN(rawProfiles) || profiles < 1) errors.push('Perfiles debe ser ≥ 1')

  return {
    index, email, password,
    creationDate: creationDate || todayISO(),
    cutDate,
    profiles,
    providerName, rowServiceName,
    errors,
  }
}

/** Mutates rows in place, adding 'Correo duplicado en el texto' to any row whose email appears more than once. */
export function markDuplicateEmails(rows: ParsedRow[]): void {
  const seen: Record<string, number[]> = {}
  for (const r of rows) {
    if (r.email) {
      if (!seen[r.email]) seen[r.email] = []
      seen[r.email].push(r.index)
    }
  }
  for (const indices of Object.values(seen)) {
    if (indices.length > 1) {
      for (const idx of indices) {
        if (!rows[idx].errors.includes('Correo duplicado en el texto'))
          rows[idx].errors.push('Correo duplicado en el texto')
      }
    }
  }
}
