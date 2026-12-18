'use client'

import { useState } from 'react'
import ModalBackdrop from '@/components/ModalBackdrop'
import type { ManagedUser } from '@/components/UserManagementTable'
import type { UserRole } from '@/types/database'
import type { MessageKey } from '@/i18n/translate'
import { useT } from '@/i18n/client'

interface Props {
  user: ManagedUser
  onClose: () => void
  onSuccess: () => void
}

const inputCls = 'bg-gray-800 text-white rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 w-full'
const labelCls = 'text-sm text-gray-300'

export default function EditUserModal({ user, onClose, onSuccess }: Props) {
  const t = useT()
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState<string | null>(null)

  const [fullName, setFullName] = useState(user.full_name ?? '')
  const [email,    setEmail]    = useState(user.email)
  const [role,     setRole]     = useState(user.role)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const body: Record<string, string> = {}
    if (fullName.trim() !== (user.full_name ?? '')) body.full_name = fullName.trim()
    if (email.trim()    !== user.email)              body.email    = email.trim()
    if (role            !== user.role)               body.role     = role

    if (!Object.keys(body).length) { onClose(); return }

    const res  = await fetch(`/api/admin/usuarios/${user.id}`, {
      method:  'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify(body),
    })
    const data = await res.json()

    if (!data.ok) {
      setError(data.error ? t(data.error as MessageKey) : t('Error al actualizar el usuario'))
      setLoading(false)
      return
    }

    onSuccess()
    onClose()
  }

  return (
    <ModalBackdrop>
      <div className="bg-gray-900 rounded-xl border border-gray-700 w-full max-w-md mx-4">

        <div className="flex items-center justify-between p-5 border-b border-gray-800">
          <h2 className="text-white font-semibold">{t('Editar usuario')}</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-white transition-colors text-lg leading-none">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">

          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Nombre completo')}</label>
            <input
              type="text"
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              className={inputCls}
              placeholder={t('Ej: María López')}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Correo *')}</label>
            <input
              required
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              className={inputCls}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Rol *')}</label>
            <select
              value={role}
              onChange={e => setRole(e.target.value as UserRole)}
              className={inputCls}
            >
              <option value="vendedor">{t('Vendedor')}</option>
              <option value="mantenimiento">{t('Mantenimiento')}</option>
              <option value="admin">{t('Admin')}</option>
            </select>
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
              {loading ? t('Guardando...') : t('Guardar cambios')}
            </button>
          </div>
        </form>
      </div>
    </ModalBackdrop>
  )
}
