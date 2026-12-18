export const dynamic = 'force-dynamic'

import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import ChangeLogTable from '@/components/ChangeLogTable'
import { getT } from '@/i18n/server'

export default async function CambiosPage() {
  const t = await getT()
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const isAdmin = profile?.role === 'admin'
  const admin = createAdminClient()

  const { data: logs } = await (isAdmin
    ? admin
        .from('subscription_change_log')
        .select('*')
        .order('changed_at', { ascending: false })
        .limit(100)
    : admin
        .from('subscription_change_log')
        .select('*')
        .eq('changed_by_user_id', user.id)
        .order('changed_at', { ascending: false })
        .limit(100)
  )

  return (
    <div className="h-full overflow-y-auto">
    <div className="p-8 max-w-screen-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">{t('Registro de cambios')}</h1>
        <p className="text-gray-500 text-sm mt-1">{t('100 registros por página')}</p>
      </div>
      <ChangeLogTable initialRows={logs ?? []} isAdmin={isAdmin} />
    </div>
    </div>
  )
}
