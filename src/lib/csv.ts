/** RFC 4180 CSV field escaping. Wraps in quotes when value contains comma, quote, or newline. */
export function escapeCsvField(v: string | null | undefined): string {
  const s = v ?? ''
  return s.includes(',') || s.includes('"') || s.includes('\n')
    ? `"${s.replace(/"/g, '""')}"`
    : s
}
