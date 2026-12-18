'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { MessageKey } from '@/i18n/translate'
import { useT } from '@/i18n/client'
import LanguageSwitcher from '@/components/LanguageSwitcher'

export default function ChangePasswordPage() {
  const t = useT()
  const router = useRouter()
  const [password, setPassword]   = useState('')
  const [confirm, setConfirm]     = useState('')
  const [loading, setLoading]     = useState(false)
  const [error, setError]         = useState<string | null>(null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (password !== confirm) {
      setError(t('Las contraseñas no coinciden'))
      return
    }
    if (password.length < 6) {
      setError(t('La contraseña debe tener al menos 6 caracteres'))
      return
    }

    setLoading(true)
    setError(null)

    const res  = await fetch('/api/auth/change-password', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ password }),
    })
    const data = await res.json()

    if (!data.ok) {
      setError(data.error ? t(data.error as MessageKey) : t('Error al actualizar la contraseña'))
      setLoading(false)
      return
    }

    router.push('/dashboard')
    router.refresh()
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div className="w-full max-w-sm bg-gray-900 rounded-xl p-8 shadow-2xl">
        <div className="flex justify-end mb-2"><LanguageSwitcher /></div>
        <h1 className="text-xl font-bold text-white mb-1">{t('Configura tu contraseña')}</h1>
        <p className="text-gray-400 text-sm mb-8">
          {t('Debes establecer una nueva contraseña antes de continuar.')}
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1">{t('Nueva contraseña')}</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full bg-gray-800 text-white rounded-lg px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">{t('Confirmar contraseña')}</label>
            <input
              type="password"
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              required
              className="w-full bg-gray-800 text-white rounded-lg px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium rounded-lg py-2.5 text-sm transition-colors mt-2"
          >
            {loading ? t('Guardando...') : t('Guardar contraseña')}
          </button>
        </form>
      </div>
    </div>
  )
}
