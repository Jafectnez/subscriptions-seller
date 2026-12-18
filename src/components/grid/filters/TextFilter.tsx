'use client'

import { useCallback, useRef, useState } from 'react'
import { useGridFilter } from 'ag-grid-react'
import type { CustomFilterProps } from 'ag-grid-react'
import type { IDoesFilterPassParams } from 'ag-grid-community'
import { useT } from '@/i18n/client'

export default function TextFilter({ getValue, onModelChange }: CustomFilterProps) {
  const t = useT()
  const [text, setText] = useState('')
  const textRef = useRef('')

  const doesFilterPass = useCallback(({ node }: IDoesFilterPassParams) => {
    if (!textRef.current) return true
    const raw = getValue(node)
    if (raw == null) return false
    return String(raw).toLowerCase().includes(textRef.current.toLowerCase())
  }, [getValue])

  useGridFilter({ doesFilterPass })

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    textRef.current = e.target.value
    setText(e.target.value)
    onModelChange(e.target.value || null)
  }

  return (
    <div className="p-3 min-w-[200px] bg-[#222628]">
      <input
        type="text"
        value={text}
        onChange={handleChange}
        placeholder={t('Contiene...')}
        className="w-full bg-gray-800 text-gray-50 border border-gray-700 rounded-md px-2.5 py-1.5 text-sm outline-none"
      />
    </div>
  )
}
