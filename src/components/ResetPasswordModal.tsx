'use client'

import { useState } from 'react'
import ModalBackdrop from '@/components/ModalBackdrop'
import { useT } from '@/i18n/client'

interface Props {
  userId: string
  userName: string
  onClose: () => void
  onSuccess: () => void
}

const inputCls = 'bg-gray-800 text-white rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 w-full'

export default function ResetPasswordModal({ userId, userName, onClose, onSuccess }: Props) {
  const t = useT()
  const [password, setPassword] = useState('')
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 6) {
      setError(t('La contraseña debe tener al menos 6 caracteres'))
      return
    }
    setLoading(true)
    setError(null)

    const res  = await fetch(`/api/admin/usuarios/${userId}`, {
      method:  'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ password }),
    })
    const data = await res.json()

    if (!data.ok) {
      setError(t('Error al actualizar la contraseña'))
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
          <h2 className="text-white font-semibold">{t('Resetear contraseña')}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors text-lg leading-none">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          <p className="text-sm text-gray-400">
            {t('Nueva contraseña para')}{' '} <span className="text-white font-medium">{userName}</span>{t('. El usuario deberá cambiarla al iniciar sesión.')}
          </p>

          <input
            required
            type="text"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder={t('Nueva contraseña')}
            minLength={6}
            className={inputCls}
          />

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
              {loading ? t('Guardando...') : t('Guardar')}
            </button>
          </div>
        </form>
      </div>
    </ModalBackdrop>
  )
}
