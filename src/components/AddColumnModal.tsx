'use client'

import { useState } from 'react'
import ModalBackdrop from '@/components/ModalBackdrop'
import { createClient } from '@/lib/supabase/client'
import type { ServiceColumn } from '@/types/database'
import { slugify } from '@/lib/strings'
import { useT } from '@/i18n/client'

interface Props {
  serviceId: string
  existingKeys: string[]
  nextPosition: number
  onSuccess: (col: ServiceColumn) => void
  onClose: () => void
}

export default function AddColumnModal({ serviceId, existingKeys, nextPosition, onSuccess, onClose }: Props) {
  const t = useT()
  const [label, setLabel]   = useState('')
  const [type, setType]     = useState<'text' | 'number' | 'date'>('text')
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState<string | null>(null)

  const key = slugify(label)
  const keyConflict = key && existingKeys.includes(key)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!key) { setError(t('El nombre no puede quedar vacío')); return }
    if (keyConflict) { setError(t('Ya existe una columna con la clave "{key}"', { key })); return }

    setSaving(true)
    setError(null)
    const supabase = createClient()
    const { data, error: dbError } = await supabase
      .from('service_columns')
      .insert({ service_id: serviceId, key, label: label.trim(), type, position: nextPosition })
      .select('*')
      .single()

    setSaving(false)
    if (dbError || !data) { setError(dbError?.message ?? t('Error al crear la columna')); return }
    onSuccess(data as ServiceColumn)
    onClose()
  }

  return (
    <ModalBackdrop>
      <div className="bg-gray-900 border border-gray-700 rounded-2xl w-80 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
          <h2 className="text-white font-semibold">{t('Nueva columna')}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-sm text-gray-300">{t('Nombre')}</label>
            <input
              autoFocus
              type="text"
              value={label}
              onChange={e => { setLabel(e.target.value); setError(null) }}
              placeholder={t('Ej: Precio cliente')}
              className="bg-gray-800 text-white border border-gray-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
            {key && (
              <span className={`text-xs ${keyConflict ? 'text-red-400' : 'text-gray-500'}`}>
                {t('clave:')}{' '} <code>{key}</code>
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-sm text-gray-300">{t('Tipo')}</label>
            <select
              value={type}
              onChange={e => setType(e.target.value as 'text' | 'number' | 'date')}
              className="bg-gray-800 text-white border border-gray-700 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="text">{t('Texto')}</option>
              <option value="number">{t('Número')}</option>
              <option value="date">{t('Fecha')}</option>
            </select>
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-800 hover:bg-gray-700 text-white rounded-lg py-2 text-sm transition-colors"
            >
              {t('Cancelar')}
            </button>
            <button
              type="submit"
              disabled={saving || !key || !!keyConflict}
              className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-medium rounded-lg py-2 text-sm transition-colors"
            >
              {saving ? t('Creando...') : t('Crear')}
            </button>
          </div>
        </form>
      </div>
    </ModalBackdrop>
  )
}
