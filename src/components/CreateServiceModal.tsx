'use client'

import { useState } from 'react'
import ModalBackdrop from '@/components/ModalBackdrop'
import { createClient } from '@/lib/supabase/client'
import { useT } from '@/i18n/client'

interface Props {
  onSuccess: () => void
  onClose: () => void
}

const inputCls =
  'bg-gray-800 text-white rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 w-full'
const labelCls = 'text-sm text-gray-300'

export default function CreateServiceModal({ onSuccess, onClose }: Props) {
  const t = useT()
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState<string | null>(null)
  const [name, setName]       = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const trimmed = name.trim()
    if (!trimmed) {
      setError(t('El nombre del servicio es obligatorio'))
      setLoading(false)
      return
    }

    const supabase = createClient()

    const { data: existing } = await supabase
      .from('services')
      .select('id')
      .ilike('name', trimmed)
      .maybeSingle()

    if (existing) {
      setError(t('Ya existe un servicio con el nombre "{name}"', { name: trimmed }))
      setLoading(false)
      return
    }

    const { error: insertError } = await supabase
      .from('services')
      .insert({ name: trimmed })

    if (insertError) {
      setError(insertError.message)
      setLoading(false)
      return
    }

    onSuccess()
    onClose()
  }

  return (
    <ModalBackdrop>
      <div className="bg-gray-900 rounded-xl border border-gray-700 w-full max-w-sm mx-4">

        <div className="flex items-center justify-between p-5 border-b border-gray-800">
          <h2 className="text-white font-semibold">{t('Nuevo servicio')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors text-lg leading-none"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Nombre *')}</label>
            <input
              required
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              className={inputCls}
              placeholder={t('Ej: Netflix')}
              autoFocus
            />
          </div>

          {error && (
            <p className="text-red-400 text-sm bg-red-950/50 border border-red-800 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-gray-800 hover:bg-gray-700 text-white rounded-lg py-2.5 text-sm transition-colors"
            >
              {t('Cancelar')}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium rounded-lg py-2.5 text-sm transition-colors"
            >
              {loading ? t('Guardando...') : t('Crear servicio')}
            </button>
          </div>
        </form>
      </div>
    </ModalBackdrop>
  )
}
