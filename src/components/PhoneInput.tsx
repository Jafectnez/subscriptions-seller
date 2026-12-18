'use client'

import { useState } from 'react'
import { COUNTRIES, DEFAULT_COUNTRY, joinPhone, splitPhone } from '@/lib/phone'
import { useT } from '@/i18n/client'

interface Props {
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  invalid?: boolean
  placeholder?: string
}

function browserCountry(): string {
  const region = typeof navigator === 'undefined' ? undefined : new Intl.Locale(navigator.language).region
  return COUNTRIES.some(c => c.iso === region) ? region! : DEFAULT_COUNTRY
}

/** Country code dropdown + number. Emits "+<code> <digits>". */
export default function PhoneInput({ value, onChange, onBlur, invalid, placeholder }: Props) {
  const t = useT()
  const [initial] = useState(() => splitPhone(value))
  const [iso, setIso] = useState(() => initial.iso ?? browserCountry())
  const [number, setNumber] = useState(initial.number)
  const [countries] = useState(() => {
    const names = new Intl.DisplayNames(['es'], { type: 'region' })
    return COUNTRIES
      .map(c => ({ ...c, name: names.of(c.iso) ?? c.iso }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
  })

  function handleNumber(raw: string) {
    // A pasted number with "+" also selects its country
    const pasted = splitPhone(raw)
    if (pasted.iso && pasted.number) {
      setIso(pasted.iso)
      setNumber(pasted.number)
      onChange(joinPhone(pasted.iso, pasted.number))
      return
    }
    setNumber(raw)
    onChange(raw.trim().startsWith('+') ? raw : joinPhone(iso, raw))
  }

  const border = invalid ? 'border-red-500 focus:ring-red-500' : 'border-gray-700 focus:ring-blue-500'
  const cls = `bg-gray-800 text-white border rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 ${border}`

  return (
    <div className="flex gap-2">
      <select
        aria-label={t('Código de país')}
        value={iso}
        onChange={e => { setIso(e.target.value); onChange(joinPhone(e.target.value, number)) }}
        className={`${cls} w-28 shrink-0`}
      >
        {countries.map(c => (
          <option key={c.iso} value={c.iso}>{`+${c.dial} ${c.name}`}</option>
        ))}
      </select>
      <input
        type="tel"
        value={number}
        onChange={e => handleNumber(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        className={`${cls} min-w-0 flex-1 placeholder-gray-500`}
      />
    </div>
  )
}
