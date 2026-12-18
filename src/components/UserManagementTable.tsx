'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import ConfirmDialog from '@/components/ConfirmDialog'
import ResetPasswordModal from '@/components/ResetPasswordModal'
import EditUserModal from '@/components/EditUserModal'
import LocalDateTime from '@/components/LocalDateTime'
import type { UserRole } from '@/types/database'
import { useT } from '@/i18n/client'
import type { MessageKey } from '@/i18n/translate'

export interface ManagedUser {
  id: string
  full_name: string | null
  email: string
  role: UserRole
  created_at: string
  disabled_at: string | null
}

interface Props {
  users: ManagedUser[]
  currentUserId: string
}


export default function UserManagementTable({ users, currentUserId }: Props) {
  const t = useT()
  const router = useRouter()
  const [loading, setLoading]             = useState<string | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<ManagedUser | null>(null)
  const [editTarget, setEditTarget]       = useState<ManagedUser | null>(null)
  const [resetTarget, setResetTarget]     = useState<ManagedUser | null>(null)
  const [notification, setNotification]   = useState<string | null>(null)

  useEffect(() => {
    if (!notification) return
    const t = setTimeout(() => setNotification(null), 3000)
    return () => clearTimeout(t)
  }, [notification])

  const toggle = useCallback(async (user: ManagedUser, active: boolean) => {
    setLoading(user.id)
    await fetch(`/api/admin/usuarios/${user.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    })
    setLoading(null)
    router.refresh()
  }, [router])

  return (
    <>
      <div className="rounded-xl overflow-hidden border border-gray-800">
        <table className="w-full text-sm">
          <thead className="bg-gray-800 text-gray-400">
            <tr>
              <th className="text-left px-4 py-3">{t('Usuario')}</th>
              <th className="text-left px-4 py-3">{t('Rol')}</th>
              <th className="text-left px-4 py-3">{t('F. Creación')}</th>
              <th className="text-left px-4 py-3">{t('F. Desactivación')}</th>
              <th className="text-left px-4 py-3">{t('Estado')}</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {users.map(user => {
              const isActive  = !user.disabled_at
              const isSelf    = user.id === currentUserId
              const isLoading = loading === user.id
              return (
                <tr key={user.id} className="bg-gray-900 hover:bg-gray-800 transition-colors">
                  <td className="px-4 py-3">
                    <div className="text-white font-medium">{user.full_name ?? '—'}</div>
                    <div className="text-gray-400 text-xs">{user.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-medium px-2 py-1 rounded-full ${
                      user.role === 'admin'
                        ? 'bg-blue-900 text-blue-300'
                        : 'bg-gray-800 text-gray-400'
                    }`}>
                      {t(user.role as MessageKey)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-300"><LocalDateTime iso={user.created_at} /></td>
                  <td className="px-4 py-3 text-gray-300"><LocalDateTime iso={user.disabled_at} /></td>
                  <td className="px-4 py-3">
                    {isActive
                      ? <span className="text-green-400 font-medium">{t('Activo')}</span>
                      : <span className="text-red-400 font-medium">{t('Inactivo')}</span>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        disabled={isLoading}
                        onClick={() => setEditTarget(user)}
                        className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50 bg-gray-800 text-gray-300 hover:bg-gray-700"
                      >
                        {t('Editar')}
                      </button>
                      <button
                        disabled={isLoading}
                        onClick={() => setResetTarget(user)}
                        className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50 bg-gray-800 text-gray-300 hover:bg-gray-700"
                      >
                        {t('Resetear')}
                      </button>
                      {!isSelf && (
                        <button
                          disabled={isLoading}
                          onClick={() => isActive ? setConfirmTarget(user) : toggle(user, true)}
                          className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50 ${
                            isActive
                              ? 'bg-red-900/40 text-red-400 hover:bg-red-900/70'
                              : 'bg-green-900/40 text-green-400 hover:bg-green-900/70'
                          }`}
                        >
                          {isLoading ? '...' : isActive ? t('Desactivar') : t('Activar')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {confirmTarget && (
        <ConfirmDialog
          title={t('Desactivar usuario')}
          description={t('¿Desactivar a {name}? No podrá iniciar sesión hasta que sea reactivado.', { name: confirmTarget.full_name ?? confirmTarget.email ?? '' })}
          confirmLabel={t('Desactivar')}
          danger
          onConfirm={() => { toggle(confirmTarget, false); setConfirmTarget(null) }}
          onClose={() => setConfirmTarget(null)}
        />
      )}

      {resetTarget && (
        <ResetPasswordModal
          userId={resetTarget.id}
          userName={resetTarget.full_name ?? resetTarget.email}
          onClose={() => setResetTarget(null)}
          onSuccess={() => setNotification(t('Contraseña actualizada'))}
        />
      )}

      {editTarget && (
        <EditUserModal
          user={editTarget}
          onClose={() => setEditTarget(null)}
          onSuccess={() => { setNotification(t('Usuario actualizado')); router.refresh() }}
        />
      )}

      {notification && (
        <div className="fixed bottom-6 right-6 z-50 bg-green-800 text-green-100 px-4 py-3 rounded-lg text-sm font-medium shadow-lg"
          onClick={() => setNotification(null)}
        >
          {notification}
        </div>
      )}
    </>
  )
}
