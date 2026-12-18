import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import ProvidersView from '@/components/ProvidersGrid'
import type { Provider } from '@/types/database'

export default async function ProveedoresPage() {
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  if (!profile) redirect('/login')

  const { data } = await supabase
    .from('providers')
    .select('*')
    .order('name', { ascending: true })

  return (
    <div className="h-full flex flex-col p-6 gap-4">
      <h1 className="text-xl font-bold text-white">Proveedores</h1>
      <ProvidersView rows={(data ?? []) as Provider[]} userRole={profile.role} />
    </div>
  )
}
