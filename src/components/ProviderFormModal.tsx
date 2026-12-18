'use client'

import { useState } from 'react'
import ModalBackdrop from '@/components/ModalBackdrop'
import { createClient } from '@/lib/supabase/client'
import { logChanges } from '@/lib/logChange'
import { validatePhone } from '@/lib/strings'
import PhoneInput from '@/components/PhoneInput'
import type { Provider } from '@/types/database'
import { useT } from '@/i18n/client'
import type { MessageKey } from '@/i18n/translate'

interface Props {
  provider: Provider | null
  onSuccess?: () => void
  onClose: () => void
}

const inputCls =
  'bg-gray-800 text-white rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 w-full'
const labelCls = 'text-sm text-gray-300'

export default function ProviderFormModal({ provider, onSuccess, onClose }: Props) {
  const t = useT()
  const isEdit = provider !== null
  const [loading, setLoading]     = useState(false)
  const [error, setError]         = useState<string | null>(null)
  const [name, setName]           = useState(provider?.name ?? '')
  const [phone, setPhone]         = useState(provider?.phone ?? '')
  const [phoneError, setPhoneError] = useState<MessageKey | null>(null)
  const [email, setEmail]         = useState(provider?.email ?? '')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const phoneErr = validatePhone(phone)
    if (phoneErr) { setPhoneError(phoneErr); return }

    setLoading(true)
    setError(null)

    const supabase = createClient()
    const payload = { name, phone: phone || null, email: email || null }

    const { error: err } = isEdit
      ? await supabase.from('providers').update(payload).eq('id', provider.id)
      : await supabase.from('providers').insert(payload)

    if (err) { setError(err.message); setLoading(false); return }

    if (isEdit) {
      const entries = [
        provider.name  !== name              && { fieldLabel: 'Nombre',    oldValue: provider.name,  newValue: name },
        provider.phone !== (phone || null)   && { fieldLabel: 'Teléfono',  oldValue: provider.phone, newValue: phone || null },
        provider.email !== (email || null)   && { fieldLabel: 'Correo',    oldValue: provider.email, newValue: email || null },
      ].filter(Boolean) as { fieldLabel: string; oldValue: string | null; newValue: string | null }[]
      if (entries.length) logChanges(entries.map(e => ({ ...e, serviceName: 'Proveedores' })))
    } else {
      logChanges([{ serviceName: 'Proveedores', fieldLabel: 'Proveedor creado', newValue: name }])
    }

    onSuccess?.()
    onClose()
  }

  return (
    <ModalBackdrop>
      <div className="bg-gray-900 rounded-xl border border-gray-700 w-full max-w-sm mx-4">

        <div className="flex items-center justify-between p-5 border-b border-gray-800">
          <h2 className="text-white font-semibold">
            {isEdit ? t('Editar — {name}', { name: provider.name }) : t('Nuevo proveedor')}
          </h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-white transition-colors text-lg leading-none">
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
              placeholder={t('Ej: Netflix Reseller')}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Teléfono')}</label>
            <PhoneInput
              value={phone}
              onChange={v => { setPhone(v); setPhoneError(null) }}
              onBlur={() => setPhoneError(validatePhone(phone))}
              invalid={!!phoneError}
              placeholder="555 123-4567"
            />
            {phoneError && <p className="text-red-400 text-xs">{t(phoneError)}</p>}
          </div>

          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Correo')}</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className={inputCls}
              placeholder={t('Opcional')}
            />
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <div className="flex justify-end gap-3 pt-1">
            <button type="button" onClick={onClose} className="text-sm text-gray-400 hover:text-white transition-colors px-4 py-2">
              {t('Cancelar')}
            </button>
            <button
              type="submit"
              disabled={loading}
              className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-medium rounded-lg px-4 py-2 transition-colors"
            >
              {loading ? t('Guardando...') : isEdit ? t('Guardar cambios') : t('Crear')}
            </button>
          </div>
        </form>
      </div>
    </ModalBackdrop>
  )
}
