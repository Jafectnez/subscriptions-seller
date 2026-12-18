'use client'

import { useState } from 'react'
import ModalBackdrop from '@/components/ModalBackdrop'
import { useRouter } from 'next/navigation'
import type { UserRole } from '@/types/database'
import type { MessageKey } from '@/i18n/translate'
import { useT } from '@/i18n/client'

interface Props {
  onClose: () => void
}

const inputCls = 'bg-gray-800 text-white rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500 w-full'
const labelCls = 'text-sm text-gray-300'

export default function CreateUserModal({ onClose }: Props) {
  const t = useT()
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState<string | null>(null)

  const [fullName,  setFullName]  = useState('')
  const [email,     setEmail]     = useState('')
  const [password,  setPassword]  = useState('')
  const [role,      setRole]      = useState<UserRole>('vendedor')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const res = await fetch('/api/admin/usuarios', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, full_name: fullName, role }),
    })

    const data = await res.json()

    if (!data.ok) {
      setError(data.error ? t(data.error as MessageKey) : t('Error al crear el usuario'))
      setLoading(false)
      return
    }

    router.refresh()
    onClose()
  }

  return (
    <ModalBackdrop>
      <div className="bg-gray-900 rounded-xl border border-gray-700 w-full max-w-md mx-4">

        <div className="flex items-center justify-between p-5 border-b border-gray-800">
          <h2 className="text-white font-semibold">{t('Nuevo usuario')}</h2>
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
              placeholder="usuario@ejemplo.com"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t('Contraseña *')}</label>
            <input
              required
              type="text"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className={inputCls}
              placeholder={t('Mínimo 6 caracteres')}
              minLength={6}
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
              {loading ? t('Creando...') : t('Crear usuario')}
            </button>
          </div>
        </form>
      </div>
    </ModalBackdrop>
  )
}
