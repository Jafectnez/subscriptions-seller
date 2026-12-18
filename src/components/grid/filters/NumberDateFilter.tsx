'use client'

import { useCallback, useRef, useState } from 'react'
import { useGridFilter } from 'ag-grid-react'
import type { CustomFilterProps } from 'ag-grid-react'
import type { IDoesFilterPassParams } from 'ag-grid-community'
import type { MessageKey } from '@/i18n/translate'
import { useT } from '@/i18n/client'

type Operator = 'eq' | 'gte' | 'lte'
type InputType = 'number' | 'date'

interface FilterState {
  operator: Operator
  value: string
}

const OPERATORS: { value: Operator; label: MessageKey }[] = [
  { value: 'eq',  label: '= Igual a'          },
  { value: 'gte', label: '≥ Mayor o igual que' },
  { value: 'lte', label: '≤ Menor o igual que' },
]

export default function NumberDateFilter({ getValue, onModelChange, colDef }: CustomFilterProps) {
  const t = useT()
  const inputType: InputType = (colDef.filterParams as { type?: InputType })?.type ?? 'number'

  const stateRef = useRef<FilterState>({ operator: 'gte', value: '' })
  const [operator, setOperator] = useState<Operator>('gte')
  const [value, setValue] = useState('')

  const doesFilterPass = useCallback(
    ({ node }: IDoesFilterPassParams) => {
      const { operator: op, value: val } = stateRef.current
      if (!val) return true
      const raw = getValue(node)
      if (raw == null) return false

      if (inputType === 'date') {
        const cell = String(raw)
        switch (op) {
          case 'eq':  return cell === val
          case 'gte': return cell >=  val
          case 'lte': return cell <=  val
        }
      } else {
        const cell   = Number(raw)
        const filter = Number(val)
        switch (op) {
          case 'eq':  return cell === filter
          case 'gte': return cell >=  filter
          case 'lte': return cell <=  filter
        }
      }
    },
    [getValue, inputType],
  )

  useGridFilter({ doesFilterPass })

  function update(op: Operator, val: string) {
    stateRef.current = { operator: op, value: val }
    onModelChange(val ? { operator: op, value: val } : null)
  }

  return (
    <div className="p-3 flex flex-col gap-2 min-w-55 bg-[#222628]">
      <select
        value={operator}
        onChange={e => {
          const op = e.target.value as Operator
          setOperator(op)
          update(op, value)
        }}
        className="w-full bg-gray-800 text-gray-50 border border-gray-700 rounded-md px-2.5 py-1.5 text-sm outline-none cursor-pointer"
      >
        {OPERATORS.map(o => (
          <option key={o.value} value={o.value}>{t(o.label)}</option>
        ))}
      </select>

      <input
        type={inputType}
        value={value}
        onChange={e => {
          setValue(e.target.value)
          update(operator, e.target.value)
        }}
        className="w-full bg-gray-800 text-gray-50 border border-gray-700 rounded-md px-2.5 py-1.5 text-sm outline-none scheme-dark"
      />

      {value && (
        <button
          onClick={() => {
            setValue('')
            update(operator, '')
          }}
          className="w-full bg-transparent text-gray-400 border border-gray-700 rounded-md px-2.5 py-1 text-xs cursor-pointer"
        >
          {t('Limpiar')}
        </button>
      )}
    </div>
  )
}
