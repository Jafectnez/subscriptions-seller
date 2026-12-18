import { createClient } from '@/lib/supabase/server'
import { notFound, redirect } from 'next/navigation'
import SubscriptionsGrid from '@/components/grid/SubscriptionsGrid'
import ServicePresenceAvatars from '@/components/grid/ServicePresenceAvatars'
import { getT } from '@/i18n/server'

interface Props {
  params: Promise<{ service: string }>
}

export default async function ServicePage({ params }: Props) {
  const t = await getT()
  const { service } = await params
  const supabase = await createClient()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Obtener rol del usuario
  const { data: profile } = await supabase
    .from('user_profiles')
    .select('role')
    .eq('id', user.id)
    .single()

  const serviceName = service.replace(/-/g, ' ')

  // Obtener ID del servicio
  const { data: serviceRecord } = await supabase
    .from('services')
    .select('id')
    .ilike('name', serviceName)
    .single()

  if (!serviceRecord) notFound()

  // Cargar datos de la vista aplanada
  const { data: rows } = await supabase
    .from('subscriptions_view')
    .select('*')
    .ilike('service_name', serviceName)
    .order('provider_name',  { ascending: true, nullsFirst: false })
    .order('email',          { ascending: true })
    .order('profile_number', { ascending: true })

  return (
    <div className="h-full flex flex-col gap-4">
      <div className="flex items-center justify-between px-6 pt-6">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold text-white capitalize">{serviceName}</h1>
          <ServicePresenceAvatars serviceName={serviceName} />
        </div>
        <span className="text-sm text-gray-400">{rows?.length ?? 0} {' '}{t('registros')}</span>
      </div>
      <SubscriptionsGrid
        rows={rows ?? []}
        userRole={profile?.role ?? 'vendedor'}
        serviceId={serviceRecord?.id ?? ''}
        serviceName={serviceName}
      />
    </div>
  )
}
