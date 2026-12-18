export const dynamic = 'force-dynamic'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import ActivityControls from '@/components/ActivityControls'
import LocalDateTime from '@/components/LocalDateTime'
import { getT } from '@/i18n/server'
import type { MessageKey } from '@/i18n/translate'

function duration(start: string, end: string | null) {
  const from = new Date(start).getTime()
  const to   = end ? new Date(end).getTime() : Date.now()
  const mins = Math.round((to - from) / 60000)
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${h}h ${m}m`
}

function isOnline(lastSeen: string, disconnectedAt: string | null) {
  if (disconnectedAt) return false
  return Date.now() - new Date(lastSeen).getTime() < 3 * 60 * 1000
}

function daysAgoISO(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
}

export default async function ActividadPage() {
  const t = await getT()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  if (profile?.role !== 'admin') redirect('/dashboard')

  const admin = createAdminClient()

  const { data: profiles } = await admin
    .from('user_profiles')
    .select('id, full_name, role')

  const { data: authUsers } = await admin.auth.admin.listUsers()
  const emailMap = new Map(authUsers?.users.map(u => [u.id, u.email]))

  const since = daysAgoISO(7)
  const { data: logs } = await admin
    .from('activity_log')
    .select('*')
    .gte('connected_at', since)
    .order('connected_at', { ascending: false })

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-4">
          <Link
            href="/admin/usuarios"
            className="text-gray-400 hover:text-white text-sm transition-colors"
          >
            {t('← Usuarios')}
          </Link>
          <h1 className="text-2xl font-bold text-white">{t('Registro de actividad')}</h1>
        </div>
        <ActivityControls />
      </div>

      <div className="rounded-xl overflow-hidden border border-gray-800">
        <table className="w-full text-sm">
          <thead className="bg-gray-800 text-gray-400">
            <tr>
              <th className="text-left px-4 py-3">{t('Usuario')}</th>
              <th className="text-left px-4 py-3">{t('Rol')}</th>
              <th className="text-left px-4 py-3">{t('Conexión')}</th>
              <th className="text-left px-4 py-3">{t('Desconexión')}</th>
              <th className="text-left px-4 py-3">{t('Duración')}</th>
              <th className="text-left px-4 py-3">{t('Estado')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {logs?.map(log => {
              const p      = profiles?.find(p => p.id === log.user_id)
              const online = isOnline(log.last_seen, log.disconnected_at)
              return (
                <tr key={log.id} className="bg-gray-900 hover:bg-gray-800 transition-colors">
                  <td className="px-4 py-3 text-white">
                    {p?.full_name ?? emailMap.get(log.user_id) ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-gray-400 capitalize">{p?.role ? t(p.role as MessageKey) : '—'}</td>
                  <td className="px-4 py-3 text-gray-300"><LocalDateTime iso={log.connected_at} /></td>
                  <td className="px-4 py-3 text-gray-300"><LocalDateTime iso={log.disconnected_at} /></td>
                  <td className="px-4 py-3 text-gray-300">
                    {duration(log.connected_at, log.disconnected_at ?? (online ? null : log.last_seen))}
                  </td>
                  <td className="px-4 py-3">
                    {online
                      ? <span className="text-green-400 font-medium">{t('En línea')}</span>
                      : <span className="text-gray-500">{t('Desconectado')}</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
