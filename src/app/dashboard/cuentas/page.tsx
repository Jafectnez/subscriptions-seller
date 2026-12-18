import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import CuentasView from '@/components/expiry/CuentasView'

export default async function CuentasPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const { data: rows } = await supabase
    .from('accounts')
    .select('*, services(name), providers(name)')
    .order('cut_date', { ascending: true, nullsFirst: false })

  return (
    <div className="h-full flex flex-col p-6 gap-4">
      <h1 className="text-xl font-bold text-white">Cuentas</h1>

      <CuentasView
        rows={rows ?? []}
        userRole={profile?.role ?? 'vendedor'}
      />
    </div>
  )
}
