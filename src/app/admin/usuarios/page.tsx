export const dynamic = 'force-dynamic'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import OnlineUsers from '@/components/OnlineUsers'
import UserManagementTable from '@/components/UserManagementTable'
import type { ManagedUser } from '@/components/UserManagementTable'
import CreateUserButton from '@/components/CreateUserButton'
import { getT } from '@/i18n/server'

export default async function UsuariosPage() {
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
    .select('id, full_name, role, disabled_at')

  const { data: authUsers } = await admin.auth.admin.listUsers()

  const users: ManagedUser[] = (profiles ?? []).map(p => {
    const authUser = authUsers?.users.find(u => u.id === p.id)
    return {
      id:          p.id,
      full_name:   p.full_name,
      email:       authUser?.email ?? '—',
      role:        p.role as 'admin' | 'vendedor',
      created_at:  authUser?.created_at ?? '',
      disabled_at: p.disabled_at,
    }
  }).sort((a, b) => a.created_at.localeCompare(b.created_at))

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-8">{t('Usuarios')}</h1>

      <section className="mb-10">
        <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
          {t('Conectados ahora')}
        </h2>
        <OnlineUsers />
      </section>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
            {t('Usuarios del sistema')}
          </h2>
          <div className="flex items-center gap-3">
            <Link
              href="/admin/usuarios/actividad"
              className="text-sm text-gray-400 hover:text-white transition-colors"
            >
              {t('Ver actividad →')}
            </Link>
            <CreateUserButton />
          </div>
        </div>

        <UserManagementTable users={users} currentUserId={user.id} />
      </section>
    </div>
  )
}
