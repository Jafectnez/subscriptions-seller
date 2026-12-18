import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import SuscripcionesView, { type SubEntry } from '@/components/expiry/SuscripcionesView'
import { getT } from '@/i18n/server'

export default async function SuscripcionesPage() {
  const t = await getT()
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const { data: rows } = await supabase
    .from('subscriptions')
    .select('id, phone, client_name, profile_number, pin, renewal_date, created_at, accounts!inner(id, service_id, email, password, is_bad, services(name))')
    .not('phone', 'is', null)
    .order('created_at', { ascending: true })

  return (
    <div className="h-full flex flex-col p-6 gap-4">
      <h1 className="text-xl font-bold text-white">{t('Clientes')}</h1>

      <SuscripcionesView
        rows={(rows ?? []) as unknown as SubEntry[]}
        userRole={profile?.role ?? 'vendedor'}
      />
    </div>
  )
}
